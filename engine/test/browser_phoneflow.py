#!/usr/bin/env python3
"""THE PHONE ARRIVAL, in real phones.  (2026-11-25; docs/UI.md "The phone arrival"; Harry: "It looks like we just threw an
extra barrier up in front of our users." A new phone goes straight into a table of its own; the sheet fills the load;
the ask comes only after the first real action.)

  local: TW_PORTS=19461,19462 python3 engine/test/browser_phoneflow.py
  dev:   ... browser_phoneflow.py --live https://dev.turnipworks.net --data /var/lib/tw-relay-dev/data    (through Cloudflare:
         real compressed bytes for the slow-4G stages; every table and line it makes is sandboxed, the tables deleted)
  --shots DIR   the phone pictures (deviceScaleFactor 2) go there too

Phones: a Pixel 7 (Chromium, real GPU) and an iPhone 13 (WebKit). A computer: Chromium 1280 x 800, a mouse.
  A1 an ad arrival (utm_* + gclid), arm A, on throttled Slow 4G and a 4x slower CPU: the loading screen paints at once,
     never the start form; the sheet rises as soon as the relay has made the table
  A2 the beats (2026-11-29): full while loading, three beats in big type one after another at their pace (beat_1..3,
     each held its minimum), then the strip once the last has played out AND the game is ready; the progress never goes
     back; no ticks, no status words on screen, no small print; the strip: its line, the invite line and the footer
  A3 the table: a starter table ('campaign' + 'phone' lines with the page id, the arm, the landing and its click id), the
     camp on it, the camera where phone.json says
  A4 the nudge: "Tap here to build a tavern" over the glowing spot
  A5 a finger on the view: first_touch; a drag: first_camera (pan)     A6 Build opened: first_menu (build)
  A7 the moment: the nudge tapped builds the tavern (the visitor's own room.spawn: 'acted' built); first_action (built),
     first_building; NO ask before it, the ask a moment after (ask_shown strip)
  A8 Copy link: the visitor's own GM link with utm_*, gclid, tw_handoff and #s=; the 'handoff' line (copy) names the table
  A9 Share (navigator.share stubbed): the same, via share       A10 Email: the mail (test sandbox) carries the same link
  A11 the copied link on a computer: straight into THAT table as its GM (no start form), the address cleaned, the note
     keeps the handoff; one 'handoff_open' (desktop); funnel_report --journey <pg>: coherent
  A12 every ladder line has its ms; no page errors
  B1 arm B (iPhone 13, WebKit): no sheet at all, only the pill; the nudge; the ask lands on the pill; the pill opens it
  C1 the X and the pill (Pixel 7, arm A): ✕ while loading -> the pill (sheet_closed); the pill -> the sheet again
     (sheet_reopened); a touch on the view after ready -> the strip; ✕ -> the pill; never gone for good
  R1 reduced motion: the beats crossfade in place, nothing scrolls
  D1 a returning visitor (the A phone, the bare address again): its own table, no new starter table, no sheet, the pill
     remembers the ask
  D2 the same phone at ?phone=1, asked but no link sent: that table, no second starter table, no fresh sheet, no ask on
     the load; the ask comes back on the pill after this visit's first real action (2026-11-29)
  E1 a computer at the same ad address: unchanged (the start form; no sheet, no pill, no starter table, no 'phone' line)
  F1 an arrival with no ?arm=: the relay picks (not forced), the browser keeps it (tw.phone.arm)
"""
import argparse, asyncio, glob, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.parse, urllib.request
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ENGINE = os.path.dirname(HERE); REPO = os.path.dirname(ENGINE)
sys.path.insert(0, os.path.join(REPO, 'tests')); import tw_sandbox  # noqa: E402
tw_sandbox.remove_campaigns()
sys.path.insert(0, HERE); import served  # noqa: E402
ap = argparse.ArgumentParser(); ap.add_argument('--live'); ap.add_argument('--data'); ap.add_argument('--shots'); ap.add_argument('--only'); ap.add_argument('--fast', action='store_true', help='no throttling (A2 then checks order only)')
A = ap.parse_args()
RP, SP = (int(v) for v in os.environ.get('TW_PORTS', '19461,19462').split(','))
GL = ['--no-sandbox', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] if os.environ.get('TW_GPU', '1') != '0' else ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
SLOW4G = {'offline': False, 'latency': 150, 'downloadThroughput': 1.6 * 1024 * 1024 / 8, 'uploadThroughput': 750 * 1024 / 8}
SHOTS = [d for d in (A.shots, os.path.join(REPO, 'experiments', '2026-11-25-phone-arrival', 'stills')) if d]
for d in SHOTS: os.makedirs(d, exist_ok=True)
AD = {'utm_source': 'google', 'utm_medium': 'cpc', 'utm_campaign': 'phone-arrival-test', 'utm_content': 'dice', 'gclid': f'GCLflow{int(time.time()) % 100000}'}
results, procs, tmp = [], [], []
def check(ok, name, detail=''):
    results.append((bool(ok), name, detail)); print(f"  {'ok  ' if ok else 'FAIL'} {name}{' — ' + str(detail)[:400] if detail not in ('', None) else ''}", flush=True)
