// AREA EXITS ON THE TABLE (2026-11-27; core/exits.js holds the rules, client/exitfx.js draws the arrow; docs/UI.md
// "Area exits"). Harry: "It's a way to move between areas: if you drop your pawn onto it, it goes to a different area, a
// different full map." What the GM and the players SEE and PRESS:
//
// 1. THE CHIP. Over each exit's arrow, a label of the table's own UI (the room labels' family): "To New Jack City" and
//    that area's picture when it has one. The GM's chip of a hidden exit wears the hidden look; one that leads nowhere
//    says "Exit · leads nowhere"; locked and GM-only say so. A player's chip names the area only when it is one she can
//    see (the relay sends her nothing more). The chips never take the pointer: a pawn dropped on one lands on the arrow.
// 2. MAKING ONE, place first, link second (Harry 2026-11-29): Build ▸ "Area exit" (or the bar: "area exit to New Jack
//    City") puts the arrow on the pointer at once (it points out of the map; R turns it); a click puts it down and the
//    "Leads to" menu opens at the arrow (the areas, "Same area"); then "Place the way back" (that area comes up with the
//    return arrow on the pointer: a PAIR, arrivals landing beside the way back), "One-way" (that area's entrance) or
//    "Place where they arrive" (2026-11-29: one-way, with its own landing circle there; section 5).
//    A click on an exit that is already there pairs with it. Each end is its own undo in its own area; an undone far end
//    leaves the near one leading to its area's entrance (core/exits.js destOf). Unanswered: an unlinked "To …?".
// 3. USING IT: drop = go. A pawn moved onto an exit (dragged, the arrow keys, the bar) by anyone who may move it goes
//    where it leads, at once: one `travel` with `via` (the relay works out where it arrives), the mover's view going with
//    it as for Send to area. An exit set to "Ask first" offers "Go to <area>" beside the pawn instead (the conditional
//    button the falls use, then its line in the chat). A tap on an exit a pawn of yours stands on offers it too (a phone).
//    The pawn's ☰ has "Go to <area>" while it stands on one. An exit the seat may not use says why (locked; the GM only).
// 4. SETTINGS (GM): the ring's main buttons Leads to, Turn, Resize, Pin; ☰ ▸ Where it goes (one-way / two-way, go to the
//    other end, unlink; a one-way exit's landing: place it, or use the area entrance) · Who can use it (everyone / GM only /
//    locked, ask first, hidden) · Colour.
// 5. THE AREA ENTRANCE (2026-11-29; core/travel.js) and a one-way exit's LANDING: the GM-only circles, their chips, Reset to
//    default spot, "move the area entrance" on the pointer, and the landing placed from the exit's choice step.
import { newId } from '../../core/ids.js';
import * as EX from '../../core/exits.js';
import { icon } from '../icons.js';
import { levelLabel, levelAt, levelFloor } from '../../core/height.js';
import { isEntrance, isLanding, isArrivalMark, entranceOf, defaultEntrance, MARK_DIMS, LANDING_PLACE } from '../../core/travel.js';
const levelLabel_ = (y) => levelLabel(levelAt(y || 0));

const OFFER_MS = 10000, KEY = 'exit-go';
const TINTS = [['slate', EX.EXIT_COLOR], ['sage', '#8fb59a'], ['sand', '#c8b685'], ['rose', '#c79595'], ['lilac', '#a99bd0'], ['steel', '#a3a9b2']];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const r2 = (v) => Math.round(v * 100) / 100;

