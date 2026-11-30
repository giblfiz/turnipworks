#!/usr/bin/env python3
"""THE AREA ENTRANCE IN REAL BROWSERS (2026-11-29; core/travel.js, client/exitfx.js markVisual, client/surfaces/exits.js
"THE AREA ENTRANCE"; docs/UI.md "The area entrance"). Harry: "one-way exits, and travel in general, have no obvious place
where pawns enter an area". The relay side: engine/test/entrance.test.mjs.

  python3 engine/test/browser_entrance.py --local [--shots DIR] [--only new,...]
  ... --page http://127.0.0.1:8180/          the same against the dev server (a throwaway campaign)
  TW_PORTS=a,b   free ports when another run holds the defaults

  NEW      a new area has its entrance: the circle and the "Entrance" chip for the GM; it follows the default spot (south of
           what is built) until the GM moves it
  SECRET   the player never has it: not in her entities, no chip, nothing on her socket (every frame kept) names it
  RING     its ring: Turn, Raise / lower, Reset to default spot, never Delete; its ☰ has no Delete; the Delete key leaves
           it and says so; Reset puts it back (and it follows again); Ctrl+Z undoes a move
  MOVE     a drag puts it on the middle of a square; R turns it (arriving pawns face its way); Shift+PageUp / PageDown
           step it from floor to floor (the upper storey, its roof), no further; "move the area entrance" from the bar
           puts it on the pointer, red where the level in view has no floor (a click is refused), down on a floor
  ARRIVE   Send to area (the pawn's menu), the AI's travel, a pawn dragged in from the Pawns menu and let go off the map:
           all at the entrance, none stacked, facing its way
  ONEWAY   Build ▸ Area exit ▸ a click ▸ The Keep ▸ "Place where they arrive" ▸ the Keep comes up, the landing circle on
           the pointer ▸ a click: the exit's pawns land there ("Arrival · from The Inn"); Where it goes shows it; deleted,
           they use the entrance again; "Use the area entrance"
  PHONE    the GM on a phone: the circle, the chip, its ring (Move, Turn, Raise / lower, Reset; no Delete)
  ICONS    the painted icons for the new controls are served
"""
import argparse, asyncio, json, os, subprocess, sys, tempfile, time, urllib.parse, urllib.request
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); ENGINE = os.path.dirname(HERE); REPO = os.path.dirname(ENGINE)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'tests')); import tw_sandbox  # noqa: E402,F401  test writes go to the server's sandbox
tw_sandbox.pawn_snap('always')
tw_sandbox.remove_campaigns()
GL = ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] if os.environ.get('TW_GPU', '1') != '0' else ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
ap = argparse.ArgumentParser(); ap.add_argument('--local', action='store_true'); ap.add_argument('--page', default='http://127.0.0.1:8180/'); ap.add_argument('--shots'); ap.add_argument('--headed', action='store_true')
ap.add_argument('--only', default='new,secret,ring,move,arrive,oneway,phone,icons')
A = ap.parse_args(); ONLY = set(A.only.split(','))
results = []; procs = []
def check(ok, name, detail=''):
    results.append((bool(ok), name, detail)); print(f"  {'ok  ' if ok else 'FAIL'} {name}{' — ' + str(detail)[:400] if detail else ''}", flush=True)

