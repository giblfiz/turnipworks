// THE AREA ENTRANCE (2026-11-29; core/travel.js, core/exits.js, core/migrate.js entranceFixes; docs/PAWNS.md "Areas:
// travel", docs/UI.md "The area entrance"). Harry: "one-way exits, and travel in general, have no obvious place where pawns
// enter an area." Every area has exactly one entrance (the old arrival mark, promoted): made with the area, never deleted,
// always the GM's alone; pawns sent with no spot of their own land on it without stacking, facing its way; a one-way exit
// may have its own landing instead. Old campaigns get one EXACTLY where a pawn would have arrived the moment before.
//   node engine/test/entrance.test.mjs        (V=1 prints every check)
// 1. the pure rules: the default spot, the arrival, the command checks, the undo guards, the migration
// 2. the relay over real sockets and the GET API: a new area's entrance follows its default spot until the GM moves it;
//    travel, a one-way exit, its landing (and its deletion), an AI seat's travel, all at the entrance without stacking;
//    a player seat never receives the entrance or a landing (every message kept and searched); the AI GM reads them
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { startRelay } from '../relay/server.js';
import { CampaignRuntime } from '../relay/campaign.js';
import { ClientSync } from '../core/client-sync.js';
import { wsTransport } from '../core/transport.js';
import * as TR from '../core/travel.js';
import * as EX from '../core/exits.js';
import { REGISTRY, applyArea, checkCommand, parseArgs, ENTRANCE_STAYS } from '../core/commands.js';
import { newCampaign } from '../core/state.js';
import { entranceFixes } from '../core/migrate.js';
import { exportShare } from '../core/share.js';
import { makeTokens } from '../relay/tokens.js';

let checks = 0, fails = 0;
const ok = (c, m, extra) => { checks++; if (!c) { fails++; console.log('FAIL', m, extra ?? ''); } else if (process.env.V) console.log('ok', m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, ms = 4000, what = 'condition') { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { } await sleep(20); } console.log(`  (timed out waiting for ${what})`); return false; }
const room = (id, x, z, w, d, y = 0) => ({ id, kind: 'room', recipe: { type: 'common', x, z, w, d, seed: 1, ...(y && { y }) } });
const tok = (id, x, z, owner = null) => ({ id, kind: 'token', name: id, x, z, owner });
const E = (...es) => Object.fromEntries(es.map(e => [e.id, e]));
const seats = { seat_gm: { id: 'seat_gm', kind: 'human', role: 'gm' }, seat_p1: { id: 'seat_p1', kind: 'human', role: 'player' } };

