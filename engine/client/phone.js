// THE PHONE ARRIVAL'S SHEET, PILL AND ASK (2026-11-25; docs/UI.md "The phone arrival"). Harry, on the v2 front door:
// "It looks like we just threw an extra barrier up in front of our users." The goal is the moment a new visitor does
// something meaningful and goes "huh, cool"; the email or handoff is insurance, asked for AFTER that moment.
//   the way in   index.html decides (window.TW_PHONE: a new phone at the front door, no seat link, no remembered game) and
//                asks the relay for a table of the visitor's own at once (window.twArrival: POST /campaigns {starter}); the
//                game (main.js) loads behind from the first second and opens that table in the GM seat. Never the start
//                form, never "which table".
//   the sheet    this file. Over the game while it loads: THE BEATS (Harry 2026-11-29), three of them in big type that
//                scroll up like credits, each held a minimum time (the mark and "A free 3D tabletop. Right in your
//                browser.", the film, "No account. Your players join by link."), and a thin line at the top with REAL
//                progress (the bytes and the table's pieces arriving: never a timer). The beats keep their pace even when
//                the game is ready early; when the load is slower, the last beat holds until it is ready. Then a strip at
//                the bottom ("Your table is ready. Tap anything.", the invite line, the footer). A touch on the game
//                makes it the strip at once. Its ✕ makes it a small pill (top right) that opens it again; it never goes
//                for good. (2026-11-25 to 11-29: one line, three ticks and the film, full, then half, then the strip.)
//   the arm      the relay's bandit (relay/bandit.js, core/phonearms.js) gives each new visitor an arm, kept in this
//                browser (tw.phone.arm): A the sheet, B straight in with only the pill
//   the ask      on the visitor's first real action (client/starterflow.js tells us: placed, moved, built or rolled), and
//                only then, the strip or the pill says "Nice. Want this on your computer?" with Share / Copy link / Email.
//                The link is the visitor's OWN table's GM link carrying the visit's utm_* / ad click id and a handoff id
//                (relay/linkmail.js), so the computer opens straight into what they made, and the funnel can say
//                "phone → desktop".
//   the ladder   every step goes to our own relay as a 'phone_step' line on this page's id (pg_…), with the ms since the
//                page began to load (relay/funnel.js PHONE_STEPS): painted, game_ready, the sheet's stages, ask_shown, the
//                taps; client/starterflow.js adds first_touch / first_camera / first_menu / first_action / first_building.
//                Step names and timings only: no content, no address, no name.
// A returning visitor (this browser made the table: tw.starter.<campaign>) gets the table as before; client/starterflow.js
// brings this file in for the pill and the ask, under the same page id.
// v2 (2026-11-24 to 11-25) was a page instead of the game, with the same four ways to hand the link over before playing.
import { LANDING_CAPTURED, landing, KEYS } from './landing.js';
import { armOf } from '../core/phonearms.js';

const qs = new URLSearchParams(location.search);
const relayBase = (qs.get('relay') || new URL('/api/tw-relay', location.href).href).replace(/\/$/, '');
const rid = (p, n) => p + Array.from(crypto.getRandomValues(new Uint8Array(n)), b => (b % 36).toString(36)).join('');
const post = (p, body) => fetch(relayBase + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).then(r => r.json()).catch(() => null);
const onSite = /(^|\.)turnipworks\.net$/.test(location.hostname) || location.port === '8180';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const html = document.documentElement, S = document.getElementById('arrive'), PILL = document.getElementById('pill');
const $ = (id) => document.getElementById(id);
const visit = () => LANDING_CAPTURED || landing() || null; // what every link carries
export const ASK_DELAY_MS = 2600;   // the first action plays out (a room's spin-in takes about 2 s) before the ask comes
export const BEATS_MS = [2500, 3000, 2500]; // each beat's minimum hold (Harry: "keep the beat pace"); the last holds on until the game is ready

const PH = window.twPhone = window.twPhone || { pg: null, arm: null, stage: 'gone', steps: [], log: [], table: null, asked: false, moment: null, handed: null, progress: 0, fresh: false, installed: false };
export const phone = PH;
PH.install = (o) => install(o); PH.step = (w, h, at) => step(w, h, at); // (client/starterflow.js uses these: the one instance)

// ---- the ladder ----
export function step(what, how = null, at = null) {
  if (!PH.pg || PH.steps.includes(what)) return;
  const ms = Math.round(at ?? performance.now());
  PH.steps.push(what); PH.log.push([what, ms, how]);
  post('/linkmail/handoff/step', { pg: PH.pg, what, ms, ...(how && { how }) });
}

