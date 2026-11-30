// A PAWN DRAGGED OUT OF THE PAWNS MENU INTO ANOTHER AREA (Harry 2026-11-25: "if you're in a different area and you use
// the pawn menu to drag a character out, you should still be able to drag that character out and drop it, and it should
// take it across to the other area ... That should pretty much always work and trump any kind of border or boundary,
// including between areas"). docs/PAWNS.md "Dragged across areas".
//   node engine/test/travel_drop.test.mjs
// The relay side, over real sockets and the GET API: `travel` with a spot (x, z, y, rot) puts the pawn down THERE,
// the same pawn (id, owner, sheet, damage, conditions, its definition), one undo; the GM from any area (hidden ones
// too), a hidden pawn stays hidden; a player only her own, open areas, not while travel is locked; every other seat sees
// it leave and arrive as it may see it. The browser side is engine/test/browser_pawnacross.py.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { startRelay } from '../relay/server.js';
import { ClientSync } from '../core/client-sync.js';
import { wsTransport } from '../core/transport.js';

let checks = 0, fails = 0;
const ok = (c, m, extra) => { checks++; if (!c) { fails++; console.log('FAIL', m, extra ?? ''); } else if (process.env.V) console.log('ok', m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, ms = 4000, what = 'condition') { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { } await sleep(20); } console.log(`  (timed out waiting for ${what})`); return false; }
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-traveldrop-'));
process.on('exit', () => fs.rmSync(dataDir, { recursive: true, force: true })); // (/tmp is RAM-backed)

const relay = await startRelay({ port: 0, dataDir, log: () => {} });
const base = `http://127.0.0.1:${relay.port}`;
const post = (p, b) => fetch(base + p, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json());
const get = (p) => fetch(base + p).then(async r => { const t = await r.text(); try { return JSON.parse(t); } catch { return t; } });
const TRAFFIC = { mira: [], tod: [] }; // every socket message each player seat received, as text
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
const logs = (c) => c.ev.msgs.filter(m => m.t === 'log').flatMap(m => m.entries);

const C = await post('/campaigns', { name: 'TEST travel drop (throwaway)', gm: 'Harry' });
const TEMPLE = C.area, cp = `/c/${C.campaign}`;
const gm = client(C.token);
await waitFor(() => gm.status === 'live'); gm.subscribe(TEMPLE); await waitFor(() => gm.view(TEMPLE));
const seat = async (name, id) => (await doCmd(gm, 'seat.create', { id, kind: 'human', role: 'player', name, color: '#6fc36f' })).token;
const miraTok = await seat('Mira', 'seat_mira0001'), todTok = await seat('Tod', 'seat_tod00001');
const mira = client(miraTok, 'mira'), tod = client(todTok, 'tod');
await waitFor(() => mira.status === 'live' && tod.status === 'live');
const ai = await doCmd(mira, 'seat.create', { id: 'seat_miraai01', kind: 'llm', name: 'Advisor', scope: { areas: '*', classes: ['token.move', 'travel'] } });