// ---------------- 1. the pure rules ----------------
{
  // the default spot: the south side of what is built, facing into the map; 0, 0 (its square) when nothing is built
  eq(TR.defaultEntrance({}), { x: 2.5, z: 2.5, y: 0, rot: 3.14 }, 'the default spot of an empty area: the square at 0, 0, facing north (into the map)');
  const built = E(room('room_a', 0, 0, 4, 4), room('room_b', 6, 0, 4, 4));
  eq(TR.defaultEntrance(built), { x: 27.5, z: 32.5, y: 0, rot: 3.14 }, 'with something built: two squares south of it, level with its middle');
  eq(TR.defaultEntrance({ ...built, ...E(tok('tok_x', 27.5, 32.5), { id: 'obj_ex', kind: 'object', place: 'exit', exit: {}, x: 100, z: 100, dims: [10, 0.1, 10] }) }), TR.defaultEntrance(built), '... pawns, exits and the entrance itself never move the default spot');
  // the arrival: at the entrance, facing its way, never stacking, never on an exit's arrow
  const ent = { ...TR.entranceArgs('obj_e1', { x: 52.5, z: 7.5, y: 0, rot: 1.57 }), kind: 'object' };
  const A0 = { ...built, obj_e1: ent };
  eq(TR.arrivalPoint(A0, seats), { x: 52.5, z: 7.5, y: 0, rot: 1.57, by: 'entrance' }, 'a pawn with no spot of its own arrives ON the entrance, facing its way');
  let es = { ...A0 }; const seen = new Set();
  for (let i = 0; i < 8; i++) { const q = TR.arrivalPoint(es, seats, { id: `tok_n${i}` }); seen.add(`${q.x},${q.z}`); es = { ...es, [`tok_n${i}`]: tok(`tok_n${i}`, q.x, q.z) }; }
  ok(seen.size === 8 && [...seen].every(k => { const [x, z] = k.split(',').map(Number); return Math.hypot(x - 52.5, z - 7.5) <= 10.1 && !(x > 30 && x < 50 && z > 0 && z < 20); }), 'eight arrivals in a row: eight different squares, all round the entrance, on its floor (open ground, never into the room beside it): no stacking', [...seen].join(' '));
  const onArrow = { ...A0, tok_q: tok('tok_q', 52.5, 7.5), obj_x1: { id: 'obj_x1', kind: 'object', place: 'exit', exit: { to: { area: 'area_zz' } }, x: 60, z: 10, rot: 0, dims: [10, 0.1, 10] } };
  const q = TR.arrivalPoint(onArrow, seats, { id: 'tok_new' });
  ok(!EX.onExit(onArrow.obj_x1, q.x, q.z, 0) && q.by === 'entrance', 'the entrance taken: the next arrival never lands on an exit\'s arrow beside it', JSON.stringify(q));
  // no "beside the party" any more
  eq(TR.arrivalPoint({ ...built, ...E(tok('tok_p', 7.5, 7.5, 'seat_p1')) }, seats).by, 'side', 'rule 2 is gone: a party pawn there does not draw arrivals (no entrance: the default spot)');
  eq(TR.entranceIdFor('area_inn00001'), 'obj_inn00001en', 'a new area\'s entrance has an id fixed by the area\'s');
}
{
  // the commands: made with the area, one only, never deleted, always hidden, in no room
  let S = newCampaign('cmp_ent00001', 'E');
  const camp = (type, args, by = null) => { const d = REGISTRY[type]; S = d.apply(S, d.fill ? d.fill(S, args, by) : args, { by }); };
  camp('area.create', { id: 'area_one00001', name: 'One' });
  camp('seat.create', { id: 'seat_gm000001', kind: 'human', role: 'gm', name: 'GM', location: 'area_one00001' });
  camp('seat.create', { id: 'seat_pl000001', kind: 'human', role: 'player', name: 'P', location: 'area_one00001' }, 'seat_gm000001');
  const A = () => S.areas.area_one00001, en = () => TR.entranceOf(A().entities);
  ok(en() && en().id === 'obj_one00001en' && en().hidden && en().auto && en().x === 2.5 && en().z === 2.5 && en().rot === 3.14, 'a new area comes with its entrance: hidden, at its default spot (the middle of an empty area), following it (auto)', JSON.stringify(en()));
  const check = (by, type, args, area = 'area_one00001') => { const p = parseArgs(type, args); return p.error || checkCommand({ state: S, by }, { type, area, args: p.args }); };
  const run = (by, type, args) => { const why = check(by, type, args); if (!why) S = { ...S, areas: { ...S.areas, area_one00001: applyArea(A(), type, parseArgs(type, args).args, { by }) } }; return why; };
  const G = 'seat_gm000001', P = 'seat_pl000001';
  ok(/its entrance already/.test(check(G, 'object.place', { id: 'obj_two00001', name: 'Arrival point', place: 'arrival', x: 10, z: 10 })?.why || ''), 'a second entrance is refused: move the one there is');
  eq(check(G, 'object.delete', { id: en().id })?.why, ENTRANCE_STAYS, 'the entrance cannot be deleted (the words say what to do instead)');
  ok(!run(G, 'object.move', { id: en().id, x: 22.5, z: 17.5, rot: 0.79, room: 'room_nope' }) && en().x === 22.5 && !en().auto && en().room === null && en().hidden, 'the GM moves and turns it: it stays put (auto gone), still hidden, in no room');
  ok(!run(G, 'entity.flag', { ids: [en().id], hidden: false, locked: true }) && en().hidden && !en().locked, 'shown to players, locked: it stays hidden and unlocked whatever is flagged');
  ok(!run(G, 'object.move', { id: en().id, x: 2.5, z: 2.5, rot: 3.14, auto: true }) && en().auto, 'Reset to default spot: it follows the default spot again');
  ok(!!check(P, 'object.move', { id: en().id, x: 0, z: 0 }) && !!check(P, 'object.delete', { id: en().id }), 'a player cannot touch it');
  // the undo guards: an old stored step can neither take the only entrance away nor put back a second one
  const before = en();
  ok(!run(G, 'entities.set', { set: { [before.id]: null } }) && en()?.id === before.id, 'an old undo that would delete the entrance leaves it');
  ok(!run(G, 'entities.set', { set: { obj_old00001: { id: 'obj_old00001', kind: 'object', name: 'Arrival point', place: 'arrival', x: 40, z: 40, hidden: false } } }) && en().id === before.id && A().entities.obj_old00001.place === 'floor' && A().entities.obj_old00001.hidden, 'an old undo putting back a second mark puts it back as an ordinary hidden thing');
  // a landing: needs whose landing it is; deleted like a thing; hidden whatever is asked
  ok(/landing: \{ area, exit \}/.test(check(G, 'object.place', { id: 'obj_lnd00001', name: 'Arrival', place: 'landing', x: 30, z: 30 })?.why || ''), 'a landing says whose it is (the area and exit), or is refused');
  ok(!run(G, 'object.place', { id: 'obj_lnd00001', name: 'Arrival', place: 'landing', x: 30, z: 30, hidden: false, landing: { area: 'area_two00001', exit: 'obj_exit0001' } }) && A().entities.obj_lnd00001.hidden && A().entities.obj_lnd00001.landing.exit === 'obj_exit0001', 'a landing is put down hidden, whatever is asked');
  ok(!check(G, 'object.delete', { id: 'obj_lnd00001' }), 'a landing can be deleted');
  // a shared build never carries the entrance or a landing
  const doc = exportShare(A().entities, { kind: 'area', name: 'x' }); const d = doc.doc || doc;
  ok(!JSON.stringify(d).includes('"arrival"') && !JSON.stringify(d).includes('"landing"'), 'exporting the area: no entrance, no landing in the file');
  ok(/stays in its area/.test(JSON.stringify(checkCommand({ state: S, by: G }, { type: 'transfer', args: { id: en().id, from: 'area_one00001', to: 'area_one00001' } })) + (REGISTRY.transfer.check({ state: { ...S, areas: { ...S.areas, area_x: { ...A(), id: 'area_x', entities: {} } } } }, { id: en().id, from: 'area_one00001', to: 'area_x' }) || '')), 'the entrance never travels to another area');
}
{
  // exits: a one-way exit leads to the entrance there, or to its own landing; a landing gone falls back
  const S = { seats, areas: { area_a: { id: 'area_a', entities: E({ id: 'obj_x', kind: 'object', place: 'exit', x: 0, z: 0, exit: { to: { area: 'area_b' } } }) }, area_b: { id: 'area_b', entities: E({ ...TR.entranceArgs('obj_be', { x: 52.5, z: 2.5, rot: 0.5 }), kind: 'object' }, { id: 'obj_land', kind: 'object', place: 'landing', x: 17.5, z: 27.5, rot: -1.57, landing: { area: 'area_a', exit: 'obj_x' } }) } } };
  const D = EX.destOf(S, 'area_a', 'obj_x');
  eq([D.by, D.x, D.z, D.rot], ['arrival', 52.5, 2.5, 0.5], 'a one-way exit with no landing: the entrance there, facing its way');
  S.areas.area_a.entities.obj_x.exit = EX.cleanExit({ to: { area: 'area_b', landing: 'obj_land' } });
  const L = EX.destOf(S, 'area_a', 'obj_x');
  eq([L.by, L.x, L.z, L.rot, L.landing], ['landing', 17.5, 27.5, -1.57, 'obj_land'], 'with its own landing: there, facing the landing\'s way');
  const { obj_land, ...rest } = S.areas.area_b.entities; S.areas.area_b.entities = rest;
  eq(EX.destOf(S, 'area_a', 'obj_x').by, 'arrival', 'the landing deleted: back to the entrance');
  ok(EX.exitProblem({ to: { area: 'area_b0000001', landing: 'obj_land0001' } }) === null && !!EX.exitProblem({ to: { area: 'area_b0000001', id: 'obj_x0000001', landing: 'obj_land0001' } }), 'exit.to.landing is checked (never with a far exit)');
  eq(EX.seenExit({ ...S.areas.area_a.entities.obj_x }, () => true).exit, { to: { area: 'area_b' } }, 'a player is never sent the landing\'s id');
  eq(EX.copiedExit({ to: { area: 'area_b', landing: 'obj_land' }, ask: true }, new Map(), 'area_a'), { ask: true }, 'copying an exit does not copy its landing');
}
{
  // THE MIGRATION: each old area gets its entrance EXACTLY where a pawn would have arrived the moment before
  const st = (entities) => ({ seats, areas: { area_m: { id: 'area_m', seq: 4, entities } } });
  const built = E(room('room_a', 0, 0, 4, 4), room('room_b', 6, 0, 4, 4));
  const party = { ...built, ...E(tok('tok_p1', 7.5, 7.5, 'seat_p1'), tok('tok_p2', 12.5, 7.5, 'seat_p1')) };
  for (const [what, ents] of [['nothing built', {}], ['the south side', built], ['beside the party (the old rule 2)', party]]) {
    const was = TR.legacyArrivalPoint(ents, seats), F = entranceFixes(st(ents));
    ok(F.length === 1 && F[0].type === 'object.place' && F[0].args.x === was.x && F[0].args.z === was.z && (F[0].args.y || 0) === (was.y || 0) && !F[0].args.auto, `migration (${what}): the entrance is placed exactly where a pawn arrived before (${was.x}, ${was.z}), and stays there`, JSON.stringify(F));
    const after = applyArea({ id: 'area_m', entities: ents }, F[0].type, F[0].args).entities, now = TR.arrivalPoint(after, seats, { id: 'tok_new' });
    eq([now.x, now.z, now.y || 0], [was.x, was.z, was.y || 0], `migration (${what}): the next pawn lands on the very same square`);
    eq(entranceFixes({ seats, areas: { area_m: { id: 'area_m', entities: after } } }), [], `migration (${what}): a second pass changes nothing`);
  }
  const marks = { ...built, ...E({ id: 'obj_m1', kind: 'object', place: 'arrival', x: 67.5, z: 2.5, hidden: false }, { id: 'obj_m2', kind: 'object', place: 'arrival', x: 77.5, z: 2.5, hidden: true }, { id: 'obj_m3', kind: 'object', place: 'arrival', x: 87.5, z: 2.5, hidden: false }) };
  const F = entranceFixes(st(marks)), after = applyArea({ id: 'area_m', entities: marks }, F[0].type, F[0].args).entities;
  ok(F.length === 1 && F[0].extras === 2 && TR.entranceOf(after).id === 'obj_m1' && after.obj_m1.x === 67.5 && after.obj_m1.hidden && after.obj_m2.place === 'floor' && after.obj_m3.place === 'floor' && after.obj_m3.hidden, 'several marks: the first is the entrance (where it was, now hidden), the others ordinary hidden things', JSON.stringify(F));
}

