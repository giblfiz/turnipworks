// AREA EXITS (2026-11-27; core/exits.js; docs/UI.md "Area exits"): a marker of the table, a big arrow on the floor, linked
// to the exit that is the way back in another area (a pair), a bare spot, or an area's arrival point. A pawn dropped on
// one goes: one `travel` with `via`.
//   node engine/test/exits.test.mjs        (V=1 prints every check)
// The pure rules, then the relay over real sockets and the GET API: a pair there and back, one undo; to a spot and to an
// arrival point; a player's pawn must stand on it; GM only and locked refuse; a hidden exit does not exist for a player;
// an exit into a hidden area tells a player nothing (not its id, not its name) until it opens, and the GM's send opens
// it; the same area (one token.move, one undo); floors at other heights (upstairs, a cellar); every other seat sees the
// pawn arrive; an undone far end leaves the near one leading to its area; the AI seat reads "exits" and goes over GET; a
// shared build keeps a link only inside the file. The browser side is engine/test/browser_exits.py.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { startRelay } from '../relay/server.js';
import { ClientSync } from '../core/client-sync.js';
import { wsTransport } from '../core/transport.js';
import * as EX from '../core/exits.js';
import { exportShare, planImport } from '../core/share.js';
// a shared build of some things, and the commands its import would send into an area
const exitShare = (E, ids) => { const o = exportShare(E, { kind: 'group', ids, name: 'exits' }); return o.doc || o; };
exitShare.import = (doc, area) => planImport(doc, { area: { id: area, entities: {}, order: 0, settings: {} }, at: [100, 100] });

let checks = 0, fails = 0;
const ok = (c, m, extra) => { checks++; if (!c) { fails++; console.log('FAIL', m, extra ?? ''); } else if (process.env.V) console.log('ok', m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, ms = 4000, what = 'condition') { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { } await sleep(20); } console.log(`  (timed out waiting for ${what})`); return false; }
// the arrival is beside the far exit's tail: not on it, behind it, within a square and a half of the square behind its tail
const behind = (X, p) => { const [fx, fz] = EX.exitFront(X); return !!p && !EX.onExit(X, p.x, p.z, p.y || 0) && ((p.x - X.x) * fx + (p.z - X.z) * fz) < 0 && Math.hypot(p.x - (X.x - fx * 7.5), p.z - (X.z - fz * 7.5)) <= 7.6 && Math.abs((p.y || 0) - (X.y || 0)) < 0.01; };

