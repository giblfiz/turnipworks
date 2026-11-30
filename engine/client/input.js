// Pointer input, industry standard (Harry: "100% industry standard" on every conflict).
//   left-drag on empty space   marquee: selects things MOSTLY inside (as drawn), at the current granularity; a desk, not what is on it
//   left-drag on a thing       moves the selection (contents ride along); Cmd/Ctrl+D duplicates
//   click / Shift / Cmd-Ctrl   select / add / toggle; clicking the same spot again cycles down the stack
//   double-click               step inside (building → rooms, room → its things, area → what's on it)
//   orbit                      middle-drag (pitch stays above the floor), Alt+right-drag, Option/Alt+drag on empty space,
//                              Option/Alt+two-finger scroll, two-finger rotate (Safari), Q/E/PageUp/PageDown: all about
//                              the centre of the view (2026-11-02; below, ROTATE_ON_POINTER)
//   pan                        right-drag, Space+drag, Cmd/Ctrl+drag on empty space, two-finger scroll (trackpad),
//                              one finger (touch), two fingers
//   zoom                       mouse wheel to the cursor, pinch (trackpad: the ctrlKey wheel; Safari: gesture events)
//   Alt+click on the ground    ping (in your seat colour)
//   touch long-press (0.5 s)   selects what's under it (the ring appears) and a drag then moves it; on empty ground a
//                              long-press-drag draws a marquee
//   touch, a really long hold  (1.2 s, held still; never on a pawn) pings, with a ring filling round the finger first
//   touch, a phone (2026-10-24, docs/UI.md "On a phone")   a tap selects (the ring); one finger pans; two fingers:
//                              pinch zooms, twist turns (yaw), both up / down tilts (pitch); with a tool live the finger
//                              is the left button (the ghost follows it, lifting puts the thing down; a drag draws)
// Commands never live here: this only turns gestures into selections, moves and pans.
import * as THREE from 'three';
import { clipFrom } from './clipboard.js';
import { isTile, tilesAt } from './tiles.js';
import { makeWheelClassifier } from './wheel.js';
import { detent } from '../core/measure.js';
import * as HT from '../core/height.js';
import * as RF from './roofs.js';
import { installTurnHandle } from './turnhandle.js';
import * as MQ from './marquee.js';
import { pawnPoint } from './pawns.js';

const DRAG_PX = 4, LONG_MS = 500;
// A FINGER'S PING IS A REALLY LONG HOLD (Harry 2026-11-25: "The long click to ping an area on mobile is too short. You
// need to be able to drag the pawns, and the difference between the two is too close. The long click to ping needs to be
// a really long click to ping"). The finger's other long press, LONG_MS (select what is under it and be ready to drag
// it; on ground, a marquee; on a room's label, the room's handle), stays at half a second, and the ping comes only at
// TOUCH_PING_MS, more than twice that, so the two never sit close: a press that starts to move at any point up to then
// is a drag or a pan. The finger may wander TOUCH_SLOP px (the same slop as a finger's pan) and still ping; past it
// the ping is off for that press. A press that starts on a pawn never pings: it is the pawn's drag or select. From
// PING_SHOW_MS a ring fills round the finger in the seat colour, full at the ping (so nobody waits blind for it), and
// it goes the moment the press stops being a hold. The mouse keeps its own half-second hold (armHold, below).
const TOUCH_PING_MS = 1200, PING_SHOW_MS = 400, TOUCH_SLOP = DRAG_PX * 2;

