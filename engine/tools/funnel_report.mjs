#!/usr/bin/env node
// The funnel's daily counts: "a table that played" and what leads to it (relay/funnel.js; docs/NETCODE.md "The funnel").
// Read-only on the relay's file (except --exclude / --include, which append one line). Nothing here is public.
//
//   node engine/tools/funnel_report.mjs                 prod (engine/data), the last 30 days, Pacific days
//   node engine/tools/funnel_report.mjs --dev           the dev relay's (/var/lib/tw-relay-dev/data)
//     --days N   --tz Area/City   --json   --tables (every table, the excluded ones too, with why)   --data DIR
//     --by utm_content                 rows per utm_content (or utm_source, utm_campaign, …) and the ad click id's platform
//                                      (google | meta | reddit | …), with the same counts and the phone front door's
//     --emails                         the address book's counts (no addresses)
//     --journey <pg_…|hd_…|cmp_…|value>  ONE visitor's path, test lines INCLUDED and labelled: the phone page, each handoff
//                                      (email | share | copy | ics), its opens, the table started from it, played; and
//                                      whether every utm_* / click id the visit arrived with is carried through (--json too)
//     --exclude <cmp_id> "why"         take a table out of the count by hand (our own test); --include <cmp_id> puts it back
//                                      (also a phone page's pg_… or a handoff's hd_…)
//   THE PHONE ARRIVAL (2026-11-25; docs/UI.md "The phone arrival"): the daily table gains touched / acted / asked / starter,
//   and two more tables follow it: THE LADDER (each step: pages, median and 75th-percentile ms since the page began to load,
//   per arm) and THE ARMS (relay/bandit.js: assigned, resolved, wins, rate, P(best), the share a new visitor gets now)
//     --bandit                         only the arms, and the override in force
//     --bandit-set auto|A|B|A=0.7,B=0.3 ["why"]   set the arms' shares by hand (the relay reads it at once, no restart);
//                                      auto hands them back to Thompson sampling (floor 20% each)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readEvents, report, journey, DAY_COLS, PHONE_COLS, BY_KEYS } from '../relay/funnel.js';
import { banditStats, parseOverride, cleanOverride } from '../relay/bandit.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const a = process.argv.slice(2), flag = (k) => a.includes(k), val = (k, d) => { const i = a.indexOf(k); return i >= 0 && a[i + 1] ? a[i + 1] : d; };
const data = val('--data', flag('--dev') ? '/var/lib/tw-relay-dev/data' : path.join(HERE, '..', 'data'));
const file = path.join(data, 'funnel', 'events.jsonl');
for (const [k, ev] of [['--exclude', 'exclude'], ['--include', 'include']]) if (flag(k)) {
  const c = val(k); if (!/^(cmp|pg|hd)_[0-9a-z]{4,24}$/.test(c || '')) { console.error(`${k} needs a campaign id (cmp_…), a phone page's (pg_…) or a handoff's (hd_…)`); process.exit(2); }
  const why = ev === 'exclude' ? (a[a.indexOf(k) + 2] && !a[a.indexOf(k) + 2].startsWith('--') ? a[a.indexOf(k) + 2] : 'by hand') : undefined;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify({ at: Date.now(), ev, c, ...(why && { why }) }) + '\n');
  console.log(`${ev}d ${c}${why ? ` (${why})` : ''}`); process.exit(0);
}
if (flag('--bandit-set')) {
  const o = parseOverride(val('--bandit-set')); if (!o) { console.error('--bandit-set takes auto, an arm id (A, B), or weights like A=0.7,B=0.3'); process.exit(2); }
  const i = a.indexOf('--bandit-set'), why = a[i + 2] && !a[i + 2].startsWith('--') ? a[i + 2] : 'by hand';
  const bf = path.join(data, 'bandit', 'override.json'); fs.mkdirSync(path.dirname(bf), { recursive: true, mode: 0o700 });
  fs.writeFileSync(bf + '.tmp', JSON.stringify({ ...o, at: Date.now() }), { mode: 0o600 }); fs.renameSync(bf + '.tmp', bf);
  fs.appendFileSync(file, JSON.stringify({ at: Date.now(), ev: 'bandit', set: o, why }) + '\n');
  console.log(`bandit: ${JSON.stringify(o)} (${why}); the relay reads it at its next visitor`); process.exit(0);
}
const overrideNow = () => { try { return cleanOverride(JSON.parse(fs.readFileSync(path.join(data, 'bandit', 'override.json'), 'utf8'))) || { mode: 'auto' }; } catch { return { mode: 'auto' }; } };
const pct = (x) => x == null ? '   --' : `${(100 * x).toFixed(0).padStart(4)}%`;
function printArms(B) {
  const o = overrideNow();
  console.log(`\nthe arms (relay/bandit.js; reward = first meaningful action; a visitor counts once it acted or ${B.resolveMin} min passed; floor ${B.floor * 100}%): ${o.mode === 'auto' ? 'AUTO (Thompson sampling)' : 'SET BY HAND ' + JSON.stringify(o)}`);
  console.log(['arm', 'assigned', 'resolved', 'wins', 'rate', 'pending', 'tests', 'P(best)', 'share'].map((c, i) => i ? c.padStart(9) : c.padEnd(4)).join(' '));
  for (const x of B.arms) console.log([x.id.padEnd(4), String(x.assigned).padStart(9), String(x.trials).padStart(9), String(x.wins).padStart(9), pct(x.rate).padStart(9), String(x.pending).padStart(9), String(x.tests).padStart(9), pct(x.pBest).padStart(9), pct(o.mode === 'auto' ? x.share : o.mode === 'fixed' ? (x.id === o.arm ? 1 : 0) : o.weights[x.id]).padStart(9)].join(' '));
  for (const x of B.arms) console.log(`  ${x.id}: ${x.about}`);
}
if (flag('--bandit')) { const B = banditStats(readEvents(file)); if (flag('--json')) console.log(JSON.stringify({ ...B, override: overrideNow() }, null, 1)); else printArms(B); process.exit(0); }
if (flag('--emails')) {
  let addrs = {}; try { addrs = JSON.parse(fs.readFileSync(path.join(data, 'linkmail', 'addresses.json'), 'utf8')).addrs || {}; } catch { }
  const A = Object.values(addrs);
  const out = { addresses: A.length, ad_matching_eligible: A.filter(x => x.ad_matching_eligible).length, news: A.filter(x => x.news).length, gm: A.filter(x => x.links.some(l => l.role === 'gm')).length, player: A.filter(x => x.links.some(l => l.role === 'player')).length, byCountry: A.reduce((m, x) => (m[x.country] = (m[x.country] || 0) + 1, m), {}) };
  console.log(JSON.stringify(out, null, 1)); process.exit(0);
}
if (flag('--journey')) {
  const key = val('--journey'); if (!key || key.startsWith('--')) { console.error('--journey needs a pg_…, hd_…, cmp_… or a value a landing carries (a click id, a utm_campaign)'); process.exit(2); }
  const J = journey(readEvents(file), key);
  if (flag('--json')) { console.log(JSON.stringify(J, null, 1)); process.exit(J.coherent ? 0 : 1); }
  const tag = (x) => x ? ` [test: ${x}]` : '', t16 = (s) => s ? s.slice(0, 19).replace('T', ' ') + 'Z' : '--';
  const show = (L) => L ? J.carry.map(k => `${k}=${L[k] ?? 'MISSING'}`).join(' ') + (L.click ? ` (click ${L.click})` : '') : '(no landing)';
  console.log(`Turnip Works journey "${key}", ${data}  (test lines included, marked [test: …])`);
  const H = (x, ind) => {
    console.log(`${ind}handoff ${x.h} via ${x.via}  ${t16(x.at)} ${x.country || '--'}${tag(x.test)}  ${show(x.landing)}`);
    for (const o of x.opens) console.log(`${ind}  opened on ${o.device}  ${t16(o.at)}${tag(o.test)}`);
    if (!x.opens.length) console.log(`${ind}  (never opened)`);
    for (const t of x.tables) {
      console.log(`${ind}  table ${t.c}  ${t16(t.at)} ${t.country || '--'}${tag(t.test)}  handoff=${t.landing?.handoff || 'MISSING'} ${show(t.landing)}`);
      console.log(`${ind}    GM opened ${t.opened ? 'yes' : 'no'} · invites ${t.invites} · joins ${t.joins} · ${t.played ? `PLAYED ${t16(t.played.at)}${t.played.together ? ' together' : ''}  ${show(t.played.landing)}` : 'not played'}${t.engaged ? ' · ENGAGED' : ''}`);
    }
  };
  for (const p of J.phones) {
    console.log(`phone ${p.pg}  ${t16(p.at)} ${p.country || '--'}${tag(p.test)}  ${show(p.landing)}`);
    if (p.steps.length) console.log(`  steps: ${p.steps.join(' ')}`);
    for (const x of p.handoffs) H(x, '  ');
  }
  for (const x of J.loose.handoffs) H(x, '');
  for (const t of J.loose.tables) console.log(`table ${t.c} (no handoff)  ${t16(t.at)} ${t.country || '--'}${tag(t.test)}  ${show(t.landing)}${t.played ? ' PLAYED' : ''}`);
  if (!J.phones.length && !J.loose.handoffs.length && !J.loose.tables.length) console.log('(nothing found)');
  for (const l of J.lost) console.log(`LOST at ${l.step}: ${l.key} (wanted ${l.want}, got ${l.got})`);
  for (const g of J.gaps) console.log(`gap: ${g}`);
  console.log(`attribution: ${J.coherent ? 'COHERENT' : 'BROKEN'} (${J.carry.join(', ') || 'nothing to carry'} carried through every step)${J.complete ? '; complete: every handoff opened on a computer, started a table, played' : ''}`);
  process.exit(J.coherent ? 0 : 1);
}
const by = val('--by', null);
if (by && !BY_KEYS.includes(by)) { console.error(`--by takes one of ${BY_KEYS.join(', ')}`); process.exit(2); }
const R = report(readEvents(file), { days: Number(val('--days', 30)), tz: val('--tz', 'America/Los_Angeles'), tests: flag('--tables') || flag('--tests'), by });
if (flag('--json')) { console.log(JSON.stringify(R, null, 1)); process.exit(0); }
const cols = DAY_COLS, pcols = PHONE_COLS;
console.log(`Turnip Works funnel, ${data}: ${R.since.slice(0, 10)} .. ${R.until.slice(0, 10)} (${R.tz} days)`);
console.log(['day       ', ...cols.map(c => c.padStart(8)), ' |', ...pcols.map(c => c.padStart(9))].join(' '));
for (const d of R.days) console.log([d.day, ...cols.map(c => String(d[c]).padStart(8)), ' |', ...pcols.map(c => String(d[c]).padStart(9))].join(' '));
console.log(['total     ', ...cols.map(c => String(R.totals[c]).padStart(8)), ' |', ...pcols.map(c => String(R.totals[c]).padStart(9))].join(' '));
console.log(`played = a GM opened the table and another person joined it.  together = both on at once.  sameNet = the player came from the GM's network.`);
console.log(`engaged = the GM was on the table 180 s and placed, moved or built something, rolled or invited.`);
console.log(`phone = a phone at the front door (2026-11-24 the front door page; since 2026-11-25 a phone dropped into its own starter table; before, the banner over the game).  tapped = it pressed one of its buttons.`);
console.log(`touched = a finger on its table.  acted = its first real action (placed, moved, built, rolled).  asked = "want this on your computer?" offered (only after acting).  starter = starter tables made (not in started).`);
console.log(`handoff = a link sent to a computer (email, share sheet, copy, calendar).  opened = that link opened on a computer.  fromPhone = tables started from it (phone ad -> desktop).`);
if (R.steps && Object.values(R.steps).some(Boolean)) {
  console.log(`front door steps (pages, once each): ${Object.entries(R.steps).map(([k, n]) => `${k} ${n}`).join(' · ')}`);
  console.log(`handoffs by way: ${Object.entries(R.via).map(([k, n]) => `${k} ${n}`).join(' · ')}`);
}
if (R.ladder?.phones) {
  const L = R.ladder, arms = Object.keys(L.byArm).sort(), fmt = (n) => n == null ? '--' : n >= 10000 ? `${(n / 1000).toFixed(0)}s` : `${(n / 1000).toFixed(1)}s`;
  console.log(`\nthe phone arrival's ladder: ${L.phones} phone${L.phones === 1 ? '' : 's'} (pages reaching each step; when: median / 75th, from the start of the page's load)`);
  console.log(['step'.padEnd(15), 'pages'.padStart(6), '  %', 'median'.padStart(8), '75th'.padStart(7), ...arms.map(x => `arm ${x}`.padStart(13))].join(' '));
  for (const st of L.steps) console.log([st.what.padEnd(15), String(st.n).padStart(6), pct(L.phones ? st.n / L.phones : null), fmt(st.med).padStart(8), fmt(st.p75).padStart(7), ...arms.map(x => { const b = L.byArm[x], y = b.steps.find(z => z.what === st.what); return `${y.n}/${b.phones} ${pct(b.phones ? y.n / b.phones : null).trim()}`.padStart(13); })].join(' '));
  const how = Object.entries(L.how).map(([k, o]) => `${k}: ${Object.entries(o).map(([h, n]) => `${h} ${n}`).join(', ')}`); if (how.length) console.log(`which: ${how.join(' · ')}`);
}
if (R.bandit) printArms(R.bandit);
if (R.by) {
  const w = Math.max(12, ...R.by.map(g => String(g[by] ?? '(none)').length)) + 1;
  console.log(`\nby ${by} and ad click platform:`);
  console.log([by.padEnd(w), 'click'.padEnd(10), ...['started', 'played', 'together', 'engaged', ...pcols].map(c => c.padStart(9))].join(' '));
  for (const g of R.by) console.log([String(g[by] ?? '(none)').padEnd(w), String(g.click || '-').padEnd(10), ...['started', 'played', 'together', 'engaged', ...pcols].map(c => String(g[c]).padStart(9))].join(' '));
}
const ex = Object.entries(R.excluded); console.log(`left out: ${ex.length ? ex.map(([k, n]) => `${n} ${k}`).join(', ') : 'none'}`);
if (R.tables) for (const t of R.tables) console.log(`  ${t.c} ${t.at.slice(0, 16)} ${t.country || '--'} ${t.test || t.excluded ? `[${t.test || t.excluded}] ` : ''}invites ${t.invites} joins ${t.joins}${t.played ? ' PLAYED' : ''}${t.together ? ' together' : ''}${t.engaged ? ' ENGAGED' : ''}${t.landing?.utm_source ? ` utm_source=${t.landing.utm_source}` : ''}${t.landing?.utm_content ? ` utm_content=${t.landing.utm_content}` : ''}${t.click ? ` click=${t.click}` : ''}${t.handoff ? ' from-phone' : ''}`);