// ---------------- 1. the pure rules ----------------
{
  ok(EX.exitProblem({}) === null && EX.exitProblem({ to: { area: 'area_abcd1234', id: 'obj_abcd1234' }, ask: true, use: 'gm', color: '#ff0000' }) === null, 'an exit field: to (an exit), ask, use, tint');
  ok(EX.exitProblem({ to: { area: 'area_abcd1234', x: 10, z: 5, y: -10 } }) === null && EX.exitProblem({ to: { area: 'area_abcd1234' } }) === null, '... or to a bare spot, or an area (its arrival point)');
  ok(!!EX.exitProblem({ to: { area: 'nope' } }) && !!EX.exitProblem({ use: 'maybe' }) && !!EX.exitProblem({ evil: 1 }) && !!EX.exitProblem({ to: { area: 'area_abcd1234', x: 3 } }) && !!EX.exitProblem({ color: 'red' }), 'junk is refused (a bad area, use, unknown field, half a spot, a colour)');
  eq(EX.cleanExit({ ask: false, use: 'all', color: EX.EXIT_COLOR, to: { area: 'area_abcd1234', id: 'obj_abcd1234', x: 3 } }), { to: { area: 'area_abcd1234', id: 'obj_abcd1234' } }, 'stored: only what differs from the defaults');
  const X = { id: 'obj_exit0001', kind: 'object', place: 'exit', x: 15, z: 15, y: 0, rot: 0, dims: [10, 0.1, 10], exit: {} };
  ok(EX.onExit(X, 12.5, 12.5, 0) && EX.onExit(X, 17.5, 17.5, 0) && !EX.onExit(X, 22.5, 12.5, 0) && !EX.onExit(X, 12.5, 12.5, 10), 'a pawn is on the arrow on any of its four squares, not the next square, not on another floor');
  ok(behind(X, EX.exitArrival({ [X.id]: X }, X)), 'a pawn arrives on the square behind its tail (the arrow points out of the map; the way back is at its back)', JSON.stringify(EX.exitArrival({ [X.id]: X }, X)));
  const Xe = { ...X, rot: Math.PI / 2 };
  const ae = EX.exitArrival({ [X.id]: Xe }, Xe);
  ok(behind(Xe, ae) && ae.x < 15, '... turned to point east, the pawn arrives on its west side', JSON.stringify(ae));
  const P = { id: 'tok_inway001', kind: 'token', x: 17.5, z: 7.5 };
  ok(behind(X, EX.exitArrival({ [X.id]: X, [P.id]: P }, X)) && JSON.stringify(EX.exitArrival({ [X.id]: X, [P.id]: P }, X)) !== JSON.stringify({ x: 17.5, z: 7.5, y: 0 }), 'a pawn already there: the next free square beside it, still never on the arrow');
  const st = { seats: {}, areas: { area_a0000001: { id: 'area_a0000001', entities: { [X.id]: { ...X, exit: { to: { area: 'area_b0000001', id: 'obj_far00001' } } } } }, area_b0000001: { id: 'area_b0000001', entities: { obj_far00001: { ...X, id: 'obj_far00001', exit: { to: { area: 'area_a0000001', id: X.id } } } } } } };
  const D = EX.destOf(st, 'area_a0000001', X.id);
  ok(D && D.area === 'area_b0000001' && D.twoWay && D.exit.id === 'obj_far00001' && D.by === 'exit', 'destOf: the far exit, two-way when it leads back');
  delete st.areas.area_b0000001.entities.obj_far00001;
  const D2 = EX.destOf(st, 'area_a0000001', X.id);
  ok(D2 && D2.area === 'area_b0000001' && D2.by === 'arrival', 'a far exit that is gone (undone): it still leads to that area, its arrival point');
  delete st.areas.area_b0000001;
  ok(EX.destOf(st, 'area_a0000001', X.id) === null, '... an area that is gone: it leads nowhere');
  eq(EX.seenExit({ ...X, exit: { to: { area: 'area_b0000001', id: 'obj_far00001' }, ask: true } }, (a) => a === 'area_b0000001').exit, { to: { area: 'area_b0000001' }, ask: true }, 'a player is sent where it leads only as far as the area');
  eq(EX.seenExit({ ...X, exit: { to: { area: 'area_b0000001', id: 'obj_far00001' } } }, () => false).exit, {}, '... and not even that when she cannot see the area');
  // raise / lower: the floors at (x, z), and the next one up or down (2026-11-29)
  const R3 = { r1: { id: 'r1', kind: 'room', recipe: { type: 'common', x: 0, z: 0, w: 4, d: 4 } }, r2: { id: 'r2', kind: 'room', recipe: { type: 'common', x: 0, z: 0, w: 4, d: 4, y: 10 } }, c: { id: 'c', kind: 'room', recipe: { type: 'cave', x: 0, z: 0, w: 4, d: 4, y: -10 } } };
  eq(EX.exitFloors(R3, 7.5, 7.5), [-10, 0, 10, 20], 'the floors an exit can lie on: the cave, the ground floor, the upper storey, its roof');
  eq(EX.exitFloors(R3, 40, 40), [0], '... out on open ground: the ground only');
  eq([EX.nextExitFloor(R3, 7.5, 7.5, 0, 1), EX.nextExitFloor(R3, 7.5, 7.5, 0, -1), EX.nextExitFloor(R3, 7.5, 7.5, 20, 1), EX.nextExitFloor(R3, 7.5, 7.5, -10, -1)], [10, -10, null, null], 'one floor up, one down; none past the roof or under the cave');
  // A PAWN ARRIVES ON THE FLOOR ITS EXIT LIES ON, never one above or below it (2026-11-29, Harry: "if you exit from a
  // different level than you should arrive on we get some issues"). A building: a ground storey 0..40 x 0..20, an upper
  // storey 0..20 x 0..20 at 10 ft (its roof at 20; the ground storey's roof beside it, 20..40, a terrace at 10); a cave at
  // -10 ft, -40..-10 x 0..25, under open ground.
  {
    const B = { g: { id: 'g', kind: 'room', recipe: { type: 'common', x: 0, z: 0, w: 8, d: 4 } }, u: { id: 'u', kind: 'room', recipe: { type: 'common', x: 0, z: 0, w: 4, d: 4, y: 10 } }, cv: { id: 'cv', kind: 'room', recipe: { type: 'cave', x: -8, z: 0, w: 6, d: 5, y: -10 } } };
    const at = (x, z, y, rot = 0) => { const e = { ...X, id: 'obj_lvx00001', x, z, y, rot }; return EX.exitArrival({ ...B, [e.id]: e }, e); };
    const r1 = at(10, 10, 20), r2 = at(30, 10, 10), r3 = at(-25, 12.5, 0), r4 = at(15, 5, 10), r5 = at(-25, 12.5, -10);
    ok(r1.y === 20 && r1.x < 20 && r1.z < 20, 'an exit on the upper storey\'s ROOF (20 ft): the pawn arrives on that roof, not on the storey under it (10)', JSON.stringify(r1));
    ok(r2.y === 10 && r2.x >= 20 && r2.x <= 40 && r2.z <= 20, 'an exit on the TERRACE (the ground storey\'s roof beside the upper one, 10 ft): it arrives on the terrace, not in the room under it', JSON.stringify(r2));
    ok(r3.y === 0, 'an exit on the GROUND over a cave: it arrives on the ground, not down in the cave (-10)', JSON.stringify(r3));
    ok(r5.y === -10, '... and the cave\'s own exit: in the cave (-10)', JSON.stringify(r5));
    ok(r4.y === 10 && r4.x < 20 && r4.z > 0 && r4.z < 20, 'an upper-storey exit whose tail hangs over the edge (outside, in the air): the nearest free square ON the upper storey, never in the air at 10 ft', JSON.stringify(r4));
    const sp = EX.destOf({ seats: {}, areas: { a: { id: 'a', entities: { x1: { ...X, id: 'x1', exit: { to: { area: 'b', x: 7.5, z: 7.5, y: 20 } } } } }, b: { id: 'b', entities: B } } }, 'a', 'x1');
    ok(sp && sp.y === 20 && sp.by === 'spot', 'an exit to a bare spot on a roof (20 ft): it arrives there, on the roof', JSON.stringify(sp));
    const air = EX.exitArrival({ ...B, q: { ...X, id: 'q', x: 70, z: 70, y: 10 } }, { ...X, id: 'q', x: 70, z: 70, y: 10 });
    ok(air.y === 10, 'an exit with no floor at its height (out in the air): it answers as before (its own height)', JSON.stringify(air));
  }
  eq([EX.nearestExitFloor(R3, 7.5, 7.5, 13.9), EX.nearestExitFloor(R3, 7.5, 7.5, -6)], [10, -10], 'a drag snaps to the nearest floor');
  const m = new Map([['obj_far00001', 'obj_new00001']]);
  eq(EX.copiedExit({ to: { area: 'area_b0000001', id: 'obj_far00001' }, color: '#ff0000' }, m, 'area_c0000001'), { color: '#ff0000', to: { area: 'area_c0000001', id: 'obj_new00001' } }, 'a copy keeps its link when the far end is copied with it (to the copy)');
  eq(EX.copiedExit({ to: { area: 'area_b0000001', id: 'obj_zzz00001' }, use: 'gm' }, m, 'area_c0000001'), { use: 'gm' }, '... else it comes unlinked, settings kept');
}

