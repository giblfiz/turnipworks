// THE FUNNEL: "a table that played" (Harry 2026-10-20, rule zero: measure before spending; approved 2026-10-23).
// The counted event is a table that played: a GM opened a table and at least one OTHER person (a different human seat)
// joined it. Not page views, and no trackers in the game: the relay sees all of it already, so it is counted here.
// Upstream, cheaply: tables started, invites made, the first join. docs/NETCODE.md "The funnel".
//
// WHERE: <DATA_DIR>/funnel/events.jsonl, append-only, one small JSON line per event, backed up with the campaigns.
//   {ev:'campaign', at, c, test, country, landing}   a table started (POST /campaigns)
//   {ev:'open', at, c}                               the creating GM's seat first connected
//   {ev:'invite', at, c, seat}                       a human seat made by someone (an invite)
//   {ev:'join', at, c, seat}                         that seat's first connection (once per seat, ever)
//   {ev:'played', at, c, id, seat, together, sameNet, country, adEligible, landing}   once per table: the counted event
//   {ev:'together', at, c}                           once per table: the GM and another person connected at the same time
//   {ev:'acted', at, c, what}                        once per table: the GM's first real action (what: placed | moved |
//                                                    built | rolled | invited)
//   {ev:'gmtime', at, c, ms}                         the GM's time on the table so far, written when the GM's last
//                                                    connection closes, until the table is engaged (so a restart keeps it)
//   {ev:'engaged', at, c, secs, what}                once per table: ENGAGED (below)
//   {ev:'exclude' | 'include', at, c, why}           by hand (engine/tools/funnel_report.mjs --exclude); c may also be a
//                                                    phone page's pg_… or a handoff's hd_… (a pg_ takes its handoffs out too)
// Only tables started after this existed have a 'campaign' line; older tables are never counted.
//
// ENGAGED (2026-10-24): the GM's table counts as engaged when the GM has been on it at least ENGAGED_MS (180 s, added
// up over visits: the time any connection of the GM's own seat was open, as the relay saw it) AND the GM's own seat has
// done at least one real action: placed, moved or built something, rolled a die, or invited someone (REAL_ACTIONS).
// Server-side only: the relay sees every command. Chat, settings, fog, the camera and the intro's phantom seat do not
// count. The time a relay restart cuts off mid-visit is lost up to the restart (the GM's connections close on a clean
// stop, which writes 'gmtime'). Left out of the count exactly as tables are (test / excluded).
//
// THE PHONE PAGE AND THE HANDOFF (2026-10-24; client/phone.js, relay/linkmail.js "handoff"): not tied to a table.
//   {ev:'phone', at, pg, test, country, landing}      the phone page was shown (pg: the page's own random id)
//   {ev:'handoff', at, h, pg, test, country, landing} "email yourself the link" sent from it (no address here)
//   {ev:'handoff_open', at, h, device, test, country} that link opened (device: desktop | phone), once per h and device
// THE PHONE FRONT DOOR v2 (2026-11-24; client/phone.js, docs/UI.md "The phone front door"): the page is shown at once
// (no game behind it), so 'phone' now means "a phone arrived at the front door", and two more kinds of line:
//   {ev:'handoff', …, via}                          via: email | share | copy | ics (the link went out by the phone's own
//                                                    share sheet, the clipboard or a calendar reminder: no address)
//   {ev:'phone_step', at, pg, what, test, country}   one thing the page saw, once per page and kind (PHONE_STEPS):
//                                                    the film started / finished, the buttons came into view, which
//                                                    button was pressed, a share finished or was cancelled, a copy took
// THE PHONE ARRIVAL (2026-11-25, Harry: "It looks like we just threw an extra barrier up in front of our users"; client/
// phone.js, client/starterflow.js, relay/starter.js, docs/UI.md "The phone arrival"): a new phone goes straight into a
// table of its own, made from a starter template, with the ask only after its first real action. Its lines:
//   {ev:'campaign', …, starter:'phone', pg, arm, forced?}   the table the arrival made (POST /campaigns {starter})
//   {ev:'phone', at, pg, test, country, landing, c, arm, forced?}   written with it: the phone arrived (its table, its arm)
//   {ev:'phone_step', …, ms, how}                   the ladder (PHONE_STEPS below): ms since the page began to load
//   {ev:'handoff', …, c}                            a link to the starter table's GM seat, for the computer
//   {ev:'starter_gone', at, c, why}                 a starter table nobody touched, tidied away (relay/starter.js)
//   {ev:'bandit', at, set, why}                     the arms' shares set by hand (relay/bandit.js)
// No address, name or IP in any of them; pg is the page's own random id (it ties a step to the 'phone' line's landing).
// A table started from an opened handoff link carries `landing.handoff = h` on its 'campaign' line, so the report can
// say "phone ad → desktop" (the phone visit's utm_* and click id ride in the link).
//
// NOT COUNTED (the line still says so, `test`: why): our own testing must not move the number.
//   sandbox   the request carried X-TW-Test (every browser tests/tw_sandbox.py opens)
//   name      "TEST …", "… (throwaway)", the Ring lab / Label lab design tables, "promo …"
//   local     made on the build box itself (no Cloudflare country header and a loopback address): suites, promo captures,
//             the box-local door http://127.0.0.1:8180/
//   (by hand) funnel_report.mjs --exclude <cmp> "why"
//
// WHAT IS KEPT, AND NOT: no IP address, no name, no email. The country is Cloudflare's CF-IPCountry for the GM's request
// (two letters). `landing` is what the GM's browser arrived with (client/landing.js: utm_*, ref, the referring site's
// host, and an ad click id ONLY when the country may be used for ads, see adEligible). `sameNet` (the player joined from
// the GM's network: maybe the GM opening their own invite) is worked out from a keyed hash held in memory for a day and
// never written.
//
// THE CONVERSION HOOK (for a later ad pixel / CAPI; nothing is sent anywhere today): funnel.onPlayed(fn) is called with
// the played event. A hook must send nothing for an event whose adEligible is false (EEA + UK + CH + unknown/Tor, the
// geofence: docs/marketing/ads-rules-briefing-2026-10.md §2.9) or whose table is excluded (it is never called for those).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { newId } from '../core/ids.js';
import { ACTS, ACT_KINDS } from '../core/acts.js';
import { makeBandit, banditStats } from './bandit.js';

