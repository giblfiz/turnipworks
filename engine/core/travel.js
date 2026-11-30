// TRAVEL: a pawn goes to another area (Harry 2026-10-06; docs/PAWNS.md "Areas: travel, and keeping surprises hidden").
// The command and its rules are in core/commands.js (`travel`); the relay turns it into the two halves of a transfer.
// This file answers ONE question, in ONE function, so the answer is easy to change:
//
//   WHERE DOES A TRAVELLING PAWN ARRIVE?   arrivalPoint(entities, seats, { id }) -> { x, z, y, rot, by }
//     AT THE AREA'S ENTRANCE, on the nearest free square on its floor (Harry 2026-11-29: "one-way exits, and travel in
//     general, have no obvious place where pawns enter an area"). EVERY AREA HAS EXACTLY ONE ENTRANCE: an object with
//     place 'arrival' (the old arrival mark, promoted), made with the area (core/commands.js area.create), moved, turned
//     and raised or lowered like an area exit, never deleted (its menu has "Reset to default spot" instead), and always
//     hidden from players (core/commands.js keeps it hidden, so the relay never sends it to the player side). Arriving
//     pawns face its way (`rot`). by: 'entrance'.
//     It is the answer for every arrival with no spot of its own: travel without a drop point, a one-way exit with no
//     landing of its own (core/exits.js destOf), "Send to area" in the Pawns and areas menus, an AI seat's travel, a pawn
//     dragged in from another area and let go off the map, and a new player's first pawn (client/pawns.js).
//     An area with no entrance (only in between: an old campaign before its migration, core/migrate.js
//     migrateEntrances) answers the DEFAULT SPOT below, by: 'side'.
//   THE DEFAULT SPOT (defaultEntrance: where a new area's entrance is made, and where "Reset to default spot" puts it) is
//     NOT the middle of the area: out on open ground to the side of everything built, so a newcomer arrives beside the
//     map rather than inside a room they have not found. The side is the SOUTH one (ARRIVAL_SIDE, +z: the edge nearest
//     the camera in the home view, so the pawn stands in front of the buildings, not behind them), level with the middle
//     of what is built, ARRIVAL_WALK feet (two squares) out from the built edge, at ground level, facing into the map
//     (north). An area with nothing built: 0, 0.
//   A NEW AREA'S ENTRANCE FOLLOWS THE DEFAULT SPOT until the GM puts it somewhere (`auto`): an area is always made
//     empty, so its entrance starts at 0, 0, and the first building would go up on top of it; while `auto`, the relay
//     moves it to the default spot after every change to the area (relay/campaign.js followEntrance), so it stays out on
//     the south side of what is built. Moving, turning or raising it is the GM's choice: `auto` goes, and it stays put.
//     "Reset to default spot" puts it back AND makes it follow again. A migrated entrance never follows (it stays exactly
//     where pawns arrived).
//   and ALWAYS on a free square: the centre of a 5-ft square (pawns snap to the squares) with no pawn and no furniture
//   on it, on the same floor as the spot it was aiming for (open ground stays open ground), the nearest such square to
//   that spot. So several arrivals never stack.
// History: Harry, 2026-10-06: "pawn arrival: marked location > a party pawn there > NOT area center. out in the fog sea
// to the side of the area." On 2026-11-29 the mark became the entrance every area has, and the middle rule ("beside the
// party") was dropped (Harry agreed); legacyArrivalPoint keeps the old three rules for the one migration that needs them.
import { floorUnder, earthAt, roomY, roomTop, isTerrain } from './height.js';
import { contains } from './footprint.js';