export function installInput(app, canvas) {
  const ray = new THREE.Raycaster();
  app.rayAt = (cx, cy, view = app.main) => {
    const r = canvas.getBoundingClientRect(), [l, t, w, h] = view.rect;
    ray.setFromCamera(new THREE.Vector2(((cx - r.left - l * r.width) / (w * r.width)) * 2 - 1, -(((cy - r.top - t * r.height) / (h * r.height)) * 2 - 1)), view.camera);
    return ray;
  };
  const world = () => app.worldOf(app.area());
  // THE POINT UNDER THE POINTER (storeys, Stage B): [x, z] as ever, now with .y (the height of the floor it is on) and
  // .room (the room whose floor it is). world.floorPoint decides:
  //   a room or building tool is live   the plane of the level being built on (app.level)
  //   planeY given                      that plane (a drag keeps to the plane it started on, so it never jumps)
  //   otherwise                         the highest room floor under the pointer, else the ground
  // (a HILL is drawn on whatever ground is under the pointer: the ground, or the hill it goes on. A ROOM drawn on the
  // ground level (2026-10-24) is drawn on the ground under the pointer where the drag starts: on a hill's top it stands
  // on the hill, and the drag keeps to that height; anywhere else it is on the level, as ever)
  const toolLevel = () => {
    const m = app.mode; if (!((m?.kind === 'room' || m?.kind === 'building') && !(m.kind === 'room' && HT.isTerrain(m.type)))) return null;
    if (m.kind === 'room' && !(app.level || 0)) return m.start ? (m.level || 0) : 'ground';
    return app.level || 0;
  };
  // (2026-10-22) while a HOLE is being put down the floor is whole: it is painted on the floor it is over, not on the one
  // under the hole it has just cut (core/holes.js; everywhere else the pointer goes through a hole to the floor below)
  const holeTool = () => app.mode?.kind === 'place' && !!app.mode.cat?.hole;
  const groundOf = (r, planeY = null) => {
    let lv = planeY ?? toolLevel(), p = null;
    if (lv === 'ground') { p = world().floorPoint(r.ray, { max: app.floorMax?.() ?? Infinity }); if (!(p?.room && HT.isTerrain(app.entities()[p.room]?.recipe))) p = null; lv = 0; } // (on a hill's top: that point; else the level's plane)
    p ||= world().floorPoint(r.ray, { level: lv, max: app.floorMax?.() ?? Infinity, holes: !holeTool() }); if (!p) return null;
    const g = [p.x, p.z]; g.y = p.y; g.room = p.room; return g;
  };
  // (2026-11-06) WHAT OTHER SEATS SEE OF MY POINTER: the point on what is under it (a table's top, a pawn, a wall's face),
  // not the floor point behind it. Both lie on my ray, so on my screen they are the same place; from another seat's
  // camera the floor point sits away from what I point at, the farther the higher the thing (Nick 2026-11-01: "a hover
  // cursor effect that never comes out distant from the mouse"). Sent as [x, z, floor y, lift]: the floor under that point
  // (what the relay's hidden-room and fog rules go by, core/height.js floorUnder, as the relay asks it) and the height
  // above it. Open ground, a floor, a roof (each seat puts a cursor on its own roofs) and a tool in the hand: as before.
  const pointerOn = (ground, hit) => {
    const p = hit && !hit.floor && !hit.roof && hit.point; if (!p) return ground;
    const fy = HT.floorUnder(app.entities(), p.x, p.z, p.y)?.y ?? 0, lift = p.y - fy;
    if (!(lift > 0.05 && lift <= 60)) return ground;
    const c = [p.x, p.z, fy, lift]; c.y = fy; c.room = ground.room; return c;
  };
  const planeOf = () => (g?.kind === 'move' || g?.kind === 'press') ? (g.kind === 'move' ? g.walk?.y ?? g.start?.y : g.ground?.y) ?? null : null; // (pawns: the plane of the level they walk on)
  app.groundAt = (cx, cy, planeY = null) => groundOf(app.rayAt(cx, cy), planeY);
  const TH = app.turnHandle = installTurnHandle(app, canvas); // a pawn's facing arrow is a turn handle (turnhandle.js): a press on it that drags turns the pawn
  const marquee = document.getElementById('marquee');
  let g = null;              // the gesture in progress
  let space = false, lastClick = null;
  const touches = new Map();

  const inPip = (ev) => { if (!app.pip) return false; const r = canvas.getBoundingClientRect(); return app.pip.contains(ev.clientX - r.left, ev.clientY - r.top, r.width, r.height); };
  const draggable = (e) => e && (e.kind === 'token' ? app.canTouch(e) : e.kind === 'object' ? app.canTouch(e) && !e.locked : (e.kind === 'room' || e.kind === 'building') ? app.gm() && !e.locked : false);

  const canvasDown = (ev) => {
    if (!app.main) return;
    // The PiP is a full viewport (Harry 2026-10-04): input under the pointer goes to it, and a gesture stays with the
    // view it started in until release (pointer capture). In the library, a press on a thing selects it and a drag
    // takes it out into the world; anything else moves the PiP's own camera (it is read-only). The build tool waits.
    if (inPip(ev)) {
      try { canvas.setPointerCapture(ev.pointerId); } catch { }
      app.pointerView = 'pip';
      const V = app.pip;
      const cat = ev.button === 0 && !ev.altKey && !space && app.library?.shown() ? app.library.pick(ev.clientX, ev.clientY) : null;
      if (cat) { app.library.select(cat); g = { kind: 'libPress', x: ev.clientX, y: ev.clientY, cat }; return; }
      if (ev.button === 0 && !ev.altKey && !space && app.library?.shown()) app.library.select(null);
      g = { kind: 'pipPress', view: V, x: ev.clientX, y: ev.clientY, mode: ev.button === 1 || ev.altKey ? 'orbit' : 'pan' };
      if (ev.button === 1) ev.preventDefault();
      return;
    }
    app.pointerView = 'main';
    try { canvas.setPointerCapture(ev.pointerId); } catch { /* synthetic or already-gone pointer */ }
    const r = app.rayAt(ev.clientX, ev.clientY), ground = groundOf(r);
    if (ev.pointerType === 'touch') {
      touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      app.main.grab.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (touches.size === 2) { clearTimeout(g?.timer); clearTimeout(g?.hold); clearTimeout(g?.heldT); touchHoldOff('finger'); if (g?.kind === 'turn') TH.end('escape'); /* a second finger: the turn is dropped, the camera has it */ if (g?.touchTool) app.modes.abortStroke?.(); if (g?.kind === 'move') dropMove(); twoStart(); return; } // (a second finger: the camera; a stroke the first had begun, or a drag, is dropped)
      if (touches.size > 2) return;
      // A TOOL IS LIVE (2026-10-24, a phone: docs/UI.md "On a phone"): placing a thing or a pawn, drawing a room or a
      // building, painting floor. The finger is the mouse's left button: the ghost comes to the finger and follows it, and
      // lifting the finger puts the thing down there (a tap: at the tap); a drag draws the room or the paint stroke. Two
      // fingers still move the camera. Before this the finger panned and the tool never ended (and a live tool hides the ring).
      if (app.mode && (app.mode.kind === 'place' || app.mode.kind === 'room' || app.mode.kind === 'building')) {
        if (app.mode.kind !== 'place') { if (app.modes.roomDown(ground)) g = { kind: 'room', touchTool: true }; return; }
        if (app.modes.isPaint()) { if (app.modes.paintDown(ground, ev)) g = { kind: 'paint', touchTool: true }; return; }
        app.modes.hover(r, ground, ev); g = { kind: 'placeClick', touchTool: true }; return;
      }
      g = { kind: 'touch', x: ev.clientX, y: ev.clientY, ground, hits: world().pickAll(r) };
      g.turn = TH.handleOf(g.hits[0]); // a finger on a pawn's arrow that drags turns it
      // A FINGER ON WHAT IS ALREADY SELECTED drags it (Harry 2026-10-24, "player on the road": tap your pawn, then drag it),
      // the mouse's press-and-drag on a selected thing; anywhere else one finger pans, as before
      g.grab = (() => { for (const h of g.hits) { const id = [app.selectionFor(h), h.entity?.id].find(i => i && app.sel.has(i)), e = id && app.ent(id); if (e && (e.kind === 'token' || e.kind === 'object') && draggable(e)) return id; } return null; })();
      // HELD HALF A SECOND: what is under the finger is selected (its ring comes up) and, if this seat may move it, a drag
      // from here moves it (a slow press-then-drag on a pawn is the pawn's drag: before, the finger went dead here); on
      // ground a drag from here draws a marquee. The ping is a separate, much longer hold (touchHold, TOUCH_PING_MS).
      const press = g;
      g.timer = setTimeout(() => { if (g !== press) return; const id = app.selectionFor(g.hits[0]); if (id) { app.select(id); const e = app.ent(id); if (e && (e.kind === 'token' || e.kind === 'object') && draggable(e)) { g.grab = id; g.held = true; } else g = { kind: 'longheld', hold: g.hold }; } else g = { kind: 'marquee', x: g.x, y: g.y, touch: true, hold: g.hold }; }, LONG_MS);
      g.hold = touchHold(ev, g.hits);
      return;
    }
    app.lastDown = { button: ev.button, space, mode: app.mode?.kind || null };
    if (ev.button === 1 || ev.button === 2 || (ev.button === 0 && space)) { g = { kind: 'pan' }; app.main.rule = 'free'; grabView(app.main, ev.clientX, ev.clientY, ev.button === 1 || (ev.altKey && ev.button === 2) ? 'orbit' : 'pan'); if (ev.button === 1) ev.preventDefault(); return; }
    if (ev.button !== 0) return;
    if (app.mode?.kind === 'room' || app.mode?.kind === 'building') { if (app.modes.roomDown(ground)) g = { kind: 'room' }; return; }
    if (app.modes.isPaint()) { if (app.modes.paintDown(ground, ev)) g = { kind: 'paint' }; return; } // floor tiles: a paint stroke
    if (app.mode?.kind === 'place') { g = { kind: 'placeClick', x: ev.clientX, y: ev.clientY, run: app.modes.runDown(r, ground, ev) }; return; } // (an edge piece: a drag lays a run, modes.js)
    const hits = world().pickAll(r);
    // clicking the same spot again cycles down the stack (cup → area → room)
    let idx = 0;
    const ids = hits.map(h => app.selectionFor(h)).filter(Boolean);
    if (lastClick && Math.hypot(ev.clientX - lastClick.x, ev.clientY - lastClick.y) < 4 && lastClick.ids.join() === ids.join() && app.sel.size === 1 && app.sel.has(ids[lastClick.idx])) idx = (lastClick.idx + 1) % Math.max(1, ids.length);
    // the floor selects nothing (labels are the handles, Harry 2026-10-03), but a room already selected (by its label)
    // can still be dragged by its floor
    const floorRoom = hits.find(h => h.floor)?.entity;
    const grabRoom = !ids.length && floorRoom && app.sel.has(floorRoom.id) ? floorRoom.id : null;
    g = { kind: 'press', x: ev.clientX, y: ev.clientY, ground, ids, idx, target: ids[idx] || grabRoom, hit: grabRoom ? hits.find(h => h.floor) : hits[idx], floorGrab: !!grabRoom, shift: ev.shiftKey, mod: ev.ctrlKey || ev.metaKey, alt: ev.altKey, turn: ev.altKey || ev.ctrlKey || ev.metaKey ? null : TH.handleOf(hits[0]) };
    app.lastPress = { hits: hits.map(h => h.entity?.id || h.wall), ids, overview: app.overview(), dist: app.main.grab.dist };
    armHold(g, ev);
  };
  // NO NATIVE DRAG-AND-DROP FROM THE TABLE (streetfix, 2026-11-07; Harry on dev, Firefox: "when I click an object and then
  // try to drag it, I end up grabbing like an image of the whole screen ... sometimes it goes away"). The cause: a text
  // selection on the page that takes in the table's canvas (a triple-click, a drag-select in a panel run on past its edge,
  // select-all). A press inside a selection is the browser's own drag of that selection, and Firefox starts one from the
  // canvas: the ghost is the full-window canvas, and the thing under the pointer does not move. A click that collapses the
  // selection was the "goes away". So: a press on the table drops any page selection first, the canvas is never part of
  // one (user-select: none, style.css #c), and a native drag that would start from the canvas, from an image that is not
  // marked draggable (the launcher icons), or that would carry the canvas along is cancelled. Kept: dragging text out of
  // an input or textarea, a link, anything marked draggable="true", and dropping FILES onto the page (uploads.js,
  // share.js: those are drops from outside, never a dragstart here). Every drag the app itself has (the library tray,
  // pawns from the panel, the ring's handles) is pointer events, not native drag-and-drop.
  const carriesCanvas = () => { const s = getSelection?.(); if (!s || s.isCollapsed) return false; for (let i = 0; i < s.rangeCount; i++) if (s.getRangeAt(i).intersectsNode(canvas)) return true; return false; };
  canvas.addEventListener('pointerdown', () => { const s = getSelection?.(); if (s && !s.isCollapsed) s.removeAllRanges(); }, true);
  document.addEventListener('dragstart', (ev) => {
    const t = ev.target, el = t?.nodeType === 1 ? t : t?.parentElement;
    if (el?.closest?.('input, textarea, [contenteditable=""], [contenteditable="true"], a[href], [draggable="true"]') && el !== canvas) return;
    if (el === canvas || el?.tagName === 'CANVAS' || el?.tagName === 'IMG' || carriesCanvas()) ev.preventDefault();
  }, true);
  canvas.addEventListener('pointerdown', canvasDown);
  // PRESS AND HOLD PINGS (Harry 2026-10-06: "pinging: let's go with whatever the norm is, not double click"; the norm
  // on tabletops is a long press on the map: Foundry's canvas pings from its long-press handler). Hold the left button
  // (or a finger) still for HOLD_MS on anything, anywhere: the other seats see a brief ring at that spot in your seat
  // colour, and so do you. A press that moves past the drag threshold is a drag or a box as ever and never pings (the
  // gesture is no longer this press when the timer fires); let go early and it is a click. After a ping the release is
  // not also a click. Alt/Option+click is the quick way. (Room left for the GM's Shift + hold "pull everyone's view
  // here": `shift` is passed through and ignored today.)
  const HOLD_MS = LONG_MS;
  // THE FINGER'S HOLD (TOUCH_PING_MS, above): one at a time, for the one finger on the glass. It pings only while it is
  // still the hold it was (no second finger, no lift, the finger within TOUCH_SLOP of where it went down).
  let th = null;
  const holdRing = document.createElement('div'); holdRing.id = 'pingHold'; holdRing.hidden = true; holdRing.setAttribute('aria-hidden', 'true');
  holdRing.innerHTML = '<svg viewBox="0 0 84 84"><circle class="ph-bg" cx="42" cy="42" r="34"/><circle class="ph-fill" cx="42" cy="42" r="34" pathLength="100"/></svg>';
  (document.getElementById('app') || document.body).append(holdRing);
  function touchHold(ev, hits) {
    touchHoldOff('new press');
    const first = hits?.[0], id = first && app.selectionFor(first);
    if (first?.entity?.kind === 'token' || (id && app.ent(id)?.kind === 'token')) { app.lastTouchHold = { armed: false, why: 'pawn' }; return null; } // (a press on a pawn: its drag or its select, never a ping)
    const h = th = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, t0: performance.now(), shown: false, fired: false };
    app.lastTouchHold = { armed: true, shown: false, fired: false, off: null };
    h.showT = setTimeout(() => {
      if (th !== h) return; h.shown = true; app.lastTouchHold.shown = true;
      Object.assign(holdRing.style, { left: `${h.x}px`, top: `${h.y}px` }); holdRing.style.setProperty('--seat', app.myColor()); holdRing.style.setProperty('--ph-ms', `${TOUCH_PING_MS - PING_SHOW_MS}ms`);
      holdRing.classList.remove('run'); holdRing.hidden = false; void holdRing.offsetWidth; holdRing.classList.add('run');
    }, PING_SHOW_MS);
    h.fireT = setTimeout(() => {
      if (th !== h) return;
      const sp = app.pointAt(h.x, h.y), sent = !!(sp && app.ping(sp.x, sp.z, sp.y, { secret: sp.hidden }));
      h.fired = true; Object.assign(app.lastTouchHold, { fired: true, sent, at: performance.now() - h.t0 }); th = null;
      holdRing.classList.add('done'); setTimeout(() => { if (!th) { holdRing.hidden = true; holdRing.classList.remove('run', 'done'); } }, 220);
    }, TOUCH_PING_MS);
    return h;
  }
  function touchHoldOff(why) {
    if (!th) return; clearTimeout(th.showT); clearTimeout(th.fireT);
    if (app.lastTouchHold && !app.lastTouchHold.fired) app.lastTouchHold.off = why;
    th = null; holdRing.hidden = true; holdRing.classList.remove('run', 'done');
  }
  app.touchPing = { ms: TOUCH_PING_MS, show: PING_SHOW_MS, slop: TOUCH_SLOP, long: LONG_MS, live: () => !!th, ring: () => !holdRing.hidden }; // (tests, docs)
  function armHold(press, ev) {
    if (ev.button !== 0 || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const spot = app.pointAt(ev.clientX, ev.clientY), shift = ev.shiftKey;
    press.hold = setTimeout(() => {
      if (g !== press || !spot) return; // it became a drag, a box, a click, or something else: not a hold
      if (app.ping(spot.x, spot.z, spot.y, { secret: spot.hidden, pull: false && shift })) press.pinged = true;
    }, HOLD_MS);
  }

  canvas.addEventListener('pointermove', (ev) => onMove(ev));
  // THE POINTER LEFT THE WINDOW: a paste then lands beside what was copied, not at the last spot it was on the table
  // (main.js pasteData). Over a label, a ring or the bar it is still "at the cursor", as Ping here is.
  document.addEventListener('pointerout', (ev) => { if (!ev.relatedTarget) app.pointerOff = true; });
  // EDGE AUTO-PAN (edgepan.js): while one of these gestures is live and the pointer rests at an edge of the window the
  // view pans, and the gesture is run again for the same pointer place, so what is in the hand stays under the pointer
  let lastMove = null;
  app.edgePan?.source({ name: 'canvas', active: () => !!g && app.edgePan.K.KINDS.includes(g.kind), refresh: () => { if (lastMove && g) onMove(lastMove); } });
  function onMove(ev) {
    if (!app.main) return;
    lastMove = ev; app.pointerOff = false;
    const r = app.rayAt(ev.clientX, ev.clientY), ground = groundOf(r, planeOf());
    app.cursor = ground;
    if (ev.pointerType === 'touch') { touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); app.main.grab.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); }
    if (th && ev.pointerId === th.id && Math.hypot(ev.clientX - th.x, ev.clientY - th.y) > TOUCH_SLOP) touchHoldOff('moved'); // (a drag, a pan or a box: never a ping)
    if (g?.kind === 'pipPress' && Math.hypot(ev.clientX - g.x, ev.clientY - g.y) > DRAG_PX) { app.library?.touched(); g.view.rule = g.view.rule === 'follow' ? 'free' : g.view.rule; grabView(g.view, g.x, g.y, g.mode); g = { kind: 'pipPan', view: g.view }; }
    if (g?.kind === 'pipPan') { g.view.grab.dragTo(ev.clientX, ev.clientY); return; }
    if (g?.kind === 'pipPress') return;
    if (g?.kind === 'libPress' && Math.hypot(ev.clientX - g.x, ev.clientY - g.y) > DRAG_PX) { app.modes.place(g.cat, { viaDrag: true }); g = { kind: 'libDrag' }; }
    if (g?.kind === 'libDrag') { canvas.classList.toggle('over-pip', inPip(ev)); app.modes.hover(r, inPip(ev) ? null : ground, ev); return; }
    if (g?.kind === 'libPress') return;
    if (g?.kind === 'placeClick' && g.run && Math.hypot(ev.clientX - g.x, ev.clientY - g.y) > DRAG_PX) g = { kind: 'kitRun' };
    if (g?.kind === 'kitRun') { app.modes.runMove(ground, ev); return; }
    if (!g || g.kind === 'placeClick') {
      // over the PiP: the select pointer, the build tool waits (its cursor and ghost come back over the main view)
      const overPip = inPip(ev);
      canvas.classList.toggle('over-pip', overPip); app.pointerView = overPip ? 'pip' : 'main';
      if (overPip) { app.modes.hover(r, null, ev); app.library?.hoverAt(ev.clientX, ev.clientY); if (app.hover) { app.hover = null; app.emit('hover', null); } return; }
      app.library?.hoverAt(null);
      app.modes.hover(r, ground, ev);
      // hover always previews what a click would select, at the right level
      let hit = null;
      if (!app.mode && !inPip(ev)) { hit = world().pick(r); const h = app.selectionFor(hit); TH.hover(hit); if (h !== app.hover) { app.hover = h; app.emit('hover', h); } } else TH.hover(null);
      if (ground) app.ps.set(app.area(), { cursor: pointerOn(ground, hit), drag: null });
      return;
    }
    const moved = Math.hypot(ev.clientX - (g.x ?? ev.clientX), ev.clientY - (g.y ?? ev.clientY));
    if (g.kind === 'pinch') { twoMove(); return; }
    if (g.kind === 'turn') { TH.move(ev); return; }
    // a press (or a finger) on a pawn's facing arrow that drags: it TURNS the pawn (never a move, a box or a pan)
    if ((g.kind === 'touch' && moved > DRAG_PX * 2 || g.kind === 'press' && moved > DRAG_PX) && g.turn && TH.begin({ clientX: g.x, clientY: g.y }, g.turn)) { clearTimeout(g.timer); clearTimeout(g.hold); g = { kind: 'turn' }; TH.move(ev); return; }
    if (g.kind === 'touch' && moved > DRAG_PX * 2 && g.grab) { clearTimeout(g.timer); const t = g; g = { target: t.grab }; startMove(t.ground || ground, false, t); }
    if (g.kind === 'touch' && moved > DRAG_PX * 2) { clearTimeout(g.timer); g = { kind: 'pan' }; app.main.grab.beginGrab(ev.clientX, ev.clientY, 'pan'); }
    if (g.kind === 'pan') { app.main.grab.dragTo(ev.clientX, ev.clientY); return; }
    if (g.kind === 'room') { app.modes.roomMove(ground, ev); return; }
    if (g.kind === 'paint') { app.modes.paintMove(ground, ev); return; }
    if (g.kind === 'press' && g.touchLabel && !g.held) { if (moved > DRAG_PX * 2) { clearTimeout(g.hold); app.main.rule = 'free'; app.main.grab.beginGrab(g.x, g.y, 'pan'); g = { kind: 'pan' }; app.main.grab.dragTo(ev.clientX, ev.clientY); } return; } // (a finger on a label: above; held first, it moves the room)
    if (g.kind === 'press' && moved > DRAG_PX && (g.alt || (g.mod && !g.target))) {
      // Option/Alt-drag ROTATES, wherever it starts (Harry 2026-10-04: "Option to rotate" for anyone without a middle
      // button; it used to duplicate when the drag began on a piece of furniture or a wall, which in a furnished room is
      // almost everywhere, so it seemed not to work). Cmd/Ctrl-drag on empty space pans. Duplicate: Cmd/Ctrl+D.
      app.main.rule = 'free'; grabView(app.main, g.x, g.y, g.alt ? 'orbit' : 'pan'); g = { kind: 'pan' };
      app.main.grab.dragTo(ev.clientX, ev.clientY); return;
    }
    if (g.kind === 'press' && moved > DRAG_PX) {
      const t = g.target ? app.ent(g.target) : null;
      const selected = t && app.sel.has(t.id);
      if (t?.kind === 'trim') { if (app.gm() && t.movable && !t.locked) { if (!selected) app.select(t.id); g = { kind: 'trim', it: t, to: null }; } else g = { kind: 'marquee', x: g.x, y: g.y, shift: g.shift }; } // a chimney, a dormer, a finial: it slides on the roof
      else
      // drag a thing (or the selection it belongs to); a room's floor only drags when the room is already selected
      // a floor tile drags only once selected (else painted floors would turn every marquee into a tile drag)
      if (t && draggable(t) && (selected || g.labelGrab || (!g.hit?.floor && t.kind !== 'wall' && !isTile(t))) && (!g.floorGrab || selected)) {
        // Shift+drag on a wall piece or post is the FREE move (no snapping), not "add to the selection"
        if (!selected) app.select(t.id, g.shift && !(t.kind === 'object' && t.place === 'kit') ? 'add' : 'replace');
        startMove(g.ground || ground, g.alt, g); // measured from where the press began, not where the drag threshold was crossed
      } else if (g.labelGrab) return; // a label that can't be dragged (a locked room): nothing happens, never a marquee
      else g = { kind: 'marquee', x: g.x, y: g.y, shift: g.shift };
    }
    if (g.kind === 'move') { dragMove(ground, ev, r); return; }
    if (g.kind === 'trim') { trimMove(r); return; }
    if (g.kind === 'marquee') {
      if (g.touch && g.x1 == null && moved <= TOUCH_SLOP) return; // (a finger's jitter is not a box: it may still be the ping's hold)
      Object.assign(marquee.style, { left: `${Math.min(g.x, ev.clientX)}px`, top: `${Math.min(g.y, ev.clientY)}px`, width: `${Math.abs(ev.clientX - g.x)}px`, height: `${Math.abs(ev.clientY - g.y)}px` });
      marquee.hidden = false; g.x1 = ev.clientX; g.y1 = ev.clientY;
    }
  }

  const up = (ev) => {
    if (ev.pointerType === 'touch') { touches.delete(ev.pointerId); app.main?.grab.pointers.delete(ev.pointerId); if (th?.id === ev.pointerId) touchHoldOff('lifted'); }
    if (!g) return;
    const r = app.rayAt(ev.clientX, ev.clientY), ground = groundOf(r, planeOf());
    const k = g.kind;
    if (k === 'touch') { clearTimeout(g.timer); const id = app.selectionFor(g.hits[0]); app.select(id ? [id] : []); }
    if (k === 'pan') app.main.grab.endGrab();
    if (k === 'pipPan') g.view.grab.endGrab();
    if (k === 'pinch') {
      app.main.grab.pinch = null;
      // one finger of two lifted: the other carries on as a one-finger pan (as in the maps apps); the last one: done
      const rest = touches.size === 1 && [...touches.values()][0];
      if (rest) { g = { kind: 'pan' }; app.main.grab.beginGrab(rest.x, rest.y, 'pan'); } else { g = null; dropWin(); }
      return;
    }
    if (k === 'room') app.modes.roomUp(ev);
    if (k === 'placeClick') { if (app.mode) app.mode.run = null; app.modes.placeAt(r, ground, ev); }
    if (k === 'kitRun') app.modes.runUp(ev);
    if (k === 'paint') app.modes.paintUp(ev);
    if (k === 'libDrag') { if (!inPip(ev) && ground) app.modes.placeAt(r, ground, { ...ev, shiftKey: false, altKey: ev.altKey }); if (app.mode?.viaDrag) app.modes.cancel(); app.library?.restoreTool(); }
    if (k === 'press') click(ev);
    if (k === 'move') endMove(ev, r, ground);
    if (k === 'trim') trimUp();
    if (k === 'turn') TH.end('up');
    if (k === 'move' || k === 'press') { roomLabel.hidden = true; roomLabel.classList.remove('bad'); dropWin(); }
    if (k === 'move' || k === 'press') app.ps.set(app.area(), { cursor: ground, drag: null }); // the drag is over: stop telling everyone about it
    if (k === 'marquee') { marquee.hidden = true; if (g.x1 != null) selectBox(g); }
    g = null;
    dropWin(); // (a label's finger that became a pan or a pinch: its window listeners go too)
  };
  function dropWin() { if (winMove) { removeEventListener('pointermove', winMove); removeEventListener('pointerup', winUp); removeEventListener('pointercancel', winUp); winMove = null; } }
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  // (a touch whose pointerup never reached the canvas must not leave a ghost finger behind: the next one would be a pinch)
  canvas.addEventListener('touchend', (ev) => { if (!ev.touches.length) touchHoldOff('lifted'); if (!ev.touches.length && touches.size) { touches.clear(); app.main?.grab.pointers.clear(); } }, { passive: true });
  canvas.addEventListener('pointerleave', () => { if (!g) TH.hover(null); if (!g && app.area()) app.ps.set(app.area(), { cursor: null, drag: null }); });

  // A ROOM'S LABEL IS ITS HANDLE (Harry 2026-10-05): a press on a room or building label that turns into a drag moves the
  // room (selecting it first), exactly like dragging a selected room by its floor. The label is DOM, over the canvas, so
  // the rest of the gesture is followed on the window; a press that never moves is the label's ordinary click.
  let winMove = null, winUp = null;
  const roomLabel = document.getElementById('modeLabel');
  app.labelPress = (id, ev) => {
    // THE CAMERA WORKS OVER A LABEL TOO (2026-10-06). A label is DOM over the canvas and takes the press, so a right or
    // middle button, or Space + drag, that began on a label did nothing (and Space + drag moved the room). Those presses
    // are the camera's: they go to the canvas's own handler, which captures the pointer, so the drag follows as usual.
    if (!g && app.main && (ev.button === 1 || ev.button === 2 || (ev.button === 0 && space))) { canvasDown(ev); return; }
    // A FINGER ON A LABEL (2026-10-24, a phone): with another finger already down, or a tool live, it is a finger on the
    // map like any other (the pinch, the tool). Alone, a tap is the label's click as ever; a drag PANS (one finger pans
    // everywhere on a phone, and labels cover much of a zoomed-out map); press and hold first, then drag, moves the room.
    if (ev.pointerType === 'touch' && app.main && (touches.size || app.mode)) { canvasDown(ev); return; }
    if (g || ev.button !== 0 || app.mode || !app.main) return;
    const e = app.ent(id); if (!e) return;
    const ground = groundOf(app.rayAt(ev.clientX, ev.clientY));
    g = { kind: 'press', x: ev.clientX, y: ev.clientY, ground, ids: [id], idx: 0, target: id, hit: { entity: e, floor: true }, labelGrab: true, noClick: true, shift: ev.shiftKey, mod: ev.ctrlKey || ev.metaKey, alt: false, touchLabel: ev.pointerType === 'touch' };
    if (g.touchLabel) { touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); app.main.grab.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); }
    // (a press held still on a label pings too: the mouse at half a second; a finger holds half a second to take the room
    // in hand, and pings only on the really long hold, TOUCH_PING_MS)
    if (g.touchLabel) { const press = g; g.heldT = setTimeout(() => { if (g === press) press.held = true; }, LONG_MS); g.hold = touchHold(ev, [{ entity: e, floor: true }]); } else armHold(g, ev);
    winMove = (m) => { if (m.target !== canvas) onMove(m); }; winUp = (m) => { if (m.target !== canvas) up(m); };
    addEventListener('pointermove', winMove); addEventListener('pointerup', winUp); addEventListener('pointercancel', winUp);
  };

  function click(ev) {
    if (g.noClick) return; // a label press that never became a drag: the label's own click selects

    if (g.pinged) return; // a press held still pinged: the release is not also a click
    if (g.alt) { const sp = app.pointAt(g.x, g.y); if (sp) app.ping(sp.x, sp.z, sp.y, { secret: sp.hidden }); return; } // Alt/Option+click: the quick ping, on anything
    const id = g.target;
    if (!id || g.floorGrab) { if (!g.shift && !g.mod) app.clearSelection(); lastClick = null; return; } // a floor click selects nothing
    app.select(id, g.shift ? 'add' : g.mod ? 'toggle' : 'replace');
    lastClick = { x: ev.clientX, y: ev.clientY, ids: g.ids, idx: g.idx };
  }
  // DOUBLE-CLICK SETS THE CUT (Harry 2026-10-05; surfaces/cut.js): on a spot in a room (its floor, a wall, a thing in
  // it) the cut goes to that room's ceiling, so you see into it; on open ground the cut lifts off and everything shows.
  // It stays until the next double-click (or a floor step). A double-click on a loose thing outdoors changes nothing.
  // (The older "step inside" of a selected thing with children still happens.)
  app.cutTargetAt = (cx, cy, view = app.main) => {
    const w = app.worldOf(view.area), r = app.rayAt(cx, cy, view);
    const hits = w.pickAll(r), h = hits[0], E = w.view?.entities || app.entities();
    const at = (pt) => pt ? { x: pt.x, y: pt.y, z: pt.z } : null;
    if (!h) { const f = w.floorPoint(r.ray, { max: app.floorMax?.() ?? Infinity }); return { ground: true, point: f ? { x: f.x, y: f.y || 0, z: f.z } : null }; }
    if (h.roof) return E[h.roof] ? { room: E[h.roof], point: at(h.point) } : {}; // a roof: into the room under it
    const e = h.entity;
    const room = h.floor ? e : h.wall ? E[w.roomOfWall(h.wall)] : e?.kind === 'room' ? e : e?.kind === 'object' ? (E[e.room] || app.roomAt(e.x, e.z, e.y || 0)) : e?.kind === 'token' ? app.roomAt(e.x, e.z, e.y || 0) : null;
    return room ? { room, point: at(h.point) } : {};
  };
  // ... AND CENTRES (Harry 2026-10-06: "The double click thing works great, but let's have it also center on the double
  // click as well as cutting above"): the double-clicked point glides to the middle of the view (app.centreOn). Open
  // ground too. A picture-in-picture does the same within itself: showing this area it sets the cut as the main view
  // does; showing another area (where nothing can be acted on yet) it only centres. The library shelves do neither.
  // the world point under a screen point: on the first thing a click would reach, else on the floor or the ground
  app.pointAt = (cx, cy, view = app.main) => {
    const w = app.worldOf(view.area), r = app.rayAt(cx, cy, view), h = w.pickAll(r)[0];
    if (h?.point) { const e = h.entity, E = w.view?.entities || {}; return { x: h.point.x, y: h.point.y, z: h.point.z, hidden: !!(e?.hidden || (e?.room && E[e.room]?.hidden)) }; }
    const f = w.floorPoint(r.ray, { max: app.floorMax?.() ?? Infinity }); return f ? { x: f.x, y: f.y || 0, z: f.z } : null;
  };
  canvas.addEventListener('dblclick', (ev) => {
    if (app.mode) return;
    const pip = inPip(ev), V = pip ? app.pip : app.main;
    if (pip && (V.area.startsWith('lib:') || !app.worlds.get(V.area))) return;
    const t = app.cutTargetAt(ev.clientX, ev.clientY, V);
    if (V.area === app.area()) { if (t.room) app.cutToRoom(t.room, 'dblclick'); else if (t.ground) app.cutOff('dblclick'); }
    if (t.point && (t.room || t.ground)) app.centreOn(t.point, V);
    if (pip) return;
    const one = app.selected()[0];
    if (!one) return;
    const kids = app.childrenOf(one);
    if (kids.length) app.select(kids.map(k => k.id)); // step inside
  });

  // THE RING'S MOVE HANDLE, a phone's (surfaces/ring.js startMoveDrag; Harry 2026-10-24): the ordinary move gesture,
  // started from the button: measured from the floor under the finger at the press (on the plane of the thing's own
  // floor), so the thing follows the finger's travel with every rule of a drag (snaps, surfaces, another floor, the
  // edge pan); end(ev, false) puts it back with nothing sent.
  let handLast = null;
  app.handMove = {
    // { seize: pawn } (2026-11-03, the Pawns menu's portraits: surfaces/pawns.js): THAT pawn, whether or not it is selected
    // or the cut shows it, is taken into the hand as if its token had been grabbed, and it goes to the pointer (not by
    // the pointer's travel). It lands on the floor under the pointer (dragMove, below), with the drag line and the
    // movement rings from where it stood, and is let go with the ordinary pawn drop (one token.move, one undo).
    begin(ev, { seize = null } = {}) {
      if (g || !app.main) return false;
      const sel = (seize ? [seize] : app.selected()).filter(e => (e.kind === 'token' || e.kind === 'object') && draggable(e)); if (!sel.length) return false;
      if (seize && (sel[0].kind !== 'token' || !app.entities()[sel[0].id])) return false;
      const lead = sel[0], r = app.rayAt(ev.clientX, ev.clientY);
      let ground = seize ? null : groundOf(r, app.floorYOf?.(lead) ?? (lead.y || 0));
      if (!ground) { ground = [lead.x, lead.z]; ground.y = app.floorYOf?.(lead) ?? 0; }
      g = { target: lead.id }; startMove(ground, false, seize ? null : { x: ev.clientX, y: ev.clientY }, seize ? sel : null); g.hand = true; g.seize = !!seize; handLast = ev;
      return true;
    },
    to(ev) { if (g?.kind !== 'move' || !g.hand) return; handLast = ev; onMove(ev); },
    end(ev, commit) {
      if (g?.kind !== 'move' || !g.hand) return;
      if (commit) { up(ev?.type === 'pointerup' ? ev : handLast); return; }
      if (ev?.pointerType === 'touch') { touches.delete(ev.pointerId); app.main?.grab.pointers.delete(ev.pointerId); }
      app.localDrags.clear(); app.moveDrag = null; app.roomDrag = null; app.ps.set(app.area(), { cursor: app.cursor, drag: null }); g = null;
    },
    live: () => g?.kind === 'move' && !!g.hand, // (tests)
  };
  // ---------- A PIECE OF A ROOF'S TRIM (2026-10-27) ----------
  // It slides on what it stands on (client/roofs.js slideProp): a chimney upright on the roof under the pointer (its own
  // room's), a dormer on its own slope (the pointer's ray meets that plane; it is kept on the slope, facing down it).
  // Drawn where the pointer has it in this tab; letting go sends ONE room.set (one undo); off the roof it stays at the
  // last place it could stand.
  function trimMove(r) {
    const w = world(), it = g.it, t = w.trimPiece(it.room, it.key); if (!t) return;
    let pt = null;
    if (t.prop.slide?.on === 'plane') { const [a, b, c] = t.prop.slide.plane, o = r.ray.origin, d = r.ray.direction, den = d.y - a * d.x - b * d.z; if (Math.abs(den) > 1e-6) { const s = (a * o.x + b * o.z + c - o.y) / den; if (s > 0) pt = { x: o.x + d.x * s, z: o.z + d.z * s }; } }
    else pt = w.roofSurfaceAt(r, it.room);
    const to = pt && RF.slideProp(w.roofPlan, t.prop, pt.x, pt.z); if (!to) return;
    g.to = to; w.trimPreview(it.room, it.key, to);
  }
  function trimUp() {
    const w = world(), { it, to } = g; w.trimPreview(it.room, it.key, null);
    if (!to || Math.hypot(to.x - it.x, to.z - it.z) < 0.05) return;
    try { app.moveTrim(it, to.x, to.z); app.trimDragLast = { key: it.key, to }; } catch (e) { app.toast(`That move could not be sent: ${e?.message || e}`, true); }
  }
  // ---------- moving the selection ----------
  function startMove(ground, alt, press = null, only = null) {
    if (!only) app.materializeSelection(); // a generated wall/door/window becomes an object first, so the drag shows the real thing
    const things = (only || app.selected()).filter(draggable);
    const rooms = app.roomsIn(things); // the rooms that move (a building: all of its rooms)
    const inRooms = new Set(rooms.map(r => r.id));
    const set = new Map();
    // WHAT RIDES is decided HERE, at the grab (2026-11-07, core/riders.js): what stands on a dragged thing, pawns too, is
    // drawn going with it and is carried in its move when it is let go; a pawn the table is dragged under is not.
    const riders = app.ridersSnapshot(things.filter(e => e.kind === 'object' && !inRooms.has(e.room))), E = app.entities();
    for (const e of things) if ((e.kind === 'object' || e.kind === 'token') && !inRooms.has(e.room)) { set.set(e.id, e); for (const id of riders.get(e.id) || []) if (E[id]) set.set(id, E[id]); }
    g = { kind: 'move', start: ground, things, rooms, riders, moving: [...set.values()], alt, dx: 0, dz: 0, ok: true, lead: g?.target || null };
    if (!rooms.length && things.length && things.every(e => e.kind === 'token') && !alt) startWalk(press);
  }
  // PAWNS WALK ON THEIR LEVEL (Harry 2026-10-26: "I keep getting pawns popping up and down by full level increments
  // incorrectly when I snap to floor ... refactor to a universal level height model", "pawns going up and down stairs";
  // then "A stair is not a teleporter. A stair is a place that people can stand"). A dragged pawn that stands keeps its
  // level: wherever the pointer goes, its base goes onto the floor of that level there (core/height.js pawnStepTo), never
  // onto the floor of another building that happens to show under the pointer. The drag runs on the plane of the height
  // its base is at NOW, carried from point to point, so a pawn dragged along a stair rises and falls with its treads, and
  // on a hill's top it is on the hilltop. Where its level has no floor (an upper floor's edge, a hole) it hangs at its
  // height and is offered the fall when let go (surfaces/falls.js); off a hill's edge it walks down onto the lower ground.
  // A pawn that is up in the air (raised: flying) keeps its height. Several pawns: each walks from its own base.
  const openFn = () => { const w = world(); return w.openRoom ||= (rm) => w.isOpenRoom(rm); };
  function startWalk(press) {
    const E = app.entities(), lead = g.things.find(e => e.id === g.lead) || g.things[0], members = new Map();
    for (const e of g.things) {
      const fig = e.y || 0, fb = { ...HT.baseUnder(E, e.x, e.z, fig, openFn()), x: e.x, z: e.z }, stands = !!app.pawnStands?.(e); // (x, z: where it stands, for core/height.js pawnStepTo entersStair)
      const size = app.figures?.sizeOf(e) || 1;
      members.set(e.id, { stands, y: fb.y, fb, fb0: fb.y, rise: stands ? Math.max(0, fig - fb.y) : 0, hang: null, ok: [0, 0], rock: false, size, cramped: false, cramped0: size > 1 && stands && !app.pawnFits(e.x, e.z, size, fb.y) }); // (ok: the move that last put it on a floor of its level; rock: it is over solid rock now) // (rise: a pawn standing on a table top keeps that height over the floor while it can)
    }
    const L = members.get(lead.id), r = press && press.x != null ? app.rayAt(press.x, press.y) : null, p = r && groundOf(r, L.y);
    g.walk = { y: L.y, off: p ? [lead.x - p[0], lead.z - p[1]] : [0, 0], members, lead: lead.id };
  }
  // WHERE THE POINTER AIMS THE LEAD: on the surface it would stand on, not on the plane it stands on now. On a stair the
  // treads rise or fall under the pointer, so the plane is moved to the height the pawn would stand at there and the point
  // found again (a few rounds; it settles at once on a flight). A climb onto a hill or a walk off its edge (more than 5 ft)
  // is aimed on the plane it walked on.
  function walkAim(r, ev, lead, dx, dz) {
    const E = app.entities(), m = g.walk.members.get(lead.id); if (!m?.stands) return [dx, dz];
    let yp = m.y;
    for (let k = 0; k < 4; k++) {
      const st = HT.pawnStepTo(E, lead.x + dx, lead.z + dz, m.y, openFn(), m.fb), ny = !st.below || st.walk ? st.y : m.y;
      if (Math.abs(ny - yp) < 0.05 || Math.abs(ny - m.y) > HT.STEP) break;
      yp = ny; const p = groundOf(r, yp); if (!p) break;
      [dx, dz] = pawnSnap(p[0] + g.walk.off[0] - lead.x, p[1] + g.walk.off[1] - lead.z, ev);
    }
    return [dx, dz];
  }
  // one step of the walk: the lead goes to (lx, lz); every pawn moves by the same amount and walks there from where it is
  function walkTo(dx, dz) {
    const E = app.entities(), W = g.walk;
    for (const e of g.things) {
      const m = W.members.get(e.id); if (!m.stands) continue;
      const st = HT.pawnStepTo(E, e.x + dx, e.z + dz, m.y, openFn(), m.fb);
      // SOLID ROCK BELOW THE GROUND (Harry 2026-11-03: "dragging thru rock should push back onto legal space on the same
      // level"): over rock the pawn is held on the LAST FLOOR OF ITS LEVEL IT CROSSED (m.ok), shown there and let go there
      // (dragMove, endMove), and goes on with the pointer once the pointer is over its level's floor again
      // A BASE TOO BIG FOR WHERE IT IS GOING (2026-11-06, core/size.js crampedAt): held like rock, where it last had room,
      // and the label says so (dragMove); a pawn that started cramped may still be dragged out (only a new squeeze holds it)
      if ((!st.below || st.walk) && m.size > 1 && !m.cramped0 && !app.pawnFits(e.x + dx, e.z + dz, m.size, st.y)) { m.hang = null; m.rock = true; m.cramped = true; }
      else if (!st.below || st.walk) { m.y = st.y; m.fb = { ...st, x: e.x + dx, z: e.z + dz }; m.hang = null; m.ok = [dx, dz]; m.rock = false; m.cramped = false; } else { m.hang = st; m.rock = !!st.rock; m.cramped = false; }
      if (e.id === W.lead) W.y = m.y;
    }
  }
  // PAWNS AND THE SQUARES. Since 2026-10-11 a dragged pawn moves FREELY and Shift snaps it to the centre of a 5-ft
  // square (Harry: "we should flip 'shift to grid' for pawns as well, though I am less sure here"); Settings ▸ Controls has
  // the old rule (2026-10-06: it snaps, Shift frees it). app.pawnSnaps (main.js) answers which. Several pawns dragged together keep their
  // spacing: the one that was grabbed lands on a centre and the rest go with it. Other seats see the snapped place.
  const PAWN_CELL = 5;
  // Moving FREELY, the distance travelled clicks onto 5, 10, 15 ft … when it is close (core/measure.js detent; Harry
  // 2026-10-21): along the drag, so the direction stays the pointer's. Not under the square-counting distance rules
  // (their readout is whole squares already).
  const pawnSnap = (dx, dz, ev) => {
    if (g.rooms?.length || !g.things?.length || !g.things.every(e => e.kind === 'token')) return [dx, dz];
    if (!app.pawnSnaps(!!ev?.shiftKey)) {
      const flat = Math.hypot(dx, dz), to = detent(flat), d = app.sync.campaign?.defaults?.distance;
      return flat > 1e-6 && to !== flat && d !== 'five' && d !== 'alt' ? [dx * to / flat, dz * to / flat] : [dx, dz];
    }
    // (a large creature's base covers 2 x 2 squares: it stands where the four meet, client/pawns.js pawnPoint)
    const lead = g.things.find(e => e.id === g.lead) || g.things[0], size = app.figures?.sizeOf(lead) || 1, c = (v) => pawnPoint(v, size); // (a tiny one: a quarter's middle)
    return [c(lead.x + dx) - lead.x, c(lead.z + dz) - lead.z];
  };
  // ORDINARY THINGS (furniture) move freely; SHIFT snaps the one that was grabbed to the half squares (2.5 ft: a square's
  // middle or its edge), and a group goes with it (Harry 2026-10-11: "Shift should be 'snap to steps' across the board").
  // Not for what has its own rule: a thing on a table top or a wall (it follows the surface), wall pieces, posts, doors
  // and windows (on the grid; Shift FREES them, they must sit on whole squares to join up), floor tiles, stairs, rooms.
  const THING_STEP = 2.5, ownRule = (e) => e.kind !== 'object' || ['kit', 'tile', 'stair', 'wall', 'surface'].includes(e.place) || !!e.fromEdge;
  const thingSnap = (dx, dz, ev) => {
    if (!ev?.shiftKey || g.rooms?.length || !g.things?.length || g.things.some(ownRule)) return [dx, dz];
    const lead = g.things.find(e => e.id === g.lead) || g.things[0], c = (v) => Math.round(v / THING_STEP) * THING_STEP;
    return [c(lead.x + dx) - lead.x, c(lead.z + dz) - lead.z];
  };
  function dragMove(ground, ev, r) {
    // a SEIZED pawn (handMove.begin seize) is on the floor that shows under the pointer, not walked on its level from
    // where it stood: the walk's plane is set to that floor at every move (its base goes there; walkTo is not run)
    const seat = g.seize && g.walk && r ? groundOf(r) : null;
    if (g.seize && !seat) return; // (off every floor: it stays where it was last shown)
    if (seat) ground = seat;
    if (!ground || !g.start) return;
    const wl = g.walk && (g.things.find(e => e.id === g.walk.lead) || g.things[0]);
    let dx = wl ? ground[0] + g.walk.off[0] - wl.x : ground[0] - g.start[0], dz = wl ? ground[1] + g.walk.off[1] - wl.z : ground[1] - g.start[1];
    if (wl && r && !seat) [dx, dz] = walkAim(r, ev, wl, dx, dz);
    if (g.rooms.length || g.things.some(isTile)) { dx = Math.round(dx / 5) * 5; dz = Math.round(dz / 5) * 5; } // rooms and floor tiles live on the 5-ft grid
    [dx, dz] = pawnSnap(dx, dz, ev);
    [dx, dz] = thingSnap(dx, dz, ev);
    // THE ENTRANCE OR A LANDING alone (core/travel.js): onto the middle of a square, where an arriving pawn stands (Shift frees it)
    if (!ev?.shiftKey && g.things.length === 1 && (g.things[0].place === 'arrival' || g.things[0].place === 'landing')) { const e = g.things[0], c = (v) => (Math.floor(v / 5) + 0.5) * 5; dx = c(e.x + dx) - e.x; dz = c(e.z + dz) - e.z; }
    g.dx = dx; g.dz = dz;
    // a single thing re-uses its placement semantics (onto a tabletop, against a wall); a group moves rigidly
    g.single = null;
    if (!g.alt && g.things.length === 1 && g.things[0].kind === 'object' && !g.rooms.length) {
      const e = g.things[0], cat = { id: e.cat, place: e.place };
      const p = app.modes.placementAt(cat, { dims: e.dims, place: e.place }, r, Object.assign([e.x + dx, e.z + dz], { y: app.floorYOf(e) }), { alt: ev.altKey, rot: e.rot, exclude: new Set(g.moving.map(m => m.id)), free: ev.shiftKey && e.place === 'kit' });
      if (p && (e.place === 'wall' || e.place === 'surface' || e.place === 'kit' || e.place === 'tile' || e.place === 'stair')) { g.single = p; dx = p.x - e.x; dz = p.z - e.z; }
    }
    // SEVERAL wall pieces, doors, windows or posts move as one and stay on the grid: the whole group steps by 5 ft (posts
    // alone: by 2.5 ft, cross to edge midpoint). Shift frees them (Harry 2026-10-05), exactly as for a single piece.
    g.free = !!ev.shiftKey;
    if (!g.single && !g.rooms.length && g.things.length > 1 && g.things.every(e => e.kind === 'object' && e.place === 'kit') && !ev.shiftKey) {
      const step = g.things.every(e => app.modes.isPost(e.cat)) ? 2.5 : 5;
      dx = Math.round(dx / step) * step; dz = Math.round(dz / step) * step; g.dx = dx; g.dz = dz;
    }
    if (seat) { const m = g.walk.members.get(wl.id), fb = HT.baseUnder(app.entities(), wl.x + dx, wl.z + dz, seat.y || 0, openFn()); m.y = fb.y; m.fb = { ...fb, x: wl.x + dx, z: wl.z + dz }; m.hang = null; g.walk.y = m.y; }
    else if (g.walk) walkTo(dx, dz);
    app.localDrags.clear();
    for (const e of g.moving) { const m = g.walk?.members.get(e.id), o = m?.rock ? m.ok : [dx, dz]; app.localDrags.set(e.id, { x: e.x + o[0], z: e.z + o[1], rot: g.single && e === g.things[0] ? g.single.rot : undefined, ...(m?.stands && { y: m.y + m.rise }) }); } // (a pawn hanging over a drop stays at the height it walked on)
    app.moveDrag = { dx, dz, free: g.free, single: g.single ? { x: g.single.x, z: g.single.z, edge: g.single.edge || null } : null }; // (tests)
    // pawns: where they would land if let go now, for the distance readout (surfaces/rulers.js): the walk (startWalk)
    if (g.walk && ev) { const cr = g.things.find(e => g.walk.members.get(e.id)?.cramped); if (cr) { roomLabel.hidden = false; roomLabel.classList.add('bad'); roomLabel.textContent = app.tooBig?.(cr.name, g.walk.members.get(cr.id).size) || 'Too big to fit there'; roomLabel.style.left = `${ev.clientX + 40}px`; roomLabel.style.top = `${ev.clientY + 40}px`; } else if (!g.rooms.length && roomLabel.classList.contains('bad')) { roomLabel.hidden = true; roomLabel.classList.remove('bad'); } }
    if (g.walk) { const m = g.walk.members.get(g.walk.lead), o = m.rock ? m.ok : [dx, dz]; app.moveDrag.pawns = { cramped: !!m.cramped, lead: g.walk.lead, n: g.things.length, dx: o[0], dz: o[1], rock: !!m.rock, dy: m.stands ? Math.round((m.y - m.fb0) * 100) / 100 : 0, y0: m.fb0, hang: !!m.hang, on: m.hang ? null : m.fb.on }; } // (y0: the floor it started on, where the movement rings lie: surfaces/moverings.js)
    // ROOMS: each goes out as ONE drag entry at its would-be centre; the view carries the room's floor, walls and things
    // along and draws its footprint there (world.js), here and for every other seat (presence), in my colour, or red
    // when the drop would be refused (it overlaps a room that is staying put)
    const drag = [];
    if (g.rooms.length) {
      const clash = app.roomClash(g.rooms, (rm) => ({ ...rm.recipe, x: rm.recipe.x + dx / 5, z: rm.recipe.z + dz / 5 }));
      g.ok = !clash; g.clash = clash;
      for (const rm of g.rooms) { const c = rm.recipe, p = { x: (c.x + c.w / 2) * 5 + dx, z: (c.z + c.d / 2) * 5 + dz }; app.localDrags.set(rm.id, { ...p, ok: g.ok }); drag.push({ id: rm.id, ...p }); }
      const one = g.rooms.length === 1 ? g.rooms[0].recipe : null;
      roomLabel.hidden = false; roomLabel.textContent = `${one ? `${one.w * 5} × ${one.d * 5} ft` : `${g.rooms.length} rooms`}${clash ? ` · overlaps ${app.nameOf(clash.hit)}` : dx || dz ? ` · ${dirWords(dx, dz)}` : ''}`;
      roomLabel.classList.toggle('bad', !!clash); roomLabel.style.left = `${ev.clientX + 40}px`; roomLabel.style.top = `${ev.clientY + 40}px`;
      app.roomDrag = { ok: g.ok, dx, dz, rooms: g.rooms.map(x => x.id), clash: clash?.hit.id || null }; // (tests)
    }
    for (const e of g.moving) { const p = app.localDrags.get(e.id); drag.push({ id: e.id, x: p.x, z: p.z, ...(p.y != null && { y: p.y }) }); }
    app.ps.set(app.area(), { cursor: ground, drag: drag.slice(0, 64) });
  }
  // LET GO OVER OPEN AIR (Harry 2026-10-22: "If you drag a pawn out over open air, it should give you a contextual option
  // to 'fall xx feet?' ... distinct from height adjusting"): the walk leaves a pawn whose level has no floor where it is
  // let go hanging at its height (startWalk), and moveBy offers the fall (surfaces/falls.js).
  const dirWords = (dx, dz) => [dx ? `${Math.abs(dx)} ft ${dx > 0 ? 'east' : 'west'}` : '', dz ? `${Math.abs(dz)} ft ${dz > 0 ? 'south' : 'north'}` : ''].filter(Boolean).join(', ');
  // A DRAG LEFT WITHOUT A DROP (a second finger came down during it: the camera has the fingers now): nothing is sent,
  // what was in the hand goes back to where it stands, and other seats stop being told about it (before, the drag's
  // preview stayed on, the thing drawn where the first finger had left it)
  function dropMove() { app.localDrags.clear(); app.moveDrag = null; app.roomDrag = null; roomLabel.hidden = true; roomLabel.classList.remove('bad'); app.ps.set(app.area(), { cursor: app.cursor, drag: null }); }
  function endMove(ev, r) {
    let { dx, dz } = g, dy = 0;
    // DROPPED ON A FLOOR AT ANOTHER HEIGHT (storeys): the drag ran on the plane it started on; if the floor actually
    // under the pointer at release is higher or lower (an upper room, the ground beside the building, a cellar seen
    // through the opened ground), the THINGS land there, at that floor's height. Rooms never change height by a drag, and
    // PAWNS keep their level (2026-10-26): they land where they walked (startWalk), each at its own height.
    let ys = null, at = null;
    if (g.walk) { ys = new Map(); at = new Map(); for (const [id, m] of g.walk.members) { if (m.stands) ys.set(id, m.hang?.side ? m.hang.y : m.y + m.rise); if (m.rock) { const e = g.things.find(t => t.id === id); if (e) at.set(id, [e.x + m.ok[0], e.z + m.ok[1]]); } } } // (let go over rock: on the last floor it crossed)
    else if (r && !g.rooms.length && !g.single && g.start && !g.things.some(isTile)) {
      const free = groundOf(r);
      if (free && (free.y || 0) !== (g.start.y || 0)) { dx = free[0] - g.start[0]; dz = free[1] - g.start[1]; [dx, dz] = pawnSnap(dx, dz, ev); dy = (free.y || 0) - (g.start.y || 0); g.dx = dx; g.dz = dz; }
    }
    app.lastDrop = { dx, dz, dy, ...(ys && { ys: Object.fromEntries(ys) }), ...(at?.size && { at: Object.fromEntries(at) }) }; // (tests)
    app.localDrags.clear(); app.roomDrag = null; app.moveDrag = null;
    { const cr = g.walk ? g.things.filter(e => g.walk.members.get(e.id)?.cramped) : []; if (cr.length) { app.toast(`${app.tooBig?.(cr.length > 1 ? `${cr.length} pawns` : cr[0].name, g.walk.members.get(cr[0].id).size) || 'Too big to fit there'}: ${cr.length > 1 ? 'they stay' : 'it stays'} where ${cr.length > 1 ? 'they' : 'it'} last had room`, true); app.lastRefusal = { what: 'pawn.fit', ids: cr.map(e => e.id), at: Date.now() }; } } // (a big base dragged into a narrow place: held where it last fit, and said so)
    if (!dx && !dz && !(g.single && (g.single.x !== g.things[0].x || g.single.z !== g.things[0].z))) return;
    if (g.alt) { // Alt-drag duplicates, leaving the originals where they were
      const things = g.things.filter(e => e.kind === 'object' || e.kind === 'token');
      const c = app.centroid(things);
      if (c) app.pasteData(clipFrom(app, things), [c[0] + dx, c[1] + dz]);
      return;
    }
    if (g.single) {
      const e = g.things[0], p = g.single;
      const carry = g.riders?.get(e.id); // (what rides it: in its move, so it keeps its place on it, up or down with it too)
      const ops = [app.modes.edgeTaken(p.edge, e.fromEdge), ...(isTile(e) ? tilesAt(app, p.x, p.z, new Set([e.id]), p.y || 0).map(o => ({ type: 'object.delete', args: { id: o.id } })) : []), { type: 'object.move', args: { id: e.id, x: p.x, z: p.z, y: p.y, rot: p.rot, parent: p.parent || '', room: p.room || '', ...(carry?.length && { carry }) } }];
      app.batch(ops);
      return;
    }
    // a room dropped onto another room: refused, and said so (moveBy toasts; the footprint was red all along)
    if (g.rooms.length && !g.ok) { const c = g.clash; app.worldOf(app.area()).flashRect((c.room.recipe.x * 5) + dx, (c.room.recipe.z * 5) + dz, (c.room.recipe.x + c.room.recipe.w) * 5 + dx, (c.room.recipe.z + c.room.recipe.d) * 5 + dz); app.lastRefusal = { what: 'room.move', room: c.room.id, hit: c.hit.id, at: Date.now() }; }
    app.moveBy(g.things, dx, dz, { dy, ys, at, riders: g.riders });
  }

  // (tests) the share of a thing, as drawn, that a box of client pixels [x0, y0, x1, y1] holds: what selectBox weighs
  app.marqueeShare = (id, [x0, y0, x1, y1]) => { const w = world(), r = w.recs.get(id); if (!r) return null; const skip = (o) => !!(o.userData.halo || o.userData.pickPad); return MQ.thingShare(MQ.boxFrame(app.main, canvas.getBoundingClientRect(), Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)), r, MQ.boundsFast(r, skip), skip); };
  // marquee: things MOSTLY inside the box (MARQUEE_MOST of them as drawn, marquee.js; Harry 2026-11-03), at the current
  // granularity (rooms and buildings at the overview detent), folded up onto what they sit on (app.foldUp)
  function selectBox(m) {
    const t0 = performance.now();
    const x0 = Math.min(m.x, m.x1), x1 = Math.max(m.x, m.x1), y0 = Math.min(m.y, m.y1), y1 = Math.max(m.y, m.y1);
    const w = world(), ids = [], F = MQ.boxFrame(app.main, canvas.getBoundingClientRect(), x0, y0, x1, y1);
    const skip = (o) => !!(o.userData.halo || o.userData.pickPad); // (what boundsOf leaves out)
    const overview = app.overview(), units = new Map(); // (overview) a building, or a room on its own -> [inside, all]
    for (const [id, r] of w.recs) {
      const e = r.entity;
      if (overview ? e.kind !== 'room' : !(e.kind === 'object' || e.kind === 'token')) continue;
      if (w.cutHides(e)) continue; // a box never takes what the cut hides
      if (overview) { // a building is taken by the share of all its drawn rooms that is in the box, a room on its own by its own
        const u = e.building || id, acc = units.get(u) || [0, 0], c = e.recipe, ry = HT.roomY(c); units.set(u, acc);
        MQ.addRect(F, acc, c.x * 5, c.z * 5, (c.x + c.w) * 5, (c.z + c.d) * 5, ry); continue;
      }
      if (MQ.thingShare(F, r, MQ.boundsFast(r, skip), skip) < MQ.MARQUEE_MOST) continue;
      // ... nor what a floor, the ground or a roof hides (Harry 2026-10-06: a box dragged on lv 2 gathered the things
      // of lv 1 under its floor, drawn or not): world.inSight, asked only of the things already inside the box
      if (!w.inSight(r, app.main.camera)) continue;
      ids.push(id);
    }
    for (const [u, [a, all]] of units) if (all > 0 && a / all >= MQ.MARQUEE_MOST) ids.push(u);
    app.lastMarquee = { ms: performance.now() - t0, ...F.stats, took: ids.length, box: [x0, y0, x1, y1] }; // (tests: the cost)
    // floor tiles come along only when the box holds nothing else (sweeping a furnished room picks the furniture)
    const notTiles = ids.filter(id => !isTile(app.ent(id))), took = [...new Set(notTiles.length ? notTiles : ids)];
    // ... and what the box takes folds up (Harry 2026-11-02, from Nick's note): the desk, not the things on it, when the box
    // holds both; only the things on it when it holds just those. Shift adds, then folds, so the order of the boxes is no matter.
    app.select(app.foldUp(m.shift ? [...new Set([...app.sel, ...took])] : took));
  }

  // ---------- wheel, keys that belong to gestures ----------
  // ONE rotate behaviour for every rotate input (Harry 2026-10-04): free camera rotation, yaw and pitch, the pitch kept
  // above the floor, at the same rates from every input. Middle-drag and Option-drag go through GrabCamera's own orbit
  // grab (grabView); Option + two-finger scroll, Safari's two-finger rotate and Q/E/PageUp/PageDown use rotateView.
  // WHERE IT PIVOTS: on the ground point at the CENTRE OF THE VIEW the gesture is in, the main view's or the PiP's own
  // (Harry 2026-11-02, from Nick's note: "when he rotates the camera, it rotates from mouse center rather than center of
  // screen"). That replaces the rule of 2026-10-04: the ground point under the pointer where the gesture STARTED, stayed
  // put on screen, exactly the tuner's and Map Garden's middle-drag, "no fixed orbit centre". GrabCamera always looks at
  // its focus, so the point at the centre of a view IS that view's focus, and turning without pinning anything turns
  // about it. So there is no anchor to take, none to go stale (zoom to the cursor with Q held moves the pivot with the
  // view, it is not pulled back) and nothing to lose when the middle of the view looks at no ground: the horizon turns
  // about the focus like everything else, which was the old rule's own fallback. The tuner keeps its own rule.
  // TOUCH IS NOT PART OF THIS: fingers hold the world, so a twist or a tilt stays on the fingers' midpoint (twoMove).
  // Going back to the rule of 2026-10-04 is this one line: true, and every input below follows it.
  const ROTATE_ON_POINTER = false;
  const pivotAt = (x, y, V = app.main) => ({ anchor: V.grab.groundAt(x, y), x, y });
  const rotatePivot = (x, y, V = app.main) => ROTATE_ON_POINTER ? pivotAt(x, y, V) : { anchor: null, x, y }; // (x, y stay the pointer's: Safari's pinch zooms there)
  function grabView(V, x, y, mode) { V.grab.beginGrab(x, y, mode); if (mode === 'orbit') V.grab.grab.anchor = rotatePivot(x, y, V).anchor; }
  // every rotate input that isn't GrabCamera's own orbit drag (Option-scroll, Safari's rotate gesture, Q/E) comes through
  // here, so the player's Settings › Me › Controls rotate speed and invert apply to all of them (the orbit drag gets them in
  // surfaces/settings.js)
  const rotK = () => { const p = app.prefs; return p ? (p.rotateSpeed ?? 1) * (p.invertRotate ? -1 : 1) : 1; };
  function rotateView(p, dyaw, dpitch, V = app.main) {
    const k = rotK(); dyaw *= k; dpitch *= k;
    const G = V.grab;
    G.yaw = (G.yaw + dyaw + 540) % 360 - 180;
    G.pitch = THREE.MathUtils.clamp(G.pitch + dpitch, G.minPitch, 89.5);
    G.update();
    if (p?.anchor) G.pinTo(p.anchor, p.x, p.y);
  }
  app.rotateView = rotateView;

  // TWO FINGERS (2026-10-24, a phone: docs/UI.md "On a phone"), the maps apps' standard (Google Maps, Apple Maps):
  //   spread / pinch      zoom about the fingers, and the pair drags the map (as before: GrabCamera.pinchMove)
  //   twist               turns the view (yaw) about the point between the fingers, once the pair has turned TWIST_DEG
  //   both up or down     side by side, moving together, neither spreading nor turning: TILT (pitch), never below the floor
  // The gesture is read once, from the first few pixels, and keeps that reading until the fingers lift (a tilt never
  // zooms; a pinch never tilts). Nothing moves until it is read (a few pixels). Rates and the invert come from
  // Settings ▸ Controls, as for every other rotate (rotateView).
  const TWO_PX = 10, TWIST_DEG = 10, TILT_PX = 12;
  const angOf = (a, b) => Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  const angDiff = (p, q) => ((p - q + 540) % 360) - 180;
  const midOf = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  function twoStart() {
    const [a, b] = [...touches.values()], mid = midOf(a, b);
    app.main.rule = 'free';
    app.main.grab.pinchStart();
    g = { kind: 'pinch', a0: { ...a }, b0: { ...b }, ang0: angOf(a, b), ang: angOf(a, b), spread0: Math.hypot(b.x - a.x, b.y - a.y), mid0: mid, last: mid, lock: null, twist: false };
    app.twoFinger = { lock: null, yaw: app.main.grab.yaw, pitch: app.main.grab.pitch, dist: app.main.grab.dist }; // (tests)
  }
  function twoMove() {
    const [a, b] = [...touches.values()]; if (!a || !b) return;
    const G = app.main.grab, mid = midOf(a, b), ang = angOf(a, b), spread = Math.hypot(b.x - a.x, b.y - a.y);
    if (!g.lock) {
      const dA = [a.x - g.a0.x, a.y - g.a0.y], dB = [b.x - g.b0.x, b.y - g.b0.y];
      const sideBySide = Math.abs(g.b0.x - g.a0.x) > Math.abs(g.b0.y - g.a0.y);
      const together = Math.sign(dA[1]) === Math.sign(dB[1]) && Math.min(Math.abs(dA[1]), Math.abs(dB[1])) > TILT_PX && Math.abs(dA[1]) > 1.5 * Math.abs(dA[0]) && Math.abs(dB[1]) > 1.5 * Math.abs(dB[0]);
      const steady = Math.abs(spread - g.spread0) < Math.max(14, g.spread0 * 0.12) && Math.abs(angDiff(ang, g.ang0)) < TWIST_DEG * 0.8;
      if (sideBySide && together && steady) g.lock = 'tilt';
      else if (Math.abs(spread - g.spread0) > TWO_PX || Math.abs(angDiff(ang, g.ang0)) > TWIST_DEG * 0.8 || Math.hypot(mid.x - g.mid0.x, mid.y - g.mid0.y) > (sideBySide ? 2.5 : 1) * TWO_PX) g.lock = 'pinch';
      else return; // not read yet: nothing moves
      if (g.lock === 'tilt') g.pivot = pivotAt(g.mid0.x, g.mid0.y);
      else G.pinchStart(); // (from here, so the deadband does not jump)
      g.last = g.lock === 'tilt' ? g.mid0 : mid; g.ang = ang;
      if (app.twoFinger) app.twoFinger.lock = g.lock;
    }
    if (g.lock === 'tilt') rotateView(g.pivot, 0, (mid.y - g.last.y) * 0.3);
    else {
      if (G.pinch) G.pinchMove();
      if (!g.twist && Math.abs(angDiff(ang, g.ang0)) > TWIST_DEG) g.twist = true;
      if (g.twist && G.pinch?.anchor) rotateView({ anchor: G.pinch.anchor, x: mid.x, y: mid.y }, angDiff(ang, g.ang), 0); // (the map turns WITH the fingers)
    }
    g.last = mid; g.ang = ang;
    app.refresh?.();
  }
  let lastPtr = null;
  // (on the window, not the canvas: the pointer may be over a room label or another overlay when Q / E is pressed. Only
  // ROTATE_ON_POINTER reads it now; with the canvas alone it was wherever the pointer last crossed bare canvas)
  addEventListener('pointermove', (ev) => { lastPtr = [ev.clientX, ev.clientY]; }, true);

  // The wheel, mouse or trackpad (Harry 2026-10-04, on a MacBook with no mouse; re-done 2026-10-06 after "mouse wheel
  // scroll pans up and down instead of zooming" in Chrome). Browsers deliver a trackpad's two-finger movement and pinch
  // as wheel events too, so they are told apart, per gesture, in wheel.js (the table of signatures is there):
  //   ctrlKey              a pinch (Chrome, Firefox, Edge on a Mac; also Ctrl+wheel)      → zoom at the cursor
  //   trackpad scroll      → PAN (Figma, Maps); with Option/Alt held → ORBIT (never below the floor)
  //   mouse wheel          → zoom at the cursor
  // Settings ▸ Controls ▸ Scroll wheel (auto / zoom / pan) overrules the guess.
  const wheelKind = makeWheelClassifier({ mode: () => app.prefs?.wheel || 'auto' });
  app.wheelClassifier = wheelKind;
  const classify = (ev) => { const kind = wheelKind.classify(ev, performance.now()); if (kind === 'trackpad') app.trackpad = true; return kind; };
  app.wheelLog = [];
  let wheelPivot = null;
  let wheelLatch = null; // a wheel or trackpad sequence stays with the view it started in until ~150 ms of quiet
  const onWheel = (ev) => {
    ev.preventDefault(); if (!app.main) return;
    const now = performance.now();
    if (!wheelLatch || now - wheelLatch.at > 150 || !app.views.includes(wheelLatch.view)) wheelLatch = { view: inPip(ev) && app.pip ? app.pip : app.main };
    wheelLatch.at = now;
    const V = wheelLatch.view;
    if (V === app.main) app.main.rule = 'free'; else { app.library?.touched(); if (V.rule === 'follow') V.rule = 'free'; }
    const G = V.grab, cx = ev.clientX, cy = ev.clientY;
    let did;
    if (ev.ctrlKey) { G.zoomAt(cx, cy, Math.exp(Math.max(-60, Math.min(60, ev.deltaY)) * 0.01)); did = 'zoom'; }
    else if (classify(ev) === 'trackpad') {
      if (ev.altKey) { // rotate (the same rates as a drag; the pivot is taken when this scroll gesture begins)
        const now = performance.now();
        if (!wheelPivot || now - wheelPivot.at > 350 || wheelPivot.view !== V) wheelPivot = { ...rotatePivot(cx, cy, V), view: V };
        wheelPivot.at = now;
        rotateView(wheelPivot, -ev.deltaX * 0.4, ev.deltaY * 0.3, V);
        did = 'orbit';
      } else { G.beginGrab(cx, cy, 'pan'); G.dragTo(cx - ev.deltaX, cy - ev.deltaY); G.endGrab(); did = 'pan'; }
    } else { G.zoomAt(cx, cy, ev.deltaY > 0 ? 1 / 0.9 : 0.9); did = 'zoom'; }
    app.wheelLog.push(did); if (app.wheelLog.length > 50) app.wheelLog.shift();
    app.wheelView = V === app.main ? 'main' : 'pip';
    app.refresh();
  };
  canvas.addEventListener('wheel', onWheel, { passive: false });
  // (and over a room or building label, which is DOM over the canvas: the wheel zoomed nothing there, and the labels
  // are big. 2026-10-06)
  const labelLayer = document.getElementById('labels');
  labelLayer?.addEventListener('wheel', (ev) => { if (!ev.target.closest?.('.rlabel.editing')) onWheel(ev); }, { passive: false });
  labelLayer?.addEventListener('contextmenu', (ev) => ev.preventDefault());
  // Safari on a Mac: pinch and two-finger rotate arrive as gesture events (scale and rotation, cumulative)
  let gest = null;
  canvas.addEventListener('gesturestart', (ev) => { ev.preventDefault(); if (!app.main || touches.size) return; /* (iOS Safari sends these for two fingers on the glass too: the pointers above have them) */ const V = inPip(ev) && app.pip ? app.pip : app.main; if (V !== app.main) app.library?.touched(); gest = { scale: 1, rotation: 0, V, pivot: rotatePivot(ev.clientX, ev.clientY, V) }; });
  canvas.addEventListener('gesturechange', (ev) => {
    ev.preventDefault(); if (!app.main || !gest) return;
    const G = gest.V.grab;
    if (ev.scale > 0 && gest.scale > 0) G.zoomAt(gest.pivot.x, gest.pivot.y, gest.scale / ev.scale);
    rotateView(gest.pivot, -(ev.rotation - gest.rotation), 0, gest.V);
    Object.assign(gest, { scale: ev.scale, rotation: ev.rotation }); if (gest.V === app.main) app.main.rule = 'free'; app.refresh();
  });
  canvas.addEventListener('gestureend', (ev) => { ev.preventDefault(); gest = null; });
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault()); // right-click menus are tabled (Harry 2026-10-02)
  const held = new Map(); // key -> pivot taken when it went down
  const RATE = { q: [55, 0], e: [-55, 0], pageup: [0, 40], pagedown: [0, -40] };
  addEventListener('keydown', (ev) => {
    if (ev.code === 'Space' && !ev.target.closest?.('input, textarea')) { space = true; canvas.classList.add('panning'); }
    if (app.main && !ev.target.closest?.('input, textarea, [contenteditable]')) {
      const k = ev.key.toLowerCase();
      if (RATE[k] && !ev.ctrlKey && !ev.metaKey && !held.has(k) && !app.tray?.takesKeys('build') && !app.tray?.takesKeys('pawns')) { /* an open Build or Pawns menu owns letters (a pinned one: only under the pointer) */ const r = canvas.getBoundingClientRect(); held.set(k, rotatePivot(...(lastPtr || [r.left + r.width / 2, r.top + r.height / 2]))); app.main.rule = 'free'; }
    }
  });
  addEventListener('keyup', (ev) => { if (ev.code === 'Space') { space = false; canvas.classList.remove('panning'); } held.delete(ev.key.toLowerCase()); });
  addEventListener('blur', () => held.clear());
  app.on((what, dt) => { if (what !== 'frame' || !held.size || !app.main) return; for (const [k, p] of held) rotateView(p, RATE[k][0] * dt, RATE[k][1] * dt); });
  app.spaceHeld = () => space;
  app.touchState = () => ({ fingers: touches.size, gesture: g?.kind || null }); // (tests)
}
const r2 = (v) => Math.round(v * 100) / 100;
