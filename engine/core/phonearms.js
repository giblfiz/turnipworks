// THE PHONE ARRIVAL'S ARMS (Harry 2026-11-25; relay/bandit.js picks one per new phone visitor, sticky; client/phone.js
// shows it). Every arm drops the visitor straight into a fresh starter table as its GM (relay/starter.js); they differ
// only in what sits over the game while it loads. The reward is the visitor's first meaningful action (core/acts.js).
//   sheet   true: the bottom sheet (the line, the three ticks, the loop, real load progress), full while loading,
//           half part way, a strip once the game is ready or at the first touch; false: only the small pill
// TO ADD AN ARM: add a row here (a new id, never reuse one: old funnel lines keep theirs), give phone.js anything new it
// must show (it reads the row, not the id), and say in docs/UI.md "The phone arrival" what it is. The bandit gives each
// arm a floor (relay/bandit.js FLOOR), so at most 1 / FLOOR arms can run at once.
export const PHONE_ARMS = [
  { id: 'A', sheet: true, about: 'the full flow: the sheet over the load, collapsing as the game loads' },
  { id: 'B', sheet: false, about: 'straight in: no sheet, a tiny pill only' },
];
export const ARM_IDS = PHONE_ARMS.map(a => a.id);
export const armOf = (id) => PHONE_ARMS.find(a => a.id === id) || null;
