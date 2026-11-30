// THE PHONE ARRIVAL, IN THE GAME (2026-11-25; docs/UI.md "The phone arrival"). main.js brings this in for a table this
// browser made as a phone's arrival (app.starter: tw.starter.<campaign>, relay/starter.js made it from the starter
// template). Three jobs:
//   THE NUDGE   ONE thing to do, pointed at: a glowing patch of ground and, on it, "Tap here to build a tavern". The tap
//               is the GM's own room tool (app.spawnRoom: the room spins in, the visitor's own act, on their undo); the
//               room is the template's (client/starter/phone.json `nudge`: type, squares, seed: the same tavern for
//               everyone), its pieces fetched in the background once the table is up so it pops in whole. It goes when
//               a room stands on the spot. Nothing else is pointed at, and anything else the visitor does counts too.
//   THE LADDER  first_touch (a finger on the 3D view), first_camera (pan, zoom or turn), first_menu (Build, Pawns or the
//               bar), first_action (placed, moved, built, rolled: core/acts.js, the visitor's own seat), first_building,
//               each once, through client/phone.js (the page's id, ms since the page began to load)
//   THE MOMENT  the first action tells client/phone.js, which asks "Nice. Want this on your computer?" a moment later
import * as THREE from 'three';
import { actOf, builtOf } from '../core/acts.js';