export function exitsSurface(R, app) {
  const C = () => app.sync.campaign;
  const areaOf = (id) => C()?.areas.find(a => a.id === id) || null;
  const gmView = () => app.gm() && !app.fog?.preview?.();
  // where an exit leads, as this seat knows it: { area, name, same } or null
  const leadsTo = (e, here = app.area()) => { const a = e?.exit?.to?.area; if (!a) return null; const A = areaOf(a); return A ? { area: a, name: A.name, same: a === here } : null; };
  app.exitLeads = leadsTo;
  const say = (L) => L.same ? `Elsewhere in ${L.name}` : L.name;

  // ---------- 1. the chips ----------
  const layer = document.createElement('div'); layer.id = 'exitChips'; layer.setAttribute('aria-hidden', 'true');
  (document.getElementById('app') || document.body).append(layer);
  const chips = new Map(); // exit id -> { el, key }
  const chipOf = (e, here) => {
    const L = leadsTo(e, here), gm = gmView(), use = EX.exitUse(e);
    if (!L && !gm) return null;
    const pic = L && !L.same && areaOf(L.area)?.visibility !== 'hidden' && app.thumbs?.meta?.[L.area] ? app.thumbs.url?.(L.area) : null;
    const state = use === 'locked' ? 'locked' : use === 'gm' && gm ? 'gm only' : '';
    return { text: L ? `To ${say(L)}` : 'To …?', pic, hidden: gm && !!e.hidden, nowhere: !L, state, tint: EX.exitColor(e) };
  };
  // THE CIRCLES' CHIPS (2026-11-29; core/travel.js): "Entrance", and a one-way exit's landing "Arrival · from <area>" (or
  // "not in use" once its exit leads elsewhere, when that is known here). The GM's view only: players are never sent them.
  const markChipOf = (e) => {
    if (!gmView()) return null;
    const pic = app.paintedIcon?.(isEntrance(e) ? 'entrance' : 'exit.landing') || null;
    if (isEntrance(e)) return { text: 'Entrance', pic, mark: 'entrance', gmOnly: true, tint: EX.EXIT_COLOR };
    const L = e.landing, src = L && areaOf(L.area), ex = L && app.sync.view?.(L.area)?.entities?.[L.exit], unused = !!src && !!app.sync.view?.(L.area) && ex?.exit?.to?.landing !== e.id;
    return { text: unused ? 'Arrival · not in use' : src ? `Arrival · from ${src.name}${L.area === app.area() ? ' (here)' : ''}` : 'Arrival', pic, mark: 'landing', nowhere: unused, gmOnly: true, tint: EX.EXIT_COLOR };
  };
  app.exitChips = () => [...chips].map(([id, c]) => ({ id, text: c.el.querySelector('.xt')?.textContent || '', shown: !c.el.hidden, box: c.el.hidden ? null : (({ left, top, width, height }) => [left, top, width, height].map(n => Math.round(n)))(c.el.getBoundingClientRect()) })); // (tests)
  app.on((what) => {
    if (what !== 'frame') return;
    const here = app.area(), w = here && app.main ? app.worldOf(here) : null;
    const want = new Set();
    if (w) {
      const cam = app.main.camera, cv = document.getElementById('c'), rc = cv.getBoundingClientRect(), pip = app.pip && document.getElementById('pipFrame')?.getBoundingClientRect();
      for (const r of w.recs.values()) {
        const e = r.entity; if (!EX.isExit(e) && !isArrivalMark(e)) continue;
        const c = isArrivalMark(e) ? markChipOf(e, here) : chipOf(e, here); if (!c) continue;
        want.add(e.id);
        let ch = chips.get(e.id);
        const key = JSON.stringify(c);
        if (!ch) { ch = { el: document.createElement('div'), key: '' }; ch.el.className = 'exitchip'; layer.append(ch.el); chips.set(e.id, ch); }
        if (ch.key !== key) {
          ch.key = key;
          ch.el.className = `exitchip${c.hidden ? ' hid' : ''}${c.nowhere ? ' nowhere' : ''}${c.mark ? ` mark ${c.mark}` : ''}`;
          ch.el.style.setProperty('--xt', c.tint);
          ch.el.innerHTML = `${c.pic ? `<img src="${esc(c.pic)}" alt="">` : `<span class="xi">${icon(c.nowhere ? 'map-pin' : c.mark ? 'log-in' : 'log-out', 15)}</span>`}<span class="xt">${esc(c.text)}</span>${c.gmOnly ? `<span class="xs">${icon('eye-off', 12)}GM only</span>` : ''}${c.state ? `<span class="xs">${icon(c.state === 'locked' ? 'lock' : 'shield', 12)}${esc(c.state)}</span>` : ''}${c.hidden ? `<span class="xs">${icon('eye-off', 12)}hidden</span>` : ''}`;
        }
        const [fx, fz] = EX.exitFront(e), back = isArrivalMark(e) ? MARK_DIMS[2] * 0.62 : ((e.dims || EX.EXIT_DIMS)[2]) * 0.3, p = app.screenOf(e.x - fx * back, e.z - fz * back, app.main, (e.y || 0) + 0.1); // (on the shaft, toward the tail: the head stays clear; a circle's chip sits just outside its back rim, clear of the pawns standing on it)
        const seen = r.group.visible && !!r.group.parent && !r.asleep && p.x > rc.left && p.x < rc.right && p.y > rc.top && p.y < rc.bottom && !(pip?.width && p.x > pip.left && p.x < pip.right && p.y > pip.top && p.y < pip.bottom);
        if (ch.el.hidden === seen) ch.el.hidden = !seen;
        if (seen) ch.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -50%)`;
        void cam;
      }
    }
    for (const [id, ch] of chips) if (!want.has(id)) { ch.el.remove(); chips.delete(id); }
  });

  // ---------- 3. using it ----------
  // may this seat send this pawn by this exit now? null, or why not (a reason worth a toast), or '' (say nothing)
  const whyNot = (pawn, X) => {
    if (!EX.isExit(X)) return '';
    const use = EX.exitUse(X);
    if (!X.exit.to) return app.gm() ? 'This exit leads nowhere yet (☰ ▸ Leads to…)' : '';
    if (use === 'locked') return 'That exit is locked';
    if (use === 'gm' && !app.gm()) return 'Only the GM may use that exit';
    if (!leadsTo(X)) return '';
    if (!app.canTouch(pawn)) return '';
    return null;
  };
  app.exitWhyNot = whyNot;
  app.exitUnder = (pawn, E = app.entities()) => pawn?.kind === 'token' ? EX.exitAt(E, pawn.x, pawn.z, pawn.y || 0) : null;
  // GO: one travel with `via` (surfaces/areas.js app.travel: the view goes with the pawn, the GM's undo chip, "Opened … ·
  // Undo" when the GM sends a player's pawn into a hidden area)
  app.exitGo = (pawn, X, { follow = true } = {}) => {
    const L = leadsTo(X); if (!L || !pawn) return null;
    cb()?.hide(KEY);
    app.exitLast = { pawn: pawn.id, exit: X.id, to: L.area, at: Date.now() };
    return app.travel([pawn], L.area, app.area(), { follow, via: X.id });
  };
  const cb = () => app.condButtons;
  const stillOn = (d) => { if (d.area !== app.area()) return 'in another area'; const e = app.entities()[d.pawn], X = app.entities()[d.exit]; if (!e) return 'the pawn has gone'; if (!X || !EX.onExit(X, e.x, e.z, e.y || 0)) return 'it is not on the exit now'; return whyNot(e, X) === null ? null : 'it cannot go now'; };
  let lineKind = false; // (registered on first use: this surface is installed before the chat's, for the key map)
  const ensureLineKind = () => { if (lineKind || !app.actionLines) return; lineKind = true; app.actionLines.kind(KEY, { restorable: false, valid: stillOn, run: (d) => { const why = stillOn(d); if (why) return why; app.exitGo(app.entities()[d.pawn], app.entities()[d.exit]); return null; } }); };
  // a pawn on an exit: go at once, or (an exit that asks, a tap) the offer beside it
  app.exitOffer = (pawn, X, { ask = !!X?.exit?.ask, quiet = false } = {}) => {
    const why = whyNot(pawn, X);
    if (why !== null) { if (why && !quiet) app.toast(why, true); return null; }
    if (!ask) { app.exitGo(pawn, X); return 'go'; }
    ensureLineKind();
    const L = leadsTo(X), area = app.area(), d = { area, pawn: pawn.id, exit: X.id }, text = `Go to ${say(L)}`;
    app.exitOffered = { pawn: pawn.id, exit: X.id, text };
    cb()?.hide(KEY);
    cb()?.show(KEY, {
      cls: 'uchip exitgo', icon: 'log-out', text, anchor: [pawn.x, pawn.z, (pawn.y || 0) + 2], area, life: OFFER_MS, doneText: L.same ? 'Moved' : `In ${L.name}`, data: d,
      when: () => !stillOn(d),
      line: { kind: KEY, text: `${pawn.name || 'A pawn'} is at the exit to ${say(L)}`, button: 'Go', data: d },
      run: () => { app.exitGo(app.entities()[d.pawn] || pawn, app.entities()[d.exit] || X); },
    });
    return 'offer';
  };
  // (main.js moveBy) pawns just moved: [{ id, x, z, y, was }]. One that came onto an exit it was not on goes (the first
  // such pawn: several dropped together go one by one, as each is moved onto it)
  app.exits = {
    stepped(moves) {
      const E = app.entities();
      for (const m of moves) {
        const X = EX.exitAt(E, m.x, m.z, m.y || 0); if (!X) continue;
        if (m.was && EX.onExit(X, m.was.x, m.was.z, m.was.y || 0)) continue; // (moving about on it is not stepping onto it)
        const pawn = E[m.id] ? { ...E[m.id], x: m.x, z: m.z, y: m.y || 0 } : null;
        if (pawn) return app.exitOffer(pawn, X);
      }
      return null;
    },
  };
  // A TAP ON AN EXIT (a phone, or a click) while a pawn of mine stands on it: the offer. And a tap on my pawn while it
  // stands on an exit that asks (on a phone the figure covers most of the arrow)
  app.on((what) => {
    if (what !== 'selection' || S) return;
    const sel = app.selected(); if (sel.length !== 1) return;
    if (sel[0].kind === 'token' && app.canTouch(sel[0])) { const X = app.exitUnder(sel[0]); if (X?.exit?.ask) app.exitOffer(sel[0], X, { ask: true, quiet: true }); return; }
    if (!EX.isExit(sel[0])) return;
    const X = sel[0], mine = Object.values(app.entities()).filter(e => e.kind === 'token' && app.canTouch(e) && EX.onExit(X, e.x, e.z, e.y || 0));
    const pawn = mine.find(e => e.owner === app.me()) || mine[0];
    if (pawn) app.exitOffer(pawn, X, { ask: true, quiet: true });
  });

  // ---------- 2. making one: PLACE FIRST, LINK SECOND (Harry 2026-11-29) ----------
  // Build ▸ Area exit puts the arrow on the pointer at once, like any placeable (R turns it, Esc stops). A click puts it
  // down, and the "Leads to" menu opens RIGHT AT the arrow: the areas, and "Same area". An area picked: "Place the way back"
  // (that area comes up with the return arrow on the pointer; a click pairs them) or "One-way" (done: arrivals use that
  // area's entrance). Never answered, the arrow stays, unlinked: the GM sees "To …?", players are not shown it. The
  // bar's "area exit to New Jack City" skips the list. A short hint stands by the pointer (or the arrow) at every step,
  // never under the bar. Leads to on a placed exit's ring opens the same list on the ring, at its button.
  //   S: { step: 'place' | 'pick' | 'how' | 'back' | 'land' | 'entrance', to, from: { area, id } (the near exit), relink }
  //   'land': a one-way exit's own landing on the pointer, in the area it leads to (2026-11-29, Harry: "sure")
  //   'entrance': the area's entrance on the pointer (the bar's "move the area entrance"), its own tool
  let S = null;
  const PLACING = new Set(['place', 'back', 'land', 'entrance']); // (the steps with something on the pointer)
  const hint = document.createElement('div'); hint.id = 'exitHint'; hint.hidden = true; hint.setAttribute('role', 'status');
  const picker = document.createElement('div'); picker.id = 'exitPick'; picker.hidden = true; picker.setAttribute('role', 'menu');
  for (const el of [hint, picker]) (document.getElementById('app') || document.body).append(el);
  picker.addEventListener('mousedown', (ev) => ev.preventDefault());
  picker.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  picker.addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-act]'); if (!b || !S) return; ev.stopPropagation();
    const a = b.dataset.act;
    if (a === 'stop') return app.exitStop(S.step === 'how' ? `One-way: pawns arrive at ${app.areaName(S.to)}'s entrance` : S.relink ? 'Unchanged' : 'The exit stays, not linked yet: Leads to on its ring links it');
    if (a === 'area') return chose(b.dataset.area);
    if (a === 'oneway') { const was = S; app.exitStop(); app.toast(`One-way: pawns arrive at ${app.areaName(was.to)}'s entrance`); return; }
    if (a === 'back') return goThere();
    if (a === 'land') return goThere('land');
  });
  const pickList = (here = app.area()) => (C()?.areas || []).filter(a => a.id !== here);
  const areaPic = (a) => a.visibility !== 'hidden' && app.thumbs?.meta?.[a.id] ? app.thumbs.url?.(a.id) : null;
  const nearExit = () => S?.from && S.from.area === app.area() ? app.entities()[S.from.id] : null;
  const anchorOf = () => { const e = nearExit(); if (e) { const p = app.screenOf(e.x, e.z, app.main, e.y || 0); return { x: p.x, y: p.y, w: 70 }; } return S?.anchor || { x: innerWidth / 2, y: innerHeight / 2, w: 0 }; };
  function place(el, a, dy = -20) { // beside the anchor (right of it, else left), its top level with it, inside the window
    const W = innerWidth, H = innerHeight, r = el.getBoundingClientRect();
    let x = a.x + (a.w || 0) / 2 + 14, y = a.y + dy;
    if (x + r.width > W - 8) x = a.x - (a.w || 0) / 2 - 14 - r.width;
    x = Math.max(8, Math.min(W - 8 - r.width, x)); y = Math.max(8, Math.min(H - 8 - r.height, y));
    el.style.left = `${Math.round(x)}px`; el.style.top = `${Math.round(y)}px`;
    return { x: Math.round(x), y: Math.round(y), w: Math.round(r.width), h: Math.round(r.height), anchor: a };
  }
  const row = (act, label, ic, extra = '', title = '') => `<button data-act="${act}" ${extra} tabindex="-1" title="${esc(title || label)}">${ic}<span>${esc(label)}</span></button>`;
  function renderPicker() {
    const on = !!S && (S.step === 'pick' || S.step === 'how');
    picker.hidden = !on; if (!on) return;
    const pic = (id) => app.paintedIcon?.(id) ? `<img class="xpi" src="${esc(app.paintedIcon(id))}" alt="">` : `<span class="xi">${icon('map', 14)}</span>`;
    if (S.step === 'pick') {
      const here = S.from?.area || app.area(), A = areaOf(here);
      picker.innerHTML = `<div class="xph">${pic('exit.relink')}<b>Leads to</b><span>which area?</span><button data-act="stop" tabindex="-1" title="Not now (Esc)" aria-label="Not now">✕</button></div><div class="xpl">`
        + pickList(here).map(a => row('area', a.name, areaPic(a) ? `<img src="${esc(areaPic(a))}" alt="">` : `<span class="xi">${icon(a.visibility === 'hidden' ? 'eye-off' : 'map', 14)}</span>`, `data-area="${esc(a.id)}" class="${a.visibility === 'hidden' ? 'hid' : ''}"`, a.visibility === 'hidden' ? `${a.name}: hidden from players` : a.name) + (a.visibility === 'hidden' ? '' : '')).join('')
        + (A ? row('area', 'Same area (elsewhere here)', `<span class="xi">${icon('refresh-cw', 14)}</span>`, `data-area="${esc(A.id)}"`, `Another spot in ${A.name}`) : '') + '</div>';
    } else {
      const to = app.areaName(S.to), same = S.to === (S.from?.area || app.area());
      picker.innerHTML = `<div class="xph">${pic('exit.relink')}<b>To ${esc(same ? 'elsewhere here' : to)}</b><button data-act="stop" tabindex="-1" title="One-way (Esc)" aria-label="Close">✕</button></div><div class="xpl">`
        + row('back', same ? 'Place the way back (here)' : `Place the way back in ${to}`, pic('exit.where.twoway'), '', `Two-way: ${same ? 'click' : `${to} comes up;`} click where the return arrow lies`)
        + row('oneway', 'One-way', pic('exit.where.oneway') || '', '', `Done: pawns arrive at ${to}'s entrance`)
        + row('land', same ? 'Place where they arrive (here)' : 'Place where they arrive', pic('exit.landing.place'), '', `One-way, with its own landing: ${same ? 'click' : `${to} comes up;`} click where pawns from this exit arrive (instead of the entrance)`) + '</div>';
    }
    app.exitPickerBox = place(picker, anchorOf());
  }
  // the hint by the pointer (the arrow on it) or by the arrow just placed
  app.on((what) => {
    if (what !== 'frame') return;
    const on = !!S && PLACING.has(S.step) && !!app.mode?.exit;
    if (hint.hidden === on) hint.hidden = !on;
    if (!on) return;
    const text = S.step === 'place' ? (S.to ? `Area exit to ${app.areaName(S.to)}: click where it lies · R turns it · Esc stops` : 'Area exit: click where it lies · R turns it · Esc stops')
      : S.step === 'land' ? `Where pawns from ${app.areaName(S.from.area)} arrive: click where they land · R turns them · Esc: the area entrance`
      : S.step === 'entrance' ? 'The area entrance: click where pawns arrive · R turns them · Esc stops'
      : `The way back to ${app.areaName(S.from.area)}: click where it lies · Esc: one-way`;
    const shown = app.mode?.ghostBad ? `No floor here on ${levelLabel_(app.level ?? 0)}: move onto a floor of this level` : text;
    if (hint.textContent !== shown) hint.textContent = shown;
    hint.classList.toggle('bad', !!app.mode?.ghostBad);
    const g = app.modes.ghostInfo?.(), y = app.mode?.ghostY ?? (app.level || 0);
    const p = g?.visible ? app.screenOf(g.x, g.z, app.main, y) : { x: innerWidth / 2, y: innerHeight * 0.7 };
    // (2026-11-29) under the tool cursor's badge when it rides the pointer (cursor.js: "Area exit", "Where they arrive"),
    // never over it; its anchor is still the pointer
    const tc = document.getElementById('toolCursor'), tr = tc && !tc.hidden ? tc.getBoundingClientRect() : null;
    app.exitHintBox = tr?.width ? { ...place(hint, { x: tr.left - 14, y: tr.bottom + 6, w: 0 }, 0), anchor: { x: p.x, y: p.y, w: 90 } } : place(hint, { x: p.x, y: p.y, w: 90 }, 26);
  });
  function render() { renderPicker(); if (!S) hint.hidden = true; }
  app.exitMaking = () => S && { step: S.step, to: S.to, from: S.from, relink: S.relink };
  app.exitStop = (msg) => { if (!S) return; S = null; render(); if (app.mode?.exit) app.modes.cancel(); if (msg) app.toast(msg); };
  const oneWayWord = (st) => st.step === 'back' || st.step === 'land' ? `One-way: pawns arrive at ${app.areaName(st.to)}'s entrance` : 'Stopped';
  const escStop = () => { if (!S) return false; const b = picker.hidden ? null : picker.querySelector('button[data-act="stop"]'); if (b) b.click(); else app.exitStop(oneWayWord(S)); return true; };
  function enterMode() {
    if (!S || !PLACING.has(S.step) || !app.main || !app.sync.view(app.area())) return;
    const mark = S.step === 'land' ? 'landing' : S.step === 'entrance' ? 'entrance' : null;
    app.modes.place(mark ? { id: 'mark', name: mark === 'landing' ? 'Where they arrive' : 'Area entrance', place: 'floor', mark, rot0: S.rot0 } : { id: 'exit', name: 'Area exit', place: 'floor', exit: true }, {});
    if (!app.mode) { S = null; render(); return; }
    app.mode.exit = true; app.mode.keep = true;
    app.mode.onCancel = () => { if (S && app.area() === S.modeArea) { const was = S; S = null; render(); app.toast(oneWayWord(was)); } };
    S.modeArea = app.area(); render();
  }
  const ensureEsc = () => { if (!app.escapeStack?.includes(escStop)) app.escapeStack?.push(escStop); };
  // A NEW EXIT: the arrow on the pointer now. to: an area id (the bar's "area exit to …"): placing it skips the list
  app.exitStart = (to = null, { relink = null } = {}) => {
    if (!app.can('object')) return null;
    if (relink) return app.exitLeadsTo(relink);
    if (app.mode) app.modes.cancel();
    S = { step: 'place', to: to && areaOf(to) ? to : null, from: null, relink: false, modeArea: null };
    ensureEsc(); enterMode();
    return app.exitMaking();
  };
  // LEADS TO on an exit that is there: the list at its arrow (to: straight to "way back or one-way?")
  app.exitLeadsTo = (e, to = null) => {
    if (!e || !app.can('object')) return null;
    if (app.mode) app.modes.cancel();
    S = { step: 'pick', to: null, from: { area: app.area(), id: e.id }, relink: true, modeArea: null };
    ensureEsc();
    if (to) chose(to); else render();
    return app.exitMaking();
  };
  // a one-way exit's own landing goes with its link (Leads to elsewhere, Unlink, Use the area entrance): it is deleted in its
  // own area, its own undo there (2026-11-29)
  const dropLanding = (e) => { const t = e?.exit?.to; if (!t?.landing) return null; return t.area === app.area() ? { type: 'object.delete', args: { id: t.landing } } : (app.sync.submitRaw({ type: 'object.delete', area: t.area, args: { id: t.landing } }), null); };
  app.exitDropLanding = dropLanding;
  function chose(area) {
    if (!S || !areaOf(area) || !S.from) return;
    { const e0 = S.from.area === app.area() ? app.entities()[S.from.id] : null, op = e0 ? dropLanding(e0) : null; if (op) app.batch([op]); }
    S.to = area;
    setOn(S.from.area, S.from.id, { to: { area } }, true); // (one-way to that area's entrance until the way back is placed)
    S.step = 'how'; render();
  }
  function goThere(step = 'back') {
    S.step = step; render();
    if (S.to !== app.area()) { if (app.mode) app.modes.cancel(); app.setMain(S.to); } else { if (app.mode) { const m = app.mode; m.onCancel = null; app.modes.cancel(); } enterMode(); }
  }
  // keep the arrow on the pointer through the trip to the other area (setMain drops every mode); a tool picked in its
  // place ends the making
  app.on((what) => {
    if (what !== 'refresh' && what !== 'change') return;
    if (!S || !PLACING.has(S.step)) return;
    if (app.mode && !app.mode.exit) { S = null; render(); return; }
    if (!app.mode && app.area() !== S.modeArea && ((S.step !== 'back' && S.step !== 'land') || app.area() === S.to)) enterMode();
  });
  // a change to an exit in another area (its view is not held here: no optimism, the relay answers). object.set's exit is
  // a patch (core/commands.js): only what is sent changes
  const setOn = (area, id, patch, send = false) => { const op = { type: 'object.set', args: { id, exit: patch } }; if (area === app.area()) return send ? app.batch([op]) : op; app.sync.submitRaw({ type: 'object.set', area, args: { id, exit: patch } }); return null; };
  const exitArgs = (p, exit) => ({ id: newId('obj'), name: 'Exit', place: EX.EXIT_PLACE, layer: 'floor', flat: true, pinned: true, x: p.x, y: p.y, z: p.z, rot: r2(p.rot), dims: [...EX.EXIT_DIMS], room: p.room || undefined, exit });
  // (modes.js placeAt, for a place mode with `exit`): the click
  app.exitTool = {
    placeAt(ray, ground, ev) {
      if (!S || !ground) return;
      const here = app.area(), m = app.mode, p = app.modes.placementAt(m.cat, m.size, ray, ground, { rot: m.rot }); if (!p) return;
      if (p.bad) { app.toast(`No floor here on ${levelLabel_(p.y)}: put the exit on a floor of the level in view (or change level)`, true); app.exitRefused = { at: [p.x, p.z, p.y], when: Date.now() }; return; }
      const done = () => { const mm = app.mode; if (mm) { mm.onCancel = null; app.modes.cancel(); } };
      if (S.step === 'place') { // THE ARROW: down, then "Leads to" at it (or, from the bar, straight to "way back or one-way?")
        const a = exitArgs(p, S.to ? { to: { area: S.to } } : {});
        const cid = app.dispatch('object.place', a);
        S.from = { area: here, id: a.id }; app.exitLastPlaced = a.id;
        app.lastExitMade = { cid, near: a.id, area: here, to: S.to };
        done();
        S.step = S.to ? 'how' : 'pick'; requestAnimationFrame(render); // (the arrow is in the view next frame: the menu stands at it)
        return cid;
      }
      if (S.step === 'entrance') { // THE AREA'S ENTRANCE, moved here (its own Turn comes with the pointer's)
        const en = entranceOf(app.entities()); S = null; render(); done();
        if (!en) return null;
        const cid = app.dispatch('object.move', { id: en.id, x: p.x, z: p.z, y: p.y, rot: r2(p.rot) });
        app.toast('The area entrance is here: pawns sent to this area with no spot of their own arrive on it'); app.lastEntranceMove = { cid, x: p.x, z: p.z, y: p.y };
        return cid;
      }
      if (S.step === 'land') { // A ONE-WAY EXIT'S OWN LANDING: here, and the exit leads to it
        const from = S.from, a = { id: newId('obj'), name: 'Arrival', place: LANDING_PLACE, layer: 'floor', flat: true, pinned: true, hidden: true, x: p.x, y: p.y, z: p.z, rot: r2(p.rot), dims: [...MARK_DIMS], landing: { area: from.area, exit: from.id } };
        const ops = [{ type: 'object.place', args: a }], near = setOn(from.area, from.id, { to: { area: here, landing: a.id } }); if (near) ops.push(near);
        const cid = app.batch(ops);
        app.lastExitMade = { ...(app.lastExitMade || {}), cid2: cid, landing: a.id, landArea: here };
        const fromName = app.areaName(from.area); S = null; render(); done();
        app.toast(`One-way: pawns from ${here === from.area ? 'that exit' : fromName} arrive here (not at the entrance)`);
        return cid;
      }
      // THE WAY BACK (or a pairing with an exit already there)
      const from = S.from, hit = app.worldOf(here).pickAll(ray).find(h => EX.isExit(h.entity) && h.entity.id !== from.id);
      const ops = []; let far;
      if (hit) { far = hit.entity.id; ops.push({ type: 'object.set', args: { id: far, exit: { to: { area: from.area, id: from.id } } } }); }
      else { const a = exitArgs(p, { to: { area: from.area, id: from.id } }); far = a.id; ops.push({ type: 'object.place', args: a }); }
      const near = setOn(from.area, from.id, { to: { area: here, id: far } }); if (near) ops.push(near);
      const cid = app.batch(ops);
      app.lastExitMade = { ...(app.lastExitMade || {}), cid2: cid, far, farArea: here, paired: !!hit };
      const fromName = app.areaName(from.area);
      S = null; render(); done();
      app.toast(`Paired: the way back to ${fromName} is ${here === from.area ? 'elsewhere here' : 'here'} (two-way)`);
      return cid;
    },
  };

  // ---------- 4. settings: three short lists on the ring's ☰ (Harry 2026-11-29: "splitting that into 2 subsections") ----------
  //   Where it goes   one-way / two-way, go to the other end, unlink      (Leads to itself is a main button of the ring)
  //   Who can use it  everyone / GM only / locked, ask first, hidden from players
  //   Colour          the six tints (a look, neither where nor who: its own short line)
  const exits = (ctx) => ctx.sel.filter(EX.isExit);
  const oneExit = (ctx) => ctx.sel.length === 1 && EX.isExit(ctx.sel[0]) ? ctx.sel[0] : null;
  const gmExits = (ctx) => ctx.gm && exits(ctx).length > 0 && exits(ctx).length === ctx.sel.length;
  const setAll = (list, patch) => app.batch(list.map(e => ({ type: 'object.set', args: { id: e.id, exit: patch } })));
  const farOf = (e) => e?.exit?.to?.id ? { area: e.exit.to.area, id: e.exit.to.id } : null;
  const farHere = (e) => { const f = farOf(e); return f && f.area === app.area() ? app.entities()[f.id] : null; };
  const isTwo = (e) => { const B = farHere(e); return B ? B.exit?.to?.id === e.id : null; }; // (null: the far end is in another area, not held here)
  app.exitWay = (e, two) => { const f = farOf(e); if (!f) return null; return setOn(f.area, f.id, { to: two ? { area: app.area(), id: e.id } : null }, true) || 'raw'; };
  const areaArg = (text) => { const q = text.trim().toLowerCase(), A = C()?.areas || []; const a = A.find(a => a.name.toLowerCase() === q) || A.find(a => a.name.toLowerCase().includes(q)); return a ? { to: a.id, name: a.name } : null; };
  R.add({ id: 'exit.new', title: 'Area exit (an arrow: pawns dropped on it go to another area)', short: 'Area exit', synonyms: ['exit', 'area exit', 'portal', 'exit to area', 'way out', 'link areas', 'connect areas', 'door to area', 'teleport', 'new exit', 'add exit'], icon: 'log-out', group: 'Build', cls: 'object', when: (ctx) => ctx.gm, run: () => app.exitStart() });
  R.add({ id: 'exit.to', title: 'Area exit to an area', synonyms: ['area exit to', 'exit to', 'portal to'], icon: 'log-out', group: 'Build', cls: 'object', hidden: true, when: (ctx) => ctx.gm,
    parse: (text) => { const m = text.match(/^(?:area\s+)?(?:exit|portal|way)\s+to\s+(.+)$/i); return m ? areaArg(m[1]) : null; },
    chips: (a) => ['area exit', '→', a.name], run: (ctx, a) => a?.to && app.exitStart(a.to) });
  // LEADS TO… (a main button of the exit's ring, with Turn, Resize and Pin): on the ring, the areas open right there at the
  // button (the ring's own sub-menu), then "way back or one-way?" at the arrow; from the bar, the menu at the arrow
  const leadsTiles = (e) => (done) => [...pickList(), ...(areaOf(app.area()) ? [{ ...areaOf(app.area()), same: true }] : [])].map(a => ({ id: `exitto:${a.id}`, label: a.same ? 'Same area' : a.name, title: a.same ? `Another spot in ${a.name}` : `Lead to ${a.name}`, icon: a.same ? 'refresh-cw' : a.visibility === 'hidden' ? 'eye-off' : 'map', hiddenArea: !a.same && a.visibility === 'hidden', ...(!a.same && areaPic(a) && { pic: areaPic(a) }), run: () => { done(); app.exitLeadsTo(e, a.id); } }));
  R.add({ id: 'exit.relink', title: (ctx) => oneExit(ctx)?.exit?.to ? 'Leads to… (pick another area)' : 'Leads to… (pick the area)', short: 'Leads to', synonyms: ['leads to', 'link exit', 'exit destination', 'where it leads', 'change exit', 'pair exit', 'relink'], icon: 'link', group: 'Exit', menu: true, cls: 'object',
    ring: { kinds: ['exit'], slot: 14, opens: 'exitto' }, // (Harry 2026-11-29: four main buttons, Leads to beside Turn, Resize and Pin)
    when: (ctx) => ctx.gm && !!oneExit(ctx),
    run: (ctx) => { const e = oneExit(ctx); if (app.ringMask?.()) app.emit('ring.nest', { key: 'exitto', title: 'Leads to', tiles: leadsTiles(e) }); else app.exitLeadsTo(e); } });
  const linked = (ctx) => { const e = oneExit(ctx); return ctx.gm && farOf(e) && (farOf(e).area !== app.area() || EX.isExit(farHere(e))) ? e : null; };
  R.add({ id: 'exit.where.oneway', title: 'One-way (the other end leads nowhere)', short: 'One-way', synonyms: ['one way', 'one-way exit', 'no way back', 'no return'], icon: 'arrow-up', group: 'Exit', menu: true, cls: 'object',
    when: (ctx) => !!linked(ctx) && isTwo(linked(ctx)) !== false, run: (ctx) => { app.exitWay(oneExit(ctx), false); app.toast('One-way: the other end leads nowhere'); } });
  R.add({ id: 'exit.where.twoway', title: 'Two-way (the other end leads back)', short: 'Two-way', synonyms: ['two way', 'two-way exit', 'both ways', 'way back', 'leads back'], icon: 'refresh-cw', group: 'Exit', menu: true, cls: 'object',
    when: (ctx) => !!linked(ctx) && isTwo(linked(ctx)) !== true, run: (ctx) => { app.exitWay(oneExit(ctx), true); app.toast('Two-way: the other end leads back here'); } });
  R.add({ id: 'exit.where.goto', title: 'Go to the other end (my view)', short: 'Go to the other end', synonyms: ['go to exit', 'other end', 'where does it go'], icon: 'map-pin', group: 'Exit', menu: true, cls: 'object',
    when: (ctx) => ctx.gm && !!oneExit(ctx)?.exit?.to, run: (ctx) => app.exitGoto(oneExit(ctx)) });
  R.add({ id: 'exit.where.unlink', title: 'Unlink (it leads nowhere)', short: 'Unlink', synonyms: ['unlink exit', 'disconnect exit'], icon: 'x', group: 'Exit', menu: true, cls: 'object',
    when: (ctx) => gmExits(ctx) && exits(ctx).some(e => e.exit.to), run: (ctx) => { const drops = exits(ctx).map(dropLanding).filter(Boolean); app.batch([...exits(ctx).map(e => ({ type: 'object.set', args: { id: e.id, exit: { to: null } } })), ...drops]); app.toast('Unlinked (the other end keeps its own link)'); } });
  // A ONE-WAY EXIT'S OWN LANDING (2026-11-29, Harry: "sure"): in Where it goes, "Place where they arrive" (its landing on
  // the pointer in the area it leads to) or, once it has one, "Use the area entrance" (the landing goes)
  const oneWayTo = (ctx) => { const e = oneExit(ctx); return ctx.gm && e?.exit?.to && !e.exit.to.id && !Number.isFinite(e.exit.to.x) && areaOf(e.exit.to.area) ? e : null; };
  R.add({ id: 'exit.where.landing', title: (ctx) => oneWayTo(ctx)?.exit.to.landing ? 'Place where they arrive (again, elsewhere)' : 'Place where they arrive (instead of the area entrance)', short: 'Place where they arrive', synonyms: ['landing', 'where they arrive', 'arrival spot', 'drop point', 'land here', 'exit landing'], icon: 'log-in', group: 'Exit', menu: true, cls: 'object',
    when: (ctx) => !!oneWayTo(ctx), run: (ctx) => app.exitLand(oneWayTo(ctx)) });
  R.add({ id: 'exit.where.entrance', title: (ctx) => `Use the area entrance (${app.areaName(oneWayTo(ctx)?.exit.to.area) || 'there'})`, short: 'Use the area entrance', synonyms: ['use entrance', 'no landing', 'remove landing', 'arrive at entrance'], icon: 'log-in', group: 'Exit', menu: true, cls: 'object',
    when: (ctx) => !!oneWayTo(ctx)?.exit.to.landing, run: (ctx) => { const e = oneWayTo(ctx), op = dropLanding(e); app.batch([{ type: 'object.set', args: { id: e.id, exit: { to: { area: e.exit.to.area } } } }, ...(op ? [op] : [])]); app.toast(`Pawns by this exit arrive at ${app.areaName(e.exit.to.area)}'s entrance again`); } });
  app.exitLand = (e) => {
    if (!e?.exit?.to?.area || !app.can('object')) return null;
    if (app.mode) app.modes.cancel();
    S = { step: 'how', to: e.exit.to.area, from: { area: app.area(), id: e.id }, relink: true, modeArea: null };
    ensureEsc(); goThere('land');
    return app.exitMaking();
  };
  for (const [use, title, ic, word] of [['all', 'Everyone may use it', 'users', 'Everyone may use it'], ['gm', 'Only the GM may use it', 'shield', 'Only the GM may use it'], ['locked', 'Locked (nobody may use it)', 'lock', 'Locked: nobody goes through']])
    R.add({ id: `exit.who.${use}`, title, short: title, synonyms: [use === 'locked' ? 'lock exit' : use === 'gm' ? 'gm only exit' : 'unlock exit', use === 'locked' ? 'close exit' : 'open exit'], icon: ic, group: 'Exit', menu: true, cls: 'object',
      when: (ctx) => gmExits(ctx) && !exits(ctx).every(e => EX.exitUse(e) === use), run: (ctx) => { setAll(exits(ctx), { use }); app.toast(word); } });
  R.add({ id: 'exit.who.ask', toggle: { of: exits, is: (e) => !!e.exit.ask, on: ['Go at once (no question)', 'log-out'], off: ['Ask first ("Go to …?")', 'hand'], mix: 'Ask first' }, synonyms: ['ask first', 'confirm exit', 'offer', 'go at once', 'no question'], group: 'Exit', menu: true, cls: 'object', when: gmExits,
    run: (ctx) => { const on = !exits(ctx).every(e => e.exit.ask); setAll(exits(ctx), { ask: on }); app.toast(on ? 'A pawn dropped on it is asked first' : 'A pawn dropped on it goes at once'); } });
  R.add({ id: 'exit.who.hide', toggle: { of: exits, is: (e) => !!e.hidden, on: ['Shown to players', 'eye'], off: ['Hidden from players', 'eye-off'], mix: 'Hidden from players' }, synonyms: ['hide exit', 'secret exit', 'reveal exit'], group: 'Exit', menu: true, cls: 'reveal', when: gmExits,
    run: (ctx) => app.setHidden(exits(ctx), !exits(ctx).every(e => e.hidden)) });
  for (const [name, hex] of TINTS)
    R.add({ id: `exit.tint.${name}`, title: `Colour: ${name}`, short: name[0].toUpperCase() + name.slice(1), synonyms: [`exit colour ${name}`, `exit color ${name}`, `${name} exit`], icon: 'droplet', group: 'Exit', menu: true, cls: 'object',
      when: (ctx) => gmExits(ctx) && !exits(ctx).every(e => EX.exitColor(e) === hex), run: (ctx) => setAll(exits(ctx), { color: hex }) });
  app.exitGoto = (e) => {
    const t = e?.exit?.to; if (!t) return;
    const go = () => { const E2 = app.entities(t.area), B = t.id ? E2[t.id] : t.landing && isLanding(E2[t.landing]) ? E2[t.landing] : !Number.isFinite(t.x) ? entranceOf(E2) : null, p = B ? { x: B.x, z: B.z, y: B.y || 0 } : Number.isFinite(t.x) ? { x: t.x, z: t.z, y: t.y || 0 } : null; if (!p) return; app.goLevel?.(levelFloor(p.y), 'exit'); if (B) app.roofsFor?.(B, 'exit'); app.centreOn(p, app.main, { ms: 0 }); if (B) app.select?.([B.id]); }; // (one-way: its landing, else the entrance there. Its level, the ground too: 2026-11-29, a far end on the ground was looked at from lv 2)
    if (t.area !== app.area()) { app.setMain(t.area); const wait = (n) => app.sync.view(t.area) && app.area() === t.area && (app.cutReady?.(t.area) ?? true) ? go() : n > 0 && setTimeout(() => wait(n - 1), 50); wait(240); } else go();
  };
  // RAISE / LOWER (2026-11-29, Harry: "to allow you to get the arrow down underground and up overground"): the ring's
  // Raise / lower handle (its fifth main button) drags the arrow from floor to floor, snapping to each (a cave or a cellar
  // below, a storey or a roof above, core/exits.js exitFloors); Shift+PageUp / Shift+PageDown (and the bar) step it one
  // floor. Where there is no floor further that way it stays, and says so. Its pair keeps its link: arrivals follow.
  const liftable = (ctx) => { const e = ctx.sel.length === 1 ? ctx.sel[0] : null; return e && (EX.isExit(e) || isArrivalMark(e)) && !e.locked ? e : null; }; // (an exit, the entrance, a landing)
  app.exitSnapY = (e, y) => EX.nearestExitFloor(app.entities(), e.x, e.z, y);
  app.exitLiftTo = (e, y) => { const ny = app.exitSnapY(e, y); if (Math.abs(ny - (e.y || 0)) < 0.01) return null; return app.dispatch('object.move', { id: e.id, x: e.x, z: e.z, y: ny, room: app.roomAt(e.x, e.z, ny)?.id || '' }); };
  app.exitStep = (e, dir) => {
    const ny = EX.nextExitFloor(app.entities(), e.x, e.z, e.y || 0, dir);
    if (ny == null) { app.toast(dir > 0 ? 'No floor above it here' : 'No floor below it here', true); return null; }
    const cid = app.exitLiftTo(e, ny); if (cid) { app.toast(`On ${levelLabel_(ny)}${ny === 0 ? ' (the ground)' : ''}`); if (app.cut?.y != null && (ny > app.cut.y || ny < (app.level ?? 0) - 0.5)) app.goLevel?.(ny, 'exit'); }
    return cid;
  };
  for (const [dir, id, title, key, ic] of [[1, 'exit.up', 'Raise to the floor above (a storey, a roof)', 'Shift+PageUp', 'arrow-up'], [-1, 'exit.down', 'Lower to the floor below (a cellar, a cave)', 'Shift+PageDown', 'arrow-down']])
    R.add({ id, title, short: dir > 0 ? 'Raise a floor' : 'Lower a floor', synonyms: [dir > 0 ? 'raise exit' : 'lower exit', dir > 0 ? 'exit up' : 'exit down', dir > 0 ? 'overground' : 'underground'], icon: ic, keys: [key], group: 'Exit', hidden: true, cls: 'object',
      when: (ctx) => ctx.gm && !!liftable(ctx), run: (ctx) => app.exitStep(liftable(ctx), dir) });
  // GO, for a pawn standing on an exit (its ☰, the bar)
  const pawnOnExit = (ctx) => { const p = ctx.one?.kind === 'token' ? ctx.one : null, X = p && app.exitUnder(p); return X && whyNot(p, X) === null ? { p, X } : null; };
  R.add({ id: 'pawn.exit', title: (ctx) => { const o = pawnOnExit(ctx), L = o && leadsTo(o.X); return L ? `Go to ${say(L)} (the exit)` : 'Go by the exit'; }, short: 'Go by the exit', synonyms: ['use exit', 'take exit', 'go through', 'leave by exit', 'exit area'], icon: 'log-out', group: 'Pawn', menu: true, cls: 'pawn',
    when: (ctx) => !!pawnOnExit(ctx), run: (ctx) => { const o = pawnOnExit(ctx); if (o) app.exitGo(o.p, o.X); } });

  // ---------- 5. THE AREA ENTRANCE (2026-11-29; core/travel.js) ----------
  // Every area has exactly one, the GM's alone: moved like an exit (drag, the ring's Move on a phone, or "move the area
  // entrance" in the bar: on the pointer, R turns it), turned (Turn, R: arriving pawns face its way), raised or lowered
  // from floor to floor (Raise / lower, Shift+PageUp / PageDown), never deleted: its ring and ☰ have Reset to default spot
  // (the south side of what is built, and it follows that spot again as the area grows).
  const oneEntrance = (ctx) => ctx.sel.length === 1 && isEntrance(ctx.sel[0]) ? ctx.sel[0] : null;
  app.entranceReset = (e = entranceOf(app.entities())) => {
    if (!e) return null;
    const d = defaultEntrance(app.entities()), cid = app.dispatch('object.move', { id: e.id, x: d.x, z: d.z, y: d.y || 0, rot: d.rot, auto: true });
    app.toast(Object.values(app.entities()).some(o => o.kind === 'room') ? 'The entrance is back at its default spot (south of what is built): it moves with it again as the area grows' : 'The entrance is back at its default spot (the middle, while nothing is built)');
    app.lastEntranceReset = { cid, x: d.x, z: d.z }; return cid;
  };
  R.add({ id: 'entrance.reset', title: 'Reset to default spot (south of what is built)', short: 'Reset to default spot', synonyms: ['reset entrance', 'entrance default', 'default spot', 'move entrance back'], icon: 'undo-2', group: 'Entrance', menu: true, cls: 'object',
    ring: { kinds: ['entrance'], slot: 14 }, // (where an exit's Leads to sits: the entrance has no Delete)
    when: (ctx) => ctx.gm && !!oneEntrance(ctx), run: (ctx) => app.entranceReset(oneEntrance(ctx)) });
  app.entranceFind = () => {
    const e = entranceOf(app.entities()); if (!e) return null;
    app.goLevel?.(levelFloor(e.y), 'entrance'); app.roofsFor?.(e, 'entrance'); app.centreOn({ x: e.x, z: e.z, y: e.y || 0 }, app.main, { ms: 0 }); app.select?.([e.id]); // (its level, the ground too)
    return e.id;
  };
  R.add({ id: 'area.entrance', title: 'Show the area entrance (where pawns arrive)', short: 'Area entrance', synonyms: ['entrance', 'area entrance', 'find entrance', 'where do pawns arrive', 'spawn point', 'arrival point'], icon: 'log-in', group: 'Areas', cls: 'object', when: (ctx) => ctx.gm && !!entranceOf(app.entities()), run: () => app.entranceFind() });
  app.entranceMove = () => {
    const e = entranceOf(app.entities()); if (!e || !app.can('object')) return null;
    if (app.mode) app.modes.cancel();
    S = { step: 'entrance', to: null, from: null, relink: false, modeArea: null, rot0: e.rot || 0 };
    ensureEsc(); enterMode();
    return app.exitMaking();
  };

  app.on((what) => { if (what === 'refresh' && S && (S.step === 'pick' || S.step === 'how')) renderPicker(); });
  return { name: 'exits' };
}