// ---- the stages ----
const peek = () => { const el = PH.stage === 'ask' ? $('shAsk') : S.querySelector('.sh-tail'); return el.offsetTop + el.offsetHeight + (PH.stage === 'ask' ? 6 : 8); }; // (the strip shows the sheet down to the end of its tail: the line, the invite line, the footer; or of the ask)
function lay() { // the strip's height, and how much of the screen's bottom the game should leave free (style.css "--tw-sheet")
  if (PH.stage === 'strip' || PH.stage === 'ask') { const h = Math.ceil(peek()); S.style.setProperty('--sh-peek', h + 'px'); html.style.setProperty('--tw-sheet', h + 'px'); }
  else html.style.setProperty('--tw-sheet', '0px');
}
function setStage(st, how = null) {
  if (PH.stage === st) return;
  const was = PH.stage; PH.stage = st;
  html.classList.toggle('tw-pill-on', st === 'pill');
  html.classList.toggle('tw-sheet-on', st !== 'pill' && st !== 'gone');
  html.classList.toggle('tw-sheet-half', st === 'half' && !ready());
  S.dataset.stage = st === 'pill' ? 'gone' : st;
  if (st !== 'pill' && st !== 'gone') S.setAttribute('aria-hidden', 'false'); else S.setAttribute('aria-hidden', 'true');
  if (st === 'strip' || st === 'ask') S.querySelector('.sh-in').scrollTop = 0;
  if (st === 'full') { B.n = 0; beats(); } // (the beats from the first, also when the pill opens the sheet again while loading)
  line(); lay(); film();
  if (st === 'strip' && (was === 'full' || was === 'half')) step('sheet_strip', how); // (the first time only: a step is once a page)
}
// the strip's line: until the first action (then the ask takes its place)
function line() { const t = ready() ? 'Your table is ready. Tap anything.' : 'Opening your table…', h = $('shWhat'); if (h.textContent !== t) h.textContent = t; }

// ---- THE BEATS: one after another at their pace, from the moment the sheet rose (index.html's first moment, or now) ----
const B = { n: 0, at: 0, doneAt: 0, runs: 0 };
const beatEls = [...S.querySelectorAll('.sh-beat')];
function beats() {
  if (PH.stage !== 'full') return;
  const now = performance.now();
  if (!B.n) { B.n = 1; B.at = B.runs++ ? now : Math.min(now, window.twArrival?.early ?? now); B.doneAt = 0; show(1, B.at); return; } // (the first run: from when the sheet first rose)
  if (now - B.at < BEATS_MS[B.n - 1]) return;
  if (B.n < beatEls.length) { B.n++; B.at = now; show(B.n, now); }
  else if (!B.doneAt) B.doneAt = now;
}
function show(n, at) {
  beatEls.forEach((el, i) => { el.classList.toggle('on', i === n - 1); el.classList.toggle('up', i < n - 1); el.setAttribute('aria-hidden', String(i !== n - 1)); });
  step('beat_' + n, null, at); // (beat 1: from when it first showed, index.html's first moment)
}
const ready = () => !!window.twLoad?.left || PH.forceReady;
const failed = () => !!window.twLoad?.failed;

// ---- the film: only while the sheet is big enough to show it, and not before the game's own code is in (the loop is
// 400 KB: on a slow line it would hold the game back). It plays through the beats, so it is already moving at beat 2.
// Reduced motion: the poster only. ----
const video = $('shFilm');
function film() {
  const show = PH.stage === 'full' || PH.stage === 'half';
  if (!show || reduced) { if (!video.paused) video.pause(); return; }
  if (window.twLoad?.times?.code == null && performance.now() < 4000) return; // (the next tick asks again)
  if (!video.src) video.src = 'phone/front-loop.mp4?v=' + (window.TW_V || 'dev');
  if (video.paused) video.play().catch(() => { });
}
video.addEventListener('playing', () => step('video_start'), { once: true });