const CELL = 5;
// client/phone.js is ONE module instance with the page's own (index.html loads it as phone.js?v=<build> for a fresh
// arrival): imported here by the very same address, never a second copy (two would each wire the sheet's buttons)
const phoneModule = () => window.twPhone?.install ? Promise.resolve(window.twPhone) : import(`./phone.js?v=${window.TW_V || 'dev'}`).then(() => window.twPhone);
export async function installStarterFlow(app, info) {
  const { install, step } = await phoneModule();
  const P = install({ pg: info.pg, arm: info.arm, table: { campaign: info.campaign, token: app.sync.token }, fresh: !!info.fresh, asked: !!info.asked, handed: info.handed || null }); // (a returning visitor: asked again after this visit's first real action, until a link has gone out)
  const F = app.starterFlow = { info, nudge: null, built: null, steps: () => [...P.steps], warmed: false };
  const N = info.nudge;

  // ---- the ladder: the visitor's hands on the table ----
  const canvas = document.getElementById('c');
  let touchedAt = 0, base = null;
  const mark = () => { touchedAt = performance.now(); };
  canvas?.addEventListener('pointerdown', () => { mark(); step('first_touch'); }, true);
  canvas?.addEventListener('wheel', mark, { passive: true, capture: true });
  canvas?.addEventListener('pointermove', (ev) => { if (ev.buttons || ev.pointerType === 'touch') mark(); }, { passive: true, capture: true });
  const pose = () => { const g = app.main?.grab; return g ? { x: g.focus.x, z: g.focus.z, dist: g.dist, yaw: g.yaw, pitch: g.pitch } : null; };
  const bar = document.getElementById('bar');
  app.on((what, e) => {
    if (what === 'entry') return onEntry(e);
    if (what !== 'frame') return;
    if (!app.loaded?.()) return;
    // the camera: moved by the visitor's own hands (a programmatic glide is not a camera move)
    if (!P.steps.includes('first_camera')) {
      const p = pose(); if (!p) return;
      if (!base) base = p;
      else if (performance.now() - touchedAt < 800) {
        const how = Math.abs(p.dist - base.dist) / base.dist > 0.03 ? 'zoom' : Math.abs(p.yaw - base.yaw) > 1.5 || Math.abs(p.pitch - base.pitch) > 1.5 ? 'rotate' : Math.hypot(p.x - base.x, p.z - base.z) > 0.75 ? 'pan' : null;
        if (how) step('first_camera', how);
      } else base = p;
    }
    if (!P.steps.includes('first_menu')) { const m = app.build?.isOpen ? 'build' : app.pawns?.isOpen ? 'pawns' : bar?.classList.contains('open') ? 'bar' : null; if (m) step('first_menu', m); }
    nudgeFrame();
  });
  // the visitor's own seat did something real: the ladder, and the moment (client/phone.js asks after it)
  function onEntry(e) {
    if (!e || e.by !== app.me() || e.undoOf) return;
    const k = actOf(e.type, e.args);
    if (k) { step('first_action', k); P.moment?.(k); F.acted ??= k; }
    const b = builtOf(e.type, e.args);
    if (b) { step('first_building', b); F.built ??= b; }
  }

  // ---- the nudge ----
  let glow = null, label = null, worldOf = null, gone = !N, size = null;
  const spot = N && { x0: N.x * CELL, z0: N.z * CELL, x1: (N.x + N.w) * CELL, z1: (N.z + N.d) * CELL, cx: (N.x + N.w / 2) * CELL, cz: (N.z + N.d / 2) * CELL };
  const taken = () => Object.values(app.entities?.() || {}).some(r => r.kind === 'room' && r.recipe && r.recipe.x < N.x + N.w && N.x < r.recipe.x + r.recipe.w && r.recipe.z < N.z + N.d && N.z < r.recipe.z + r.recipe.d);
  function show() {
    const w = app.worldOf?.(app.area()); if (!w?.scene) return false;
    worldOf = w;
    glow = new THREE.Group(); glow.name = 'starter-nudge';
    const W = spot.x1 - spot.x0, D = spot.z1 - spot.z0;
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.22, depthWrite: false }));
    fill.rotation.x = -Math.PI / 2; fill.position.set(spot.cx, 0.06, spot.cz); fill.renderOrder = 5;
    const pts = [[spot.x0, spot.z0], [spot.x1, spot.z0], [spot.x1, spot.z1], [spot.x0, spot.z1]];
    const bars = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.9, depthWrite: false });
    for (let i = 0; i < 4; i++) { const [a, b] = [pts[i], pts[(i + 1) % 4]], len = Math.hypot(b[0] - a[0], b[1] - a[1]); const m = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.6, 0.6), mat); m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(b[1] - a[1], b[0] - a[0]); m.position.set((a[0] + b[0]) / 2, 0.08, (a[1] + b[1]) / 2); m.renderOrder = 6; bars.add(m); }
    glow.add(fill, bars); w.scene.add(glow); glow.userData = { fill, mat };
    label = document.createElement('button'); label.type = 'button'; label.id = 'starterNudge'; label.className = 'starter-nudge';
    label.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 12-8.5 8.5a2.12 2.12 0 1 1-3-3L12 9"/><path d="M17.64 15 22 10.64"/><path d="m20.91 11.7-1.25-1.25c-.6-.6-.93-1.4-.93-2.25v-.86L16.01 4.6a5.56 5.56 0 0 0-3.94-1.64H9l.92.82A6.18 6.18 0 0 1 12 8.4v1.56l2 2h2.47l2.26 1.91"/></svg><span>Tap here to build a ${N.label || 'tavern'}</span>`;
    label.addEventListener('click', (ev) => { ev.stopPropagation(); build(); });
    label.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); mark(); step('first_touch'); }); // (it stands on the view: a finger on it is a touch of the table, but not a drag of the camera)
    (document.getElementById('app') || document.body).append(label);
    F.nudge = { shownAt: Math.round(performance.now()), spot: { ...spot } };
    return true;
  }
  function hide() { gone = true; if (glow) { worldOf?.scene.remove(glow); glow.traverse(o => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); glow = null; } label?.remove(); label = null; if (F.nudge) F.nudge.goneAt = Math.round(performance.now()); }
  function build() {
    if (gone || taken()) return hide();
    const id = app.spawnRoom(N.type, N.x, N.z, N.w, N.d, N.seed);
    F.nudge.room = id || null; F.nudge.tappedAt = Math.round(performance.now());
    hide();
  }
  function nudgeFrame() {
    if (gone || !N) return;
    if (!glow) { if (app.area() && app.worldOf?.(app.area())) { if (taken()) { hide(); return; } show(); warm(); } return; }
    if (worldOf !== app.worldOf?.(app.area())) { glow.visible = false; label.hidden = true; return; } // (another area)
    if (taken()) { hide(); return; }
    const t = performance.now() / 1000, k = 0.5 + 0.5 * Math.sin(t * 2.6);
    glow.userData.fill.material.opacity = 0.14 + 0.16 * k; glow.userData.mat.opacity = 0.55 + 0.4 * k; glow.visible = true;
    if (!size?.width) size = label.getBoundingClientRect(); // (measured once: no layout read every frame)
    const s = app.screenOf(spot.cx, spot.cz), r = size, sheet = parseFloat(document.documentElement.style.getPropertyValue('--tw-sheet')) || 0; // (set inline by client/phone.js: no style recalc in a frame)
    const y = Math.min(s.y, innerHeight - sheet - r.height / 2 - 8), on = s.x > -40 && s.x < innerWidth + 40 && s.y > 40 && s.y < innerHeight + 40;
    label.hidden = !on; label.style.transform = `translate(${Math.round(s.x - r.width / 2)}px, ${Math.round(y - r.height / 2)}px)`;
  }
  // the room's pieces, fetched while the visitor looks around (a warm world nobody sees: main.js warmRoom)
  function warm() { if (F.warmed || !N) return; F.warmed = true; setTimeout(() => { try { app.warmRoom?.({ type: N.type, x: N.x, z: N.z, w: N.w, d: N.d, seed: N.seed }); } catch (e) { console.warn('starter warm', e); } }, 600); }
  F.hideNudge = hide; F.build = build; // (tests)
  return F;
}