export const ARRIVAL_PLACE = 'arrival';  // the area's ENTRANCE (the old "arrival mark")
export const LANDING_PLACE = 'landing';  // a one-way exit's own landing (core/exits.js): { landing: { area, exit } }
export const MARK_DIMS = [10, 0.1, 10];  // the circle, two squares across (the exit arrow's size)
export const TRAVEL_CELL = 5;
export const ARRIVAL_SIDE = 'south', ARRIVAL_WALK = 10; // which side of what is built, and how far out (feet)
export const INWARD = { south: Math.PI, north: 0, east: -Math.PI / 2, west: Math.PI / 2 }; // facing into the map from that side (rot 0 faces +z)
const centreOf = (v) => (Math.floor(v / TRAVEL_CELL) + 0.5) * TRAVEL_CELL;
export const isEntrance = (e) => e?.kind === 'object' && e.place === ARRIVAL_PLACE;
export const isLanding = (e) => e?.kind === 'object' && e.place === LANDING_PLACE;
export const isArrivalMark = (e) => isEntrance(e) || isLanding(e); // the circles: markers of the table, the GM's alone
// things that never fill a square: floor tiles, the circles, stairs (a pawn may stand on one), what hangs on a wall
const FLAT = new Set(['tile', ARRIVAL_PLACE, LANDING_PLACE, 'stair', 'wall', 'ceiling', 'surface']);

export function arrivalMarks(entities) { return Object.values(entities || {}).filter(isEntrance).sort((a, b) => (a.id < b.id ? -1 : 1)); }
// THE area's entrance (the first, by id, if an old campaign has several before its migration), or null
export const entranceOf = (entities) => arrivalMarks(entities)[0] || null;
// the id a NEW area's entrance gets: fixed by the area's id, so a replayed journal makes the very same thing
export const entranceIdFor = (areaId) => `obj_${String(areaId).split('_').pop().slice(0, 16)}en`;
const r2 = (v) => Math.round(v * 100) / 100;
// is (x, z) on this area exit's arrow (core/exits.js onExit, its square at least one 5-ft square each way)?
const onArrow = (e, x, z) => { const [w, , d] = e.dims || MARK_DIMS, c = Math.cos(e.rot || 0), s = Math.sin(e.rot || 0), dx = x - e.x, dz = z - e.z; return Math.abs(dx * c - dz * s) <= Math.max(w / 2, 2.5) + 0.01 && Math.abs(dx * s + dz * c) <= Math.max(d / 2, 2.5) + 0.01; };

export function arrivalPoint(entities, seats = {}, { id = null } = {}) {
  const E = Object.values(entities || {}).filter(e => e.id !== id);
  const ent = entranceOf(entities);
  if (ent) return { ...freeSquare(E, entities, ent.x, ent.z, ent.y || 0, true), rot: r2(ent.rot || 0), by: 'entrance' };
  const d = defaultEntrance(entities);
  return { ...freeSquare(E, entities, d.x, d.z, d.y, true), rot: d.rot, by: 'side' };
}

// THE DEFAULT SPOT: { x, z, y, rot } for an entrance (a new area's; "Reset to default spot"), worked out from what is
// built (never from the entrance itself, the pawns, the exits or the landings: builtBox leaves them out). The square
// itself: the free square nearest the spot (no furniture on it), on the ground.
export function defaultEntrance(entities) {
  const E = Object.values(entities || {}).filter(e => !isArrivalMark(e) && e.kind !== 'token');
  const box = builtBox(E), rot = r2(INWARD[ARRIVAL_SIDE]);
  if (!box) { const f = freeSquare(E, entities, 0, 0, 0, true); return { x: f.x, z: f.z, y: f.y, rot }; }
  const mid = (a, b) => (a + b) / 2, out = ARRIVAL_WALK + TRAVEL_CELL / 2;
  const at = { south: [mid(box.x0, box.x1), box.z1 + out], north: [mid(box.x0, box.x1), box.z0 - out], east: [box.x1 + out, mid(box.z0, box.z1)], west: [box.x0 - out, mid(box.z0, box.z1)] }[ARRIVAL_SIDE];
  const f = freeSquare(E, entities, at[0], at[1], 0, true);
  return { x: f.x, z: f.z, y: f.y, rot };
}
// the entrance as an object.place argument list (core/commands.js area.create, core/migrate.js, the tests)
export const entranceArgs = (id, at) => ({ id, name: 'Entrance', place: ARRIVAL_PLACE, layer: 'floor', flat: true, x: at.x, z: at.z, y: at.y || 0, rot: at.rot || 0, dims: [...MARK_DIMS], hidden: true, pinned: true, ...(at.auto && { auto: true }) });