// ---------------- 2. the relay ----------------
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-entrance-'));
process.on('exit', () => fs.rmSync(dataDir, { recursive: true, force: true }));
const relay = await startRelay({ port: 0, dataDir, log: () => {} });
const base = `http://127.0.0.1:${relay.port}`;
const post = (p, b) => fetch(base + p, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json());
const get = (p) => fetch(base + p).then(async r => { const t = await r.text(); try { return JSON.parse(t); } catch { return t; } });
const TRAFFIC = [];
function client(token, keep = false) {
  const ev = { nacks: [], acks: [], msgs: [] };
  const c = new ClientSync({ token, transport: wsTransport(`ws://127.0.0.1:${relay.port}/ws`, WebSocket), onNack: (m) => ev.nacks.push(m), onAck: (m) => ev.acks.push(m) });
  const raw = c.onMessage.bind(c);
  c.onMessage = (m) => { ev.msgs.push(m); if (keep) TRAFFIC.push(JSON.stringify(m)); raw(m); };
  c.ev = ev; c.connect();
  return c;
}
const acked = async (c, cid) => { await waitFor(() => c.ev.acks.some(a => a.cid === cid) || c.ev.nacks.some(n => n.cid === cid), 4000, 'ack'); return c.ev.acks.find(a => a.cid === cid) || { nack: c.ev.nacks.find(n => n.cid === cid) }; };
const doCmd = (c, type, args, area = null) => acked(c, c.submit(type, args, area));
const raw = (c, type, args, area) => acked(c, c.submitRaw({ type, area, args }));