// the geofence (Harry 2026-10-21): EEA (EU27 + IS, LI, NO) + UK + CH, and unknown / Tor (Cloudflare XX, T1). EU outermost
// regions with their own codes (GF GP MQ RE YT MF AX) are EU territory; the Crown dependencies and Gibraltar (JE GG IM GI)
// are left out too, to be safe (their own laws mirror GDPR).
const EU27 = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ');
export const NO_ADS = new Set([...EU27, 'IS', 'LI', 'NO', 'GB', 'UK', 'CH', 'GF', 'GP', 'MQ', 'RE', 'YT', 'MF', 'AX', 'JE', 'GG', 'IM', 'GI', 'EU', 'XX', 'T1']);
// CF-IPCountry: two capital letters, or XX / T1. No header (a request that did not come through Cloudflare): null.
export function countryOf(req) {
  const v = String(req.headers['cf-ipcountry'] || '').trim().toUpperCase();
  return /^[A-Z][A-Z0-9]$/.test(v) ? v : (v ? 'XX' : null);
}
export const adEligibleCountry = (country) => !!country && /^[A-Z]{2}$/.test(country) && !NO_ADS.has(country);
const LOOPBACK = /^(127\.|::1$|::ffff:127\.|localhost$|\?$)/;
export function testReason(req, name) {
  const sb = String(req.headers['x-tw-test'] || '');
  if (sb) return 'sandbox';
  if (/\bTEST\b|\(throwaway\)|^ring lab\b|^label lab\b|^promo\b/i.test(String(name || ''))) return 'name';
  const ip = String(req.headers['x-real-ip'] || req.socket?.remoteAddress || '?');
  if (!req.headers['cf-ipcountry'] && LOOPBACK.test(ip)) return 'local';
  return null;
}

// what the client says the GM's browser landed with (client/landing.js): known keys only, short strings
export const LANDING_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'ref', 'referrer', 'landed'];
// the ad click ids, and whose they are. Google: gclid, and gbraid / wbraid (iOS app / web measurement); Meta: fbclid;
// Reddit: rdt_cid (checked 2026-10-24: Google Campaign Manager 360's list of third-party click ids names Reddit's as
// rdt_cid, as do the CAPI vendors' guides; Reddit's own help pages would not load); Microsoft msclkid; TikTok ttclid;
// X twclid.
export const CLICK_SOURCE = { gclid: 'google', gbraid: 'google', wbraid: 'google', fbclid: 'meta', rdt_cid: 'reddit', msclkid: 'microsoft', ttclid: 'tiktok', twclid: 'x' };
export const CLICK_KEYS = Object.keys(CLICK_SOURCE);
const HANDOFF = /^hd_[0-9a-z]{6,24}$/, PG = /^pg_[0-9a-z]{8,24}$/, CMP = /^cmp_[0-9a-z]{4,24}$/;
// -> the known keys only, trimmed, control characters out, short. A click id itself is kept only with {clicks: true} (the
// country may be used for ads); WHICH platform's click it was (`click`: google | meta | reddit | …) is kept either way:
// it names an ad platform, as utm_source does, and identifies no one. `handoff`: the phone page's link (above).
export function cleanLanding(v, { clicks = false } = {}) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const out = {};
  const str = (x, n) => typeof x === 'string' && x.trim() ? x.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, n) : null;
  for (const k of LANDING_KEYS) {
    const x = v[k];
    if (k === 'landed') { const n = Number(x); if (Number.isFinite(n) && n > 1.6e12 && n < 4e12) out.landed = Math.round(n); continue; }
    const s = str(x, 100); if (s) out[k] = s;
  }
  for (const k of CLICK_KEYS) { const s = str(v[k], 200); if (!s) continue; out.click ??= CLICK_SOURCE[k]; if (clicks) out[k] = s; }
  if (!out.click && typeof v.click === 'string' && Object.values(CLICK_SOURCE).includes(v.click)) out.click = v.click;
  if (typeof v.handoff === 'string' && HANDOFF.test(v.handoff)) out.handoff = v.handoff;
  return Object.keys(out).length ? out : null;
}
export const clickSourceOf = (landing) => landing?.click || CLICK_KEYS.map(k => landing?.[k] && CLICK_SOURCE[k]).find(Boolean) || null;

// ENGAGED (see the top): what counts as the GM doing something real (the list is core/acts.js, shared with the browser)
export const ENGAGED_MS = 180e3;
// a committed record's real action, or null. rec: { camp?: {type, args}, fx: [{type, args}] } (relay/campaign.js commit)
export function realAction(rec) {
  if (rec?.camp?.type === 'seat.create') return rec.camp.args?.kind === 'human' ? 'invited' : null;
  if (rec?.camp && ACTS[rec.camp.type]) return ACTS[rec.camp.type];
  for (const f of rec?.fx || []) {
    if (ACTS[f.type]) return ACTS[f.type];
    if (f.type === 'batch') for (const op of f.args?.ops || []) if (ACTS[op?.type]) return ACTS[op.type];
  }
  return null;
}

