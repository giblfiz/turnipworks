// THE PHONE ARRIVAL'S BANDIT (Harry 2026-11-25): which look a NEW phone visitor gets over the game while it loads
// (core/phonearms.js: A the sheet, B a tiny pill). Thompson sampling over a Bernoulli reward, kept on the relay:
//   reward   the visitor's first meaningful action (placed, moved, built, rolled: core/acts.js), from either side: the
//            relay's own 'acted' line for the visitor's starter table, or the page's 'first_action' step
//   trials   counted visitors (not a test, not forced by ?arm=, not excluded by hand) that acted, or that were assigned
//            at least RESOLVE_MS ago (a visitor still on the page has not failed yet)
//   pick     P(arm is best) from DRAWS samples of each arm's Beta(1 + wins, 1 + losses), then a FLOOR per arm (20%:
//            p = FLOOR + (1 - k·FLOOR) · P(best)), then one draw. Recomputed at most once a minute.
//   sticky   a visitor who has an arm keeps it (the page sends it back: tw.phone.arm); a page asking for ?arm=X gets X and
//            is marked `forced`, out of the count
//   by hand  <DATA_DIR>/bandit/override.json, read when it changes (no restart): {mode:'auto'} | {mode:'fixed', arm} |
//            {mode:'weights', weights:{A:0.5,B:0.5}}. Written by engine/tools/funnel_report.mjs --bandit-set or POST
//            /admin/bandit (box-only); each change is also a funnel line {ev:'bandit', set}. Manual means manual: no floor.
// Everything it counts is already in the funnel (relay/funnel.js feeds fold()); nothing of its own is stored but the override.
import fs from 'node:fs';
import path from 'node:path';
import { PHONE_ARMS, armOf } from '../core/phonearms.js';

export const FLOOR = 0.2, RESOLVE_MS = 15 * 60e3, DRAWS = 4000, REFRESH_MS = 60e3;

// ---- sampling (no dependencies): Gamma by Marsaglia-Tsang (shape >= 1 here: 1 + counts), Beta from two Gammas ----
function normal(rnd) { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); }
function gamma(k, rnd) {
  if (k < 1) return gamma(k + 1, rnd) * Math.pow(rnd() || 1e-12, 1 / k);
  const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) { let x, v; do { x = normal(rnd); v = 1 + c * x; } while (v <= 0); v = v * v * v; const u = rnd(); if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v; }
}
export function betaSample(a, b, rnd = Math.random) { const x = gamma(a, rnd), y = gamma(b, rnd); return x / (x + y); }

// stats: { A: {wins, trials}, … } -> { best: {A: P(best)}, p: {A: share with the floor} }
export function allocation(stats, { arms = PHONE_ARMS, floor = FLOOR, draws = DRAWS, rnd = Math.random } = {}) {
  const ids = arms.map(a => a.id), best = Object.fromEntries(ids.map(id => [id, 0]));
  for (let i = 0; i < draws; i++) {
    let top = null, v = -1;
    for (const id of ids) { const s = stats[id] || { wins: 0, trials: 0 }; const x = betaSample(1 + s.wins, 1 + Math.max(0, s.trials - s.wins), rnd); if (x > v) { v = x; top = id; } }
    best[top]++;
  }
  for (const id of ids) best[id] /= draws;
  const f = Math.min(floor, 1 / ids.length), p = Object.fromEntries(ids.map(id => [id, f + (1 - ids.length * f) * best[id]]));
  return { best, p };
}

// ONE PLACE that reads the funnel's lines into per-arm counts (the live bandit folds them one at a time; the report
// calls banditStats over the file). A visitor: { arm, at, c, counted, won, wonAt, how }.
export function makeTally({ now = Date.now } = {}) {
  const byPg = new Map(), pgOfC = new Map(), excluded = new Set();
  function fold(e) {
    if (e.ev === 'phone' && e.pg && e.arm) { byPg.set(e.pg, { arm: e.arm, at: e.at, c: e.c || null, counted: !e.test && !e.forced, test: e.test || null, forced: !!e.forced, won: false, wonAt: null, how: null }); if (e.c) pgOfC.set(e.c, e.pg); return; }
    if (e.ev === 'phone_step' && e.what === 'first_action') { const v = byPg.get(e.pg); if (v && !v.won) { v.won = true; v.wonAt = e.at; v.how = e.how || null; } return; }
    if (e.ev === 'acted' && e.c && e.what !== 'invited') { const v = byPg.get(pgOfC.get(e.c)); if (v && !v.won) { v.won = true; v.wonAt = e.at; v.how = e.what || null; } return; }
    if (e.ev === 'exclude' && e.c) { excluded.add(e.c); return; }
    if (e.ev === 'include' && e.c) excluded.delete(e.c);
  }
  const counts = (t = now(), arms = PHONE_ARMS) => {
    const out = Object.fromEntries(arms.map(a => [a.id, { assigned: 0, trials: 0, wins: 0, pending: 0, tests: 0 }]));
    for (const [pg, v] of byPg) {
      const o = out[v.arm]; if (!o) continue;
      if (!v.counted || excluded.has(pg) || (v.c && excluded.has(v.c))) { o.tests++; continue; }
      o.assigned++;
      if (v.won) { o.wins++; o.trials++; } else if (t - v.at >= RESOLVE_MS) o.trials++; else o.pending++;
    }
    return out;
  };
  return { fold, counts, visitors: byPg };
}
export function banditStats(events, { now = Date.now(), arms = PHONE_ARMS, rnd = Math.random } = {}) {
  const T = makeTally({ now: () => now }); for (const e of events) T.fold(e);
  const c = T.counts(now, arms), a = allocation(c, { arms, rnd });
  return { arms: arms.map(x => ({ id: x.id, about: x.about, ...c[x.id], rate: c[x.id].trials ? c[x.id].wins / c[x.id].trials : null, pBest: a.best[x.id], share: a.p[x.id] })), floor: FLOOR, resolveMin: RESOLVE_MS / 60e3 };
}

