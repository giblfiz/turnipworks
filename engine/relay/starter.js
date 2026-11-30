// THE PHONE ARRIVAL'S STARTER TABLE (Harry 2026-11-25: "It looks like we just threw an extra barrier up in front of our
// users." Docs: docs/UI.md "The phone arrival", docs/NETCODE.md "The funnel" ▸ the phone arrival). A NEW phone at
// turnipworks.net is never shown the start form and never asked "which table": the page asks for a table of its own
// (POST /campaigns {starter: 'phone', pg, landing, arm}) and opens it at once in the GM seat. This file makes that table.
//
// THE TEMPLATE is a shared build (core/share.js .turnip.json) named by engine/client/starter/phone.json, with the area's
// ground, put down here AS THE NEW GM'S OWN SEAT, before the funnel hears of the table (so it is never counted as the GM
// acting) and taken off that seat's undo list (an undo on the phone never takes the camp away). phone.json also names the
// one nudge (the spot the page glows: "Tap here to build a tavern", a room the seat builds itself: client/starterflow.js)
// and the opening camera; both go back to the page with the table.
//
// TIDYING (Harry: "Starter tables that are never touched … are deleted after N days"): an hourly sweep deletes, files and
// all, every starter table older than TTL_MS (7 days) that nobody touched: its GM never did a real action (core/acts.js),
// no one was invited or joined, and its link was never opened on a computer (relay/funnel.js starterTables). A touched
// one is kept like any table. When the relay is full (maxCampaigns), the oldest untouched starter table at least an hour
// old makes room for a new table (any new table, a computer's too) before the relay says "too many".
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CampaignRuntime } from './campaign.js';
import { parseShare, planImport, chunkOps } from '../core/share.js';
import { newId } from '../core/ids.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const TTL_MS = 7 * 86400e3, SWEEP_MS = 3600e3, EVICT_MIN_AGE_MS = 3600e3;
export const STARTER_DIR = path.join(HERE, '..', 'client', 'starter');

// -> { config, doc } or { error }. config: phone.json (template, name, nudge, camera)
export function loadStarterTemplate(dir = STARTER_DIR, file = 'phone.json') {
  try {
    const config = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    const { doc, error } = parseShare(fs.readFileSync(path.join(dir, config.template), 'utf8'));
    if (error) return { error: `${config.template}: ${error}` };
    return { config, doc };
  } catch (e) { return { error: e.message }; }
}

export function makeStarter({ dataDir, tokens, roomgen, log = () => {}, funnel, campaigns, deleteCampaign, hooksFor, dir = STARTER_DIR, ttlMs = TTL_MS, now = Date.now, sweepMs = SWEEP_MS }) {
  const T = loadStarterTemplate(dir);
  if (T.error) log(`starter: no template (${T.error}): a phone's table starts empty`);
  else log(`starter: template ${T.config.template} (${T.doc.objects.length} things, ${(T.doc.pawns || []).length} pawns)`);

  // the template, put down by the GM's own seat; -> what landed ({ ok, pieces, why })
  function furnish(rt, gmSeat, area) {
    if (T.error) return { ok: false, why: T.error };
    const doc = T.doc;
    if (doc.area?.ground) { const r = rt.dispatch(gmSeat, { type: 'area.ground', area, args: { cat: doc.area.ground } }); if (!r.ok) log(`starter: ground refused (${r.why})`); }
    const rg = roomgen, A = rt.state.areas[area];
    const plan = planImport(doc, { area: A, keepPlace: true, resolve: rg ? (c, s) => rg.sizeOf(c, s) : null, roomTypes: rg?.types || null, fallbackType: rg?.types?.has?.('common') ? 'common' : null, gm: true, engineVersion: rg?.version || '', newId });
    if (!plan.ok) return { ok: false, why: plan.why };
    for (const ops of chunkOps(plan.ops)) { const r = rt.dispatch(gmSeat, { type: 'batch', area, args: { ops } }); if (!r.ok) return { ok: false, why: r.why }; }
    // nothing of the template on the seat's undo or redo list: the visitor's first undo must not take the camp away
    rt.undo.set(area, []); for (const k of [...rt.redo.keys()]) if (k.startsWith(`${area}|`)) rt.redo.delete(k);
    rt.snapshot();
    return { ok: true, pieces: plan.report?.pieces?.landed ?? null };
  }

  // POST /campaigns {starter} (relay/server.js): the table, furnished, with the GM's token, and what the page needs
  function create({ name, gm = 'GM' }) {
    const id = newId('cmp');
    const { rt, gmSeat, token } = CampaignRuntime.create({ id, dir: path.join(dataDir, id), name, gmName: gm, tokens, roomgen, log });
    const area = rt.state.areaOrder[0];
    let got = { ok: false };
    try { got = furnish(rt, gmSeat, area); } catch (e) { got = { ok: false, why: e.message }; }
    if (!got.ok) log(`starter: ${id} left bare (${got.why})`);
    rt.hooks = hooksFor(rt); // (only now: nothing above is the visitor's own doing)
    campaigns.set(id, rt);
    const C = T.config || {};
    return { rt, gmSeat, token, area, furnished: !!got.ok, nudge: got.ok ? C.nudge || null : null, camera: got.ok ? C.camera || null : null };
  }

  const untouchedOld = (minAge) => (funnel.starterTables() || []).filter(t => !t.touched && now() - t.at >= minAge && campaigns.has(t.c)).sort((a, b) => a.at - b.at);
  function sweep() {
    let n = 0;
    for (const t of funnel.starterTables() || []) {
      if (t.touched || now() - t.at < ttlMs) continue;
      if (!campaigns.has(t.c)) { funnel.starterGone(t.c, 'not on the relay'); continue; }
      const r = deleteCampaign(t.c, { purge: true, by: 'starter tidy' });
      if (r.ok) { funnel.starterGone(t.c, `untouched ${Math.round(ttlMs / 86400e3)} days`); n++; }
    }
    if (n) log(`starter: tidied ${n} untouched starter table${n === 1 ? '' : 's'}`);
    return n;
  }
  // the relay is full: the oldest untouched starter table (an hour old at least) goes. -> true if one went
  function evictOne() {
    const t = untouchedOld(EVICT_MIN_AGE_MS)[0]; if (!t) return false;
    const r = deleteCampaign(t.c, { purge: true, by: 'starter tidy (relay full)' });
    if (r.ok) { funnel.starterGone(t.c, 'relay full'); log(`starter: ${t.c} made room (untouched, the oldest)`); }
    return !!r.ok;
  }
  const timer = setInterval(() => { try { sweep(); } catch (e) { log(`starter sweep: ${e.message}`); } }, sweepMs); timer.unref?.();
  setTimeout(() => { try { sweep(); } catch (e) { log(`starter sweep: ${e.message}`); } }, 5000).unref?.();
  return { create, sweep, evictOne, close: () => clearInterval(timer), template: () => (T.error ? null : { config: T.config, things: T.doc.objects.length, pawns: (T.doc.pawns || []).length }) };
}