// ---------------- 2. the relay ----------------
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-exits-'));
process.on('exit', () => fs.rmSync(dataDir, { recursive: true, force: true }));
const relay = await startRelay({ port: 0, dataDir, log: () => {} });
const base = `http://127.0.0.1:${relay.port}`;
const post = (p, b) => fetch(base + p, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json());
const get = (p) => fetch(base + p).then(async r => { const t = await r.text(); try { return JSON.parse(t); } catch { return t; } });
const TRAFFIC = { mira: [], tod: [] };
function client(token, who = null) {
  const ev = { nacks: [], acks: [], msgs: [] };
  const c = new ClientSync({ token, transport: wsTransport(`ws://127.0.0.1:${relay.port}/ws`, WebSocket), onNack: (m) => ev.nacks.push(m), onAck: (m) => ev.acks.push(m) });
  const raw = c.onMessage.bind(c);
  c.onMessage = (m) => { ev.msgs.push(m); if (who) TRAFFIC[who].push(JSON.stringify(m)); raw(m); };
  c.ev = ev; c.connect();
  return c;
}
const acked = async (c, cid) => { await waitFor(() => c.ev.acks.some(a => a.cid === cid) || c.ev.nacks.some(n => n.cid === cid), 4000, 'ack'); return c.ev.acks.find(a => a.cid === cid) || { nack: c.ev.nacks.find(n => n.cid === cid) }; };
const doCmd = (c, type, args, area = null) => acked(c, c.submit(type, args, area));
const raw = (c, type, args, area) => acked(c, c.submitRaw({ type, area, args }));
const undo = (c, area) => raw(c, 'undo', {}, area);