const CITY = 'area_city00001', VAULT = 'area_qvault001', VAULT_NAME = 'Qorvex vault';
await doCmd(gm, 'area.create', { id: CITY, name: 'New Jack City' });
await doCmd(gm, 'area.visibility', { area: CITY, visibility: 'open' });
await doCmd(gm, 'area.create', { id: VAULT, name: VAULT_NAME }); // stays hidden
gm.subscribe(CITY); gm.subscribe(VAULT); await waitFor(() => gm.view(CITY) && gm.view(VAULT));
for (const c of [mira, tod]) { c.subscribe(TEMPLE); c.subscribe(CITY); }
await waitFor(() => mira.view(TEMPLE) && mira.view(CITY) && tod.view(TEMPLE) && tod.view(CITY));
// a building in the city with an upper floor (a room at 10 ft), the pawns in the temple
await doCmd(gm, 'room.spawn', { id: 'room_street01', type: 'common', x: 0, z: 0, w: 6, d: 4, seed: 7 }, CITY);
await doCmd(gm, 'room.spawn', { id: 'room_upper001', type: 'common', x: 0, z: 0, w: 6, d: 4, seed: 8, y: 10 }, CITY);
await doCmd(gm, 'token.create', { id: 'tok_foggy001', name: 'Foggybottom', x: 69, z: 129, rot: 0.63, owner: 'seat_mira0001', fig: 'hero-wizard-tiefling-m', sheet: 'https://example.com/foggy', notes: 'tiefling wizard', gmNotes: 'owes the guild', conditions: ['poisoned'] }, TEMPLE);
await doCmd(gm, 'token.damage', { id: 'tok_foggy001', damage: 7 }, TEMPLE);
await doCmd(gm, 'token.create', { id: 'tok_tod00001', name: 'Pip', x: 74, z: 129, owner: 'seat_tod00001' }, TEMPLE);
await doCmd(gm, 'token.create', { id: 'tok_qspy0001', name: 'Qorvex spy', x: 12.5, z: 12.5 }, VAULT);
await doCmd(gm, 'token.create', { id: 'tok_qghost01', name: 'Qorvex shade', x: 17.5, z: 12.5, hidden: true }, VAULT);
await sleep(200);
const was = { ...gm.view(TEMPLE).entities.tok_foggy001 };
ok(was.damage === 7 && was.conditions?.[0] === 'poisoned', 'Foggybottom stands in the temple, hurt and poisoned', JSON.stringify(was));

// ---- A. the GM, looking at the city, drags Foggybottom out of the Pawns menu onto a street ----
{
  const r = await doCmd(gm, 'travel', { id: 'tok_foggy001', from: TEMPLE, to: CITY, x: 41.5, z: 18.25, y: 0 });
  ok(r.result?.placed === true && r.result.to === CITY && r.result.x === 41.5 && r.result.z === 18.25, 'the travel with a spot is accepted; the answer says it was put down there', JSON.stringify(r));
  await waitFor(() => gm.view(CITY).entities.tok_foggy001 && mira.view(CITY).entities.tok_foggy001 && tod.view(CITY).entities.tok_foggy001);
  const e = gm.view(CITY).entities.tok_foggy001;
  eq([e.x, e.z, e.y || 0], [41.5, 18.25, 0], 'he stands in the city exactly where he was let go (not at the arrival point)');
  const keep = ['id', 'name', 'owner', 'fig', 'sheet', 'notes', 'gmNotes', 'conditions', 'damage', 'rot', 'color'];
  eq(keep.map(k => e[k]), keep.map(k => was[k]), 'it is the same pawn: id, name, owner, figure, sheet, notes, GM notes, conditions, damage and facing are as they were');
  ok(!gm.view(TEMPLE).entities.tok_foggy001 && !mira.view(TEMPLE).entities.tok_foggy001, 'and he is gone from the temple: moved, not copied');
  const n = [TEMPLE, CITY, VAULT].filter(a => gm.view(a).entities.tok_foggy001).length;
  eq(n, 1, 'exactly one Foggybottom in the whole campaign');
  ok(tod.view(CITY).entities.tok_foggy001?.x === 41.5, 'a second player watching the city sees him arrive');
  const out = logs(tod).find(x => x.type === 'transfer.out' && x.args.id === 'tok_foggy001'), inn = logs(tod).find(x => x.type === 'transfer.in' && x.args.entity?.id === 'tok_foggy001');
  ok(out && inn && out.args.to === CITY && inn.args.from === TEMPLE, 'the players in the temple saw him leave (transfer.out), those in the city saw him arrive (transfer.in)', JSON.stringify([out?.args, inn?.args?.from]));
  const fo = logs(mira).find(x => x.type === 'transfer.out' && x.args.id === 'tok_foggy001');
  ok(fo && fo.by !== 'seat_mira0001', "his owner is told someone else moved him (her client's \"Follow Foggybottom\" offer: her view never moves by itself)");
  // ONE undo, from the city (where the GM is looking): back where he stood, as he stood
  const u = await acked(gm, gm.submitRaw({ type: 'undo', area: CITY, args: {} }));
  await waitFor(() => gm.view(TEMPLE).entities.tok_foggy001);
  const back = gm.view(TEMPLE).entities.tok_foggy001;
  eq([!u.nack, back?.x, back?.z, back?.y || 0, back?.rot, !!gm.view(CITY).entities.tok_foggy001], [true, was.x, was.z, was.y || 0, was.rot, false], 'one undo in the city sends him back to exactly where he stood in the temple');
  const rd = await acked(gm, gm.submitRaw({ type: 'redo', area: CITY, args: {} }));
  await waitFor(() => gm.view(CITY).entities.tok_foggy001);
  eq([!rd.nack, gm.view(CITY).entities.tok_foggy001?.x, gm.view(CITY).entities.tok_foggy001?.z], [true, 41.5, 18.25], 'redo puts him back on the street spot');
  await acked(gm, gm.submitRaw({ type: 'undo', area: CITY, args: {} })); await waitFor(() => gm.view(TEMPLE).entities.tok_foggy001);
}