const C = await post('/campaigns', { name: 'TEST entrance (throwaway)', gm: 'GM' });
const INN = C.area, cp = `/c/${C.campaign}`;
const gm = client(C.token);
await waitFor(() => gm.status === 'live'); gm.subscribe(INN); await waitFor(() => gm.view(INN));
const entIn = (c, a) => Object.values(c.view(a)?.entities || {}).find(e => e.place === 'arrival');
ok(!!entIn(gm, INN) && entIn(gm, INN).auto, "a new campaign's first area has its entrance");
const pTok = (await doCmd(gm, 'seat.create', { id: 'seat_mira0001', kind: 'human', role: 'player', name: 'Mira', color: '#6fc36f' })).token;
const mira = client(pTok, true);
await waitFor(() => mira.status === 'live');
const ai = await doCmd(mira, 'seat.create', { id: 'seat_miraai01', kind: 'llm', name: 'Advisor', scope: { areas: '*', classes: ['token.move', 'travel'] } });
const keepGet = async (p) => { const r = await get(p); TRAFFIC.push(JSON.stringify(r)); return r; };

const KEEP = 'area_keep0001';
await doCmd(gm, 'area.create', { id: KEEP, name: 'The Keep' });
await doCmd(gm, 'area.visibility', { area: KEEP, visibility: 'open' });
gm.subscribe(KEEP); mira.subscribe(KEEP); mira.subscribe(INN);
await waitFor(() => gm.view(KEEP) && mira.view(KEEP) && mira.view(INN));
const K = entIn(gm, KEEP);
ok(K && K.id === 'obj_keep0001en' && K.x === 2.5 && K.z === 2.5, 'a new area: its entrance in the middle while nothing is built', JSON.stringify(K));
// A NEW AREA'S ENTRANCE FOLLOWS ITS DEFAULT SPOT while the GM has not put it anywhere
await doCmd(gm, 'room.spawn', { id: 'room_keep0001', type: 'common', x: -4, z: -4, w: 8, d: 6, seed: 3 }, KEEP);
await waitFor(() => entIn(gm, KEEP).z > 10, 3000, 'follow');
{ const d = TR.defaultEntrance(gm.view(KEEP).entities); ok(d.z === 22.5 && Math.abs(d.x) <= 2.5, 'the default spot: two squares south of the room, level with its middle', JSON.stringify(d)); eq([entIn(gm, KEEP).x, entIn(gm, KEEP).z], [d.x, d.z], 'a room built over it: the entrance moves out to the south side of what is built (it follows the default spot)'); }
await raw(gm, 'undo', {}, KEEP);
await waitFor(() => entIn(gm, KEEP).z < 10, 3000, 'follow back');
eq([entIn(gm, KEEP).x, entIn(gm, KEEP).z], [2.5, 2.5], '... the room undone: back to the middle');
await raw(gm, 'redo', {}, KEEP);
await waitFor(() => entIn(gm, KEEP).z > 10, 3000, 'redo');
// the GM puts it somewhere: it stays there
await doCmd(gm, 'object.move', { id: K.id, x: 47.5, z: 7.5, y: 0, rot: 1.57 }, KEEP);
await doCmd(gm, 'room.spawn', { id: 'room_keep0002', type: 'common', x: 12, z: -4, w: 4, d: 4, seed: 4 }, KEEP);
await sleep(150);
eq([entIn(gm, KEEP).x, entIn(gm, KEEP).z, entIn(gm, KEEP).rot, !!entIn(gm, KEEP).auto], [47.5, 7.5, 1.57, false], 'moved and turned by the GM: it stays put when more is built');
ok(!!(await doCmd(gm, 'object.delete', { id: K.id }, KEEP)).nack && !!entIn(gm, KEEP), 'the relay refuses to delete it');

