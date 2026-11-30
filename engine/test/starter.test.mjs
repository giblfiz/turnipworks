// THE PHONE ARRIVAL (2026-11-25; relay/starter.js, relay/bandit.js, relay/funnel.js; docs/UI.md "The phone arrival"):
// the starter table (made from the template on the GM's own seat, never counted as acting, nothing on its undo), the arm
// (Thompson sampling with a floor, sticky, forced, set by hand), the ladder's lines (ms, how), the handoff tied to the
// table, the report's PHONE columns, ladder and arms, the journey, and the tidy (untouched starters go after N days, and
// when the relay is full).   node engine/test/starter.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { startRelay } from '../relay/server.js';
import { readEvents, report, journey, PHONE_COLS, PHONE_STEPS, LADDER, STEP_HOW } from '../relay/funnel.js';
import { allocation, betaSample, makeBandit, banditStats, parseOverride, cleanOverride, FLOOR, RESOLVE_MS } from '../relay/bandit.js';
import { PHONE_ARMS } from '../core/phonearms.js';
import { actOf, builtOf, ACT_KINDS } from '../core/acts.js';
import { loadStarterTemplate } from '../relay/starter.js';

let checks = 0, fails = 0;
const ok = (c, m, extra) => { checks++; if (!c) { fails++; console.log('FAIL', m, extra ?? ''); } else if (process.env.V) console.log('ok', m); };
const dirs = []; process.on('exit', () => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = (p) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), p)); dirs.push(d); return d; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; // (a fixed sequence)

// ---------------- 1. the shared pieces ----------------
ok(actOf('token.move') === 'moved' && actOf('object.place') === 'placed' && actOf('room.spawn') === 'built' && actOf('dice.roll') === 'rolled' && actOf('chat.say') === null && actOf('batch', { ops: [{ type: 'fog.x' }, { type: 'object.move' }] }) === 'moved', 'core/acts.js: placed, moved, built, rolled; not chat; a batch by its first real op');
ok(builtOf('room.spawn') === 'room' && builtOf('batch', { ops: [{ type: 'room.spawn' }, { type: 'room.spawn' }] }) === 'building' && builtOf('token.move') === null, 'a building went up: a room, or several rooms in one go');
ok(ACT_KINDS.join() === 'placed,moved,built,rolled' && STEP_HOW.first_action.join() === ACT_KINDS.join(), 'first_action names the four kinds');
ok(['painted', 'first_touch', 'first_camera', 'first_menu', 'first_action', 'first_building', 'beat_1', 'beat_2', 'beat_3', 'sheet_half', 'sheet_strip', 'sheet_closed', 'sheet_reopened', 'ask_shown', 'game_ready'].every(k => PHONE_STEPS.includes(k)) && ['video_start', 'tap_share', 'tap_email', 'tap_copy', 'tap_ics', 'tap_here', 'share_done', 'copy_ok'].every(k => PHONE_STEPS.includes(k)), 'the ladder steps are known, and the v2 steps are still there (the 48 h numbers stay comparable)');
ok(['phone', 'tapped', 'handoff', 'opened', 'fromPhone'].every(k => PHONE_COLS.includes(k)) && ['touched', 'acted', 'asked', 'starter'].every(k => PHONE_COLS.includes(k)), 'PHONE columns: the old ones kept, touched / acted / asked / starter added');
const TPL = loadStarterTemplate();
ok(!TPL.error && TPL.doc.objects.length >= 3 && TPL.doc.pawns.length >= 1 && TPL.config.nudge?.type && TPL.config.camera?.focus, 'the starter template loads: things, pawns, the nudge and the camera', TPL.error);
ok(TPL.doc.objects.length + TPL.doc.pawns.length <= 12, 'the template is small (a phone loads it): at most a dozen pieces', TPL.doc.objects.length + TPL.doc.pawns.length);