// ---- REAL progress (Harry: "bytes and assets loaded, not a timer"). The load has four parts, each with its share of the bar,
// and the game says when each one ends (index.html twLoad.times: the game's code is running, the look is in, the table
// answered, the first frame). Inside a part the bar moves only with what arrives: the bytes since that part began
// (the browser's own resource timing) against what such a part fetched before (`want`, kept per browser after a load;
// first guesses measured on dev 2026-11-25), never past the part's end; in the last part, the table's own pieces (main.js
// "the hold": LOAD.pieces). Nothing moves on a clock: a stalled line holds the bar where it is. ----
const PARTS = [['code', 0, 0.35, 1.55e6], ['look', 0.35, 0.5, 1.9e6], ['state', 0.5, 0.62, 1.5e5], ['first', 0.62, 0.66, 2e5]]; // [ends at, from, to, want bytes] (dev through Cloudflare, a phone, 2026-11-25: 1.57 MB to the code, 1.92 MB the look, 0.13-0.25 MB the table)
const P = { bytes: 0, at: {}, want: {}, pieces: null };
try { const m = JSON.parse(localStorage.getItem('tw.arrive.parts') || '{}'); for (const [k, , , w] of PARTS) P.want[k] = m[k] > 1e4 && m[k] < 5e7 ? m[k] : w; } catch { for (const [k, , , w] of PARTS) P.want[k] = w; }
try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!/front-loop\.mp4|front-poster/.test(e.name)) P.bytes += e.transferSize || e.encodedBodySize || 0; }).observe({ type: 'resource', buffered: true }); } catch { }
if (window.twLoad) { const orig = window.twLoad.pieces; window.twLoad.pieces = (d, t) => { P.pieces = [d, t]; return orig?.(d, t); }; }
export function progress() {
  const T = window.twLoad?.times || {};
  if (ready()) return PH.progress = 1;
  let f = 0, base = 0;
  for (const [k, from, to] of PARTS) {
    if (T[k] != null) { if (P.at[k] == null) P.at[k] = P.bytes; base = P.at[k]; f = to; continue; } // (this part is done: its end, and the bytes it took)
    f = from + (to - from) * (1 - Math.exp(-(P.bytes - base) / P.want[k])); break;
  }
  if (T.first != null) { const [d, t] = P.pieces || [0, 0]; f = Math.max(f, 0.66 + 0.32 * (t ? Math.min(1, d / t) : 0)); }
  return PH.progress = Math.max(PH.progress, f);
}
// what each part fetched on this load: the next arrival's bar measures against it
function rememberParts() { try { const m = {}, at = [0, ...PARTS.map(([k]) => P.at[k])]; PARTS.forEach(([k], i) => { if (at[i + 1] != null && at[i] != null) m[k] = Math.round(at[i + 1] - at[i]); }); localStorage.setItem('tw.arrive.parts', JSON.stringify(m)); } catch { } }
const words = () => { const T = window.twLoad?.times || {}; return ready() ? 'Your table is ready' : T.first != null ? 'Setting out your camp' : T.welcome != null ? 'Opening your table' : T.code != null ? 'Getting the table ready' : 'Fetching the game'; }; // (a screen reader's status: the words only, no percentages to read out)

// ---- install: a fresh arrival (from index.html) or a returning visitor's own table (client/starterflow.js) ----
// opts: { pg, arm, table: { campaign, token }, fresh }
export function install(opts) {
  if (PH.installed) { if (opts.table) PH.table = opts.table; return PH; }
  PH.installed = true; Object.assign(PH, { pg: opts.pg, arm: opts.arm, table: opts.table || null, fresh: !!opts.fresh });
  if (!onSite) for (const a of S.querySelectorAll('a[href^="/"]')) { const [path, frag] = a.getAttribute('href').split('#'); a.href = 'site' + path + '.html' + (frag ? '#' + frag : ''); } // (a local test site has no /privacy, /about …)
  if (typeof navigator.share !== 'function') S.classList.add('no-share');
  const look = armOf(PH.arm) || { sheet: true };
  if (PH.fresh) {
    step('painted', null, paintedMs()); // (the page's own first paint: the loading screen, from the first bytes)
    const shut = html.classList.contains('tw-pill-on'); // (the page's own first moment may have shown the pill already: arm B, or ✕ pressed)
    document.getElementById('shX').onclick = null; PILL.onclick = null; // (index.html's first-moment handlers: from here, ours)
    if (look.sheet && !failed() && !shut) setStage('full'); else { if (shut && look.sheet) step('sheet_closed', 'full'); setStage('pill'); }
    loop();
  } else { // a returning visitor: the table as before, then the pill. Asked before and never sent a link: the ask comes
    // again, but only after this visit's first real action, as on the first visit (Harry 2026-11-29: on a repeat load it
    // "pops up the GM link thing" as soon as the load is done). A link already sent: never asked again.
    if (opts.handed) { PH.handed = opts.handed; PH.asked = true; }
    const go = () => { if (!ready()) return setTimeout(go, 300); setStage('pill'); }; go();
  }
  return PH;
}
// the first paint's time, for the ladder (the page painted the loading screen and, for arm A, the sheet a moment later)
function paintedMs() { try { return Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? performance.now()); } catch { return Math.round(performance.now()); } }