const C = await post('/campaigns', { name: 'TEST area exits (throwaway)', gm: 'GM' });
const INN = C.area, cp = `/c/${C.campaign}`;
const gm = client(C.token);
await waitFor(() => gm.status === 'live'); gm.subscribe(INN); await waitFor(() => gm.view(INN));
const seat = async (name, id) => (await doCmd(gm, 'seat.create', { id, kind: 'human', role: 'player', name, color: '#6fc36f' })).token;
const mira = client(await seat('Mira', 'seat_mira0001'), 'mira'), tod = client(await seat('Tod', 'seat_tod00001'), 'tod');
await waitFor(() => mira.status === 'live' && tod.status === 'live');
const ai = await doCmd(mira, 'seat.create', { id: 'seat_miraai01', kind: 'llm', name: 'Advisor', scope: { areas: '*', classes: ['token.move', 'travel'] } });

const TOWER = 'area_tower001', CRYPT = 'area_qcrypt01', CRYPT_NAME = 'Zxqcrypt';
await doCmd(gm, 'area.create', { id: TOWER, name: 'Wizard Tower' });
await doCmd(gm, 'area.visibility', { area: TOWER, visibility: 'open' });
await doCmd(gm, 'area.create', { id: CRYPT, name: CRYPT_NAME }); // stays hidden
for (const a of [TOWER, CRYPT]) gm.subscribe(a);
await waitFor(() => gm.view(TOWER) && gm.view(CRYPT));
for (const c of [mira, tod]) { c.subscribe(INN); c.subscribe(TOWER); }
await waitFor(() => mira.view(INN) && mira.view(TOWER) && tod.view(INN) && tod.view(TOWER));
// the tower: a ground room and an upper room (10 ft); a cellar under the inn (-10 ft)
await doCmd(gm, 'room.spawn', { id: 'room_twr00001', type: 'common', x: 0, z: 0, w: 6, d: 6, seed: 3 }, TOWER);
await doCmd(gm, 'room.spawn', { id: 'room_twrup001', type: 'common', x: 0, z: 0, w: 6, d: 6, seed: 4, y: 10 }, TOWER);
await doCmd(gm, 'room.spawn', { id: 'room_cellar01', type: 'cellar', x: 10, z: 10, w: 4, d: 4, seed: 5, y: -10 }, INN);
for (const [rid, area] of [['room_twrup001', TOWER], ['room_cellar01', INN]]) for (const o of Object.values(gm.view(area).entities).filter(o => o.kind === 'object' && o.room === rid && o.rule)) await doCmd(gm, 'object.delete', { id: o.id }, area); // (furniture out: a clear floor to arrive on)
const EXIT = { name: 'Exit', place: 'exit', layer: 'floor', flat: true, pinned: true, rot: 0, dims: [10, 0.1, 10] };
const place = (area, id, x, z, extra = {}) => doCmd(gm, 'object.place', { id, ...EXIT, x, z, ...extra }, area);
await place(INN, 'obj_innexit1', 15, 15, { exit: { to: { area: TOWER } } });
await place(TOWER, 'obj_twrexit1', 40, 15, { rot: Math.PI / 2, exit: { to: { area: INN, id: 'obj_innexit1' } } });
await doCmd(gm, 'object.set', { id: 'obj_innexit1', exit: { to: { area: TOWER, id: 'obj_twrexit1' } } }, INN);
await doCmd(gm, 'token.create', { id: 'tok_foggy001', name: 'Foggybottom', x: 32.5, z: 12.5, owner: 'seat_mira0001' }, INN);
await doCmd(gm, 'token.create', { id: 'tok_pip00001', name: 'Pip', x: 37.5, z: 12.5, owner: 'seat_tod00001' }, INN);
await sleep(150);
const ent = (c, area, id) => c.view(area)?.entities[id];
ok(EX.isExit(ent(gm, INN, 'obj_innexit1')) && ent(gm, INN, 'obj_innexit1').exit.to?.id === 'obj_twrexit1', 'the GM puts down an exit to the tower, then the way back there, and pairs them (one placement, one object.set each area)');
eq(ent(mira, INN, 'obj_innexit1')?.exit, { to: { area: TOWER } }, "a player's copy of the inn exit says only that it leads to the tower (the area, not the far exit)");