// ---------------- 2. the bandit ----------------
{ let s = 0; const n = 4000, xs = []; for (let i = 0; i < n; i++) { const x = betaSample(3, 7, rnd); xs.push(x); s += x; } const m = s / n; ok(Math.abs(m - 0.3) < 0.02 && xs.every(x => x > 0 && x < 1), 'Beta(3, 7) samples average 0.3', m); }
{ const a = allocation({ A: { wins: 0, trials: 0 }, B: { wins: 0, trials: 0 } }, { rnd }); ok(Math.abs(a.p.A - 0.5) < 0.05 && Math.abs(a.p.A + a.p.B - 1) < 1e-9, 'no data: about half each', a.p); }
{ const a = allocation({ A: { wins: 60, trials: 100 }, B: { wins: 10, trials: 100 } }, { rnd }); ok(a.best.A > 0.99 && Math.abs(a.p.B - FLOOR) < 0.01 && a.p.A <= 1 - FLOOR + 1e-9, 'a clear winner gets the most, the loser keeps its floor (20%)', a.p); }
{ const a = allocation({ A: { wins: 10, trials: 100 }, B: { wins: 12, trials: 100 } }, { rnd }); ok(a.p.A >= FLOOR && a.p.B >= FLOOR && a.p.B > a.p.A, 'close arms: both above the floor, the better one ahead', a.p); }
ok(parseOverride('auto').mode === 'auto' && parseOverride('B').arm === 'B' && Math.abs(parseOverride('A=3,B=1').weights.A - 0.75) < 1e-9 && parseOverride('Z') === null && cleanOverride({ mode: 'weights', weights: { A: -1, B: 2 } }) === null, 'the override words: auto, an arm, weights (normalised); nothing else');
{
  const dir = tmp('tw-bandit-'); let t = 1e12; const B = makeBandit({ dataDir: dir, now: () => t, rnd });
  const seen = new Set(); for (let i = 0; i < 200; i++) seen.add(B.assign().arm);
  ok(seen.size === 2, 'a new visitor gets either arm', [...seen]);
  ok(B.assign({ prev: 'B' }).arm === 'B' && B.assign({ prev: 'B' }).how === 'sticky' && B.assign({ prev: 'Q' }).how !== 'sticky', 'sticky: a visitor keeps the arm it has (an unknown one is drawn again)');
  ok(B.assign({ force: 'A' }).how === 'forced', '?arm= forces, marked forced');
  // A wins 8 of 10, B 1 of 10 (resolved): auto leans to A, B keeps its floor
  for (let i = 0; i < 10; i++) { B.fold({ ev: 'phone', at: t - RESOLVE_MS - 1, pg: `pg_a${i}xxxxxxx`, arm: 'A', c: `cmp_a${i}xx` }); B.fold({ ev: 'phone', at: t - RESOLVE_MS - 1, pg: `pg_b${i}xxxxxxx`, arm: 'B', c: `cmp_b${i}xx` }); }
  for (let i = 0; i < 8; i++) B.fold({ ev: 'phone_step', pg: `pg_a${i}xxxxxxx`, what: 'first_action', how: 'built' });
  B.fold({ ev: 'acted', c: 'cmp_b0xx', what: 'moved' }); B.fold({ ev: 'acted', c: 'cmp_b1xx', what: 'invited' }); // (an invite is not the reward)
  B.fold({ ev: 'phone', at: t, pg: 'pg_testxxxxxx', arm: 'B', test: 'sandbox' }); B.fold({ ev: 'phone', at: t, pg: 'pg_forcexxxxx', arm: 'B', forced: true });
  B.fold({ ev: 'phone', at: t, pg: 'pg_newxxxxxxx', arm: 'A' }); // (just now: pending, not a failure yet)
  const st = B.status(), A = st.arms.find(a => a.id === 'A'), Bb = st.arms.find(a => a.id === 'B');
  ok(A.wins === 8 && A.trials === 10 && A.pending === 1 && Bb.wins === 1 && Bb.trials === 10 && Bb.tests === 2, 'counts: wins from first_action or the table acting (not an invite); tests and forced out; a fresh visitor pending', st.arms);
  ok(st.mode === 'auto' && A.share > 0.7 && Math.abs(Bb.share - FLOOR) < 0.02, 'auto: A leads, B at its floor', [A.share, Bb.share]);
  B.setOverride({ mode: 'fixed', arm: 'B' });
  ok([...Array(50)].every(() => B.assign().arm === 'B') && B.status().mode === 'fixed', 'by hand: fixed on B, every new visitor gets B');
  fs.writeFileSync(B.file, JSON.stringify({ mode: 'weights', weights: { A: 1, B: 0 } }));
  ok([...Array(50)].every(() => B.assign().arm === 'A'), 'the override file is read when it changes (no restart)');
  fs.unlinkSync(B.file); ok(B.status().mode === 'auto', 'the file gone: auto again');
  const S = banditStats([{ ev: 'phone', at: 0, pg: 'pg_zzzzzzzzzz', arm: 'A' }, { ev: 'phone_step', at: 1, pg: 'pg_zzzzzzzzzz', what: 'first_action' }], { now: 1e13, rnd });
  ok(S.arms.length === PHONE_ARMS.length && S.arms[0].wins === 1 && S.floor === FLOOR, 'banditStats reads the same from the file (the report)', S.arms);
}