// ---- B. onto an upper floor, turned in the hand ----
{
  const r = await doCmd(gm, 'travel', { id: 'tok_foggy001', from: TEMPLE, to: CITY, x: 12.5, z: 7.5, y: 10, rot: 1.57 });
  await waitFor(() => gm.view(CITY).entities.tok_foggy001);
  const e = gm.view(CITY).entities.tok_foggy001;
  eq([!r.nack, e?.x, e?.z, e?.y, e?.rot], [true, 12.5, 7.5, 10, 1.57], 'onto the upper floor (10 ft) and facing the way the hand turned it');
  await acked(gm, gm.submitRaw({ type: 'undo', area: CITY, args: {} })); await waitFor(() => gm.view(TEMPLE).entities.tok_foggy001);
  eq(gm.view(TEMPLE).entities.tok_foggy001?.rot, was.rot, 'undo gives his old facing back too');
}

// ---- C. the GM's drag trumps borders: out of a HIDDEN area; a HIDDEN pawn stays hidden ----
{
  const r = await doCmd(gm, 'travel', { id: 'tok_qspy0001', from: VAULT, to: CITY, x: 51.5, z: 22.5 });
  await waitFor(() => mira.view(CITY).entities.tok_qspy0001);
  ok(!r.nack && mira.view(CITY).entities.tok_qspy0001?.x === 51.5, 'a pawn in an area hidden from players is brought into the open city: the players see it arrive', JSON.stringify(r));
  const r2 = await doCmd(gm, 'travel', { id: 'tok_qghost01', from: VAULT, to: CITY, x: 56.5, z: 22.5 });
  await waitFor(() => gm.view(CITY).entities.tok_qghost01);
  const g = gm.view(CITY).entities.tok_qghost01;
  ok(!r2.nack && g?.hidden === true && g.x === 56.5, 'a pawn hidden from players arrives where it was let go, still hidden', JSON.stringify(g));
  await sleep(300);
  ok(!mira.view(CITY).entities.tok_qghost01 && !tod.view(CITY).entities.tok_qghost01, 'no player has it in the city');
  for (const [who, lines] of Object.entries(TRAFFIC)) for (const needle of [VAULT, VAULT_NAME, 'tok_qghost01', 'Qorvex shade']) ok(!lines.join('\n').includes(needle), `nothing ${who} received names "${needle}" (the hidden area, the hidden pawn)`, lines.find(l => l.includes(needle))?.slice(0, 240));
  // a PLAYER's pawn dragged by the GM into the HIDDEN vault (the GM viewing it): it goes, and the vault opens, as any travel by the GM
  const r3 = await doCmd(gm, 'travel', { id: 'tok_tod00001', from: TEMPLE, to: VAULT, x: 7.5, z: 7.5 });
  ok(r3.result?.opened === true && r3.result.placed === true, "the GM puts a player's pawn down in a hidden area: it opens for the players, as travel always did (one undo hides it again)", JSON.stringify(r3));
  await acked(gm, gm.submitRaw({ type: 'undo', area: VAULT, args: {} }));
  await waitFor(() => gm.campaign.areas.find(a => a.id === VAULT)?.visibility === 'hidden' && gm.view(TEMPLE).entities.tok_tod00001);
  ok(gm.campaign.areas.find(a => a.id === VAULT)?.visibility === 'hidden' && gm.view(TEMPLE).entities.tok_tod00001?.x === 74, 'undo: Pip is back in the temple and the vault is hidden again');
}