// ---- A. a pair: Mira drops Foggybottom on it, and comes back ----
{
  const far = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: INN, to: TOWER, via: 'obj_innexit1' });
  ok(/not standing on/.test(far.nack?.why || ''), 'a pawn across the room cannot use the exit', JSON.stringify(far));
  await doCmd(mira, 'token.move', { id: 'tok_foggy001', x: 12.5, z: 12.5 }, INN);
  const r = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: INN, to: TOWER, via: 'obj_innexit1', x: 99, z: 99 });
  await waitFor(() => ent(gm, TOWER, 'tok_foggy001') && ent(tod, TOWER, 'tok_foggy001'));
  const e = ent(gm, TOWER, 'tok_foggy001');
  ok(!r.nack && r.result?.via === 'obj_innexit1' && behind(ent(gm, TOWER, 'obj_twrexit1'), e), 'dropped on it, he goes, and arrives beside the tail of the way back in the tower (the x, z sent are ignored)', JSON.stringify([r.nack, e]));
  ok(!ent(gm, INN, 'tok_foggy001') && ent(tod, TOWER, 'tok_foggy001')?.x === e.x, 'gone from the inn; another player watching the tower sees him arrive');
  const back = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: TOWER, to: INN, via: 'obj_twrexit1' });
  ok(/not standing on/.test(back.nack?.why || ''), 'where he arrived he is not on the way back (arriving never sends him straight back)');
  await doCmd(mira, 'token.move', { id: 'tok_foggy001', x: 42.5, z: 17.5 }, TOWER);
  const r2 = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: TOWER, to: INN, via: 'obj_twrexit1' });
  await waitFor(() => ent(gm, INN, 'tok_foggy001'));
  ok(!r2.nack && behind(ent(gm, INN, 'obj_innexit1'), ent(gm, INN, 'tok_foggy001')), 'and back by the way back: beside the inn exit', JSON.stringify(ent(gm, INN, 'tok_foggy001')));
  const u = await undo(mira, INN);
  await waitFor(() => ent(gm, TOWER, 'tok_foggy001'));
  eq([!u.nack, ent(gm, TOWER, 'tok_foggy001')?.x, ent(gm, TOWER, 'tok_foggy001')?.z], [true, 42.5, 17.5], 'one undo: back on the tower exit where he stood');
}
// ---- B. who may use it ----
{
  await doCmd(gm, 'object.set', { id: 'obj_twrexit1', exit: { use: 'gm' } }, TOWER);
  ok(ent(gm, TOWER, 'obj_twrexit1').exit.to?.id === 'obj_innexit1' && ent(gm, TOWER, 'obj_twrexit1').exit.use === 'gm', 'object.set exit is a patch: the link stays when a setting changes');
  const n = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: TOWER, to: INN, via: 'obj_twrexit1' });
  ok(n.nack?.code === 'forbidden' && /only the GM/.test(n.nack.why), 'GM only: a player is refused', JSON.stringify(n.nack));
  await doCmd(gm, 'object.set', { id: 'obj_twrexit1', exit: { use: 'locked' } }, TOWER);
  const l1 = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: TOWER, to: INN, via: 'obj_twrexit1' }), l2 = await doCmd(gm, 'travel', { id: 'tok_foggy001', from: TOWER, to: INN, via: 'obj_twrexit1' });
  ok(/locked/.test(l1.nack?.why || '') && /locked/.test(l2.nack?.why || ''), 'locked: nobody goes, not even the GM', JSON.stringify([l1.nack, l2.nack]));
  await doCmd(gm, 'object.set', { id: 'obj_twrexit1', exit: { use: 'all' } }, TOWER);
  ok(!('use' in ent(gm, TOWER, 'obj_twrexit1').exit), 'use: all is the default (stored as nothing)');
  const g = await doCmd(gm, 'travel', { id: 'tok_pip00001', from: INN, to: TOWER, via: 'obj_innexit1' });
  await waitFor(() => ent(gm, TOWER, 'tok_pip00001'));
  ok(!g.nack && ent(gm, TOWER, 'tok_pip00001'), "the GM sends Pip by it from across the room (the GM's explicit move: no need to stand on it)", JSON.stringify(g));
  const f = await doCmd(mira, 'travel', { id: 'tok_pip00001', from: TOWER, to: INN, via: 'obj_twrexit1' });
  ok(/belongs to someone else|not standing/.test(f.nack?.why || ''), "Mira cannot send Tod's pawn", JSON.stringify(f.nack));
  await undo(gm, TOWER); await waitFor(() => ent(gm, INN, 'tok_pip00001'));
}
// ---- C. a hidden exit; an exit into a hidden area ----
{
  await place(INN, 'obj_secret01', 45, 15, { hidden: true, exit: { to: { area: TOWER, id: 'obj_twrexit1' } } });
  await sleep(100);
  ok(!ent(mira, INN, 'obj_secret01'), 'a hidden exit is never sent to a player');
  await doCmd(gm, 'token.move', { id: 'tok_pip00001', x: 42.5, z: 12.5 }, INN);
  const h = await doCmd(tod, 'travel', { id: 'tok_pip00001', from: INN, to: TOWER, via: 'obj_secret01' });
  ok(/no exit/.test(h.nack?.why || ''), 'a player standing on a hidden exit cannot use it (it does not exist for him)', JSON.stringify(h.nack));
  await place(INN, 'obj_tocrypt1', 65, 15, { exit: { to: { area: CRYPT } } });
  await place(CRYPT, 'obj_cryexit1', 10, 10, { exit: { to: { area: INN, id: 'obj_tocrypt1' } } });
  await doCmd(gm, 'object.set', { id: 'obj_tocrypt1', exit: { to: { area: CRYPT, id: 'obj_cryexit1' } } }, INN);
  await sleep(150);
  eq(ent(mira, INN, 'obj_tocrypt1')?.exit, {}, 'an exit into the hidden crypt: a player is told nothing of where it leads');
  await doCmd(gm, 'token.move', { id: 'tok_pip00001', x: 62.5, z: 12.5 }, INN);
  const t = await doCmd(tod, 'travel', { id: 'tok_pip00001', from: INN, to: CRYPT, via: 'obj_tocrypt1' });
  ok(t.nack && !(t.nack.why || '').includes(CRYPT_NAME), 'a player cannot go by it into a hidden area (the answer names nothing)', JSON.stringify(t.nack));
  for (const [who, lines0] of Object.entries(TRAFFIC)) for (const needle of [CRYPT, CRYPT_NAME, 'obj_cryexit1', 'obj_secret01']) { const lines = lines0.filter(l => !l.startsWith('{"t":"nack"')); /* (a refusal repeats only what the seat itself sent) */ ok(!lines.join('\n').includes(needle), `nothing ${who} received names "${needle}"`, lines.find(l => l.includes(needle))?.slice(0, 200)); }
  const o = await doCmd(gm, 'travel', { id: 'tok_pip00001', from: INN, to: CRYPT, via: 'obj_tocrypt1' });
  ok(o.result?.opened === true, "the GM sends Tod's pawn by it into the hidden crypt: it opens for the players, as travel does", JSON.stringify(o));
  await waitFor(() => ent(mira, INN, 'obj_tocrypt1')?.exit?.to?.area === CRYPT, 3000, 'resnap');
  eq(ent(mira, INN, 'obj_tocrypt1')?.exit, { to: { area: CRYPT } }, 'once it is open, the players are told where the exit leads (the area)');
  await undo(gm, CRYPT);
  await waitFor(() => gm.campaign.areas.find(a => a.id === CRYPT)?.visibility === 'hidden' && ent(gm, INN, 'tok_pip00001'));
  await waitFor(() => !ent(mira, INN, 'obj_tocrypt1')?.exit?.to, 3000, 'resnap hidden');
  ok(!ent(mira, INN, 'obj_tocrypt1')?.exit?.to && ent(gm, INN, 'tok_pip00001'), 'undo: Pip is back, the crypt is hidden again, and the players are again told nothing of where it leads');
}
// ---- D. one-way to a spot and to an arrival point; the same area; floors at other heights; an undone far end ----
{
  await place(INN, 'obj_spot0001', 15, 35, { exit: { to: { area: TOWER, x: 2.5, z: 47.5 } } });
  await doCmd(gm, 'travel', { id: 'tok_foggy001', from: TOWER, to: INN, x: 12.5, z: 32.5 });
  await waitFor(() => ent(gm, INN, 'tok_foggy001'));
  const r = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: INN, to: TOWER, via: 'obj_spot0001' });
  await waitFor(() => ent(gm, TOWER, 'tok_foggy001'));
  eq([!r.nack, ent(gm, TOWER, 'tok_foggy001')?.x, ent(gm, TOWER, 'tok_foggy001')?.z], [true, 2.5, 47.5], 'one-way to a bare spot (open ground): he arrives on it');
  await undo(mira, TOWER); await waitFor(() => ent(gm, INN, 'tok_foggy001'));
  await doCmd(gm, 'object.set', { id: 'obj_spot0001', exit: { to: { area: TOWER } } }, INN);
  { const en = Object.values(gm.view(TOWER).entities).find(e => e.place === 'arrival'); ok(!!en, 'the tower has its entrance (every area has one: core/travel.js)'); // (2026-11-29: the old arrival mark, promoted)
    await doCmd(gm, 'object.move', { id: en.id, x: 57.5, z: 7.5, y: 0 }, TOWER); }
  const ra = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: INN, to: TOWER, via: 'obj_spot0001' });
  await waitFor(() => ent(gm, TOWER, 'tok_foggy001'));
  eq([!ra.nack, ent(gm, TOWER, 'tok_foggy001')?.x, ent(gm, TOWER, 'tok_foggy001')?.z], [true, 57.5, 7.5], "an exit to the area (not paired): he arrives at the tower's entrance");
  await undo(mira, TOWER); await waitFor(() => ent(gm, INN, 'tok_foggy001'));
  // the same area: down into the cellar under the inn (-10 ft)
  await place(INN, 'obj_cellar01', 60, 60, { y: -10, room: 'room_cellar01', rot: Math.PI, exit: { to: { area: INN, id: 'obj_spot0001' } } });
  await doCmd(gm, 'object.set', { id: 'obj_spot0001', exit: { to: { area: INN, id: 'obj_cellar01' } } }, INN);
  const s = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: INN, to: INN, via: 'obj_spot0001' });
  await waitFor(() => ent(gm, INN, 'tok_foggy001')?.y === -10);
  const e = ent(gm, INN, 'tok_foggy001');
  ok(!s.nack && s.result?.same && behind(ent(gm, INN, 'obj_cellar01'), e), 'the same area: down into the cellar (-10 ft), beside the cellar exit, as one move', JSON.stringify([s.nack, e]));
  const lg = mira.ev.msgs.filter(m => m.t === 'log').flatMap(m => m.entries).filter(x => x.type === 'token.move' && x.args.id === 'tok_foggy001').at(-1);
  ok(lg && lg.args.y === -10, 'every seat gets it as an ordinary token.move');
  const u = await undo(mira, INN);
  await waitFor(() => (ent(gm, INN, 'tok_foggy001')?.y || 0) === 0);
  eq([!u.nack, ent(gm, INN, 'tok_foggy001')?.x, ent(gm, INN, 'tok_foggy001')?.z], [true, 12.5, 32.5], 'one undo puts him back on the exit upstairs');
  await doCmd(gm, 'campaign.set', { defaults: { travelLocked: true } });
  const lk = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: INN, to: INN, via: 'obj_spot0001' });
  ok(!lk.nack, 'with travel locked, an exit within one area still works (it is a move, not travel)', JSON.stringify(lk.nack));
  await undo(mira, INN);
  await doCmd(mira, 'token.move', { id: 'tok_foggy001', x: 12.5, z: 12.5 }, INN);
  const lk2 = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: INN, to: TOWER, via: 'obj_innexit1' });
  ok(/locked travel/.test(lk2.nack?.why || ''), "... and one to another area follows travel's lock (the GM's call)", JSON.stringify(lk2.nack));
  await doCmd(gm, 'campaign.set', { defaults: { travelLocked: false } });
  // upstairs in the tower: the way back on the upper floor
  await place(TOWER, 'obj_upstair1', 15, 15, { y: 10, room: 'room_twrup001', rot: Math.PI, exit: { to: { area: INN, id: 'obj_innexit1' } } });
  await doCmd(gm, 'object.set', { id: 'obj_innexit1', exit: { to: { area: TOWER, id: 'obj_upstair1' } } }, INN);
  const up = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: INN, to: TOWER, via: 'obj_innexit1' });
  await waitFor(() => ent(gm, TOWER, 'tok_foggy001'));
  ok(!up.nack && behind(ent(gm, TOWER, 'obj_upstair1'), ent(gm, TOWER, 'tok_foggy001')) && ent(gm, TOWER, 'tok_foggy001').y === 10, 'to a way back upstairs: he arrives on the upper floor (10 ft), beside it', JSON.stringify([up.nack, ent(gm, TOWER, 'tok_foggy001')]));
  // an undone far end: the near one still leads to its area
  await place(TOWER, 'obj_undone01', 50, 40, { exit: { to: { area: INN, id: 'obj_innexit1' } } });
  await undo(gm, TOWER);
  await waitFor(() => !ent(gm, TOWER, 'obj_undone01'));
  await doCmd(gm, 'object.set', { id: 'obj_spot0001', exit: { to: { area: TOWER, id: 'obj_undone01' } } }, INN);
  await doCmd(gm, 'token.move', { id: 'tok_pip00001', x: 12.5, z: 32.5 }, INN);
  const ud = await doCmd(tod, 'travel', { id: 'tok_pip00001', from: INN, to: TOWER, via: 'obj_spot0001' });
  await waitFor(() => ent(gm, TOWER, 'tok_pip00001'));
  ok(!ud.nack && ent(gm, TOWER, 'tok_pip00001')?.x === 57.5, "an exit whose way back was undone still leads to the tower (its entrance)", JSON.stringify([ud.nack, ent(gm, TOWER, 'tok_pip00001')]));
}
// ---- E. the AI seat ----
{
  const st = await get(`${cp}/a/${TOWER}/state?seat=${ai.token}`);
  const P = (st.exits || []).find(p => p.id === 'obj_upstair1');
  ok(P && P.leadsTo?.area === INN && P.leadsTo.areaName && /via=obj_upstair1/.test(P.go || ''), 'the AI seat reads the exits: where each leads and the command that takes a pawn there', JSON.stringify(P));
  const scene = await get(`${cp}/a/${INN}/scene?seat=${ai.token}`);
  const toC = (scene.exits || []).find(p => p.id === 'obj_tocrypt1');
  ok(toC && toC.leadsTo === null && !JSON.stringify(scene).includes(CRYPT), "a player's AI seat: an exit into a hidden area leads nowhere it knows of", JSON.stringify(toC));
  ok(!(scene.exits || []).some(p => p.id === 'obj_secret01'), '... and a hidden exit is not listed for it');
  const mv = await get(`${cp}/a/${TOWER}/do?cmd=token.move&id=tok_foggy001&x=12.5&z=12.5&y=10&nonce=aimove1&seat=${ai.token}`);
  ok(mv.ok, 'the AI seat walks him onto the upstairs exit', JSON.stringify(mv));
  const g = await get(`${cp}/do?cmd=travel&id=tok_foggy001&from=${TOWER}&to=${INN}&via=obj_upstair1&nonce=aiexit1&seat=${ai.token}`);
  await waitFor(() => ent(gm, INN, 'tok_foggy001'));
  ok(g.ok && behind(ent(gm, INN, 'obj_innexit1'), ent(gm, INN, 'tok_foggy001')), "Mira's AI seat sends him by it over GET (travel&via=): beside the inn exit", JSON.stringify(g));
  const card = await get(`${cp}/help/areas?seat=${ai.token}`), txt = typeof card === 'string' ? card : JSON.stringify(card);
  ok(/AREA EXITS/.test(txt) && /via=EXIT_ID/.test(txt), 'help ▸ areas explains area exits');
  const gst = await get(`${cp}/a/${INN}/state?seat=${C.token}`);
  const gp = (gst.exits || []).find(p => p.id === 'obj_tocrypt1');
  ok(gp?.leadsTo?.area === CRYPT && gp.leadsTo.exit === 'obj_cryexit1' && gp.leadsTo.twoWay === true, 'the GM side reads the far exit too, and that the pair is two-way', JSON.stringify(gp));
}
// ---- F. a shared build: links inside the file travel, links out of it do not ----
{
  const doc = exitShare(gm.view(INN).entities, ['obj_innexit1', 'obj_spot0001', 'obj_cellar01']);
  await doCmd(gm, 'object.set', { id: 'obj_spot0001', exit: { to: { area: INN, id: 'obj_cellar01' } } }, INN);
  const doc2 = exitShare(gm.view(INN).entities, ['obj_innexit1', 'obj_spot0001', 'obj_cellar01']);
  const objs = doc2.objects, spot = objs.find(o => o.x === 15 && o.z === 35), cel = objs.find(o => o.y === -10), inn = objs.find(o => o.x === 15 && o.z === 15);
  ok(spot?.exit?.to?.ref === cel?.ref && cel?.exit?.to?.ref === spot?.ref, 'exported: the pair inside the file keeps its link (by ref)', JSON.stringify([spot?.exit, cel?.exit]));
  ok(inn && inn.exit && !inn.exit.to, '... the exit that led to the tower is exported unlinked', JSON.stringify(inn?.exit));
  ok(!JSON.stringify(doc2).includes(TOWER) && !JSON.stringify(doc2).includes('obj_cellar01') && !!doc, 'no area or thing id is in the file');
  const imp = exitShare.import(doc2, INN);
  const placed = imp.ops.filter(o => o.type === 'object.place' && o.args.place === 'exit').map(o => o.args.id), sets = imp.ops.filter(o => o.type === 'object.set' && o.args.exit?.to);
  ok(placed.length === 3 && sets.length === 2 && sets.every(o => placed.includes(o.args.exit.to.id) && o.args.exit.to.area === INN), 'imported: three exits, the pair linked to each other\'s NEW ids in the area it lands in', JSON.stringify(sets.map(o => o.args)));
}

await relay.close?.();
console.log(`exits: ${checks - fails}/${checks} passed`);
process.exit(fails ? 1 : 0);