let tick = null, readyAt = 0;
function loop() {
  clearInterval(tick);
  tick = setInterval(() => {
    const p = progress();
    S.style.setProperty('--sh-p', p.toFixed(3));
    const st = $('shStatus'), t = words(); if (st.textContent !== t) st.textContent = t;
    if (failed() && PH.stage !== 'pill') { setStage('pill'); clearInterval(tick); return; } // (the loading screen's sentence must show)
    if (ready() && !readyAt) { readyAt = performance.now(); progress(); rememberParts(); S.classList.add('ready'); html.classList.remove('tw-sheet-half'); step('game_ready'); line(); if (PH.stage === 'half') setStage(PH.asked ? 'ask' : 'strip', 'ready'); }
    beats();
    // the last beat played out and the game is ready: the strip ('ready' if the beats were waiting on the load, 'beats' if the load was waiting on them)
    if (readyAt && PH.stage === 'full' && B.doneAt) setStage(PH.asked ? 'ask' : 'strip', B.doneAt <= readyAt ? 'ready' : 'beats');
    if (readyAt && PH.stage !== 'full') { clearInterval(tick); tick = null; }
    film();
  }, 150);
}

// ---- the visitor's hands ----
// a touch anywhere but the sheet and the pill: the sheet goes down to its strip (starterflow.js counts first_touch on the view)
// (the full sheet covers the game: once the game is ready a touch on the beats counts as a touch on the game too, so
// nobody who wants to play waits for the beats; while it is still loading the beats play on)
addEventListener('pointerdown', (ev) => {
  if (!PH.installed || PILL.contains(ev.target)) return;
  if (S.contains(ev.target) && !(PH.stage === 'full' && ready() && ev.target.closest('.sh-beats'))) return;
  if (PH.stage === 'full' || PH.stage === 'half') setStage(PH.asked ? 'ask' : 'strip', 'touch');
}, true);
for (const x of [$('shX'), $('shX2')]) x.addEventListener('click', (ev) => { if (!PH.installed) return; ev.stopPropagation(); step('sheet_closed', PH.stage); setStage('pill'); }); // (before install: index.html's first-moment handler)
// the strip's head opens it to half (to see the loop and the rest), the view below closes it again
S.querySelector('.sh-head').addEventListener('click', (ev) => { if (ev.target.closest('.sh-x')) return; if (PH.stage === 'strip') { PH.reopened = true; setStage('half'); } });
S.querySelector('.sh-grab').addEventListener('click', () => { if (PH.stage === 'strip') { PH.reopened = true; setStage('half'); } else if (PH.stage === 'half' && ready()) setStage('strip'); });
PILL.addEventListener('click', () => {
  if (!PH.installed) return;
  const to = PH.asked ? 'ask' : ready() ? 'half' : 'full';
  step('sheet_reopened', to); PH.reopened = true; setStage(to);
  if (to === 'full' && !tick) loop(); // (the beats again, then the strip)
});
addEventListener('resize', () => lay());
window.visualViewport?.addEventListener('resize', () => lay());

// ---- the moment: the visitor's first real action (client/starterflow.js). The ask comes after it has played out. ----
PH.moment = (kind) => {
  if (PH.asked || !PH.installed) return;
  PH.asked = true; PH.momentKind = kind;
  setTimeout(() => {
    const pill = PH.stage === 'pill' || PH.stage === 'gone';
    if (pill) askOnPill(); else setStage('ask');
    step('ask_shown', pill ? 'pill' : 'strip');
    note({ asked: Date.now() });
  }, ASK_DELAY_MS);
};
function askOnPill() { PILL.classList.add('ask'); $('pillText').textContent = 'Nice! On your computer?'; PILL.setAttribute('aria-label', 'Nice. Want this on your computer?'); html.classList.add('tw-pill-on'); }
// what this browser remembers about its own starter table (tw.starter.<campaign>, main.js wrote it): asked, and how it was handed over
function note(o) { try { const k = PH.table?.campaign && `tw.starter.${PH.table.campaign}`; if (k) { const v = JSON.parse(localStorage.getItem(k) || '{}'); localStorage.setItem(k, JSON.stringify({ ...v, ...o })); } } catch { } }