// ---------------- 3. the relay: a starter table ----------------
const dataDir = tmp('tw-starter-');
let relay = await startRelay({ port: 0, dataDir, log: () => {} });
const base = () => `http://127.0.0.1:${relay.port}`;
const req = async (p, { method = 'GET', body, headers = {} } = {}) => { const r = await fetch(base() + p, { method, headers, body: body ? JSON.stringify(body) : undefined }); const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json() : await r.text() }; };
const CF = { 'cf-ipcountry': 'US', 'x-real-ip': '2001:db8::9' };
const events = () => readEvents(path.join(dataDir, 'funnel', 'events.jsonl'));
const AD = { utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'phone-ad', utm_content: 'dice', gclid: 'GCLtest42', landed: Date.now() - 2000 };
const hello = (token) => new Promise((resolve, reject) => {
  const ws = new WebSocket(`ws://127.0.0.1:${relay.port}/ws`, { headers: { 'x-real-ip': '2001:db8::7' } });
  ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', token })));
  ws.on('message', (m) => { const x = JSON.parse(m); if (x.t === 'welcome') resolve(ws); if (x.t === 'denied') reject(new Error(x.why)); });
  ws.on('error', reject);
});

const s1 = (await req('/campaigns', { method: 'POST', headers: CF, body: { starter: 'phone', pg: 'pg_one1one1on', landing: AD } })).body;
ok(s1.ok && s1.token && s1.campaign && s1.starter && PHONE_ARMS.some(a => a.id === s1.starter.arm) && s1.starter.how === 'auto', 'POST /campaigns {starter}: a table, a GM token, an arm', s1);
ok(s1.starter.nudge?.type === TPL.config.nudge.type && s1.starter.camera?.dist === TPL.config.camera.dist, 'the page gets the nudge and the camera');
const rt1 = relay.campaigns.get(s1.campaign), A1 = rt1.state.areas[s1.area], E1 = Object.values(A1.entities).filter(e => e.place !== 'arrival'), ENT1 = Object.values(A1.entities).filter(e => e.place === 'arrival'); // (the area's entrance: core/travel.js)
ok(E1.filter(e => e.kind === 'object').length === TPL.doc.objects.length && E1.filter(e => e.kind === 'token').length === TPL.doc.pawns.length && A1.ground === TPL.doc.area.ground, 'the template is on the table: its things, its pawns, its ground', [E1.length, A1.ground]);
{ const e = ENT1; ok(e.length === 1 && e[0].hidden && e[0].z > Math.max(...Object.values(A1.entities).filter(r => r.kind === 'room').map(r => (r.recipe.z + r.recipe.d) * 5)), 'the starter table has its one entrance, hidden, moved out of the camp to the south side of what is built', e.map(x => [x.x, x.z])); }
const fire = E1.find(e => e.cat === 'firepit-stone-round'); const fireT = TPL.doc.objects.find(o => o.cat === 'firepit-stone-round');
ok(fire && fire.x === fireT.x && fire.z === fireT.z && fire.url, 'at the template\'s own coordinates (the nudge spot lines up), a real piece of the library', fire);
ok(!(rt1.undo.get(s1.area) || []).length, 'nothing of the template on the GM\'s undo list');
let ev = events();
const camp = ev.find(e => e.ev === 'campaign' && e.c === s1.campaign), ph = ev.find(e => e.ev === 'phone' && e.pg === 'pg_one1one1on');
ok(camp?.starter === 'phone' && camp.pg === 'pg_one1one1on' && camp.arm === s1.starter.arm && camp.landing?.utm_content === 'dice' && camp.landing?.gclid === 'GCLtest42', "the 'campaign' line: starter, pg, arm, the landing with the click id (US)", camp);
ok(ph?.c === s1.campaign && ph.arm === s1.starter.arm && ph.landing?.utm_campaign === 'phone-ad' && !ph.test, "the 'phone' line: the phone arrived, its table and arm", ph);
ok(!ev.some(e => e.ev === 'acted' && e.c === s1.campaign), 'making the table is not the GM acting');
// sticky and forced
const s2 = (await req('/campaigns', { method: 'POST', headers: CF, body: { starter: 'phone', pg: 'pg_two2two2tw', arm: 'B' } })).body;
const s3 = (await req('/campaigns', { method: 'POST', headers: CF, body: { starter: 'phone', pg: 'pg_thr3thr3th', armForce: 'A' } })).body;
ok(s2.starter.arm === 'B' && s2.starter.how === 'sticky' && s3.starter.arm === 'A' && s3.starter.how === 'forced' && events().find(e => e.ev === 'phone' && e.pg === 'pg_thr3thr3th')?.forced, 'a returning arm is kept; ?arm= forces and is marked', [s2.starter, s3.starter]);
// the GM acts: 'acted' (the bandit's reward); the ladder's lines with ms and how
const ws1 = await hello(s1.token); await sleep(100);
const tok = E1.find(e => e.kind === 'token');
const mv = rt1.dispatch(s1.seat, { type: 'token.move', area: s1.area, args: { id: tok.id, x: tok.x + 5, z: tok.z } }, {});
ok(mv.ok && events().some(e => e.ev === 'acted' && e.c === s1.campaign && e.what === 'moved'), "the visitor moves a pawn: the table's 'acted' (moved)");
for (const [what, ms, how] of [['painted', 310.4, null], ['first_touch', 5200, null], ['first_action', 9100, 'moved'], ['first_menu', 7000, 'pawns'], ['first_action', 9999, 'built'], ['sheet_strip', 4000, 'sideways'], ['ask_shown', 11800, 'strip'], ['bogus', 1, null]])
  await req('/linkmail/handoff/step', { method: 'POST', headers: CF, body: { pg: 'pg_one1one1on', what, ms, ...(how && { how }) } });