export function makeBandit({ dataDir, arms = PHONE_ARMS, floor = FLOOR, now = Date.now, rnd = Math.random, log = () => {} } = {}) {
  const dir = path.join(dataDir, 'bandit'), file = path.join(dir, 'override.json');
  const T = makeTally({ now });
  let cache = null, dirty = false, over = { mode: 'auto' }, overMtime = -1;
  function readOverride() {
    let m = -1; try { m = fs.statSync(file).mtimeMs; } catch { }
    if (m === overMtime) return over;
    overMtime = m; cache = null;
    try { const o = JSON.parse(fs.readFileSync(file, 'utf8')); over = cleanOverride(o, arms) || { mode: 'auto' }; } catch { over = { mode: 'auto' }; }
    return over;
  }
  function shares({ fresh = false } = {}) {
    const o = readOverride();
    if (o.mode === 'fixed') return { mode: 'fixed', p: Object.fromEntries(arms.map(a => [a.id, a.id === o.arm ? 1 : 0])), best: null };
    if (o.mode === 'weights') return { mode: 'weights', p: o.weights, best: null };
    if (fresh || !cache || now() - cache.at > REFRESH_MS || (dirty && now() - cache.at > 5000)) { const c = T.counts(now(), arms); cache = { at: now(), counts: c, ...allocation(c, { arms, floor, rnd }) }; dirty = false; }
    return { mode: 'auto', p: cache.p, best: cache.best };
  }
  // -> { arm, how: 'forced' | 'sticky' | 'auto' | 'fixed' | 'weights' }
  function assign({ prev = null, force = null } = {}) {
    if (force && armOf(force) && arms.some(a => a.id === force)) return { arm: force, how: 'forced' };
    if (prev && arms.some(a => a.id === prev)) return { arm: prev, how: 'sticky' };
    const S = shares(); let r = rnd(), pick = arms[arms.length - 1].id;
    for (const a of arms) { r -= S.p[a.id] || 0; if (r < 0) { pick = a.id; break; } }
    return { arm: pick, how: S.mode };
  }
  function setOverride(o0) {
    const o = cleanOverride(o0, arms); if (!o) return null;
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify({ ...o, at: now() }), { mode: 0o600 }); fs.renameSync(tmp, file);
    overMtime = -2; readOverride(); log(`bandit: override ${JSON.stringify(o)}`);
    return o;
  }
  const status = () => { const S = shares({ fresh: true }), c = T.counts(now(), arms); return { mode: S.mode, override: readOverride(), floor, arms: arms.map(a => ({ id: a.id, about: a.about, ...c[a.id], share: S.p[a.id] ?? 0, pBest: S.best?.[a.id] ?? null })) }; };
  return { fold: (e) => { T.fold(e); if (e.ev === 'phone' || e.ev === 'phone_step' || e.ev === 'acted' || e.ev === 'exclude' || e.ev === 'include') dirty = true; }, assign, setOverride, status, shares, file };
}
// {mode:'auto'} | {mode:'fixed', arm} | {mode:'weights', weights} (weights normalised; every arm named, none negative)
export function cleanOverride(o, arms = PHONE_ARMS) {
  if (!o || typeof o !== 'object') return null;
  if (o.mode === 'auto') return { mode: 'auto' };
  if (o.mode === 'fixed' && arms.some(a => a.id === o.arm)) return { mode: 'fixed', arm: o.arm };
  if (o.mode === 'weights' && o.weights && typeof o.weights === 'object') {
    const w = Object.fromEntries(arms.map(a => [a.id, Number(o.weights[a.id]) || 0])), s = Object.values(w).reduce((x, y) => x + y, 0);
    if (!(s > 0) || Object.values(w).some(v => v < 0)) return null;
    return { mode: 'weights', weights: Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v / s])) };
  }
  return null;
}
// "auto" | "A" | "A=0.7,B=0.3" (the tool's words) -> an override
export function parseOverride(s, arms = PHONE_ARMS) {
  s = String(s || '').trim();
  if (s === 'auto') return { mode: 'auto' };
  if (arms.some(a => a.id === s)) return { mode: 'fixed', arm: s };
  if (/=/.test(s)) return cleanOverride({ mode: 'weights', weights: Object.fromEntries(s.split(',').map(p => p.split('=').map(x => x.trim()))) }, arms);
  return null;
}