RP, SP = (int(v) for v in os.environ.get('TW_PORTS', '18478,18878').split(','))
def start_local():
    for port in (RP, SP):
        try: urllib.request.urlopen(f'http://127.0.0.1:{port}/', timeout=0.5); sys.exit(f'port {port} is busy (a stale test server?)')
        except urllib.error.HTTPError: sys.exit(f'port {port} is busy (a stale test server?)')
        except Exception: pass
    data = tempfile.mkdtemp(prefix='tw-entrance-'); site = tempfile.mkdtemp(prefix='tw-site-')
    os.symlink(ENGINE, os.path.join(site, 'engine')); os.symlink(os.path.join(REPO, 'tools', 'spawn-tuner'), os.path.join(site, 'tuner'))
    log = open(os.path.join(data, 'relay.log'), 'a')
    procs.append(subprocess.Popen(['node', os.path.join(ENGINE, 'relay/server.js')], env={**os.environ, 'PORT': str(RP), 'DATA_DIR': data, 'ORIENT_API': ''}, stdout=log, stderr=subprocess.STDOUT))
    procs.append(subprocess.Popen([sys.executable, '-m', 'http.server', str(SP), '--bind', '127.0.0.1'], cwd=site, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
    for _ in range(300):
        time.sleep(0.1)
        try: urllib.request.urlopen(f'http://127.0.0.1:{RP}/health', timeout=1); urllib.request.urlopen(f'http://127.0.0.1:{SP}/engine/client/index.html', timeout=1); break
        except Exception: pass
    import served; served.check(SP, ENGINE)
    return f'http://127.0.0.1:{SP}/engine/client/index.html?relay=' + urllib.parse.quote(f'http://127.0.0.1:{RP}') + '&api=&nointro&faces=1500'

async def wait(pg, js, timeout=12000, what=''):
    try: await pg.wait_for_function(js, timeout=timeout); return True
    except Exception: print(f'    (timed out: {what or js[:80]})'); return False
async def view(pg, x, z, dist=80, pitch=55, yaw=0, y=0):
    await pg.evaluate(f"(() => {{ const g = tw.main.grab; g.focus.set({x}, {y}, {z}); g.pitch = {pitch}; g.yaw = {yaw}; g.dist = {dist}; g.update(); tw.main.rule = 'free'; }})()")
    await pg.wait_for_timeout(400)
async def idle(pg): await wait(pg, "tw.sync.pendingCount() === 0", 30000, 'commands settled'); await pg.wait_for_timeout(350)
async def scr(pg, x, z, y=0): return await pg.evaluate(f"tw.screenOf({x}, {z}, tw.main, {y})")
async def shot(pg, name):
    if not A.shots: return
    os.makedirs(A.shots, exist_ok=True); await pg.screenshot(path=os.path.join(A.shots, f'entrance-{name}.png'))
async def go_area(pg, area):
    await pg.evaluate(f"tw.setMain('{area}')"); await wait(pg, f"tw.area() === '{area}' && !!tw.sync.view('{area}')", 20000, f'in {area}'); await pg.wait_for_timeout(500)
async def drag(pg, a, b, steps=14):
    await pg.mouse.move(a['x'], a['y']); await pg.mouse.down()
    for i in range(1, steps + 1): await pg.mouse.move(a['x'] + (b['x'] - a['x']) * i / steps, a['y'] + (b['y'] - a['y']) * i / steps); await pg.wait_for_timeout(30)
    await pg.wait_for_timeout(120); await pg.mouse.up(); await pg.wait_for_timeout(500)
async def hover(pg, x, z, y=0):
    s = await scr(pg, x, z, y); await pg.mouse.move(s['x'] - 15, s['y']); await pg.mouse.move(s['x'], s['y']); await pg.wait_for_timeout(350); return s
ENT = "(() => { const e = Object.values(tw.entities()).find(e => e.place === 'arrival'); return e ? { id: e.id, x: e.x, z: e.z, y: e.y || 0, rot: e.rot || 0, auto: !!e.auto, hidden: !!e.hidden } : null; })()"
LANDS = "Object.values(tw.entities()).filter(e => e.place === 'landing').map(e => ({ id: e.id, x: e.x, z: e.z, y: e.y || 0, rot: e.rot || 0, landing: e.landing }))"
TOK = "((id) => { const e = tw.entities()[id]; return e ? { x: e.x, y: e.y || 0, z: e.z, rot: e.rot || 0, area: tw.area() } : null; })"
CHIPS = "tw.exitChips().filter(c => c.shown).map(c => c.text)"
RING = "[...document.querySelectorAll('#ring .rbtn:not(.ex):not(.nest)')].map(b => b.dataset.id).filter(Boolean)"

async def main():
    page = start_local() if A.local else A.page + ('&' if '?' in A.page else '?') + 'nointro'
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=not A.headed, args=['--no-sandbox', *GL, '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'])
        errors = []; frames = []
        async def tab(url, w=1400, h=900, phone=False, keep=False):
            ctx = await browser.new_context(viewport={'width': w, 'height': h}, **({'is_mobile': True, 'has_touch': True, 'device_scale_factor': 2} if phone else {}))
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
            if keep:  # every socket frame and every relay answer the player's page receives
                pg.on('websocket', lambda ws: ws.on('framereceived', lambda f: frames.append(f if isinstance(f, str) else f.decode('utf-8', 'replace'))))
                async def on_resp(r):
                    try:
                        if '/c/' in r.url or 'relay' in r.url: frames.append(await r.text())
                    except Exception: pass
                pg.on('response', lambda r: asyncio.ensure_future(on_resp(r)))
            await pg.goto(url, timeout=180000, wait_until='domcontentloaded'); pg.ctx = ctx; return pg
        gm = await tab(page)
        await gm.fill('#newCampaign input[name=gm]', 'GM')
        nm = await gm.query_selector('#newCampaign input[name=name]')
        if nm: await nm.fill(f"TEST area entrance {time.strftime('%m-%d %H:%M:%S')} (throwaway)")
        await gm.click('#newCampaign button')
        check(await wait(gm, 'window.tw && tw.ready && tw.ready()', 45000), 'GM tab live')
        INN = await gm.evaluate('tw.area()'); KEEP = 'area_thekeep01'
        await gm.evaluate(f"tw.sync.submit('area.set', {{ area: '{INN}', name: 'The Inn' }})"); await idle(gm)
        await gm.evaluate(f"tw.sync.submit('area.create', {{ id: '{KEEP}', name: 'The Keep' }})"); await idle(gm)
        await gm.evaluate(f"tw.sync.submit('area.visibility', {{ area: '{KEEP}', visibility: 'open' }})"); await idle(gm)
        await gm.keyboard.press('/'); await gm.keyboard.type('invite Foggy', delay=8); await gm.wait_for_timeout(300); await gm.keyboard.press('Enter')
        await wait(gm, "!document.querySelector('#output').hidden", 10000, 'invite link')
        invite = await gm.evaluate("document.querySelector('#output textarea').value"); await gm.keyboard.press('Escape'); await gm.wait_for_timeout(200)
        fo = await tab(invite + '&nofx', keep=True); check(await wait(fo, 'window.tw && tw.ready && tw.ready()', 45000), 'Foggy joined')
        FOG = await fo.evaluate('tw.me()')
        FB = 'tok_enfoggy01'
        await gm.evaluate(f"tw.dispatch('token.create', {{ id: '{FB}', name: 'Foggybottom', x: 22.5, z: 12.5, owner: '{FOG}', fig: 'hero-wizard-tiefling-m', main: true }})"); await idle(gm)
        await go_area(gm, KEEP)
        e0 = await gm.evaluate(ENT)

        if 'new' in ONLY:
            print('NEW: a new area has its entrance, and it follows the default spot while nothing has been decided')
            check(e0 and e0['hidden'] and e0['auto'] and [e0['x'], e0['z']] == [2.5, 2.5], 'a new area: its entrance is there, hidden from players, in the middle while nothing is built', e0)
            k1 = await gm.evaluate("tw.spawnRoom('common', 0, 0, 6, 4, 21)"); await idle(gm)
            k2 = await gm.evaluate("tw.spawnRoom('common', 0, 0, 6, 4, 22, undefined, 10)"); await idle(gm)
            for rid in (k1, k2): await gm.evaluate(f"Object.values(tw.entities()).filter(o => o.room === '{rid}').forEach(o => tw.dispatch('object.delete', {{ id: o.id }}))")
            await idle(gm); await gm.evaluate("tw.condButtons?.hide('stair-offer')")
            await wait(gm, ENT.replace('return e ?', 'return e && e.z > 20 ?'), 6000, 'entrance follows')
            e1 = await gm.evaluate(ENT)
            check(e1 and e1['z'] == 32.5 and abs(e1['x'] - 17.5) <= 2.5 and e1['auto'], 'rooms built over it: it has moved out to the south side of what is built, by itself', e1)
            await view(gm, e1['x'], e1['z'] - 10, 85, 52); await gm.wait_for_timeout(900)
            ch = await gm.evaluate(CHIPS)
            check('Entrance' in ch, 'the GM sees its small "Entrance" chip', ch)
            await shot(gm, '1-table-scale')
            await view(gm, e1['x'], e1['z'], 26, 58); await gm.wait_for_timeout(900); await shot(gm, '2-close')
            rec = await gm.evaluate(f"(() => {{ const r = tw.worldOf(tw.area()).recs.get('{e1['id']}'); return r ? {{ shown: r.group.visible && !!r.group.parent, circle: !!r.visual?.userData?.mark, pill: !!r.group.children.find(c => c.userData?.hiddenPill) }} : null; }})()")
            check(rec and rec['shown'] and rec['circle'] and not rec['pill'], 'it is drawn as the circle (the table\'s own look), with no "Hidden" pill (it is the GM\'s alone, always)', rec)

        e1 = await gm.evaluate(ENT)
        if 'secret' in ONLY:
            print('SECRET: the player never has it')
            await go_area(fo, KEEP); await view(fo, e1['x'], e1['z'] - 10, 85, 52); await fo.wait_for_timeout(1200)
            pe = await fo.evaluate("Object.values(tw.entities()).filter(e => e.place === 'arrival' || e.place === 'landing').length")
            pch = await fo.evaluate(CHIPS)
            dom = await fo.evaluate("document.body.innerText.includes('Entrance')")
            check(pe == 0 and 'Entrance' not in pch and not dom, 'the player has no entrance: not in her entities, no chip, no word of it on her page', [pe, pch, dom])
            await shot(fo, '3-player-same-view')

        if 'ring' in ONLY:
            print('RING: Turn, Raise / lower, Reset to default spot; never Delete')
            await view(gm, e1['x'], e1['z'] - 6, 60, 55)
            await gm.evaluate(f"tw.select(['{e1['id']}'])"); await gm.wait_for_timeout(900)
            rg = await gm.evaluate(RING)
            check(all(x in rg for x in ('edit.rotate', 'edit.lift', 'entrance.reset')) and 'hand.delete' not in rg and 'edit.delete' not in rg, "its ring: Turn, Raise / lower and Reset to default spot, no Delete", rg)
            await shot(gm, '4-ring')
            await gm.evaluate("tw.ringOpen('expanded')"); await gm.wait_for_timeout(700)
            mn = await gm.evaluate("JSON.stringify(tw.ringMenu())")
            check(not any(x in mn for x in ('edit.delete', 'thing.hide', 'thing.lock', 'thing.tilt', 'thing.rename')), 'its ☰: no Delete, no Hide / Lock / Roll / Rename (it is always the GM\'s, flat, named by what it is)', mn[:300])
            await gm.keyboard.press('Escape'); await gm.evaluate(f"tw.select(['{e1['id']}'])"); await gm.wait_for_timeout(300)
            await gm.keyboard.press('Delete'); await gm.wait_for_timeout(700)
            st = await gm.evaluate(ENT); toast = await gm.evaluate("document.body.innerText")
            check(st and st['id'] == e1['id'] and 'cannot be deleted' in toast, 'the Delete key: it stays, and the toast says what to do instead', st)

        if 'move' in ONLY:
            print('MOVE: drag, R, Raise / lower, the bar\'s "move the area entrance" (red where there is no floor)')
            e = await gm.evaluate(ENT)
            await view(gm, 15, 20, 70, 60); await gm.evaluate("tw.clearSelection()"); await gm.wait_for_timeout(300)
            a = await scr(gm, e['x'], e['z']); b = await scr(gm, 43.3, 36.1)
            await drag(gm, a, b); await idle(gm)
            m = await gm.evaluate(ENT)
            check(m and m['x'] % 5 == 2.5 and m['z'] % 5 == 2.5 and abs(m['x'] - 43.3) <= 2.5 and abs(m['z'] - 36.1) <= 2.5 and not m['auto'], 'a drag moves it onto the middle of a square, and it stays put from now on (no longer following the default spot)', m)
            await gm.keyboard.press('Control+z'); await idle(gm)
            u = await gm.evaluate(ENT)
            check(u and [u['x'], u['z']] == [e['x'], e['z']], 'Ctrl+Z puts it back', u)
            await gm.keyboard.press('Control+Shift+z'); await idle(gm)
            await gm.evaluate(f"tw.select(['{e['id']}'])"); await gm.wait_for_timeout(300)
            r0 = (await gm.evaluate(ENT))['rot']; await gm.keyboard.press('r'); await idle(gm); r1 = (await gm.evaluate(ENT))['rot']
            check(abs(abs(r1 - r0) - 0.785) < 0.02, 'R turns it 45° (arriving pawns face its way)', [r0, r1])
            # Raise / lower: into the two-storey building, then floor by floor
            await gm.evaluate(f"tw.dispatch('object.move', {{ id: '{e['id']}', x: 7.5, z: 7.5, y: 0 }})"); await idle(gm)
            await gm.evaluate(f"tw.select(['{e['id']}'])"); await gm.wait_for_timeout(300)
            ys = []
            for _ in range(3): await gm.keyboard.press('Shift+PageUp'); await idle(gm); ys.append((await gm.evaluate(ENT))['y'])
            toast = await gm.evaluate("document.body.innerText.includes('No floor above it here')")
            check(ys == [10, 20, 20] and toast, 'Shift+PageUp: the upper storey, then its roof, then no further ("No floor above it here")', [ys, toast])
            await gm.keyboard.press('Shift+PageDown'); await gm.keyboard.press('Shift+PageDown'); await idle(gm)
            check((await gm.evaluate(ENT))['y'] == 0, 'Shift+PageDown twice: back on the ground floor')
            # the bar: on the pointer; at level 10 over open air it is red and a click is refused
            await gm.evaluate("tw.clearSelection(); tw.goLevel(10, 'test')"); await view(gm, 25, 20, 75, 58, 0, 10); await gm.wait_for_timeout(800)
            await gm.keyboard.press('/'); await gm.keyboard.type('move the area entrance', delay=8); await gm.wait_for_timeout(400); await gm.keyboard.press('Enter'); await gm.wait_for_timeout(500)
            s = await hover(gm, 52.5, 32.5, 10)
            bad = await gm.evaluate("({ mode: !!tw.mode?.exit, bad: !!tw.mode?.ghostBad, hint: document.getElementById('exitHint').hidden ? '' : document.getElementById('exitHint').innerText })")
            check(bad['mode'] and bad['bad'] and 'No floor here' in bad['hint'], 'the bar\'s "move the area entrance": on the pointer; over open air at level 10 it is red, and says so', bad)
            await shot(gm, '5-no-floor-red')
            before = await gm.evaluate(ENT); await gm.mouse.click(s['x'], s['y']); await gm.wait_for_timeout(600)
            check(await gm.evaluate(ENT) == before and await gm.evaluate("!!tw.mode?.exit"), 'a click there is refused: it stays where it was, still on the pointer')
            s = await hover(gm, 12.5, 7.5, 10)
            ok_ = await gm.evaluate("!tw.mode?.ghostBad"); await gm.mouse.click(s['x'], s['y']); await idle(gm)
            up = await gm.evaluate(ENT)
            check(ok_ and up and [up['x'], up['z'], up['y']] == [12.5, 7.5, 10], 'over the upper storey: down it goes, on that floor', up)
            await gm.evaluate("tw.goLevel(0, 'test')")

        if 'ring' in ONLY or 'move' in ONLY:
            await gm.evaluate("tw.goLevel(10, 'test')"); cur = await gm.evaluate(ENT); await view(gm, cur['x'], cur['z'] - 6, 60, 55, 0, cur['y'])
            await gm.evaluate(f"tw.select(['{e1['id']}'])"); await gm.wait_for_timeout(900)
            await gm.click('#ring .rbtn[data-id="entrance.reset"]'); await idle(gm); await gm.wait_for_timeout(300)
            await gm.evaluate("tw.goLevel(0, 'test')")
            rs = await gm.evaluate(ENT)
            check(rs and [rs['x'], rs['z'], rs['y']] == [e1['x'], e1['z'], 0] and rs['auto'], 'Reset to default spot: back south of what is built, on the ground, following the default spot again', rs)

        ent = await gm.evaluate(ENT)
        if 'arrive' in ONLY:
            print('ARRIVE: send to area, AI travel, a drag from the Pawns menu let go off the map: all at the entrance')
            await go_area(gm, INN)
            for i in range(3): await gm.evaluate(f"tw.dispatch('token.create', {{ id: 'tok_ensend0{i}', name: 'Guard {i}', x: {32.5 + 5 * i}, z: 42.5 }})")
            await idle(gm)
            await gm.evaluate(f"tw.select(['tok_ensend00', 'tok_ensend01', 'tok_ensend02'])"); await gm.wait_for_timeout(300)
            tiles = await gm.evaluate("tw.travelTiles(tw.selected()).map(t => t.label)")
            await gm.evaluate(f"(() => {{ const t = tw.travelTiles(tw.selected()).find(t => t.area === '{KEEP}'); t.run(); }})()")
            await wait(gm, f"tw.area() === '{KEEP}' && ['tok_ensend00', 'tok_ensend01', 'tok_ensend02'].every(id => tw.entities()[id])", 10000, 'sent')
            P = [await gm.evaluate(TOK + f"('tok_ensend0{i}')") for i in range(3)]
            spots = {(q['x'], q['z']) for q in P if q}
            check('The Keep' in tiles and len(spots) == 3 and all(abs(q['x'] - ent['x']) <= 5 and abs(q['z'] - ent['z']) <= 5 for q in P) and (ent['x'], ent['z']) in spots, 'Send to area ▸ The Keep: three guards on and round the entrance, three squares, none stacked', [P, ent])
            check(all(abs(q['rot'] - ent['rot']) < 0.02 for q in P), '... facing the entrance\'s way', [q['rot'] for q in P])
            await view(gm, ent['x'], ent['z'] - 4, 32, 58); await gm.wait_for_timeout(1200); await shot(gm, '6-arrivals-round-the-entrance')
            # the AI seat's travel (GET, no spot)
            ai = await fo.evaluate("tw.sync.submit('seat.create', { id: 'seat_fogai001', kind: 'llm', name: 'Familiar', scope: { areas: '*', classes: ['travel', 'token.move'] } })")
            await wait(fo, "tw.sync.pendingCount() === 0", 8000)
            # Foggy's own pawn from the Pawns menu, let go over the sky: it comes to the entrance
            await go_area(gm, KEEP); await view(gm, ent['x'], ent['z'] + 30, 60, 4); await gm.wait_for_timeout(600)
            if not await gm.evaluate('tw.pawns.isOpen'): await gm.evaluate('tw.pawns.open()')
            await wait(gm, "!!document.querySelector('#pawnsTray .psec')", 5000, 'pawns menu')
            src = await gm.evaluate(f"(() => {{ const r = document.querySelector('#pawnsTray .prow[data-seat=\"{FOG}\"] .pface')?.getBoundingClientRect(); return r ? {{ x: r.left + r.width / 2, y: r.top + r.height / 2 }} : null; }})()")
            sky = await gm.evaluate("(() => { for (let y = 120; y < innerHeight / 2; y += 20) { const x = innerWidth * 0.62; if (!tw.groundAt(x, y)) return { x, y }; } return null; })()")
            if src and sky:
                await drag(gm, src, sky, 18); await idle(gm); await gm.wait_for_timeout(800)
            got = await gm.evaluate(TOK + f"('{FB}')"); acr = await gm.evaluate("tw.lastAcross || null")
            check(src and sky and got and abs(got['x'] - ent['x']) <= 7.5 and abs(got['z'] - ent['z']) <= 7.5 and (acr or {}).get('entrance'), 'Foggybottom dragged in from the Pawns menu and let go over the sky (no floor there): he arrives at the entrance', [src, sky, got, acr])
            if await gm.evaluate('tw.pawns.isOpen'): await gm.evaluate('tw.pawns.close()')

        if 'oneway' in ONLY:
            print('ONEWAY: Build ▸ Area exit ▸ The Keep ▸ Place where they arrive ▸ a click there')
            await go_area(gm, INN); await gm.evaluate("tw.goLevel(0, 'test')"); await view(gm, 30, 30, 85, 55)
            await gm.click('.launcher[data-l="build"]'); await gm.wait_for_timeout(600)
            await gm.click('#buildMenu [data-exit]'); await gm.wait_for_timeout(400)
            s0 = await hover(gm, 50, 40); await gm.mouse.click(s0['x'], s0['y']); await gm.wait_for_timeout(800)
            OX = (await gm.evaluate("Object.values(tw.entities()).filter(e => e.exit).map(e => e.id)"))[0]
            await gm.click(f'#exitPick button[data-area="{KEEP}"]'); await gm.wait_for_timeout(500)
            rows = await gm.evaluate("[...document.querySelectorAll('#exitPick button[data-act]')].map(b => [b.dataset.act, b.innerText.trim()])")
            check(any(r[0] == 'land' and r[1] == 'Place where they arrive' for r in rows) and any(r[0] == 'oneway' for r in rows) and any(r[0] == 'back' for r in rows), 'the choice: "Place the way back in The Keep", "One-way", and now "Place where they arrive"', rows)
            await shot(gm, '7-the-choice')
            await gm.click('#exitPick button[data-act="land"]')
            await wait(gm, f"tw.area() === '{KEEP}' && !!tw.mode?.exit && tw.mode.cat?.mark === 'landing'", 15000, 'the Keep with the landing on the pointer')
            await view(gm, -10, 10, 80, 55)
            s1 = await hover(gm, -22.5, 12.5)
            hh = await gm.evaluate("({ hint: document.getElementById('exitHint').innerText, ghost: tw.modes.ghostInfo() })")
            check('Where pawns from The Inn arrive' in hh['hint'] and hh['ghost'] and hh['ghost']['visible'] and not await gm.evaluate('!!tw.mode?.ghostBad'), 'the Keep comes up with the landing circle on the pointer, and a hint says what it is', hh)
            await shot(gm, '8-landing-on-pointer')
            ov = await gm.evaluate("(() => { const a = document.getElementById('exitHint').getBoundingClientRect(), t = document.getElementById('toolCursor'); if (!t || t.hidden) return false; const b = t.querySelector('.tc-badge')?.parentElement?.getBoundingClientRect() || t.getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; })()")
            check(not ov, 'the hint stands clear of the tool cursor\'s badge (never over it)')
            await gm.mouse.click(s1['x'], s1['y']); await idle(gm); await gm.wait_for_timeout(600)
            L = await gm.evaluate(LANDS)
            await go_area(gm, INN); lx = await gm.evaluate(f"tw.entities()['{OX}']?.exit?.to")
            check(len(L) == 1 and L[0]['x'] == -22.5 and L[0]['z'] == 12.5 and L[0]['landing'] == {'area': INN, 'exit': OX} and lx == {'area': KEEP, 'landing': L[0]['id']}, 'a click puts the landing down; the exit now leads to it', [L, lx])
            LID = L[0]['id'] if L else ''
            await gm.evaluate(f"tw.select(['{OX}'])"); await gm.wait_for_timeout(300); await gm.evaluate("tw.ringOpen('expanded')"); await gm.wait_for_timeout(500)
            await gm.evaluate("(() => { const g = document.querySelector('#ring .rbtn.grp[data-group=\"exit.where.\"]'); g?.click(); })()"); await gm.wait_for_timeout(600)
            kids = await gm.evaluate("[...document.querySelectorAll('#ring .rbtn.nest')].map(b => b.dataset.id)")
            check('exit.where.entrance' in kids and 'exit.where.landing' in kids, 'Where it goes: "Use the area entrance" and "Place where they arrive"', kids)
            await shot(gm, '9-where-it-goes'); await gm.keyboard.press('Escape'); await gm.evaluate("tw.clearSelection()")
            # Foggy drags his pawn onto it: he lands on the landing, facing its way
            await go_area(fo, INN) if await fo.evaluate(f"tw.area() !== '{INN}'") else None
            await gm.evaluate(f"tw.travel([{{ id: '{FB}', kind: 'token', name: 'Foggybottom' }}], '{INN}', '{KEEP}', {{ follow: false, at: {{ x: 62.5, z: 52.5, y: 0 }} }})"); await idle(gm)
            await go_area(fo, INN); await view(fo, 55, 45, 60, 55)
            await wait(fo, f"!!tw.entities()['{FB}']", 8000)
            a = await scr(fo, 62.5, 52.5, 1.5); b = await scr(fo, 50, 40)
            await drag(fo, a, b); await wait(fo, f"tw.area() === '{KEEP}'", 10000, 'went')
            await wait(fo, f"!!tw.entities()['{FB}']", 8000)
            fl = await fo.evaluate(TOK + f"('{FB}')")
            check(fl and [fl['x'], fl['z']] == [-22.5, 12.5] and fl['area'] == KEEP, 'Foggy drops his pawn on the one-way exit: he lands on its landing in the Keep (not at the entrance)', fl)
            await view(gm, -22.5, 12.5, 30, 58); await go_area(gm, KEEP); await view(gm, -22.5, 9, 30, 58); await gm.wait_for_timeout(1000)
            ch = await gm.evaluate(CHIPS)
            check(any(c.startswith('Arrival · from The Inn') for c in ch), 'the GM sees its chip: "Arrival · from The Inn"', ch)
            await shot(gm, '10-landing-chip')
            pl = await fo.evaluate("Object.values(tw.entities()).filter(e => e.place === 'landing' || e.place === 'arrival').length")
            check(pl == 0 and not any('Arrival' in c for c in await fo.evaluate(CHIPS)), 'the player, standing on it, never has the landing (nor the entrance)', pl)
            # deleted: the next one uses the entrance
            await gm.evaluate(f"tw.select(['{LID}'])"); await gm.wait_for_timeout(300); await gm.keyboard.press('Delete'); await idle(gm)
            check(not await gm.evaluate(LANDS), 'the GM deletes the landing (the Delete key)')
            await gm.keyboard.press('Control+z'); await idle(gm)
            check(len(await gm.evaluate(LANDS)) == 1, 'Ctrl+Z brings the landing back')
            await gm.evaluate(f"tw.select(['{LID}'])"); await gm.wait_for_timeout(300); await gm.keyboard.press('Delete'); await idle(gm)
            await gm.evaluate(f"tw.travel([{{ id: '{FB}', kind: 'token', name: 'Foggybottom' }}], '{INN}', '{KEEP}', {{ follow: false, at: {{ x: 62.5, z: 52.5, y: 0 }} }})"); await idle(gm)
            await go_area(fo, INN); await view(fo, 55, 45, 60, 55); await wait(fo, f"!!tw.entities()['{FB}']", 8000)
            a = await scr(fo, 62.5, 52.5, 1.5); await drag(fo, a, b); await wait(fo, f"tw.area() === '{KEEP}'", 10000, 'went')
            await wait(fo, f"!!tw.entities()['{FB}']", 8000); f2 = await fo.evaluate(TOK + f"('{FB}')"); en = await gm.evaluate(ENT)
            check(f2 and abs(f2['x'] - en['x']) <= 7.5 and abs(f2['z'] - en['z']) <= 7.5, 'with the landing gone, the exit\'s pawns arrive at the entrance again', [f2, en])

        if 'phone' in ONLY:
            print('PHONE: the GM on a phone')
            gp = await tab(await gm.evaluate('location.href'), 390, 844, phone=True)
            check(await wait(gp, 'window.tw && tw.ready && tw.ready()', 45000), 'the GM on a phone')
            await go_area(gp, KEEP); await gp.evaluate("tw.goLevel(0, 'test')"); en = await gp.evaluate(ENT)
            await view(gp, en['x'], en['z'] - 4, 40, 58); await gp.wait_for_timeout(1000)
            await gp.evaluate(f"tw.select(['{en['id']}'])"); await gp.wait_for_timeout(900)
            rg = await gp.evaluate(RING); ch = await gp.evaluate(CHIPS)
            check('Entrance' in ch and all(x in rg for x in ('hand.move', 'edit.rotate', 'edit.lift', 'entrance.reset')) and 'hand.delete' not in rg, "on a phone: the chip, and its ring has Move, Turn, Raise / lower, Reset, and no Delete", [ch, rg])
            await shot(gp, '11-phone-ring')
            await gp.ctx.close()

        if 'icons' in ONLY:
            print('ICONS: the painted icons for the new controls')
            ic = await gm.evaluate("Promise.all(['entrance.reset', 'exit.where.landing', 'exit.where.entrance', 'area.entrance', 'area.arrival'].map(id => new Promise(res => { const u = tw.paintedIcon?.(id); if (!u) return res([id, null]); const im = new Image(); im.onload = () => res([id, im.naturalWidth]); im.onerror = () => res([id, 0]); im.src = u; })))")
            check(all(w and w > 0 for _, w in ic), 'every new control has its painted icon, and it loads', ic)

        for e in errors: print('  ', e)
        check(not errors, 'no page errors', errors[:3])
        if 'secret' in ONLY:
            all_ = '\n'.join(frames); ents = [e1['id']] if e1 else []
            ents += [x for x in await gm.evaluate("[...tw.sync.campaign.areas.map(a => Object.values(tw.sync.view(a.id)?.entities || {}).filter(e => e.place === 'arrival' || e.place === 'landing').map(e => e.id))].flat()")]
            check(len(frames) > 30, f'the player\'s traffic was kept ({len(frames)} frames and answers)')
            for needle in [*ents, '"place":"arrival"', '"place":"landing"', '"landing":']:
                check(needle not in all_, f'nothing the player\'s page received names {needle}', next((l[:200] for l in frames if needle in l), ''))
        await browser.close()

try: asyncio.run(main())
finally:
    for pr in procs: pr.terminate()
bad = [r for r in results if not r[0]]
print(f"browser_entrance: {len(results) - len(bad)}/{len(results)} passed")
sys.exit(1 if bad else 0)