ev = events();
const fa = ev.filter(e => e.ev === 'phone_step' && e.pg === 'pg_one1one1on' && e.what === 'first_action');
ok(fa.length === 1 && fa[0].ms === 9100 && fa[0].how === 'moved', 'a step once per page, with ms (rounded) and how', fa);
ok(ev.find(e => e.what === 'painted')?.ms === 310 && !('how' in (ev.find(e => e.what === 'sheet_strip') || {})) && !ev.some(e => e.what === 'bogus'), 'a how off its list is dropped; an unknown step is not written');
// the ask: the GM's own link, by email, with the visit's tags and the handoff id; share/copy registered with the seat
const H1 = 'hd_mailmailmail', H2 = 'hd_sharesharesh';
const mail = (await req(`/c/${s1.campaign}/linkmail?seat=${encodeURIComponent(s1.token)}`, { method: 'POST', headers: { ...CF, 'x-tw-test': 'starter-test' }, body: { email: 'fixture@example.invalid', h: H1, pg: 'pg_one1one1on', landing: AD } })).body;
const out = fs.readdirSync(path.join(dataDir, 'linkmail', 'test-sandbox', 'starter-test', 'outbox')).map(f => JSON.parse(fs.readFileSync(path.join(dataDir, 'linkmail', 'test-sandbox', 'starter-test', 'outbox', f), 'utf8')));
const body = out.map(o => o.text).join('\n'), link = (body.match(/https?:\/\/\S+#s=\S+/) || [])[0] || '';
ok(mail.ok && /tw_handoff=hd_mailmailmail/.test(link) && /utm_content=dice/.test(link) && /gclid=GCLtest42/.test(link) && /#s=/.test(link), 'Email: the GM link, with the handoff id, the utm and the click id, opens the table', link);
await req('/linkmail/handoff/link', { method: 'POST', headers: CF, body: { h: H2, pg: 'pg_one1one1on', landing: AD, via: 'share', seat: s1.token } });
ev = events();
const hm = ev.find(e => e.ev === 'handoff' && e.h === H1), hs = ev.find(e => e.ev === 'handoff' && e.h === H2);
ok(hm?.c === s1.campaign && hm.via === 'email' && hs?.c === s1.campaign && hs.via === 'share' && hs.landing?.gclid === 'GCLtest42', "the 'handoff' lines name the table (email; share, proved by its seat)", [hm, hs]);
await req('/linkmail/handoff/link', { method: 'POST', headers: CF, body: { h: 'hd_forgedforged', pg: 'pg_one1one1on', landing: AD, via: 'copy', seat: 'not-a-token' } });
ok(!('c' in (events().find(e => e.h === 'hd_forgedforged') || { c: 1 })), 'a link with no good seat token names no table');
await req('/linkmail/handoff/opened', { method: 'POST', headers: CF, body: { h: H2, device: 'desktop' } });
ok(relay.funnel.starterTables().find(t => t.c === s1.campaign)?.elsewhere, 'opened on a computer: the starter table counts as opened elsewhere');
ws1.close();

// the report: PHONE columns, the ladder, the arms
const R = report(events(), { days: 2 });
ok(R.totals.phone === 3 && R.totals.starter === 3 && R.totals.started === 0, "three phones, three starter tables, none counted as 'started' (a table someone started)", R.totals);
ok(R.totals.touched === 1 && R.totals.acted === 1 && R.totals.asked === 1 && R.totals.handoff >= 2 && R.totals.opened === 1, 'touched, acted, asked, the handoffs and the desktop open', R.totals);
const lad = Object.fromEntries(R.ladder.steps.map(s => [s.what, s]));
ok(lad.painted.n === 1 && lad.painted.med === 310 && lad.first_action.n === 1 && lad.first_action.med === 9100 && lad.handoff.n === 1 && lad.opened.n === 1 && R.ladder.how.first_action?.moved === 1 && R.ladder.how.first_menu?.pawns === 1, 'the ladder: per step, pages and their times; how', R.ladder);
ok(R.ladder.byArm[s1.starter.arm]?.phones >= 1 && LADDER.every(k => R.ladder.steps.some(s => s.what === k)), 'the ladder per arm');
ok(R.bandit?.arms?.length === PHONE_ARMS.length && R.bandit.arms.find(a => a.id === s1.starter.arm).wins === 1, 'the report has the arms: the visitor who moved a pawn is a win for its arm', R.bandit.arms);
// the journey: page -> table -> handoff -> desktop, the click id carried at every step
const J = journey(events(), 'pg_one1one1on');
ok(J.coherent && J.phones[0].starter?.c === s1.campaign && J.phones[0].arm === s1.starter.arm && J.phones[0].handoffs.length >= 2 && J.carry.includes('gclid'), 'the journey: the page, its starter table, its handoffs; the tags carried', { lost: J.lost, gaps: J.gaps });
const jh = J.phones[0].handoffs.find(x => x.h === H2);
ok(jh.tables[0]?.c === s1.campaign && jh.opens.some(o => o.device === 'desktop') && !J.lost.length, 'the shared link opened on a computer, into the starter table');

// the admin bandit door (box-only)
const adm = { 'x-tw-admin': relay.adminKey };
ok((await req('/admin/bandit')).status === 404, '/admin/bandit: 404 without the key');
const set = (await req('/admin/bandit', { method: 'POST', headers: adm, body: { set: 'B', why: 'test' } })).body;
ok(set.ok && set.mode === 'fixed' && events().some(e => e.ev === 'bandit' && e.set?.arm === 'B'), 'POST /admin/bandit {set: B}: fixed, and a funnel line says so');
const s4 = (await req('/campaigns', { method: 'POST', headers: CF, body: { starter: 'phone', pg: 'pg_fou4fou4fo' } })).body;
ok(s4.starter.arm === 'B' && s4.starter.how === 'fixed', 'a new visitor then gets B');
await req('/admin/bandit', { method: 'POST', headers: adm, body: { set: 'auto' } });

// ---------------- 4. tidy: untouched starter tables go after the TTL; touched ones stay; full relay makes room ----------------
await relay.close();
let clock = Date.now();
relay = await startRelay({ port: 0, dataDir, log: () => {}, maxCampaigns: 6, starterOpts: { ttlMs: 7 * 86400e3, sweepMs: 3600e3, now: () => clock }, funnelOpts: { now: () => clock } });
ok(relay.campaigns.size === 4, 'after a restart the four starter tables are loaded');
clock += 8 * 86400e3;
const gone = relay.starter.sweep();
ok(gone === 3 && relay.campaigns.has(s1.campaign) && !relay.campaigns.has(s2.campaign) && !fs.existsSync(path.join(dataDir, s2.campaign)), '8 days on: the three untouched starters are deleted (files too); the one that acted stays', [gone, [...relay.campaigns.keys()]]);
ok(events().filter(e => e.ev === 'starter_gone').length === 3 && relay.starter.sweep() === 0, "a 'starter_gone' line each; nothing left to tidy");
// full: an untouched starter (an hour old) makes room for a new table; nothing to evict -> 429
const fill = []; for (let i = 0; i < 5; i++) fill.push((await req('/campaigns', { method: 'POST', headers: { ...CF, 'x-real-ip': `203.0.113.${50 + i}` }, body: { starter: 'phone', pg: `pg_fill${i}xxxxx` } })).body);
ok(relay.campaigns.size === 6 && fill.every(f => f.ok), 'filled to the cap (6)');
let full = await req('/campaigns', { method: 'POST', headers: { ...CF, 'x-real-ip': '2001:db8::90' }, body: { name: 'A real table', gm: 'Gina' } });
ok(full.status === 429, 'full, and no untouched starter an hour old: 429');
clock += 2 * 3600e3;
full = await req('/campaigns', { method: 'POST', headers: { ...CF, 'x-real-ip': '2001:db8::91' }, body: { name: 'A real table', gm: 'Gina' } });
ok(full.body.ok && relay.campaigns.size === 6 && !relay.campaigns.has(fill[0].campaign) && relay.campaigns.has(s1.campaign), 'two hours on: the oldest untouched starter made room; the touched one stays', full.body);
await relay.close();

console.log(`starter: ${checks - fails}/${checks} checks passed`);
process.exit(fails ? 1 : 0);
