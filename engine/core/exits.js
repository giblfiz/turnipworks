// AREA EXITS (2026-11-27; a player's question on Reddit, relayed by Harry: "Do we have a way to place portals between
// different map areas?", then Harry: "This isn't a magical portal. This is just a step through to another area. So we
// need a visual language that says METAGAME TABLE ... a big translucent arrow that says 'to wherever'. It's a way to move
// between areas: if you drop your pawn onto it, it goes to a different area, a different full map."). docs/UI.md
// "Area exits", docs/PAWNS.md "Areas".
//
// AN EXIT IS A MARKER OF THE TABLE, NOT A THING OF THE WORLD: an object with place 'exit' (no catalog piece, no mesh; the
// client draws a flat translucent arrow and a "To <area>" chip: client/exitfx.js, surfaces/exits.js) and an `exit` field
// saying where it leads and who may use it. It is placed, moved, turned, hidden and deleted like any thing, on any level
// (an upper floor, a cellar, a cave): its `y` is the floor it lies on. Plain data: the relay and the browser run this.
//
//   exit  { to?, ask?, use?, color? }
//     to     where it leads:  { area, id }          the exit there that is the way back (a PAIR; or any exit there)
//                             { area, x, z, y }     a bare spot (feet)
//                             { area, landing }     a ONE-WAY exit's own landing there (2026-11-29, Harry: "sure"): an
//                                                   object with place 'landing' in that area (core/travel.js LANDING_PLACE,
//                                                   a GM-only circle, `landing: { area, exit }` naming this exit); moved,
//                                                   turned, raised and lowered like the entrance, and deleted like a thing
//                             { area }              that area's ENTRANCE (core/travel.js arrivalPoint)
//            absent: it leads nowhere (not set up, or unlinked)
//     ask    true: a pawn moved onto it is OFFERED the way ("Go to <area>"), instead of going at once (the default)
//     use    absent: everyone may use it;  'gm': only the GM side;  'locked': nobody
//     color  its tint, #rrggbb; absent: the UI's muted slate (EXIT_COLOR)
//   A PAIR is two-way when each leads to the other; one-way when the far one leads elsewhere or nowhere.
//
// THE LINK IS RESOLVED LIVE (`destOf`): a link to an exit (or a landing) that has since been deleted (or undone) still
// leads to its AREA (the entrance there), so an undone far end never strands the near one; a link to an area that is gone
// leads nowhere.
// WHERE A PAWN ARRIVES: the free square beside the far exit's TAIL (the arrow points out of the map; you arrive just
// inside it, the way back at your back), on its floor; never on the exit itself. By a landing or the entrance: the free
// square nearest it, on its floor, facing its way (`rot`).
//
// SECRECY (core/state.js areaForClient, relay/campaign.js entryFor, relay/llm.js): a player-side seat is never sent where
// an exit leads beyond the AREA, and the area only when that seat can see it (`seenExit`). A hidden exit is a hidden thing:
// never sent to the player side at all.
import { freeSquare, arrivalPoint, isLanding } from './travel.js';
import { floorUnder, earthAt, roomTop } from './height.js';
import { isId } from './ids.js';