export function makeFunnel({ dataDir, secret = crypto.randomBytes(16).toString('hex'), log = () => {}, now = Date.now, engagedMs = ENGAGED_MS, sweepMs = 15e3, rnd = Math.random }) {
  const dir = path.join(dataDir, 'funnel'), file = path.join(dir, 'events.jsonl');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tables = new Map(); // cid -> { test, country, landing, gmSeat, opened, joined:Set, played, together, invites, acted, gmMs, engaged }
  const nets = new Map();   // cid -> { h, at }  the GM's network, keyed hash, memory only (sameNet)
  const gmOn = new Map();   // cid -> ms the GM's seat came on (memory only: a connection is open now)
  const handoffs = new Map(); // h -> { at, c, opened: Set(device) }   the phone page's links (bounded below); c: the starter table it hands over
  const hooks = [];
  const bandit = makeBandit({ dataDir, now, rnd, log }); // (relay/bandit.js: it counts from these same lines)
  function fold(e) {
    bandit.fold(e);
    if (e.ev === 'campaign') { tables.set(e.c, { at: e.at, test: e.test || null, country: e.country || null, landing: e.landing || null, gmSeat: e.gmSeat || null, opened: false, joined: new Set(), played: null, together: false, invites: 0, excluded: null, acted: null, gmMs: 0, engaged: null, starter: e.starter || null, pg: e.pg || null, arm: e.arm || null, elsewhere: false, gone: false }); return; }
    if (e.ev === 'handoff') { handoffs.set(e.h, { at: e.at, c: e.c || null, opened: new Set() }); return; }
    if (e.ev === 'handoff_open') { const H = handoffs.get(e.h); H?.opened.add(e.device); if (H?.c && e.device === 'desktop' && tables.get(H.c)) tables.get(H.c).elsewhere = true; return; }
    const t = tables.get(e.c); if (!t) return;
    if (e.ev === 'starter_gone') { t.gone = true; return; }
    if (e.ev === 'open') t.opened = true;
    else if (e.ev === 'invite') t.invites++;
    else if (e.ev === 'join') t.joined.add(e.seat);
    else if (e.ev === 'played') t.played = e;
    else if (e.ev === 'together') t.together = true;
    else if (e.ev === 'acted') t.acted ??= e.what || 'acted';
    else if (e.ev === 'gmtime') t.gmMs = Math.max(t.gmMs, Number(e.ms) || 0);
    else if (e.ev === 'engaged') t.engaged = e;
    else if (e.ev === 'exclude') t.excluded = e.why || 'by hand';
    else if (e.ev === 'include') t.excluded = null;
  }
  try { for (const line of fs.readFileSync(file, 'utf8').split('\n')) { if (!line.trim()) continue; try { fold(JSON.parse(line)); } catch { } } } catch { }
  function append(e) {
    const rec = { at: now(), ...e };
    try { fs.appendFileSync(file, JSON.stringify(rec) + '\n', { mode: 0o600 }); } catch (err) { log(`funnel: could not write (${err.message})`); }
    fold(rec); return rec;
  }
  const netHash = (req) => crypto.createHmac('sha256', secret).update('net:' + String(req.headers['x-real-ip'] || req.socket?.remoteAddress || '?')).digest('hex').slice(0, 16);
  const counted = (t) => t && !t.test && !t.excluded;

  // ---- the relay calls these ----
  // starter: { kind: 'phone', pg, arm, forced } for a table the phone arrival made by itself (relay/starter.js): the
  // 'campaign' line says so, and a 'phone' line (the phone arrived: its landing, its arm, its table) goes with it
  function created(rt, { req, name, gmSeat, landing, starter = null }) {
    const country = countryOf(req), ok = adEligibleCountry(country);
    const test = testReason(req, name), L = cleanLanding(landing, { clicks: ok });
    const pg = starter && PG.test(starter.pg || '') ? starter.pg : null;
    append({ ev: 'campaign', c: rt.id, test, country, gmSeat, landing: L, ...(starter && { starter: starter.kind || 'phone', pg, arm: starter.arm || null, ...(starter.forced && { forced: true }) }) });
    if (starter) append({ ev: 'phone', pg, test, country, landing: L, c: rt.id, arm: starter.arm || null, ...(starter.forced && { forced: true }) });
    nets.set(rt.id, { h: netHash(req), at: now() });
    for (const [c, n] of nets) if (now() - n.at > 86400e3) nets.delete(c);
  }
  function seatMade(rt, args, by) { // a seat.create committed
    const t = tables.get(rt.id);
    if (!t || !by || args?.kind !== 'human') return;
    append({ ev: 'invite', c: rt.id, seat: args.id });
  }
  function attached(rt, seat, req) { // a connection said hello (an HTTP-upgrade or SSE request)
    const t = tables.get(rt.id), s = rt.state.seats[seat];
    if (!t || s?.kind !== 'human') return;
    const gmSide = seat === t.gmSeat;
    if (gmSide) { if (!t.opened) append({ ev: 'open', c: rt.id }); if (!gmOn.has(rt.id)) gmOn.set(rt.id, now()); }
    else if (!t.joined.has(seat)) append({ ev: 'join', c: rt.id, seat });
    // played: the GM has opened it and another person has joined, in either order (once per table, ever)
    if (!t.played && t.opened && t.joined.size) {
      const n = nets.get(rt.id), who = gmSide ? [...t.joined][0] : seat;
      const ev = append({ ev: 'played', c: rt.id, id: newId('pl', 12), seat: who, together: gmOnline(rt, t) && otherOnline(rt, t), sameNet: !gmSide && n && req ? n.h === netHash(req) : null, country: t.country, adEligible: adEligibleCountry(t.country), landing: t.landing });
      if (counted(t)) for (const fn of hooks) { try { fn(ev); } catch (err) { log(`funnel hook: ${err.message}`); } }
    }
    if (!t.together && t.played && !t.played.together && gmOnline(rt, t) && otherOnline(rt, t)) append({ ev: 'together', c: rt.id });
  }
  // a connection closed (after the runtime let go of it): the GM's time on the table
  function detached(rt, seat) {
    const t = tables.get(rt.id);
    if (!t || seat !== t.gmSeat || !gmOn.has(rt.id) || gmOnline(rt, t)) return;
    const ms = gmMsOf(rt.id, t); gmOn.delete(rt.id);
    if (!t.engaged) { check(rt.id, t, ms); if (!t.engaged) append({ ev: 'gmtime', c: rt.id, ms: Math.round(ms) }); }
  }
  // a command committed (relay/campaign.js afterCommit): the GM's first real action
  function committed(rt, rec, by) {
    const t = tables.get(rt.id);
    if (!t || t.engaged || by !== t.gmSeat || rt.state.seats[by]?.kind !== 'human') return;
    if (!t.acted) { const what = realAction(rec); if (!what) return; append({ ev: 'acted', c: rt.id, what }); }
    check(rt.id, t);
  }
  const gmMsOf = (c, t) => t.gmMs + (gmOn.has(c) ? now() - gmOn.get(c) : 0);
  function check(c, t, ms = gmMsOf(c, t)) {
    if (t.engaged || !t.acted || ms < engagedMs) return;
    append({ ev: 'engaged', c, secs: Math.round(ms / 1000), what: t.acted });
  }
  const sweep = setInterval(() => { for (const c of gmOn.keys()) { const t = tables.get(c); if (t) check(c, t); } }, sweepMs);
  sweep.unref?.();
  const humans = (rt) => [...rt.conns].map(c => c.seat).filter(s => rt.state.seats[s]?.kind === 'human');
  const gmOnline = (rt, t) => humans(rt).includes(t.gmSeat);
  const otherOnline = (rt, t) => humans(rt).some(s => s !== t.gmSeat);

  // ---- the phone page (client/phone.js) and its handoff link (relay/linkmail.js) ----
  function phoneShown({ req, pg, landing }) {
    const country = countryOf(req);
    return append({ ev: 'phone', pg: PG.test(pg || '') ? pg : null, test: testReason(req, ''), country, landing: cleanLanding(landing, { clicks: adEligibleCountry(country) }) });
  }
  // c: the table the link opens (the phone arrival's starter table, its GM seat: relay/starter.js), when there is one
  function handoffSent({ req, h, pg, landing, via = 'email', c = null }) {
    const country = countryOf(req);
    for (const [k, v] of handoffs) if (now() - v.at > 120 * 86400e3) handoffs.delete(k);
    if (handoffs.has(h)) return null; // (a link the page made is registered once)
    return append({ ev: 'handoff', h, pg: PG.test(pg || '') ? pg : null, via: HANDOFF_VIA.includes(via) ? via : 'email', ...(CMP.test(c || '') && tables.has(c) && { c }), test: testReason(req, ''), country, landing: cleanLanding(landing, { clicks: adEligibleCountry(country) }) });
  }
  // -> the line, or null (an unknown kind, no page id, or that page already said it). ms: when it happened, in ms since the
  // page began to load (the page's own clock: performance.now()); how: which one, from the step's own short list (STEP_HOW)
  const stepsSeen = new Map(); // pg -> Set(what), memory only, bounded
  function phoneStep({ req, pg, what, ms = null, how = null }) {
    if (!PG.test(pg || '') || !PHONE_STEPS.includes(what)) return null;
    let S = stepsSeen.get(pg); if (!S) { S = new Set(); stepsSeen.set(pg, S); if (stepsSeen.size > 20000) stepsSeen.delete(stepsSeen.keys().next().value); }
    if (S.has(what)) return null; S.add(what);
    const t = Number(ms), h = STEP_HOW[what]?.includes(how) ? how : null;
    return append({ ev: 'phone_step', pg, what, ...(Number.isFinite(t) && t >= 0 && t < 864e5 && { ms: Math.round(t) }), ...(h && { how: h }), test: testReason(req, ''), country: countryOf(req) });
  }
  // THE PHONE ARRIVAL'S TABLES (relay/starter.js): one never touched may be tidied away. Touched: its GM did something
  // real (acted), someone else was invited or joined, or its link was opened on a computer.
  function starterTables() { return [...tables].filter(([, t]) => t.starter && !t.gone).map(([c, t]) => ({ c, at: t.at, test: t.test, touched: !!(t.acted || t.invites || t.joined.size || t.elsewhere), acted: t.acted, elsewhere: t.elsewhere })); }
  const starterGone = (c, why) => { if (tables.get(c)?.starter) append({ ev: 'starter_gone', c, why }); };
  const banditSet = (o, why = '') => { const set = bandit.setOverride(o); if (set) append({ ev: 'bandit', set, ...(why && { why: String(why).slice(0, 80) }) }); return set; };
  const knownHandoff = (h) => handoffs.has(h);
  // -> true when this is the first open of that link on that kind of device (an unknown link: false, nothing written)
  function handoffOpened({ req, h, device }) {
    const d = device === 'phone' ? 'phone' : 'desktop', H = handoffs.get(h);
    if (!HANDOFF.test(h || '') || !H || H.opened.has(d)) return false;
    append({ ev: 'handoff_open', h, device: d, test: testReason(req, ''), country: countryOf(req) });
    return true;
  }

  return {
    file, created, seatMade, attached, detached, committed, phoneShown, handoffSent, handoffOpened, phoneStep, knownHandoff,
    starterTables, starterGone, bandit, banditSet,
    onPlayed: (fn) => { hooks.push(fn); },
    table: (cid) => { const t = tables.get(cid); return t ? { ...t, joined: [...t.joined], gmMs: gmMsOf(cid, t) } : null; },
    handoff: (h) => { const H = handoffs.get(h); return H ? { at: H.at, opened: [...H.opened] } : null; },
    sweep: () => { for (const c of gmOn.keys()) { const t = tables.get(c); if (t) check(c, t); } },
    // the relay is stopping: the GM's time so far is written now (the connections' own close events may come too late)
    close: () => { clearInterval(sweep); for (const c of [...gmOn.keys()]) { const t = tables.get(c); if (t && !t.engaged) { const ms = gmMsOf(c, t); check(c, t, ms); if (!t.engaged) append({ ev: 'gmtime', c, ms: Math.round(ms) }); } gmOn.delete(c); } },
    report: (opts = {}) => report(readEvents(file), opts),
  };
}