// THE RULES BEFORE 2026-11-29 (the mark, else beside the party, else the side), kept ONLY for the migration that gives an
// old area its entrance EXACTLY where a pawn would have arrived the moment before (core/migrate.js migrateEntrances), so
// nothing in a running campaign moves. Never used to place a pawn.
const LEGACY = { exits: false, floors: false };
export function legacyArrivalPoint(entities, seats = {}) {
  const E = Object.values(entities || {});
  const mark = arrivalMarks(entities)[0];
  if (mark) return { ...freeSquare(E, entities, mark.x, mark.z, mark.y || 0, true, LEGACY), by: 'mark' };
  const isPlayer = (sid) => { const s = seats[sid], p = s?.kind === 'llm' ? seats[s.creator] : s; return !!p && !s.revoked && p.role === 'player'; };
  const party = E.filter(e => e.kind === 'token' && e.owner && isPlayer(e.owner));
  if (party.length) {
    const cx = party.reduce((a, e) => a + e.x, 0) / party.length, cz = party.reduce((a, e) => a + e.z, 0) / party.length;
    const near = party.reduce((a, e) => Math.hypot(e.x - cx, e.z - cz) < Math.hypot(a.x - cx, a.z - cz) ? e : a);
    return { ...freeSquare(E, entities, near.x, near.z, near.y || 0, false, LEGACY), by: 'party' };
  }
  const box = builtBox(E);
  if (!box) return { ...freeSquare(E, entities, 0, 0, 0, true, LEGACY), by: 'side' };
  const mid = (a, b) => (a + b) / 2, out = ARRIVAL_WALK + TRAVEL_CELL / 2;
  const at = { south: [mid(box.x0, box.x1), box.z1 + out], north: [mid(box.x0, box.x1), box.z0 - out], east: [box.x1 + out, mid(box.z0, box.z1)], west: [box.x0 - out, mid(box.z0, box.z1)] }[ARRIVAL_SIDE];
  return { ...freeSquare(E, entities, at[0], at[1], 0, true, LEGACY), by: 'side' };
}

// the box round everything built in an area, in feet: every room on every level (a cellar counts), and every thing
// that is not a pawn, a circle (the entrance, a landing) or an area exit (core/exits.js: markers of the table); null when
// nothing is built
export function builtBox(E) {
  let b = null; const grow = (x0, z0, x1, z1) => { b = b ? { x0: Math.min(b.x0, x0), z0: Math.min(b.z0, z0), x1: Math.max(b.x1, x1), z1: Math.max(b.z1, z1) } : { x0, z0, x1, z1 }; };
  for (const e of E) {
    if (e.kind === 'room' && e.recipe) grow(e.recipe.x * TRAVEL_CELL, e.recipe.z * TRAVEL_CELL, (e.recipe.x + e.recipe.w) * TRAVEL_CELL, (e.recipe.z + e.recipe.d) * TRAVEL_CELL);
    else if (e.kind === 'object' && !isArrivalMark(e) && e.place !== 'exit' && Number.isFinite(e.x) && Number.isFinite(e.z)) { const r = Math.max(e.dims?.[0] || 0, e.dims?.[2] || 0) / 2; grow(e.x - r, e.z - r, e.x + r, e.z + r); }
  }
  return b;
}