want = lambda k: not A.only or k in A.only.split(',')

def start_local():
    data = tempfile.mkdtemp(prefix='tw-pflow-'); site = tempfile.mkdtemp(prefix='tw-pfsite-'); tmp.extend([data, site])
    os.symlink(ENGINE, os.path.join(site, 'engine')); os.symlink(os.path.join(REPO, 'tools', 'spawn-tuner'), os.path.join(site, 'tuner'))
    procs.append(subprocess.Popen(['node', os.path.join(ENGINE, 'relay/server.js')], env={**{k: v for k, v in os.environ.items() if not k.startswith(('TW_MAIL', 'TW_SMTP'))}, 'PORT': str(RP), 'DATA_DIR': data, 'ORIENT_API': ''}, stdout=open(os.path.join(data, 'relay.log'), 'a'), stderr=subprocess.STDOUT))
    procs.append(subprocess.Popen([sys.executable, '-m', 'http.server', str(SP), '--bind', '127.0.0.1'], cwd=site, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
    for _ in range(150):
        time.sleep(0.1)
        try: urllib.request.urlopen(f'http://127.0.0.1:{RP}/health', timeout=1); urllib.request.urlopen(f'http://127.0.0.1:{SP}/engine/client/index.html', timeout=1); break
        except Exception: pass
    served.check(SP, ENGINE)
    return data
def cleanup():
    for pr in procs:
        pr.terminate()
        try: pr.wait(5)
        except Exception: pr.kill()
    for d in tmp: shutil.rmtree(d, ignore_errors=True)

STATE = "(() => { const P = window.twPhone || {}, S = document.getElementById('arrive'), d = document.documentElement, st0 = document.getElementById('start'); if (!S) return { t: Math.round(performance.now()), stage: null, p: 0, ready: false, start: false, sheetShown: false, pill: false, arm: null, steps: [] }; const dom = d.classList.contains('tw-pill-on') ? 'pill' : d.classList.contains('tw-sheet-on') ? S.dataset.stage : null; const stage = (P.installed ? P.stage : dom) || null; return { t: Math.round(performance.now()), stage, early: !P.installed && !!dom, p: P.progress || 0, ready: !!window.twLoad?.left, start: !!st0 && !st0.hidden, sheetShown: getComputedStyle(S).display !== 'none' && ['full', 'half', 'strip', 'ask'].includes(S.dataset.stage), pill: getComputedStyle(document.getElementById('pill')).display !== 'none', arm: P.arm || window.twArrival?.arm || null, steps: [...(P.steps || [])], beat: S.querySelector('.sh-beat.on')?.dataset.beat || null }; })()"

async def main():
    live = A.live.rstrip('/') if A.live else None
    data = A.data if live else start_local()
    origin = live or f'http://127.0.0.1:{SP}'
    page = (live + '/') if live else f'{origin}/engine/client/index.html'
    relay = (live + '/api/tw-relay') if live else f'http://127.0.0.1:{RP}'
    def addr(params=None, extra=''):
        q = dict(params or {}); q.setdefault('api', '')
        if not live: q['relay'] = relay
        return page + '?' + urllib.parse.urlencode(q) + extra
    evf = os.path.join(data, 'funnel', 'events.jsonl')
    def events():
        try: return [json.loads(l) for l in open(evf) if l.strip()]
        except Exception: return []
    n0 = len(events())
    mine = lambda: [e for e in events()[n0:] if e.get('test') == 'sandbox' or e.get('ev') in ('acted', 'open', 'played', 'invite', 'join')]
    sbx = os.path.join(data, 'linkmail', 'test-sandbox', tw_sandbox.SID, 'outbox')
    def outbox(): return [json.load(open(f)) for f in sorted(glob.glob(os.path.join(sbx, '*.json')))]
    async def until(pg, js, t=60000, what=''):
        try: await pg.wait_for_function(js, timeout=t, polling=100); return True
        except Exception: print(f'    (timed out: {what or js[:100]})'); return False
    async def lines(pred, t=8):
        t0 = time.time()
        while time.time() - t0 < t:
            got = [e for e in events()[n0:] if pred(e)]
            if got: return got
            await asyncio.sleep(0.25)
        return []
    async def shot(pg, name):
        for d in SHOTS: await pg.screenshot(path=os.path.join(d, name))
    steps_of = lambda pg_id: [e for e in events()[n0:] if e.get('ev') == 'phone_step' and e.get('pg') == pg_id]

    async with async_playwright() as p:
        chrome = await p.chromium.launch(args=GL)
        webkit = await p.webkit.launch()
        def pixel(**kw): d = dict(p.devices['Pixel 7']); d['device_scale_factor'] = 2; return {**d, **kw}
        def iphone(**kw): d = dict(p.devices['iPhone 13']); d['device_scale_factor'] = 2; return {**d, **kw}
        async def ctx_page(browser, kw, init=None, errs=None):
            ctx = await browser.new_context(**kw)
            if init: await ctx.add_init_script(init)
            pg = await ctx.new_page(); pg.set_default_timeout(120000)
            pg.errs = errs if errs is not None else []; pg.on('pageerror', lambda e: pg.errs.append(str(e)[:200]))
            if not live: await tw_sandbox.aproxy(pg, 'http://127.0.0.1:8096')
            return ctx, pg

        # ================= A: an ad arrival on a Pixel 7, Slow 4G, arm A =================
        if want('A'):
            print(f'A: a Pixel 7 from a Google ad, arm A, {"no throttle" if A.fast else "Slow 4G + 4x CPU"} ({origin})')
            ctx, pg = await ctx_page(chrome, pixel(permissions=['clipboard-read', 'clipboard-write']), init="navigator.share = async (d) => { window.__shared = d; };")
            if not A.fast:
                cdp = await ctx.new_cdp_session(pg); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', SLOW4G); await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
            await pg.goto(addr({**AD, 'arm': 'A'}), wait_until='commit')
            trace, shots_done, t0 = [], set(), time.time()
            while time.time() - t0 < 240:
                try: s = await pg.evaluate(STATE)
                except Exception: await asyncio.sleep(0.2); continue
                trace.append(s)
                if s['stage'] == 'full' and s.get('beat') and f'beat{s["beat"]}' not in shots_done:
                    await pg.wait_for_timeout(1300); shots_done.add(f'beat{s["beat"]}'); await shot(pg, f'A-{len(shots_done)}-beat-{s["beat"]}.png')
                if s['stage'] == 'strip' and 'strip' not in shots_done:
                    await pg.wait_for_timeout(650); shots_done.add('strip'); await shot(pg, f'A-{len(shots_done)}-strip.png')
                if s['ready'] and s['stage'] == 'strip': break
                await pg.wait_for_timeout(200)
            if not A.fast: await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1}); await cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 0, 'downloadThroughput': -1, 'uploadThroughput': -1})
            first = next((s for s in trace if s['stage']), None); PG = await pg.evaluate('window.twPhone.pg')
            check(trace and trace[0]['t'] < 4000 and not any(s['start'] for s in trace), 'A1 the page paints at once; never the start form', (trace[0]['t'] if trace else None))
            check(first and first['stage'] == 'full' and first['arm'] == 'A' and (A.fast or first['t'] < 6000), 'A1 the sheet rises full as soon as the relay has made the table (arm A), not waiting for the sheet\'s own script', first)
            seq = [s['stage'] for s in trace if s['stage']]; order = [x for i, x in enumerate(seq) if i == 0 or seq[i - 1] != x]
            ps = [s['p'] for s in trace if s['stage']]
            check(order[:2] == ['full', 'strip'], 'A2 full while loading, then the strip (no half way any more)', order)
            check(all(b >= a - 1e-9 for a, b in zip(ps, ps[1:])), 'A2 the progress never goes back', ps[:3] + ps[-3:])
            LOG = {w: (ms, how) for w, ms, how in await pg.evaluate('window.twPhone.log')}
            bt = [LOG.get(f'beat_{i}', (None,))[0] for i in (1, 2, 3)]; sl = LOG.get('sheet_strip', (None, None)); gr = LOG.get('game_ready', (None,))[0]
            beats_ok = all(bt) and bt[1] - bt[0] >= 2500 - 200 and bt[2] - bt[1] >= 3000 - 200
            check(beats_ok, 'A2 the three beats, one after another, each held its minimum (2.5 s, 3 s)', bt)
            check(beats_ok and sl[0] and sl[0] >= bt[2] + 2500 - 200 and gr and sl[0] >= gr - 200 and sl[1] in ('ready', 'beats'), 'A2 the strip only once the last beat has played out and the game is ready (how: ready = the beats waited on the load, beats = the load waited on the beats)', (bt, gr, sl))
            seen = await pg.evaluate("(() => { const S = document.getElementById('arrive'), txt = S.innerText, big = [...S.querySelectorAll('.sh-big')].map(e => parseFloat(getComputedStyle(e).fontSize)); return { ticks: S.querySelectorAll('.sh-ticks').length, mouse: /easier with a mouse/i.test(S.textContent), statusShown: S.querySelector('.sh-status').getBoundingClientRect().width > 2, big, lines: [...S.querySelectorAll('.sh-big')].map(e => e.textContent) }; })()")
            check(not seen['ticks'] and not seen['mouse'] and not seen['statusShown'] and len(seen['big']) == 2 and min(seen['big']) >= 30 and seen['lines'] == ['A free 3D tabletop. Right in your browser.', 'No account. Your players join by link.'], 'A2 the beats in big type (30 px and up); no ticks, no status words on screen, no "easier with a mouse"', seen)
            tail = await pg.evaluate("(() => { const H = innerHeight, peek = parseFloat(getComputedStyle(document.getElementById('arrive')).getPropertyValue('--sh-peek')), r = (sel) => { const e = document.querySelector(sel), b = e && e.getBoundingClientRect(); return b && b.height > 0 ? [Math.round(b.top), Math.round(b.bottom)] : null; }; return { H, peek, line: document.getElementById('shWhat').textContent, lineAt: r('#shWhat'), join: r('#arrive .sh-join'), foot: r('#arrive .sh-foot'), beats: r('#arrive .sh-beats') }; })()")
            inside = lambda b: b and b[0] >= tail['H'] - tail['peek'] - 1 and b[1] <= tail['H'] + 1
            check(tail['line'] == 'Your table is ready. Tap anything.' and inside(tail['lineAt']) and inside(tail['join']) and inside(tail['foot']) and not tail['beats'], 'A2 the strip: "Your table is ready. Tap anything.", the invite line and the footer, all inside it; the beats gone', tail)
            strip = await pg.evaluate("(() => ({ peek: getComputedStyle(document.getElementById('arrive')).getPropertyValue('--sh-peek'), H: innerHeight, sheet: getComputedStyle(document.documentElement).getPropertyValue('--tw-sheet') }))()")
            pk = float((strip['peek'] or '0px').replace('px', '') or 0)
            check(strip and 60 < pk <= strip['H'] * 0.22, 'A2 the strip sits in the bottom fifth of the screen', strip)
            # A3 the table
            camp = await lines(lambda e: e.get('ev') == 'campaign' and e.get('pg') == PG); ph = await lines(lambda e: e.get('ev') == 'phone' and e.get('pg') == PG)
            CL = (camp[0].get('landing') or {}) if camp else {}
            check(camp and camp[0].get('starter') == 'phone' and camp[0].get('arm') == 'A' and camp[0].get('forced') and camp[0].get('test') == 'sandbox' and all(CL.get(k) == v for k, v in AD.items() if k != 'gclid') and CL.get('click') == 'google', "A3 a starter table: 'campaign' line with starter, the page id, arm A (forced), the visit's landing (sandbox)", camp[:1])
            check(ph and ph[0].get('c') == camp[0].get('c') and ph[0].get('arm') == 'A', "A3 the 'phone' line names the table and the arm", ph[:1])
            info = await pg.evaluate("(() => ({ c: tw.sync.campaign.id, gm: tw.gm(), things: Object.values(tw.entities()).filter(e => e.kind === 'object').length, pawns: Object.values(tw.entities()).filter(e => e.kind === 'token').length, cam: tw.main.pose(), hash: location.hash.slice(0, 3), q: location.search }))()")
            cfg = json.load(open(os.path.join(ENGINE, 'client', 'starter', 'phone.json')))
            check(info['c'] == (camp[0].get('c') if camp else None) and info['gm'] and info['things'] >= 3 and info['pawns'] >= 1 and info['hash'] == '#s=', 'A3 the visitor is the GM of that table, the camp on it', info)
            check(abs(info['cam']['dist'] - cfg['camera']['dist']) < 0.5 and abs(info['cam']['focus'][0] - cfg['camera']['focus'][0]) < 0.5 and 'gclid' not in info['q'], 'A3 the camera opens on the camp (phone.json); the ad parameters out of the address bar', info['cam'])
            # A4 the nudge
            await until(pg, "!!document.getElementById('starterNudge') && !document.getElementById('starterNudge').hidden", 20000, 'the nudge')
            nb = await pg.evaluate("(() => { const b = document.getElementById('starterNudge'); const r = b.getBoundingClientRect(); const s = tw.starterFlow.nudge.spot, c = tw.screenOf(s.cx, s.cz); return { text: b.textContent.trim(), x: r.left + r.width / 2, y: r.top + r.height / 2, cx: c.x, cy: c.y, H: innerHeight }; })()")
            check(nb['text'] == 'Tap here to build a tavern' and abs(nb['x'] - nb['cx']) < 4 and abs(nb['y'] - nb['cy']) < 6, 'A4 the nudge: "Tap here to build a tavern", over the glowing spot', nb)
            await shot(pg, 'A-4-nudge.png')
            asked_early = await pg.evaluate("window.twPhone.asked || window.twPhone.stage === 'ask'")
            # A5 a finger on the view, then a drag (CDP touches: the touch path of input.js)
            tcdp = await ctx.new_cdp_session(pg)
            async def touch(typ, pts): await tcdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
            x0, y0 = 300, nb['H'] * 0.62
            await touch('touchStart', [(x0, y0)]); await pg.wait_for_timeout(60); await touch('touchEnd', []); await pg.wait_for_timeout(300)
            await touch('touchStart', [(x0, y0)])
            for i in range(1, 16): await touch('touchMove', [(x0 - i * 9, y0 - i * 4)]); await pg.wait_for_timeout(16)
            await touch('touchEnd', []); await pg.wait_for_timeout(500)
            st = [e['what'] for e in await lines(lambda e: e.get('ev') == 'phone_step' and e.get('pg') == PG and e.get('what') in ('first_touch', 'first_camera'), 6)]
            cam_line = next((e for e in steps_of(PG) if e['what'] == 'first_camera'), {})
            check('first_touch' in st and cam_line.get('how') in ('pan', 'rotate', 'zoom'), 'A5 a finger on the view: first_touch; a drag: first_camera', (st, cam_line.get('how')))
            await pg.evaluate("tw.main.grab.focus.set(...[%s, 0, %s]); tw.main.grab.update()" % (cfg['camera']['focus'][0], cfg['camera']['focus'][1])); await pg.wait_for_timeout(300)
            # A6 Build
            await pg.tap('.launcher[data-l="build"]'); await pg.wait_for_timeout(600)
            menu = next((e for e in steps_of(PG) if e['what'] == 'first_menu'), None) or ((await lines(lambda e: e.get('ev') == 'phone_step' and e.get('pg') == PG and e.get('what') == 'first_menu', 5)) or [None])[0]
            check(menu and menu.get('how') == 'build', 'A6 Build opened: first_menu (build)', menu)
            await pg.evaluate("tw.build.close()"); await pg.wait_for_timeout(400)
            check(not asked_early and not await pg.evaluate("window.twPhone.asked"), 'A7 nothing asked before the first real action', await pg.evaluate("window.twPhone.stage"))
            # A7 the moment
            await until(pg, "!document.getElementById('starterNudge')?.hidden", 8000, 'nudge back on screen')
            nb = await pg.evaluate("(() => { const r = document.getElementById('starterNudge').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()")
            await pg.tap('#starterNudge'); t_tap = time.time()
            await pg.wait_for_timeout(1400); await shot(pg, 'A-5-built.png')
            await until(pg, "window.twPhone.stage === 'ask'", 10000, 'the ask')
            dt = time.time() - t_tap
            room = await pg.evaluate("(() => { const me = tw.me(); return Object.values(tw.entities()).filter(e => e.kind === 'room').map(r => ({ type: r.recipe.type, x: r.recipe.x, z: r.recipe.z })); })()")
            acted = await lines(lambda e: e.get('ev') == 'acted' and e.get('c') == info['c'])
            fa = next((e for e in steps_of(PG) if e['what'] == 'first_action'), None); fb = next((e for e in steps_of(PG) if e['what'] == 'first_building'), None); ask = next((e for e in steps_of(PG) if e['what'] == 'ask_shown'), None)
            check(room and room[0]['type'] == cfg['nudge']['type'] and room[0]['x'] == cfg['nudge']['x'] and acted and acted[0].get('what') == 'built', "A7 the tap builds the tavern on the spot, the visitor's own act ('acted' built)", (room, acted[:1]))
            check(fa and fa.get('how') == 'built' and fb and fb.get('how') == 'room' and ask and ask.get('how') == 'strip' and ask['ms'] - fa['ms'] >= 2000 and dt >= 2.0, 'A7 first_action (built), first_building (room), and the ask a moment after it (on the strip)', (fa and fa.get('ms'), ask and ask.get('ms')))
            await pg.wait_for_timeout(500); await shot(pg, 'A-6-ask.png')
            vis = await pg.evaluate("(() => { const a = document.getElementById('shAsk').getBoundingClientRect(), b = [...document.querySelectorAll('#shAsk .sh-btns button')].filter(x => getComputedStyle(x).display !== 'none').map(x => x.getBoundingClientRect()); return { askTop: a.top, H: innerHeight, btns: b.map(r => [Math.round(r.top), Math.round(r.bottom)]) }; })()")
            check(vis['btns'] and all(b[1] <= vis['H'] and b[0] >= 0 for b in vis['btns']), 'A7 the ask\'s buttons are on screen', vis)
            # A8 copy, A9 share, A10 email
            tok = await pg.evaluate('tw.sync.token')
            def parse(link): u = urllib.parse.urlsplit(link); return dict(urllib.parse.parse_qsl(u.query)), u.fragment
            await pg.tap('#shCopy'); await until(pg, "window.twPhone.handed === 'copy'", 8000, 'copied')
            link_c = await pg.evaluate('navigator.clipboard.readText()'); qc, fc = parse(link_c)
            hc = await lines(lambda e: e.get('ev') == 'handoff' and e.get('h') == qc.get('tw_handoff'))
            check(all(qc.get(k) == v for k, v in AD.items()) and qc.get('tw_handoff', '').startswith('hd_') and fc in ('s=' + urllib.parse.quote(tok, safe=''), 's=' + tok), "A8 Copy link: the visitor's own GM link, with utm_*, gclid and tw_handoff", link_c[:160])
            check(hc and hc[0].get('via') == 'copy' and hc[0].get('c') == info['c'] and hc[0].get('pg') == PG and (hc[0].get('landing') or {}).get('utm_content') == 'dice', "A8 the 'handoff' line (copy) names the table and the page", hc[:1])
            await pg.evaluate("window.twPhone.stage !== 'ask' && document.getElementById('pill').click()")
            await until(pg, "window.twPhone.stage === 'ask'", 6000, 'ask again')
            await pg.tap('#shShare'); await until(pg, "window.twPhone.handed === 'share'", 8000, 'shared')
            link_s = await pg.evaluate('window.__shared?.url || ""'); qs_, fs_ = parse(link_s)
            hs = await lines(lambda e: e.get('ev') == 'handoff' and e.get('h') == qs_.get('tw_handoff'))
            check(hs and hs[0].get('via') == 'share' and hs[0].get('c') == info['c'] and all(qs_.get(k) == v for k, v in AD.items()) and fs_.startswith('s='), "A9 Share: the same kind of link; the 'handoff' line (share) names the table", link_s[:120])
            await pg.evaluate("window.twPhone.stage !== 'ask' && document.getElementById('pill').click()")
            await until(pg, "window.twPhone.stage === 'ask'", 6000, 'ask again')
            await pg.tap('#shEmail'); await pg.fill('#shAddr', 'fixture@example.invalid'); await pg.tap('#shMail button[type=submit]')
            await until(pg, "window.twPhone.handed === 'email'", 15000, 'emailed')
            mails = outbox(); body = '\n'.join(m.get('text', '') for m in mails); m_link = (re.findall(r'https?://\S+#s=\S+', body) or [''])[-1]
            qe, fe = parse(m_link)
            he = await lines(lambda e: e.get('ev') == 'handoff' and e.get('via') == 'email' and e.get('c') == info['c'])
            check(mails and qe.get('tw_handoff', '').startswith('hd_') and qe.get('gclid') == AD['gclid'] and fe.startswith('s=') and he, "A10 Email: the mail (test sandbox) carries the table's GM link with the handoff and the ad's tags; a 'handoff' line (email)", m_link[:140])
            # A11 the copied link on a computer
            dctx, dk = await ctx_page(chrome, dict(viewport={'width': 1280, 'height': 800}))
            await dk.goto(link_c + ('' if live else ''))
            ok = await until(dk, 'window.tw && tw.ready && tw.ready() && tw.loaded()', 120000, 'desktop table')
            dinfo = await dk.evaluate("(() => ({ c: tw.sync.campaign?.id, gm: tw.gm(), start: !document.getElementById('start').hidden, arrive: document.documentElement.classList.contains('tw-arrive'), q: location.search, note: JSON.parse(localStorage.getItem('tw.landing') || 'null'), rooms: Object.values(tw.entities()).filter(e => e.kind === 'room').length }))()")
            opened = await lines(lambda e: e.get('ev') == 'handoff_open' and e.get('h') == qc.get('tw_handoff'))
            check(ok and dinfo['c'] == info['c'] and dinfo['gm'] and not dinfo['start'] and not dinfo['arrive'] and dinfo['rooms'] >= 1, 'A11 on a computer the link opens THAT table, as its GM, with the tavern (no start form)', dinfo)
            check('gclid' not in dinfo['q'] and (dinfo['note'] or {}).get('handoff') == qc.get('tw_handoff') and opened and opened[0].get('device') == 'desktop', "A11 the address cleaned, the note keeps the handoff; one 'handoff_open' (desktop)", (dinfo['q'], opened[:1]))
            await dctx.close()
            r = subprocess.run(['node', os.path.join(ENGINE, 'tools', 'funnel_report.mjs'), '--data', data, '--journey', PG, '--json'], capture_output=True, text=True)
            J = json.loads(r.stdout or '{}')
            check(J.get('coherent') and J['phones'][0].get('starter', {}).get('c') == info['c'] and len(J['phones'][0]['handoffs']) == 3 and 'utm_content' in J.get('carry', []) and (not live or 'gclid' in J.get('carry', [])), 'A11 funnel_report --journey <pg>: page -> its table -> three handoffs -> opened on a computer, the tags carried (the click id too where ads are allowed: dev through Cloudflare)', {k: J.get(k) for k in ('coherent', 'lost', 'gaps')})
            ladder = steps_of(PG)
            check(ladder and all(isinstance(e.get('ms'), int) for e in ladder) and {'painted', 'game_ready', 'first_touch', 'first_camera', 'first_menu', 'first_action', 'first_building', 'beat_1', 'beat_2', 'beat_3', 'sheet_strip', 'ask_shown', 'tap_copy', 'tap_share', 'tap_email'} <= {e['what'] for e in ladder}, 'A12 the ladder: every step once, each with its ms', sorted((e['what'], e.get('ms')) for e in ladder))
            check(not pg.errs, 'A12 no page errors on the phone', pg.errs[:3])
            A_ctx, A_pg, A_c = ctx, pg, info['c']

        # ================= B: arm B on an iPhone (WebKit) =================
        if want('B'):
            print('B: an iPhone 13 (WebKit), arm B')
            ctx, pg = await ctx_page(webkit, iphone())
            await pg.goto(addr({'utm_source': 'reddit', 'rdt_cid': 'RDTflow1', 'arm': 'B'}), wait_until='commit')
            seen, t0 = [], time.time()
            while time.time() - t0 < 120:
                try: s = await pg.evaluate(STATE); seen.append(s)
                except Exception: await asyncio.sleep(0.2); continue
                if s['ready'] and s['stage']: break
                await pg.wait_for_timeout(150)
            await pg.wait_for_timeout(800)
            check(seen and not any(s['sheetShown'] for s in seen) and seen[-1]['stage'] == 'pill' and seen[-1]['pill'] and seen[-1]['arm'] == 'B', 'B1 arm B: no sheet at any moment, only the pill', [(s['t'], s['stage']) for s in seen[::10]])
            await until(pg, "!!document.getElementById('starterNudge') && !document.getElementById('starterNudge').hidden", 20000, 'nudge')
            await shot(pg, 'B-1-pill.png')
            await pg.tap('#starterNudge')
            await until(pg, "document.getElementById('pill').classList.contains('ask')", 10000, 'ask on the pill')
            PGb = await pg.evaluate('window.twPhone.pg'); askb = next((e for e in await lines(lambda e: e.get('ev') == 'phone_step' and e.get('pg') == PGb and e.get('what') == 'ask_shown')), {})
            check(askb.get('how') == 'pill' and (await pg.evaluate("document.getElementById('pillText').textContent")).startswith('Nice'), 'B1 the ask lands on the pill', askb)
            await pg.wait_for_timeout(400); await shot(pg, 'B-2-pill-ask.png')
            await pg.tap('#pill'); await until(pg, "window.twPhone.stage === 'ask'", 5000, 'the ask opened')
            await pg.wait_for_timeout(700); await shot(pg, 'B-3-ask.png')
            phb = await lines(lambda e: e.get('ev') == 'phone' and e.get('pg') == PGb)
            check(phb and phb[0].get('arm') == 'B' and phb[0].get('forced') and (phb[0].get('landing') or {}).get('click') == 'reddit', "B1 the pill opens the ask; the 'phone' line says arm B", phb[:1])
            check(not pg.errs, 'B1 no page errors (WebKit)', pg.errs[:3])
            await ctx.close()

        # ================= C: the X and the pill =================
        if want('C'):
            print('C: the X and the pill (Pixel 7, arm A)')
            ctx, pg = await ctx_page(chrome, pixel())
            cdp = await ctx.new_cdp_session(pg); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', SLOW4G)
            await pg.goto(addr({'arm': 'A'}), wait_until='commit')
            await until(pg, "window.twPhone?.stage === 'full' || window.twPhone?.stage === 'half'", 30000, 'the sheet')
            loading = not await pg.evaluate('!!window.twLoad?.left')
            await pg.tap('#shX'); await pg.wait_for_timeout(500)
            s1 = await pg.evaluate(STATE)
            await pg.tap('#pill'); await pg.wait_for_timeout(600); s2 = await pg.evaluate(STATE)
            await shot(pg, 'C-1-reopened.png')
            await cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 0, 'downloadThroughput': -1, 'uploadThroughput': -1})
            await until(pg, '!!window.twLoad?.left', 120000, 'ready')
            await pg.wait_for_timeout(600); s3 = await pg.evaluate(STATE)
            await pg.mouse.click(200, 400); await pg.wait_for_timeout(600); s4 = await pg.evaluate(STATE)
            await pg.tap('#shX'); await pg.wait_for_timeout(500); s5 = await pg.evaluate(STATE)
            PGc = await pg.evaluate('window.twPhone.pg'); st = {e['what']: e for e in steps_of(PGc)}
            check(loading and s1['stage'] == 'pill' and s1['pill'] and not s1['sheetShown'], 'C1 ✕ while loading: the pill', (loading, s1['stage']))
            check(s2['stage'] in ('full', 'half') and s2['sheetShown'] and not s2['pill'], 'C1 the pill opens the sheet again (while loading: full or half)', s2['stage'])
            check(s3['ready'] and s4['stage'] == 'strip' and s5['stage'] == 'pill' and s5['pill'], 'C1 ready, a touch (on the view, or on the beats still playing): the strip at once; ✕: the pill again (never gone)', (s3['stage'], s4['stage'], s5['stage']))
            check(st.get('sheet_closed', {}).get('how') in ('full', 'half') and 'sheet_reopened' in st, 'C1 the ladder: sheet_closed (from the stage it was), sheet_reopened', {k: v.get('how') for k, v in st.items()})
            await pg.wait_for_timeout(300); await shot(pg, 'C-2-pill.png')
            await ctx.close()

        # ================= R: reduced motion: the beats crossfade, they do not scroll =================
        if want('R'):
            print('R: reduced motion (Pixel 7, arm A)')
            ctx, pg = await ctx_page(chrome, pixel(reduced_motion='reduce'))
            await pg.goto(addr({'arm': 'A'}), wait_until='commit')
            await until(pg, "window.twPhone?.stage === 'full' && window.twPhone.steps.includes('beat_2')", 30000, 'beat 2')
            await pg.wait_for_timeout(900)
            r = await pg.evaluate("[...document.querySelectorAll('#arrive .sh-beat')].map(e => { const c = getComputedStyle(e); return [c.transform, +c.opacity, e.classList.contains('on')]; })")
            check(all(t == 'none' for t, _, _ in r) and [o for _, o, _ in r] == [0, 1, 0] and r[1][2], 'R1 reduced motion: the beats do not move, they crossfade (only the one up is seen)', r)
            await shot(pg, 'R-1-reduced-beat-2.png')
            await ctx.close()

        # ================= D: a returning visitor =================
        if want('D') and want('A'):
            print('D: the A phone comes back to the bare address')
            nc = len([e for e in events() if e.get('ev') == 'campaign'])
            await A_pg.goto(addr({}), wait_until='commit')
            ok = await until(A_pg, 'window.tw && tw.ready && tw.ready() && tw.loaded()', 120000, 'the table')
            await A_pg.wait_for_timeout(1200)
            d = await A_pg.evaluate("(() => ({ c: tw.sync.campaign.id, start: !document.getElementById('start').hidden, arrive: document.documentElement.classList.contains('tw-arrive'), stage: window.twPhone?.stage, pillAsk: document.getElementById('pill').classList.contains('ask'), pill: getComputedStyle(document.getElementById('pill')).display !== 'none' }))()")
            await asyncio.sleep(1)
            check(ok and d['c'] == A_c and not d['start'] and not d['arrive'] and len([e for e in events() if e.get('ev') == 'campaign']) == nc, 'D1 its own table again (tw.games), no new starter table, no start form', d)
            check(d['stage'] == 'pill' and d['pill'] and not d['pillAsk'], 'D1 no sheet; the pill (plain: its links went out already)', d)
            await A_pg.tap('#pill'); await A_pg.wait_for_timeout(700)
            check(await A_pg.evaluate("window.twPhone.stage === 'ask'"), 'D1 the pill opens the ask again (asked before: no new first action needed)', await A_pg.evaluate('window.twPhone.stage'))
            await shot(A_pg, 'D-1-return.png')
            # D2 (2026-11-29, Harry's repeat loads of ?phone=1): asked before but no link sent, and the address forces a phone.
            # No second starter table and no fresh sheet over the remembered table, and the ask waits for this visit's first
            # real action (before: the page made an orphan table and a fresh sheet; the ask could sit on the pill at load)
            await A_pg.evaluate(f"(() => {{ const k = 'tw.starter.{A_c}', v = JSON.parse(localStorage.getItem(k)); delete v.handed; v.asked = Date.now(); localStorage.setItem(k, JSON.stringify(v)); }})()")
            nc = len([e for e in events() if e.get('ev') == 'campaign'])
            await A_pg.goto(addr({'phone': '1'}), wait_until='commit')
            ok = await until(A_pg, 'window.tw && tw.ready && tw.ready() && tw.loaded()', 120000, 'the table')
            await A_pg.wait_for_timeout(4000)
            d = await A_pg.evaluate("(() => ({ c: tw.sync.campaign.id, phone: !!window.TW_PHONE, arrival: !!window.twArrival, fresh: window.twPhone?.fresh, stage: window.twPhone?.stage, pillAsk: document.getElementById('pill').classList.contains('ask'), table: window.twPhone?.table?.campaign }))()")
            check(ok and d['c'] == A_c and not d['phone'] and not d['arrival'] and d['fresh'] is False and d['table'] == A_c and len([e for e in events() if e.get('ev') == 'campaign']) == nc, 'D2 ?phone=1 in a browser that remembers its table: that table, no second starter table, no fresh sheet', d)
            check(d['stage'] == 'pill' and not d['pillAsk'], 'D2 asked before, no link sent: no ask on the load', d)
            await A_pg.evaluate("tw.roll('1d20')"); await until(A_pg, "document.getElementById('pill').classList.contains('ask')", 12000, 'the ask after the roll')
            check(await A_pg.evaluate("document.getElementById('pill').classList.contains('ask') && window.twPhone.momentKind === 'rolled'"), "D2 the ask comes back on the pill after this visit's first real action (a roll)", await A_pg.evaluate('window.twPhone.momentKind'))
            await A_ctx.close()

        # ================= E: a computer at the same ad address =================
        if want('E'):
            print('E: a computer at the ad address')
            nphone = len([e for e in events() if e.get('ev') == 'phone'])
            ctx, pg = await ctx_page(chrome, dict(viewport={'width': 1280, 'height': 800}))
            await pg.goto(addr(AD))
            await until(pg, "!document.getElementById('start').hidden", 60000, 'the start form')
            e = await pg.evaluate("(() => ({ phone: window.TW_PHONE, arrive: document.documentElement.classList.contains('tw-arrive'), sheet: getComputedStyle(document.getElementById('arrive')).display, pill: getComputedStyle(document.getElementById('pill')).display, hand: document.documentElement.classList.contains('tw-hand'), arrival: !!window.twArrival }))()")
            await asyncio.sleep(1.5)
            check(e['phone'] is False and not e['arrive'] and e['sheet'] == 'none' and e['pill'] == 'none' and not e['hand'] and not e['arrival'] and len([x for x in events() if x.get('ev') == 'phone']) == nphone, 'E1 a computer: unchanged (the start form; no sheet, no pill, no starter table, no phone line)', e)
            check(not pg.errs, 'E1 no page errors on the computer', pg.errs[:3])
            await ctx.close()

        # ================= F: the relay picks the arm =================
        if want('F'):
            print('F: an arrival with no ?arm=')
            ctx, pg = await ctx_page(chrome, pixel())
            await pg.goto(addr({}), wait_until='commit')
            await until(pg, '!!window.twPhone?.arm', 30000, 'an arm')
            arm = await pg.evaluate('window.twPhone.arm'); kept = await pg.evaluate("localStorage.getItem('tw.phone.arm')"); PGf = await pg.evaluate('window.twPhone.pg')
            phf = await lines(lambda e: e.get('ev') == 'phone' and e.get('pg') == PGf)
            check(arm in ('A', 'B') and kept == arm and phf and not phf[0].get('forced'), 'F1 the relay picks the arm (not forced); the browser keeps it', (arm, kept, phf[:1]))
            await ctx.close()
        await chrome.close(); await webkit.close()

try: asyncio.run(main())
finally: cleanup()
fails = [r for r in results if not r[0]]
print(f"\nbrowser_phoneflow: {len(results) - len(fails)}/{len(results)} checks passed")
for f in fails: print('  FAILED:', f[1])
sys.exit(1 if fails else 0)