// ---- the report (engine/tools/funnel_report.mjs and GET /admin/funnel): from the file, so a hand edit shows at once ----
export function readEvents(file) {
  const out = [];
  try { for (const line of fs.readFileSync(file, 'utf8').split('\n')) { if (!line.trim()) continue; try { out.push(JSON.parse(line)); } catch { } } } catch { }
  return out;
}
// ---- THE JOURNEY (2026-11-25; engine/tools/funnel_report.mjs --journey): one visitor's path end to end, to check that the
// attribution holds at every step: the phone page (pg_…) → each handoff (hd_…, by email | share | copy | ics) → that link
// opened on a computer → the table started there (landing.handoff = hd_…) → played. TEST LINES ARE INCLUDED, each with
// its `test` (sandbox | name | local) or by-hand exclusion, because the check is run with our own test journeys; report()
// above is untouched and still leaves them out. key: a phone page (pg_…), a handoff (hd_…), a table (cmp_…), or a value one
// of the landings carries (an ad click id, a utm_campaign …).
// -> { key, carry: [keys the first landing had], phones: [{ pg, at, test, country, landing, steps, handoffs: [{ h, via, at,
//      test, country, landing, opens: [{device, at, test}], tables: [{ c, at, test, country, landing, opened, invites, joins,
//      played: {at, together, sameNet, landing} | null, engaged }] }] }], lost: [{ step, key, want, got }], gaps: [what],
//      coherent (nothing lost), complete (every handoff reached a desktop open, a table and 'played') }
export const CARRY_KEYS = [...LANDING_KEYS.filter(k => k !== 'referrer' && k !== 'landed'), ...CLICK_KEYS];
export function journey(events, key) {
  key = String(key || '');
  const P = new Map(), ST = new Map(), H = new Map(), O = new Map(), T = new Map(), X = new Map();
  for (const e of events) {
    if ((e.ev === 'exclude' || e.ev === 'include') && e.c) { if (e.ev === 'exclude') X.set(e.c, e.why || 'by hand'); else X.delete(e.c); continue; }
    if (e.ev === 'phone' && e.pg) { if (!P.has(e.pg)) P.set(e.pg, e); continue; }
    if (e.ev === 'phone_step' && e.pg) { const s = ST.get(e.pg) || []; if (!s.includes(e.what)) s.push(e.what); ST.set(e.pg, s); continue; }
    if (e.ev === 'handoff' && e.h) { if (!H.has(e.h)) H.set(e.h, e); continue; }
    if (e.ev === 'handoff_open' && e.h) { const o = O.get(e.h) || []; if (!o.some(x => x.device === e.device)) o.push(e); O.set(e.h, o); continue; }
    if (e.ev === 'campaign') { T.set(e.c, { line: e, opened: false, invites: 0, joins: 0, played: null, together: false, engaged: null }); continue; }
    const t = T.get(e.c); if (!t) continue;
    if (e.ev === 'open') t.opened = true; else if (e.ev === 'invite') t.invites++; else if (e.ev === 'join') t.joins++;
    else if (e.ev === 'played') t.played ??= e; else if (e.ev === 'together') t.together = true; else if (e.ev === 'engaged') t.engaged ??= e;
  }
  const pgs = new Set(), hs = new Set(), cs = new Set();
  const carries = (L) => !!L && Object.entries(L).some(([k, v]) => k !== 'landed' && v === key);
  if (/^pg_/.test(key)) pgs.add(key); else if (/^hd_/.test(key)) hs.add(key); else if (/^cmp_/.test(key)) cs.add(key);
  else {
    for (const [pg, e] of P) if (carries(e.landing)) pgs.add(pg);
    for (const [h, e] of H) if (carries(e.landing)) hs.add(h);
    for (const [c, t] of T) if (carries(t.line.landing)) cs.add(c);
  }
  for (let n = -1; n !== pgs.size + hs.size + cs.size;) { // the closure: page ↔ its handoffs ↔ the tables started from them
    n = pgs.size + hs.size + cs.size;
    for (const [h, e] of H) { if (e.pg && pgs.has(e.pg)) hs.add(h); if (hs.has(h) && e.pg) pgs.add(e.pg); if (hs.has(h) && e.c && T.has(e.c)) cs.add(e.c); }
    for (const [c, t] of T) { const h = t.line.landing?.handoff; if (h && hs.has(h)) cs.add(c); if (cs.has(c) && h) hs.add(h); const pg = t.line.pg; if (pg && pgs.has(pg)) cs.add(c); if (cs.has(c) && pg) pgs.add(pg); } // (a starter table: made by its phone page)
  }
  const why = (e, id) => e?.test || X.get(id) || null, iso = (ms) => new Date(ms).toISOString();
  const tableOf = (c) => { const t = T.get(c), L = t.line; return { c, at: iso(L.at), test: why(L, c), country: L.country || null, landing: L.landing || null, ...(L.starter && { starter: L.starter, pg: L.pg || null, arm: L.arm || null }), opened: t.opened, invites: t.invites, joins: t.joins, played: t.played ? { at: iso(t.played.at), together: !!(t.played.together || t.together), sameNet: t.played.sameNet ?? null, landing: t.played.landing || null } : null, engaged: !!t.engaged }; };
  const handoffOf = (h) => { const e = H.get(h); return { h, via: e?.via || 'email', at: e ? iso(e.at) : null, test: why(e, h) || (e?.pg && X.get(e.pg)) || null, country: e?.country || null, landing: e?.landing || null, opens: (O.get(h) || []).map(o => ({ device: o.device, at: iso(o.at), test: o.test || null })), ...(e?.c && { c: e.c }), tables: [...cs].filter(c => T.get(c).line.landing?.handoff === h || (e?.c && c === e.c)).map(tableOf) }; };
  const phones = [...pgs].filter(pg => P.has(pg) || [...hs].some(h => H.get(h)?.pg === pg)).sort().map(pg => { const e = P.get(pg); return { pg, at: e ? iso(e.at) : null, test: why(e, pg), country: e?.country || null, landing: e?.landing || null, ...(e?.arm && { arm: e.arm }), ...(e?.c && { starter: tableOf(e.c) }), steps: ST.get(pg) || [], handoffs: [...hs].filter(h => H.get(h)?.pg === pg).map(handoffOf) }; });
  const handed = (c) => [...hs].some(h => H.get(h)?.c === c), ownPage = (c) => { const pg = T.get(c).line.pg; return pg && phones.some(p => p.pg === pg); };
  const loose = { handoffs: [...hs].filter(h => !H.get(h)?.pg || !pgs.has(H.get(h).pg)).filter(h => !phones.some(p => p.handoffs.some(x => x.h === h))).map(handoffOf), tables: [...cs].filter(c => !hs.has(T.get(c).line.landing?.handoff) && !handed(c) && !ownPage(c)).map(tableOf) };
  // the check: every key the visit arrived with, at every step after it
  const first = phones.find(p => p.landing)?.landing || loose.handoffs.find(x => x.landing)?.landing || loose.tables.find(x => x.landing)?.landing || {};
  const carry = CARRY_KEYS.filter(k => first[k]), lost = [], gaps = [];
  const cmp = (step, L) => { for (const k of carry) if ((L || {})[k] !== first[k]) lost.push({ step, key: k, want: first[k], got: (L || {})[k] ?? null }); };
  const allH = [...phones.flatMap(p => p.handoffs), ...loose.handoffs];
  // THE PHONE ARRIVAL (2026-11-25): the table is made on the phone (its 'campaign' line carries the page's landing and pg) and
  // the handoff opens THAT table on the computer (the handoff line's c); a table started on the computer from the link
  // (landing.handoff) still counts as before
  for (const p of phones) if (p.starter) { cmp(`starter table ${p.starter.c}`, p.starter.landing); if (p.starter.played) cmp(`played ${p.starter.c}`, p.starter.played.landing); }
  for (const x of allH) {
    cmp(`handoff ${x.h} (${x.via})`, x.landing);
    if (!x.opens.some(o => o.device === 'desktop')) gaps.push(`handoff ${x.h} (${x.via}): never opened on a computer`);
    if (!x.tables.length) gaps.push(`handoff ${x.h} (${x.via}): no table started from it`);
    for (const t of x.tables) {
      if (x.c === t.c) { if (!t.played) gaps.push(`table ${t.c}: not played`); continue; } // (the starter table: compared above, with its page)
      cmp(`table ${t.c}`, t.landing); if (t.landing?.handoff !== x.h) lost.push({ step: `table ${t.c}`, key: 'handoff', want: x.h, got: t.landing?.handoff ?? null }); if (!t.played) gaps.push(`table ${t.c}: not played`); else cmp(`played ${t.c}`, t.played.landing);
    }
  }
  for (const t of loose.tables) { cmp(`table ${t.c}`, t.landing); if (t.played) cmp(`played ${t.c}`, t.played.landing); }
  if (!allH.length) gaps.push('no handoff');
  return { key, carry, phones, loose, lost, gaps, coherent: !lost.length && !!carry.length, complete: !lost.length && !gaps.length && !!allH.length };
}
const dayOf = (ms, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
export const DAY_COLS = ['started', 'invites', 'invited', 'joined', 'played', 'together', 'sameNet', 'engaged'];
// (2026-11-25) touched / acted / asked / starter were added for the phone arrival; the older columns keep their meaning
export const PHONE_COLS = ['phone', 'touched', 'acted', 'asked', 'tapped', 'handoff', 'opened', 'fromPhone', 'starter'];
// the phone page's own lines (client/phone.js, client/starterflow.js): what it saw, once per page each, with `ms` (since the
// page began to load) and, for some, `how`. The v2 front door's (2026-11-24): tap_* = a button pressed (share: the phone's
// share sheet; email: the email form opened; copy; ics: the calendar reminder; here: "try it on this phone").
// THE PHONE ARRIVAL'S LADDER (2026-11-25, Harry: "the moment a new user does something meaningful and goes 'huh, cool'"):
//   painted         the first paint (the browser's first-contentful-paint)      game_ready   the table drawn, the loading screen gone
//   first_touch     a finger on the 3D view          first_camera   a pan, zoom or turn of the view (how)
//   first_menu      Build, Pawns or the bar opened (how)          first_action   placed, moved, built or rolled (how: core/acts.js)
//   first_building  a room or a building went up (how)
//   beat_1 / beat_2 / beat_3   the loading sheet's beats came up, one after another (2026-11-29: the line, the film, the
//                   second line; before that the sheet went half way: sheet_half, kept for the old lines)
//   sheet_strip (how: touch | ready: the beats waited on the load | beats: the load waited on the beats) / sheet_closed
//                   (how: the stage the ✕ was pressed from) / sheet_reopened
//   ask_shown       "Nice. Want this on your computer?" offered (how: strip | pill); then tap_share / tap_copy / tap_email,
//                   share_done, copy_ok, and the 'handoff' line; 'handoff_open' when it is opened on a computer
export const PHONE_STEPS = ['video_start', 'video_end', 'cta_visible', 'tap_share', 'tap_email', 'tap_copy', 'tap_ics', 'tap_here', 'share_done', 'share_cancel', 'copy_ok', 'email_fail',
  'painted', 'game_ready', 'first_touch', 'first_camera', 'first_menu', 'first_action', 'first_building', 'beat_1', 'beat_2', 'beat_3', 'sheet_half', 'sheet_strip', 'sheet_closed', 'sheet_reopened', 'ask_shown'];
const STAGES = ['full', 'half', 'strip', 'pill', 'ask'];
export const STEP_HOW = { first_action: ACT_KINDS, first_menu: ['build', 'pawns', 'bar'], first_camera: ['pan', 'zoom', 'rotate'], first_building: ['room', 'building'], sheet_strip: ['ready', 'touch', 'beats'], sheet_closed: STAGES, sheet_reopened: STAGES, ask_shown: ['strip', 'pill'] };
// the ladder as the report reads it, in order (the steps above, the handoff line and its first open on a computer)
export const LADDER = ['painted', 'game_ready', 'first_touch', 'first_camera', 'first_menu', 'first_action', 'first_building', 'ask_shown', 'tap_share', 'tap_copy', 'tap_email', 'handoff', 'opened'];
export const HANDOFF_VIA = ['email', 'share', 'copy', 'ics'];
export const BY_KEYS = ['utm_content', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'ref', 'referrer'];
// -> { tz, days: [{day, started, invites, invited, joined, played, together, sameNet, engaged, phone, handoff, opened,
//      fromPhone}], totals, excluded: {why: n}, by?: [...], tables? }
//   started   tables started that day             invites   invites made that day (seats)
//   invited   tables whose FIRST invite was that day   joined   tables whose first other person arrived that day
//   played    tables that played that day (the counted event)   together   of those, the GM and the player were on at once
//   sameNet   of those, the player came from the GM's own network (maybe the GM opening their own invite)
//   engaged   tables that became engaged that day (the GM 180 s on it and a real action: see ENGAGED at the top)
//   phone     the phone page shown   handoff   its "email yourself the link" sent   opened   such a link opened on a
//             computer (first open per link)   fromPhone   tables started that day from an opened handoff link
// by: 'utm_content' (or another BY_KEYS key) adds rows per value of that key and the click id's platform (`click`:
//   google | meta | reddit | … | null), with the same counts; a handoff's opens and tables count under the phone visit's.
export function report(events, { days = 30, tz = 'America/Los_Angeles', tests = false, until = Date.now(), by = null } = {}) {
  const T = new Map(), H = new Map(), P = [], X = new Map(), S = []; // X: a phone page (pg_) or handoff (hd_) excluded by hand; S: phone_step lines
  for (const e of events) if ((e.ev === 'exclude' || e.ev === 'include') && /^(pg|hd)_/.test(e.c || '')) { if (e.ev === 'exclude') X.set(e.c, e.why || 'by hand'); else X.delete(e.c); }
  for (const e of events) {
    if (e.ev === 'phone') { P.push(e); continue; }
    if (e.ev === 'phone_step') { S.push(e); continue; }
    if (e.ev === 'handoff') { H.set(e.h, { ...e, opens: [] }); continue; }
    if (e.ev === 'handoff_open') { const h = H.get(e.h); if (h && !h.opens.some(o => o.device === e.device)) h.opens.push(e); continue; }
    if (e.ev === 'campaign') T.set(e.c, { c: e.c, at: e.at, test: e.test || null, excluded: null, country: e.country || null, landing: e.landing || null, invites: [], joins: [], played: null, together: null, engaged: null, starter: e.starter || null, pg: e.pg || null, arm: e.arm || null });
    const t = T.get(e.c); if (!t) continue;
    if (e.ev === 'invite') t.invites.push(e.at);
    else if (e.ev === 'join') t.joins.push(e.at);
    else if (e.ev === 'played') t.played = e;
    else if (e.ev === 'together') t.together = e.at;
    else if (e.ev === 'engaged') t.engaged ??= e;
    else if (e.ev === 'exclude') t.excluded = e.why || 'by hand';
    else if (e.ev === 'include') t.excluded = null;
  }
  const since = until - days * 86400e3;
  const zero = () => Object.fromEntries([...DAY_COLS, ...PHONE_COLS].map(k => [k, 0]));
  const rows = new Map(), row = (ms) => { const d = dayOf(ms, tz); if (!rows.has(d)) rows.set(d, { day: d, ...zero() }); return rows.get(d); };
  const groups = new Map(), byKey = BY_KEYS.includes(by) ? by : null;
  const group = (landing) => { const v = landing?.[byKey] ?? null, click = clickSourceOf(landing), k = `${v}\u0000${click}`; if (!groups.has(k)) groups.set(k, { [byKey]: v, click, ...zero() }); return groups.get(k); };
  const excluded = {}, totals = zero();
  const add = (k, ms, landing) => { if (ms < since || ms > until) return; row(ms)[k]++; totals[k]++; if (byKey) group(landing)[k]++; };
  for (const t of T.values()) {
    const why = t.test || t.excluded;
    if (why) { if (t.at >= since) excluded[why] = (excluded[why] || 0) + 1; continue; }
    const L = t.landing;
    add(t.starter ? 'starter' : 'started', t.at, L); // (a phone arrival's own table is not a table someone started: its own column)
    if (L?.handoff && H.has(L.handoff)) add('fromPhone', t.at, H.get(L.handoff).landing || L);
    for (const at of t.invites) add('invites', at, L);
    if (t.invites.length) add('invited', Math.min(...t.invites), L);
    if (t.joins.length) add('joined', Math.min(...t.joins), L);
    if (t.played) { add('played', t.played.at, L); if (t.played.together || t.together) add('together', t.played.at, L); if (t.played.sameNet) add('sameNet', t.played.at, L); }
    if (t.engaged) add('engaged', t.engaged.at, L);
  }
  // the phone page: the same exclusions (sandbox, box-local), each line on its own
  const skip = (e, kind) => { const why = e.test || X.get(kind === 'phone' ? e.pg : e.h) || (kind === 'handoff' && X.get(e.pg)); if (!why) return false; if (e.at >= since && e.at <= until) excluded[`${kind} ${why}`] = (excluded[`${kind} ${why}`] || 0) + 1; return true; };
  const pgLanding = new Map();
  for (const e of P) { if (e.pg) pgLanding.set(e.pg, e.landing); if (!skip(e, 'phone')) add('phone', e.at, e.landing); }
  // the front door's steps: per kind, once per page (the relay writes each once; a restart could repeat one, so counted by page)
  const steps = Object.fromEntries(PHONE_STEPS.map(k => [k, 0])), via = Object.fromEntries(HANDOFF_VIA.map(k => [k, 0])), stepSeen = new Set(), tappedPg = new Set();
  const COL = { first_touch: 'touched', first_action: 'acted', ask_shown: 'asked' };
  // THE LADDER (2026-11-25): per step, how many pages reached it, how soon (ms since the page began to load: median, 75th),
  // and which (how); and the same per arm (the bandit's, core/phonearms.js), from the page's 'phone' line
  const reached = new Map(LADDER.map(k => [k, new Map()])); // what -> pg -> ms|null
  const howOf = {};
  for (const e of S) {
    if (e.at < since || e.at > until || e.test || X.get(e.pg) || stepSeen.has(e.pg + ' ' + e.what)) continue;
    stepSeen.add(e.pg + ' ' + e.what); if (e.what in steps) steps[e.what]++;
    if (/^tap_/.test(e.what) && !tappedPg.has(e.pg)) { tappedPg.add(e.pg); add('tapped', e.at, pgLanding.get(e.pg)); }
    if (COL[e.what]) add(COL[e.what], e.at, pgLanding.get(e.pg));
    reached.get(e.what)?.set(e.pg, Number.isFinite(e.ms) ? e.ms : null);
    if (e.how) { const o = howOf[e.what] ??= {}; o[e.how] = (o[e.how] || 0) + 1; }
  }
  for (const h of H.values()) {
    if (skip(h, 'handoff')) continue;
    if (h.at >= since && h.at <= until) { via[HANDOFF_VIA.includes(h.via) ? h.via : 'email']++; if (h.pg && !reached.get('handoff').has(h.pg)) reached.get('handoff').set(h.pg, null); }
    add('handoff', h.at, h.landing);
    const o = h.opens.find(x => x.device === 'desktop' && !x.test); if (o) { add('opened', o.at, h.landing); if (h.pg && o.at >= since && o.at <= until) reached.get('opened').set(h.pg, null); }
  }
  const q = (xs, f) => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[Math.min(v.length - 1, Math.floor(f * v.length))] : null; };
  const ladderOf = (pgs) => LADDER.map(what => { const m = reached.get(what), ms = []; let n = 0; for (const [pg, t] of m) if (!pgs || pgs.has(pg)) { n++; ms.push(t); } return { what, n, med: q(ms, 0.5), p75: q(ms, 0.75) }; });
  const phonesIn = P.filter(e => e.pg && e.at >= since && e.at <= until && !skip({ ...e, at: -Infinity }, 'phone'));
  const ladder = { phones: phonesIn.length, steps: ladderOf(null), how: howOf, byArm: {} };
  for (const e of phonesIn) if (e.arm) ladder.byArm[e.arm] ??= null;
  for (const arm of Object.keys(ladder.byArm)) { const pgs = new Set(phonesIn.filter(e => e.arm === arm).map(e => e.pg)); ladder.byArm[arm] = { phones: pgs.size, steps: ladderOf(pgs) }; }
  const out = { tz, since: new Date(since).toISOString(), until: new Date(until).toISOString(), days: [...rows.values()].sort((a, b) => a.day < b.day ? -1 : 1), totals, excluded, steps, via, ladder, bandit: banditStats(events, { now: until }) };
  if (byKey) out.by = [...groups.values()].sort((a, b) => b.started + b.phone - (a.started + a.phone) || String(a[byKey]).localeCompare(String(b[byKey])));
  if (tests) out.tables = [...T.values()].filter(t => t.at >= since).map(t => ({ c: t.c, at: new Date(t.at).toISOString(), test: t.test, excluded: t.excluded, country: t.country, invites: t.invites.length, joins: t.joins.length, played: !!t.played, together: !!(t.played?.together || t.together), sameNet: t.played?.sameNet ?? null, engaged: !!t.engaged, click: clickSourceOf(t.landing), handoff: t.landing?.handoff || null, landing: t.landing }));
  return out;
}