export const EXIT_PLACE = 'exit';
export const EXIT_COLOR = '#8ea7c8'; // a muted slate blue: the table's own UI, not a colour of the world
export const EXIT_USE = ['all', 'gm', 'locked'];
export const EXIT_DIMS = [10, 0.1, 10]; // two squares by two: the arrow
export const isExit = (e) => e?.kind === 'object' && !!e.exit && typeof e.exit === 'object';
export const exitColor = (e) => (typeof e?.exit?.color === 'string' && /^#[0-9a-f]{6}$/i.test(e.exit.color) ? e.exit.color : EXIT_COLOR);
export const exitUse = (e) => EXIT_USE.includes(e?.exit?.use) ? e.exit.use : 'all';

const finite = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 100000;
// what a seat may store in the field (object.place, object.set); null when it is fine
export function exitProblem(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return 'exit: an object { to, ask, use, color }';
  for (const k of Object.keys(p)) if (!['to', 'ask', 'use', 'color'].includes(k)) return `exit: unknown field ${k.slice(0, 20)}`;
  if (p.ask !== undefined && typeof p.ask !== 'boolean') return 'exit.ask: true or false';
  if (p.use !== undefined && !EXIT_USE.includes(p.use)) return 'exit.use: all, gm or locked';
  if (p.color !== undefined && !(typeof p.color === 'string' && /^#[0-9a-f]{6}$/i.test(p.color))) return 'exit.color: #rrggbb';
  if (p.to !== undefined && p.to !== null) {
    const t = p.to;
    if (!t || typeof t !== 'object' || !isId(t.area)) return 'exit.to: { area }, { area, id } or { area, x, z, y }';
    for (const k of Object.keys(t)) if (!['area', 'id', 'x', 'z', 'y', 'landing'].includes(k)) return `exit.to: unknown field ${k.slice(0, 20)}`;
    if (t.id !== undefined && !isId(t.id)) return 'exit.to.id: not an id';
    if (t.landing !== undefined && (!isId(t.landing) || t.id !== undefined || t.x !== undefined)) return 'exit.to.landing: the id of a landing in that area (never with id or x, z)';
    if ((t.x !== undefined || t.z !== undefined) && !(finite(t.x) && finite(t.z) && (t.y === undefined || finite(t.y)))) return 'exit.to: x and z (feet) together';
  }
  return null;
}
// the field as stored: only what differs from the defaults
export function cleanExit(p) {
  const out = {}, t = p?.to;
  if (t && typeof t === 'object') out.to = t.id ? { area: t.area, id: t.id } : finite(t.x) && finite(t.z) ? { area: t.area, x: t.x, z: t.z, ...(finite(t.y) && t.y && { y: t.y }) } : { area: t.area, ...(isId(t.landing) && { landing: t.landing }) };
  if (p?.ask) out.ask = true;
  if (p?.use && p.use !== 'all') out.use = p.use;
  if (p?.color && p.color.toLowerCase() !== EXIT_COLOR) out.color = p.color.toLowerCase();
  return out;
}

// the way it points: local +z turned by rot (the arrow's tip)
export const exitFront = (e) => [Math.sin(e.rot || 0), Math.cos(e.rot || 0)];
// IS A PAWN STANDING AT (x, z), feet on a floor at height y, ON this exit? Its middle inside the arrow's square (its box,
// at least one 5-ft square each way), on the exit's floor (within 4 ft of its height).
export function onExit(e, x, z, y = 0) {
  if (!isExit(e) || Math.abs((y || 0) - (e.y || 0)) > 4) return false;
  const [w, , d] = e.dims || EXIT_DIMS, c = Math.cos(e.rot || 0), s = Math.sin(e.rot || 0), dx = x - e.x, dz = z - e.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c; // into its own frame (three.js: +z turned by rot about y)
  return Math.abs(lx) <= Math.max(w / 2, 2.5) + 0.01 && Math.abs(lz) <= Math.max(d / 2, 2.5) + 0.01;
}
// the exit a pawn standing at (x, z, y) is on, in these entities (the first, by id), or null
export function exitAt(entities, x, z, y = 0) {
  let best = null;
  for (const e of Object.values(entities || {})) if (onExit(e, x, z, y) && (!best || e.id < best.id)) best = e;
  return best;
}
// every square an exit covers, as stand-in pawns, so the free-square search keeps off it
const blockers = (E) => {
  const out = [];
  for (const e of E) if (isExit(e)) {
    const [w, , d] = e.dims || EXIT_DIMS, r = Math.ceil(Math.max(w, d) / 5) * 5;
    for (let x = Math.floor((e.x - r) / 5) * 5 + 2.5; x <= e.x + r; x += 5) for (let z = Math.floor((e.z - r) / 5) * 5 + 2.5; z <= e.z + r; z += 5) if (onExit(e, x, z, e.y || 0)) out.push({ id: `_x${out.length}`, kind: 'token', x, z, y: e.y || 0 });
  }
  return out;
};
const freeOf = (entities, x, z, y, pawnId, from = null) => { const E = Object.values(entities || {}).filter(o => o.id !== pawnId); return freeSquare([...E, ...blockers(E)], entities, x, z, y, true, { from }); };
// WHERE A PAWN ARRIVES BY exit e: the free square nearest the square just behind its tail, on its floor
export function exitArrival(entities, e, pawnId = null) {
  const [fx, fz] = exitFront(e), [, , d] = e.dims || EXIT_DIMS, back = d / 2 + 2.5;
  return freeOf(entities, e.x - fx * back, e.z - fz * back, e.y || 0, pawnId, [e.x, e.z]); // (on the floor the arrow lies on, judged at its middle: its tail may hang over the edge)
}

// WHERE EXIT `id` IN AREA `areaId` LEADS, against the campaign state, or null (it leads nowhere):
//   { area, exit: the far exit | null, x, z, y (where a pawn arrives), rot? (the way it then faces: a landing's, the
//     entrance's), twoWay, by: 'exit' | 'spot' | 'landing' | 'arrival' (the entrance), landing?: its id }
export function destOf(state, areaId, id, pawnId = null) {
  const e = state?.areas?.[areaId]?.entities?.[id];
  if (!isExit(e) || !e.exit.to) return null;
  const t = e.exit.to, T = state.areas[t.area];
  if (!T) return null;
  const far = t.id && t.id !== id ? T.entities[t.id] : null;
  if (isExit(far)) return { area: t.area, exit: far, ...exitArrival(T.entities, far, pawnId), twoWay: far.exit.to?.area === areaId && far.exit.to?.id === id, by: 'exit' };
  if (finite(t.x) && finite(t.z)) return { area: t.area, exit: null, ...freeOf(T.entities, t.x, t.z, t.y || 0, pawnId), twoWay: false, by: 'spot' };
  const L = t.landing ? T.entities[t.landing] : null;
  if (isLanding(L)) return { area: t.area, exit: null, ...freeOf(T.entities, L.x, L.z, L.y || 0, pawnId), rot: Math.round((L.rot || 0) * 100) / 100, twoWay: false, by: 'landing', landing: L.id };
  const A = arrivalPoint(T.entities, state.seats || {}, { id: pawnId });
  return { area: t.area, exit: null, x: A.x, z: A.z, y: A.y || 0, rot: A.rot, twoWay: false, by: 'arrival' };
}
// THE FLOORS AN EXIT CAN LIE ON AT (x, z), low to high (2026-11-29, Harry: "raise/lower, to allow you to get the arrow
// down underground and up overground"): every room floor there (a cave, a cellar, each storey), the ground (or a hill's
// top), and the top of the highest room there (its roof or deck). Raise / lower steps between these, never to a height
// with nothing under the arrow.
export function exitFloors(entities, x, z) {
  const ys = new Set([earthAt(entities, x, z)]);
  for (let y = -60; y <= 80; y += 1) { const f = floorUnder(entities, x, z, y); if (f && Math.abs(f.y - y) < 0.01) ys.add(f.y); }
  let top = null; for (const e of Object.values(entities || {})) if (e.kind === 'room' && e.recipe && floorUnder(entities, x, z, roomTop(entities, e) - 0.5)?.room === e.id) top = Math.max(top ?? -Infinity, roomTop(entities, e));
  if (top != null) ys.add(top);
  return [...ys].sort((a, b) => a - b);
}
// the floor one step up (dir 1) or down (-1) from height y at (x, z), or null when there is none
export function nextExitFloor(entities, x, z, y, dir) {
  const F = exitFloors(entities, x, z);
  return dir > 0 ? F.find(f => f > (y || 0) + 0.5) ?? null : [...F].reverse().find(f => f < (y || 0) - 0.5) ?? null;
}
// the floor nearest to height y at (x, z) (a raise / lower drag snaps to it)
export function nearestExitFloor(entities, x, z, y) { const F = exitFloors(entities, x, z); return F.reduce((a, f) => Math.abs(f - y) < Math.abs(a - y) ? f : a, F[0] ?? 0); }

// the exits that lead TO this one
export function exitsInto(state, areaId, id) {
  const out = [];
  for (const T of Object.values(state?.areas || {})) for (const e of Object.values(T.entities || {})) if (isExit(e) && e.exit.to?.area === areaId && e.exit.to?.id === id) out.push({ area: T.id, exit: e });
  return out;
}

// MAY THIS SEAT SEND PAWN `pawnId` THROUGH EXIT `id` (in area `from`, toward area `to`)? null, or { code, why } / a reason.
//   gm    the GM side (the relay's isGmSide);   sees  (area id) => may this seat see that area
// The GM side may use any exit that leads somewhere and is not locked, wherever the pawn stands (the GM's explicit move). A
// player: an exit she can see (a hidden one does not exist for her), open to everyone, the pawn standing on it, to an area
// she can see; anything else answers like an exit that leads nowhere she can go, never naming a hidden area.
export function exitUseProblem(state, { gm, sees }, from, id, pawnId, to) {
  const F = state?.areas?.[from], e = F?.entities?.[id], p = F?.entities?.[pawnId];
  if (!isExit(e) || (e.hidden && !gm)) return `no exit ${id} in that area`;
  const use = exitUse(e);
  if (use === 'locked') return { code: 'forbidden', why: 'that exit is locked' };
  if (use === 'gm' && !gm) return { code: 'forbidden', why: 'only the GM may use that exit' };
  const D = destOf(state, from, id, pawnId);
  if (!D || (!gm && !sees(D.area))) return 'that exit leads nowhere you can go';
  if (D.area !== to) return 'that exit does not lead there';
  if (!gm && p && !onExit(e, p.x, p.z, p.y || 0)) return `${p.name || 'the pawn'} is not standing on the exit`;
  return null;
}

// WHAT A PLAYER-SIDE SEAT IS SENT OF AN EXIT: where it leads only as far as the area, and only when the seat can see it
const seenField = (p, sees) => p && p.to ? (sees(p.to.area) ? { ...p, to: { area: p.to.area } } : (({ to, ...r }) => r)(p)) : p;
export function seenExit(e, sees) { return isExit(e) && e.exit.to ? { ...e, exit: seenField(e.exit, sees) } : e; }
export function seenExits(entities, sees) {
  let changed = false; const out = {};
  for (const [id, e] of Object.entries(entities || {})) { const s = seenExit(e, sees); out[id] = s; if (s !== e) changed = true; }
  return changed ? out : entities;
}
// ... and of a log entry: the field wherever it travels in one (a placement, a change, a batch, a projection, a transfer)
function seenArgs(type, args, sees) {
  switch (type) {
    case 'object.place': case 'object.set': return args?.exit?.to ? { ...args, exit: seenField(args.exit, sees) } : args;
    case 'entities.set': { const set = seenExits(args?.set || {}, sees); return set === args?.set ? args : { ...args, set }; }
    case 'transfer.in': { const e = seenExit(args?.entity, sees); return e === args?.entity ? args : { ...args, entity: e }; }
    case 'batch': { let ch = false; const ops = (args?.ops || []).map(op => { const a = seenArgs(op.type, op.args, sees); if (a !== op.args) { ch = true; return { ...op, args: a }; } return op; }); return ch ? { ...args, ops } : args; }
    default: return args;
  }
}
export function seenExitEntry(entry, sees) {
  const args = seenArgs(entry.type, entry.args, sees);
  return args === entry.args ? entry : { ...entry, args };
}

// A COPY OF AN EXIT (paste, duplicate, a shared build): its settings come with it, its link only when the exit it leads
// to is copied with it (then to that copy). idMap: old id -> new id of what is copied together; area: where copies go.
export function copiedExit(p, idMap, area) {
  if (!p) return undefined;
  const { to, ...rest } = cleanExit(p);
  const nid = to?.id && idMap?.get(to.id);
  return nid ? { ...rest, to: { area, id: nid } } : rest;
}