// TRAVEL lands at the entrance, facing its way, without stacking
for (const [i, x] of [[1, 2.5], [2, 7.5], [3, 12.5]]) await doCmd(gm, 'token.create', { id: `tok_trav000${i}`, name: `Trav ${i}`, x, z: 40, owner: i === 1 ? 'seat_mira0001' : null }, INN);
const land = [];
for (const i of [1, 2, 3]) { const r = await doCmd(gm, 'travel', { id: `tok_trav000${i}`, from: INN, to: KEEP }); land.push(r.result); }
ok(land.every(r => r && Math.hypot(r.x - 47.5, r.z - 7.5) <= 7.1) && new Set(land.map(r => `${r.x},${r.z}`)).size === 3 && land[0].x === 47.5 && land[0].z === 7.5, 'three pawns sent to the area: the first on the entrance, the others on the free squares beside it (no stacking)', JSON.stringify(land));
await waitFor(() => gm.view(KEEP).entities.tok_trav0003);
ok(['tok_trav0001', 'tok_trav0002', 'tok_trav0003'].every(id => gm.view(KEEP).entities[id].rot === 1.57), 'arriving pawns face the entrance\'s way');
// an AI seat's travel (GET): the entrance too
const back = await keepGet(`${cp}/do?cmd=travel&id=tok_trav0001&from=${KEEP}&to=${INN}&seat=${ai.token}`);
ok(back.ok, 'the AI seat sends its player\'s pawn back to the inn', JSON.stringify(back));
const innEnt = entIn(gm, INN);
ok(back.result && Math.hypot(back.result.x - innEnt.x, back.result.z - innEnt.z) <= 7.1, "an AI seat's travel lands at the inn's entrance", JSON.stringify([back.result, innEnt]));