// WHAT A PAWN STANDS ON AT (x, z), AT EXACTLY HEIGHT y (2026-11-29, Harry: "if you exit from a different level than you
// should arrive on we get some issues"): 'room' a room's floor at that height (any room's: one storey of a building is
// one floor), 'earth' the ground there (or a hill's top), 'roof' the top of a room there (a roof, a terrace: the top of a
// lower storey beside a higher one), or null (nothing at that height: the air, or the rock under the ground). The room
// first: a building's ground storey is a room, not the open ground it stands on, so an arrival in it stays in it.
export function floorKindAt(entities, x, z, y = 0) {
  y = y || 0; let roof = false;
  for (const e of Object.values(entities || {})) {
    if (e.kind !== 'room' || !e.recipe || isTerrain(e.recipe) || !contains(e.recipe, x, z)) continue;
    if (Math.abs(roomY(e.recipe) - y) < 0.01) return 'room';
    if (Math.abs(roomTop(entities, e) - y) < 0.01) roof = true;
  }
  if (Math.abs(earthAt(entities, x, z) - y) < 0.01) return 'earth';
  return roof ? 'roof' : null;
}

// the nearest free square to (x, z) at height y; `self`: may it be the square (x, z) is in (no: "beside" a pawn).
// exits: an area exit's squares are not free either (2026-11-29: a pawn arriving at the entrance never lands on an arrow
// that would take it away again); the migration's legacyArrivalPoint passes false, to answer exactly as before.
// THE FLOOR IS THE ONE AT HEIGHT y (floors, 2026-11-29): the squares that have the same kind of floor at exactly that
// height as the spot (core floorKindAt; `from` [x, z]: judge the floor there instead, an exit's own middle when its
// tail hangs over the edge), and the answer's y is y. Before, the floor was the highest one at or below y, so an
// arrival on a roof (20 ft) fell to the storey under it (10), one on a terrace fell into the room below it, one on the
// ground over a cave fell into the cave, and one at an upper exit's tail over the open air hung there at 10 ft. A spot
// with no floor at its height (the air) still answers as before (the highest floor under it); legacyArrivalPoint
// (floors: false) answers exactly as before.
export function freeSquare(E, entities, x, z, y = 0, self = true, { exits = true, floors = true, from = null } = {}) {
  const bx = centreOf(x), bz = centreOf(z), floor = floorUnder(entities, bx, bz, y), H = TRAVEL_CELL / 2;
  const blocked = (cx, cz) => E.some(e => {
    if (Math.abs((e.y || 0) - y) >= 8) return false; // another floor
    if (e.kind === 'token') return Math.abs(e.x - cx) < H && Math.abs(e.z - cz) < H;
    if (exits && e.kind === 'object' && e.place === 'exit' && e.exit) return onArrow(e, cx, cz);
    if (e.kind !== 'object' || FLAT.has(e.place) || e.layer === 'floor') return false;
    const [w, , d] = e.dims || [2, 2, 2], r = Math.max(0.5, Math.min(w, d) / 2 - 0.25); // its narrow half: a long table blocks its own squares, not the aisle beside it
    return Math.abs(e.x - cx) < H + r - 0.5 && Math.abs(e.z - cz) < H + r - 0.5;
  });
  const kind = floors ? (from ? floorKindAt(entities, from[0], from[1], y) : null) || floorKindAt(entities, bx, bz, y) : null;
  // on the same floor as the spot: in a room when the spot is in one (never the far side of the outside wall's void)
  const sameFloor = kind ? (cx, cz) => floorKindAt(entities, cx, cz, y) === kind
    : (cx, cz) => { const f = floorUnder(entities, cx, cz, y); return floor ? !!f && f.y === floor.y : !f; };
  const fy = kind ? y : floor ? floor.y : y;
  const cand = [];
  for (let r = 0; r <= 12 && !cand.length; r++) {
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r || (r === 0 && !self)) continue;
      const cx = bx + i * TRAVEL_CELL, cz = bz + j * TRAVEL_CELL;
      if (sameFloor(cx, cz) && !blocked(cx, cz)) cand.push([Math.hypot(cx - x, cz - z), cx, cz]);
    }
  }
  if (!cand.length) return { x: bx, z: bz, y: fy };
  cand.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return { x: cand[0][1], z: cand[0][2], y: fy };
}