// ---- D. a player drags her own pawn across ----
{
  const r = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: TEMPLE, to: CITY, x: 36.5, z: 26.5, y: 0 });
  await waitFor(() => gm.view(CITY).entities.tok_foggy001);
  eq([!!r.result?.placed, gm.view(CITY).entities.tok_foggy001?.x, gm.view(CITY).entities.tok_foggy001?.z], [true, 36.5, 26.5], 'Mira drags her own Foggybottom from the temple into the city: he stands where she let go, and the GM sees it');
  const n = await doCmd(mira, 'travel', { id: 'tok_tod00001', from: TEMPLE, to: CITY, x: 31.5, z: 26.5 });
  ok(/belongs to someone else/.test(n.nack?.why || ''), "she cannot drag Tod's pawn across", JSON.stringify(n));
  const u = await acked(mira, mira.submitRaw({ type: 'undo', area: CITY, args: {} }));
  await waitFor(() => gm.view(TEMPLE).entities.tok_foggy001);
  ok(!u.nack && gm.view(TEMPLE).entities.tok_foggy001?.x === was.x, 'her own undo takes him back');
  await doCmd(gm, 'campaign.set', { defaults: { travelLocked: true } });
  await waitFor(() => mira.campaign.defaults.travelLocked === true);
  const l = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: TEMPLE, to: CITY, x: 36.5, z: 26.5 });
  ok(l.nack?.code === 'forbidden' && /locked travel/.test(l.nack.why), 'while the GM has travel locked she is refused, and told why', JSON.stringify(l));
  const gl = await doCmd(gm, 'travel', { id: 'tok_foggy001', from: TEMPLE, to: CITY, x: 36.5, z: 26.5 });
  ok(gl.result?.placed && gm.view(CITY)?.entities, 'the GM is not: the lock is for players');
  await waitFor(() => gm.view(CITY).entities.tok_foggy001);
  await acked(gm, gm.submitRaw({ type: 'undo', area: CITY, args: {} })); await waitFor(() => gm.view(TEMPLE).entities.tok_foggy001);
  await doCmd(gm, 'campaign.set', { defaults: { travelLocked: false } });
  await waitFor(() => mira.campaign.defaults.travelLocked === false);
  await doCmd(gm, 'area.set', { area: TEMPLE, settings: { freeMoves: false } });
  const fm = await doCmd(mira, 'travel', { id: 'tok_foggy001', from: TEMPLE, to: CITY, x: 36.5, z: 26.5 });
  ok(/locked moves/.test(fm.nack?.why || ''), "an area whose moves the GM locked cannot be left by a player's drag either", JSON.stringify(fm));
  await doCmd(gm, 'area.set', { area: TEMPLE, settings: { freeMoves: null } });
}

// ---- E. the API path: the same command, with x= and z= ----
{
  const g = await get(`${cp}/do?cmd=travel&id=tok_foggy001&from=${TEMPLE}&to=${CITY}&x=46.5&z=31.5&y=0&nonce=aidrop1&seat=${ai.token}`);
  await waitFor(() => gm.view(CITY).entities.tok_foggy001);
  eq([g.ok, g.result?.placed, gm.view(CITY).entities.tok_foggy001?.x, gm.view(CITY).entities.tok_foggy001?.z], [true, true, 46.5, 31.5], "Mira's AI seat does the same over GET (travel with x= and z=)");
  const card = await get(`${cp}/help/areas?seat=${ai.token}`);
  ok(/x=&z=/.test(typeof card === "string" ? card : JSON.stringify(card)), "the rules card (help ▸ areas) says a spot can be named");
}

await relay.close?.();
console.log(`travel_drop: ${checks - fails}/${checks} passed`);
process.exit(fails ? 1 : 0);
