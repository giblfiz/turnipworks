// WHAT COUNTS AS DOING SOMETHING REAL AT THE TABLE (2026-10-24, moved here 2026-11-25 so the browser and the relay read the
// same list). The relay's funnel (relay/funnel.js "ENGAGED") counts a GM's first real action from the commands it
// commits; the phone's starter flow (client/starterflow.js) watches its own seat's entries for the same thing, the
// moment the ask may come (Harry 2026-11-25: "ANY meaningful interaction counts: placing, moving, building or rolling").
// Chat, settings, fog, the camera, labels and an undo are not actions here.
export const ACTS = {
  'token.create': 'placed', 'object.place': 'placed', 'template.place': 'placed', 'pawn.bring': 'placed',
  'token.move': 'moved', 'object.move': 'moved', 'room.move': 'moved', 'room.rotate': 'moved', 'transfer': 'moved', 'travel': 'moved',
  'room.spawn': 'built', 'area.create': 'built', 'edge.set': 'built', 'building.set': 'built', 'water.set': 'built', 'area.ground': 'built',
  'dice.roll': 'rolled',
};
// the four kinds the phone's ladder names (first_action's `how`); 'invited' is a fifth only the relay sees (a seat made)
export const ACT_KINDS = ['placed', 'moved', 'built', 'rolled'];
// one command (type and args) -> its kind, or null. A batch is the kind of its first real op.
export function actOf(type, args) {
  if (ACTS[type]) return ACTS[type];
  if (type === 'batch') for (const op of args?.ops || []) if (ACTS[op?.type]) return ACTS[op.type];
  return null;
}
// a building went up (the ladder's first_building): a room or a whole building, never a hill (terrain is ground)
export function builtOf(type, args) {
  if (type === 'room.spawn') return 'room';
  if (type === 'batch') { const ops = (args?.ops || []).filter(op => op?.type === 'room.spawn'); if (ops.length) return ops.length > 1 ? 'building' : 'room'; }
  return null;
}