// ---- the ask: a link to THIS table's GM seat, for the computer ----
const msg = $('shMsg');
const say = (text, kind = '') => { msg.className = 'sh-msg' + (kind ? ' ' + kind : ''); msg.textContent = text; lay(); };
function makeLink() {
  const h = rid('hd_', 12), q = new URLSearchParams(), v = visit();
  for (const k of KEYS) if (v?.[k]) q.set(k, v[k]);
  if (qs.get('relay')) q.set('relay', qs.get('relay')); // (a local test site: the computer must reach the same relay)
  q.set('tw_handoff', h);
  return { h, url: `${location.origin}${location.pathname}?${q}#s=${encodeURIComponent(PH.table?.token || '')}` };
}
const register = (L, via) => { (PH.links ||= []).push({ ...L, via }); return post('/linkmail/handoff/link', { h: L.h, pg: PH.pg, landing: visit(), via, seat: PH.table?.token }); };
// after a link has gone out the ask settles into the pill by itself (a few seconds to read the sentence), unless the
// visitor goes on using it
let settle = null;
const done = (via, text) => { PH.handed = via; note({ handed: via }); say(text, 'ok'); clearTimeout(settle); settle = setTimeout(() => { if (PH.stage === 'ask' && !$('shMail').contains(document.activeElement)) { PILL.classList.remove('ask'); $('pillText').textContent = 'Turnip Works'; setStage('pill'); } }, 4000); };
$('shAsk').addEventListener('pointerdown', () => clearTimeout(settle), true);
$('shShare').addEventListener('click', async () => {
  step('tap_share');
  const L = makeLink();
  try {
    await navigator.share({ title: 'Turnip Works', text: 'My Turnip Works table. Open it on my computer:', url: L.url });
    step('share_done'); register(L, 'share'); done('share', 'Sent. Open it on your computer: your table is there as you left it.');
  } catch (e) {
    if (e?.name === 'AbortError') { step('share_cancel'); return; }
    say('Your phone would not open its share menu. Try Copy link or Email.', 'bad');
  }
});
$('shCopy').addEventListener('click', async () => {
  step('tap_copy');
  const L = makeLink(); let ok = false;
  try { await navigator.clipboard.writeText(L.url); ok = true; } catch { }
  if (!ok) { const t = document.createElement('textarea'); t.value = L.url; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;'; document.body.append(t); t.select(); t.setSelectionRange(0, L.url.length); try { ok = document.execCommand('copy'); } catch { } t.remove(); }
  if (!ok) { say('Could not copy here. Try Email instead.', 'bad'); return; }
  step('copy_ok'); register(L, 'copy'); done('copy', 'Link copied. Paste it into a note or a message to yourself.');
});
const emailBtn = $('shEmail'), form = $('shMail'), addr = $('shAddr');
emailBtn.addEventListener('click', () => {
  step('tap_email');
  const open = form.hidden; form.hidden = !open; emailBtn.setAttribute('aria-expanded', String(open)); lay();
  if (open) addr.focus({ preventScroll: true });
});
form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const email = addr.value.trim(), news = form.querySelector('input[name=news]').checked;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say('That does not look like an email address.', 'bad'); addr.focus(); return; }
  if (!PH.table?.campaign) { say('Your table is still opening. Try again in a moment.', 'bad'); return; }
  const btn = form.querySelector('button'); btn.disabled = true; say('Sending…');
  const L = makeLink(), v = visit();
  const r = await fetch(`${relayBase}/c/${PH.table.campaign}/linkmail?seat=${encodeURIComponent(PH.table.token)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, news, gpc: !!navigator.globalPrivacyControl, h: L.h, pg: PH.pg, landing: v }) }).then(x => x.json()).catch(() => null);
  btn.disabled = false;
  if (!r?.ok) { step('email_fail'); say(r?.why ? r.why.replace(/^./, c => c.toUpperCase()) + '.' : 'Could not send just now. Try again in a moment.', 'bad'); return; }
  (PH.links ||= []).push({ ...L, via: 'email' }); PH.sent = r;
  form.hidden = true; emailBtn.setAttribute('aria-expanded', 'false'); addr.blur();
  done('email', `Sent to ${r.to}. Open it on your computer. Not there in a few minutes? Look in spam.`);
});

// ---- a fresh arrival: index.html asked for the table; when it answers, the arm says what to show ----
if (window.TW_PHONE && window.twArrival) {
  const A = window.twArrival;
  PH.pg = A.pg;
  A.promise.then((r) => {
    if (!r?.ok) return; // (main.js falls back to the start form: nothing of ours shows)
    const arm = r.starter?.arm || null; A.arm = arm; window.TW_ARM_LOOK = r.starter?.look || null;
    try { if (arm) localStorage.setItem('tw.phone.arm', arm); } catch { }
    install({ pg: A.pg, arm, table: { campaign: r.campaign, token: r.token }, fresh: true });
    PH.sheetAt = Math.round(performance.now()); // (tests: when the sheet, or the pill, came up)
  });
}