// A ONE-WAY EXIT: at the entrance; with its own landing, there; the landing deleted, the entrance again
await doCmd(gm, 'object.place', { id: 'obj_oneway01', name: 'Exit', place: 'exit', layer: 'floor', flat: true, pinned: true, x: 60, z: 60, rot: 0, dims: [10, 0.1, 10], exit: { to: { area: KEEP } } }, INN);
await doCmd(gm, 'token.create', { id: 'tok_ow000001', name: 'Walker', x: 60, z: 60 }, INN);
let r = await doCmd(gm, 'travel', { id: 'tok_ow000001', from: INN, to: KEEP, via: 'obj_oneway01' });
ok(r.result && Math.hypot(r.result.x - 47.5, r.result.z - 7.5) <= 10.7 && r.result.via === 'obj_oneway01', 'a one-way exit with no landing of its own: the entrance (beside the pawns already there)', JSON.stringify(r.result));
await doCmd(gm, 'object.place', { id: 'obj_owland01', name: 'Arrival', place: 'landing', layer: 'floor', flat: true, x: -27.5, z: 2.5, rot: -1.57, dims: [10, 0.1, 10], landing: { area: INN, exit: 'obj_oneway01' } }, KEEP);
await doCmd(gm, 'object.set', { id: 'obj_oneway01', exit: { to: { area: KEEP, landing: 'obj_owland01' } } }, INN);
await doCmd(gm, 'token.create', { id: 'tok_ow000002', name: 'Walker 2', x: 60, z: 60 }, INN);
r = await doCmd(gm, 'travel', { id: 'tok_ow000002', from: INN, to: KEEP, via: 'obj_oneway01' });
eq([r.result?.x, r.result?.z], [-27.5, 2.5], 'with its own landing: the pawn lands there');
await waitFor(() => gm.view(KEEP).entities.tok_ow000002);
eq(gm.view(KEEP).entities.tok_ow000002.rot, -1.57, '... facing the landing\'s way');
await doCmd(gm, 'object.delete', { id: 'obj_owland01' }, KEEP);
await doCmd(gm, 'token.create', { id: 'tok_ow000003', name: 'Walker 3', x: 60, z: 60 }, INN);
r = await doCmd(gm, 'travel', { id: 'tok_ow000003', from: INN, to: KEEP, via: 'obj_oneway01' });
ok(r.result && Math.hypot(r.result.x - 47.5, r.result.z - 7.5) <= 10.7, 'the landing deleted: the exit\'s pawns use the entrance again', JSON.stringify(r.result));
await doCmd(gm, 'object.place', { id: 'obj_owland02', name: 'Arrival', place: 'landing', layer: 'floor', flat: true, x: -27.5, z: 12.5, rot: 0, dims: [10, 0.1, 10], landing: { area: INN, exit: 'obj_oneway01' } }, KEEP);
await doCmd(gm, 'object.set', { id: 'obj_oneway01', exit: { to: { area: KEEP, landing: 'obj_owland02' } } }, INN);

// THE AI GM reads the entrance and the landings; a player-side seat never does
const gs = await get(`${cp}/a/${KEEP}/state?seat=${C.token}`), sc = await get(`${cp}/a/${KEEP}/scene?seat=${C.token}`);
ok(gs.entrance?.id === K.id && gs.entrance.x === 47.5 && /cannot be deleted/.test(gs.entrance.says) && gs.landings?.[0]?.id === 'obj_owland02' && gs.landings[0].used && !gs.objects.some(o => o.id === K.id), "the AI GM's state: the entrance (where, which way, what it is) and the landing (for which exit, in use), not among the things", JSON.stringify([gs.entrance, gs.landings]));
ok(sc.entrance?.id === K.id && sc.landings?.length === 1, "the AI GM's scene: the same");
const ix = await get(`${cp}/a/${INN}/state?seat=${C.token}`);
eq(ix.exits?.find(x => x.id === 'obj_oneway01')?.leadsTo?.landing, 'obj_owland02', "the AI GM's exits: a one-way exit names its landing");
for (const p of [`${cp}/a/${KEEP}/state?seat=${ai.token}`, `${cp}/a/${KEEP}/scene?seat=${ai.token}`, `${cp}/a/${INN}/state?seat=${ai.token}`, `${cp}/card?seat=${ai.token}`]) await keepGet(p);
const aiState = JSON.parse(TRAFFIC.find(l => l.includes('"tokens"')) || '{}');
ok(!('entrance' in aiState) && !('landings' in aiState), "a player's AI seat is given no entrance and no landing");

// NOTHING a player-side seat received names the entrance or a landing (sockets and GET answers, kept since it joined)
await sleep(200);
const all = TRAFFIC.join('\n');
ok(TRAFFIC.length > 20, `the player's traffic was kept (${TRAFFIC.length} messages and answers)`);
for (const needle of [K.id, entIn(gm, INN).id, 'obj_owland01', 'obj_owland02', '"place":"arrival"', '"place":"landing"', '"landing"']) ok(!all.includes(needle), `nothing a player or her AI seat received contains ${needle}`, all.split('\n').find(l => l.includes(needle))?.slice(0, 200));
ok(!mira.view(KEEP).entities[K.id] && mira.view(KEEP).entities.tok_trav0002, 'the player sees the pawns that arrived, never the entrance they stand round');

// A RELAY THAT LOADS AN OLD CAMPAIGN gives it its entrance once (journaled), where pawns arrived
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-entmig-'));
  const tokens = makeTokens('test-secret');
  const { rt } = CampaignRuntime.create({ id: 'cmp_entmig001', dir, name: 'TEST old (throwaway)', gmName: 'GM', tokens, log: () => {} });
  const A0 = rt.state.areaOrder[0], T0 = rt.state.areas[A0];
  // make it look like a campaign from before: no entrance, two rooms, a party pawn
  rt.commit({ by: null, fx: [{ area: A0, seq: T0.seq + 1, type: 'entities.set', args: { set: { ...E(room('room_old00001', 0, 0, 4, 4), tok('tok_old00001', 7.5, 7.5, null)) } }, inv: null }] });
  const { [TR.entranceIdFor(A0)]: _gone, ...noEnt } = rt.state.areas[A0].entities;
  rt.state = { ...rt.state, areas: { ...rt.state.areas, [A0]: { ...rt.state.areas[A0], entities: noEnt } } };
  rt.snapshot(); const was = TR.legacyArrivalPoint(rt.state.areas[A0].entities, rt.state.seats); rt.close();
  const B = new CampaignRuntime({ id: 'cmp_entmig001', dir, tokens, log: () => {} }); const L = B.load();
  const en = TR.entranceOf(B.state.areas[A0].entities);
  ok(L.entrances.placed === 1 && en && en.x === was.x && en.z === was.z && !en.auto, 'an old campaign loads with its entrance placed where a pawn would have arrived (and it stays there)', JSON.stringify([L.entrances, en, was]));
  B.close();
  const B2 = new CampaignRuntime({ id: 'cmp_entmig001', dir, tokens, log: () => {} }); const L2 = B2.load();
  ok(L2.entrances.placed === 0 && TR.arrivalMarks(B2.state.areas[A0].entities).length === 1, '... loaded again: nothing more (it was journaled once)');
  B2.close(); fs.rmSync(dir, { recursive: true, force: true });
}

await relay.close?.();
console.log(`entrance: ${checks - fails}/${checks} passed`);
process.exit(fails ? 1 : 0);
