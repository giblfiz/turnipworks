#!/usr/bin/env python3
"""A PAWN DRAGGED OUT OF THE PAWNS MENU INTO THE AREA IN VIEW, FROM ANOTHER AREA (Harry 2026-11-25: "If you're in a
different area and you use the pawn menu to drag a character out, you should still be able to drag that character out and
drop it, and it should take it across to the other area ... That should pretty much always work and trump any kind of
border or boundary, including between areas"). docs/PAWNS.md "Dragged across areas". The relay side:
engine/test/travel_drop.test.mjs.

  python3 engine/test/browser_pawnacross.py --local [--shots DIR] [--only across,upper,hidden,player]
  ... --page http://127.0.0.1:8180/                         the same against the dev server (a throwaway campaign)
  ... --local --harry /var/lib/tw-relay-dev/data/cmp_q2bjx70ajq   on a COPY of that campaign, loaded by a local relay
                                                            (its folder is copied into a temp dir; the original is only read)
  TW_PORTS=a,b   free ports when another run holds the defaults

  ACROSS  the GM looks at New Jack City; Foggybottom (a player's pawn) stands in the Dragon Temple. His party portrait
          drags his figure into the hand (the ghost, "from Dragon Temple"); let go on the street and he IS there: the
          same pawn (id, owner, sheet, damage, conditions), gone from the temple, one travel, selected; the second
          player watching the city sees him arrive, his owner in the temple sees him leave (with the Follow offer);
          Ctrl+Z in the city sends him back to where he stood; Esc while he is in the hand: nothing
  UPPER   the GM on the city's upper floor (lv 1) drops him onto it: he stands at 10 ft
  HIDDEN  a pawn the GM hid, in the temple, dragged into the city: it arrives hidden; no player is sent it
  PLAYER  Foggy's player, looking at the city, drags her own Foggybottom across from the temple (Mine): he comes;
          Tobias's pawn in the temple is not hers to drag (no grab, nothing moves); with travel locked: nothing moves
  HARRY   (--harry) the GM of the copy looks at New Jack City and drags Foggybottom from wherever he is onto a street,
          then onto an upper level; a second (player) tab sees it; undo
"""
import argparse, asyncio, json, os, shutil, subprocess, sys, tempfile, time, urllib.parse, urllib.request
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); ENGINE = os.path.dirname(HERE); REPO = os.path.dirname(ENGINE)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'tests')); import tw_sandbox  # noqa: E402,F401  test writes go to the server's sandbox
tw_sandbox.pawn_snap('always')  # pawns snap to the squares in this suite (said here, not left to the default)
tw_sandbox.remove_campaigns()   # the campaigns this suite makes are throwaways: deleted from the relay when it exits
GL = ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] if os.environ.get('TW_GPU', '1') != '0' else ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
ap = argparse.ArgumentParser(); ap.add_argument('--local', action='store_true'); ap.add_argument('--page', default='http://127.0.0.1:8180/'); ap.add_argument('--shots'); ap.add_argument('--headed', action='store_true'); ap.add_argument('--only', default='across,upper,hidden,player'); ap.add_argument('--harry')
A = ap.parse_args(); ONLY = set(A.only.split(','))
results = []; procs = []; DATA = None
def check(ok, name, detail=''):
    results.append((bool(ok), name, detail)); print(f"  {'ok  ' if ok else 'FAIL'} {name}{' — ' + str(detail)[:400] if detail else ''}", flush=True)

RP, SP = (int(v) for v in os.environ.get('TW_PORTS', '18483,18983').split(','))
def start_local():
    global DATA
    for port in (RP, SP):
        try: urllib.request.urlopen(f'http://127.0.0.1:{port}/', timeout=0.5); sys.exit(f'port {port} is busy (a stale test server?)')
        except urllib.error.HTTPError: sys.exit(f'port {port} is busy (a stale test server?)')
        except Exception: pass
    DATA = tempfile.mkdtemp(prefix='tw-pawnacross-'); site = tempfile.mkdtemp(prefix='tw-site-')
    if A.harry:  # a COPY of a saved campaign (never the original: it is only read)
        src = A.harry.rstrip('/'); shutil.copytree(src, os.path.join(DATA, os.path.basename(src)), ignore=shutil.ignore_patterns('*.pre-areas'))
    os.symlink(ENGINE, os.path.join(site, 'engine')); os.symlink(os.path.join(REPO, 'tools', 'spawn-tuner'), os.path.join(site, 'tuner'))
    log = open(os.path.join(DATA, 'relay.log'), 'a')
    procs.append(subprocess.Popen(['node', os.path.join(ENGINE, 'relay/server.js')], env={**os.environ, 'PORT': str(RP), 'DATA_DIR': DATA, 'ORIENT_API': ''}, stdout=log, stderr=subprocess.STDOUT))
    procs.append(subprocess.Popen([sys.executable, '-m', 'http.server', str(SP), '--bind', '127.0.0.1'], cwd=site, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
    for _ in range(300):
        time.sleep(0.1)
        try: urllib.request.urlopen(f'http://127.0.0.1:{RP}/health', timeout=1); urllib.request.urlopen(f'http://127.0.0.1:{SP}/engine/client/index.html', timeout=1); break
        except Exception: pass
    import served; served.check(SP, ENGINE)  # (the page is this checkout's, not a stale server's: test/served.py)
    return f'http://127.0.0.1:{SP}/engine/client/index.html?relay=' + urllib.parse.quote(f'http://127.0.0.1:{RP}') + '&api=&nointro&faces=1500'
def mint(cid, seat_id):  # a seat link for the copied campaign, signed with the LOCAL relay's key
    js = ("import fs from 'node:fs'; import { makeTokens } from %s; const d = %s, id = %s, sid = %s;"
          "const s = JSON.parse(fs.readFileSync(d + '/' + id + '/snapshot.json', 'utf8')).state.seats[sid];"
          "process.stdout.write(makeTokens(fs.readFileSync(d + '/secret', 'utf8').trim()).mint(id, s));") % (json.dumps(os.path.join(ENGINE, 'relay/tokens.js')), json.dumps(DATA), json.dumps(cid), json.dumps(seat_id))
    return subprocess.run(['node', '--input-type=module', '-e', js], capture_output=True, text=True, check=True).stdout.strip()

async def wait(pg, js, timeout=12000, what=''):
    try: await pg.wait_for_function(js, timeout=timeout); return True
    except Exception: print(f'    (timed out: {what or js[:80]})'); return False
async def view(pg, x, z, dist=90, pitch=60, yaw=0, y=0):
    await pg.evaluate(f"(() => {{ const g = tw.main.grab; g.focus.set({x}, {y}, {z}); g.pitch = {pitch}; g.yaw = {yaw}; g.dist = {dist}; g.update(); tw.main.rule = 'free'; }})()")
    await pg.wait_for_timeout(300)
async def settle(pg, ms=90000):
    await wait(pg, "tw.spawningNow().anims === 0 && !tw.spawningNow().last?.loading && tw.sync.pendingCount() === 0", ms, 'spawn animations over')
    await pg.wait_for_timeout(300)
async def scr(pg, x, z, y=0): return await pg.evaluate(f"tw.screenOf({x}, {z}, tw.main, {y})")
async def at(pg, css):
    await pg.locator(css).first.scroll_into_view_if_needed(); await pg.wait_for_timeout(60)
    return await pg.evaluate(f"(() => {{ const r = document.querySelector({json.dumps(css)}).getBoundingClientRect(); return {{ x: r.left + r.width / 2, y: r.top + r.height / 2 }}; }})()")
async def shot(pg, name):
    if not A.shots: return
    os.makedirs(A.shots, exist_ok=True); await pg.screenshot(path=os.path.join(A.shots, f'pawnacross-{name}.png'))
async def open_p(pg):
    if not await pg.evaluate('tw.pawns.isOpen'): await pg.evaluate('tw.pawns.open()')
    await wait(pg, "!!document.querySelector('#pawnsTray .psec')", 5000, 'pawns menu open'); await pg.wait_for_timeout(250)
async def close_p(pg):
    if await pg.evaluate('tw.pawns.isOpen'): await pg.evaluate('tw.pawns.close()')
    await pg.wait_for_timeout(150)
async def go_area(pg, area):
    await pg.evaluate(f"tw.setMain('{area}')"); await wait(pg, f"tw.area() === '{area}' && !!tw.sync.view('{area}')", 20000, f'in {area}'); await pg.wait_for_timeout(400)
# press on a portrait, move in steps to a screen point, let go there; `mid(pg)` is asked while held; `esc` presses Esc first
async def portrait_drag(pg, css, dst, mid=None, steps=16, esc=False):
    src = await at(pg, css)
    await pg.mouse.move(src['x'], src['y']); await pg.mouse.down()
    for i in range(1, steps + 1): await pg.mouse.move(src['x'] + (dst['x'] - src['x']) * i / steps, src['y'] + (dst['y'] - src['y']) * i / steps); await pg.wait_for_timeout(25)
    await pg.wait_for_timeout(250)
    held = await mid(pg) if mid else None
    if esc: await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150)
    await pg.mouse.up(); await pg.wait_for_timeout(700)
    return held
TOK = "((id) => { const e = tw.entities()[id]; return e ? { x: e.x, y: e.y || 0, z: e.z, area: tw.area() } : null; })"
PAREA = "((id) => (tw.sync.campaign.party?.pawns || []).find(p => p.id === id)?.area || null)"  # where a party pawn stands, as the campaign view says
HELD = "(() => ({ ghost: tw.pawnTool.ghostInfo(), label: document.getElementById('modeLabel')?.hidden ? '' : document.getElementById('modeLabel')?.textContent || '', mode: tw.mode?.pawn?.travel?.id || null, out: document.getElementById('pawnsTray').classList.contains('out') }))"
FIELDS = ['id', 'name', 'owner', 'fig', 'sheet', 'notes', 'conditions', 'damage', 'def']

async def main():
    page = start_local() if A.local else A.page + ('&' if '?' in A.page else '?') + 'nointro'
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=not A.headed, args=['--no-sandbox', *GL, '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'])
        errors = []
        async def tab(url, w=1400, h=900):
            ctx = await browser.new_context(viewport={'width': w, 'height': h})
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
            await pg.add_init_script("window.__rx = []; (() => { const WS = window.WebSocket; window.WebSocket = function (u, p) { const s = p ? new WS(u, p) : new WS(u); s.addEventListener('message', (m) => { try { window.__rx.push(String(m.data)); } catch {} }); return s; }; window.WebSocket.prototype = WS.prototype; Object.assign(window.WebSocket, WS); })();")
            await pg.goto(url, timeout=180000, wait_until='domcontentloaded'); return pg
        if A.harry: await harry(tab, page, errors); await browser.close(); return
        gm = await tab(page)
        await gm.fill('#newCampaign input[name=gm]', 'Harry')
        nm = await gm.query_selector('#newCampaign input[name=name]')
        if nm: await nm.fill(f"TEST pawn across {time.strftime('%m-%d %H:%M:%S')} (throwaway)")
        await gm.click('#newCampaign button')
        check(await wait(gm, 'window.tw && tw.ready && tw.ready()', 45000), 'GM tab live')
        async def idle(pg=None): await wait(pg or gm, "tw.sync.pendingCount() === 0", 30000, 'commands settled'); await (pg or gm).wait_for_timeout(400)
        players = {}
        for name in ('Foggy', 'Tobias'):
            await gm.keyboard.press('/'); await gm.keyboard.type(f'invite {name}', delay=8); await gm.wait_for_timeout(300); await gm.keyboard.press('Enter')
            await wait(gm, "!document.querySelector('#output').hidden", 10000, 'invite link')
            invite = await gm.evaluate("document.querySelector('#output textarea').value"); await gm.keyboard.press('Escape'); await gm.wait_for_timeout(200)
            players[name] = await tab(invite + '&nofx')
            check(await wait(players[name], 'window.tw && tw.ready && tw.ready()', 45000), f'{name} joined')
        fo, to = players['Foggy'], players['Tobias']
        S = {n: await pg.evaluate('tw.me()') for n, pg in players.items()}
        TEMPLE = await gm.evaluate('tw.area()'); CITY = 'area_njcity001'
        await gm.evaluate(f"tw.sync.submit('area.create', {{ id: '{CITY}', name: 'New Jack City' }})"); await idle()
        await gm.evaluate(f"tw.sync.submit('area.visibility', {{ area: '{CITY}', visibility: 'open' }})"); await idle()
        # the temple: a room, Foggybottom (Foggy's, hurt, poisoned, with a sheet), Elowen (Tobias's), a pawn the GM hid
        await gm.evaluate("tw.spawnRoom('common', 0, 0, 6, 6, 5)"); await idle()
        FB, EL, HID = 'tok_pafoggy01', 'tok_paelow001', 'tok_pahide001'
        await gm.evaluate(f"tw.dispatch('token.create', {{ id: '{FB}', name: 'Foggybottom', x: 12.5, z: 12.5, owner: '{S['Foggy']}', fig: 'hero-wizard-tiefling-m', main: true, sheet: 'https://example.com/foggy', notes: 'tiefling wizard', conditions: ['poisoned'], damage: 7 }})")
        await gm.evaluate(f"tw.dispatch('token.create', {{ id: '{EL}', name: 'Elowen', x: 17.5, z: 12.5, owner: '{S['Tobias']}', fig: 'hero-wizard-elf-f', main: true }})")
        await gm.evaluate(f"tw.dispatch('token.create', {{ id: '{HID}', name: 'Secret twin', x: 22.5, z: 12.5, owner: '{S['Tobias']}', fig: 'hero-wizard-elf-f', hidden: true }})")
        await idle()
        was = await gm.evaluate(f"(() => {{ const e = tw.entities()['{FB}']; return Object.fromEntries({json.dumps(FIELDS)}.map(k => [k, e[k] ?? null])); }})()")
        pos0 = await gm.evaluate(TOK + f"('{FB}')")
        # the city: a street building (ground room) with an upper floor at 10 ft over its west half; furniture out
        await go_area(gm, CITY)
        r1 = await gm.evaluate("tw.spawnRoom('common', 0, 0, 8, 4, 11)"); await idle()
        r2 = await gm.evaluate("tw.spawnRoom('common', 0, 0, 4, 4, 12, undefined, 10)"); await idle()
        for rid in (r1, r2): await gm.evaluate(f"Object.values(tw.entities()).filter(o => o.room === '{rid}').forEach(o => tw.dispatch('object.delete', {{ id: o.id }}))")
        await idle(); await gm.evaluate("tw.condButtons?.hide('stair-offer')")
        await go_area(to, CITY)   # Tobias watches the city; Foggy stays in the temple
        await go_area(fo, TEMPLE)
        await view(gm, 30, 30, 80, 58); await settle(gm)

        if 'across' in ONLY:
            print('ACROSS: the GM in New Jack City drags Foggybottom out of the Pawns menu, from the Dragon Temple')
            await open_p(gm)
            row = f'#pawnsTray .prow[data-seat="{S["Foggy"]}"] .pface'
            cls = await gm.evaluate(f"(() => {{ const el = document.querySelector('{row}'); return el ? [...el.classList] : null; }})()")
            check(cls and 'across' in cls and 'seize' in cls, "his portrait (he is in the other area) can be grabbed: the grab cursor, a finger drags it", cls)
            await shot(gm, '1-menu-in-city')
            n0 = await gm.evaluate("Object.values(tw.entities()).filter(e => e.kind === 'token').length")
            dst = await scr(gm, 37.5, 32.5, 0)
            async def mid(pg):
                await shot(pg, '2-in-hand'); return await pg.evaluate(HELD)
            held = await portrait_drag(gm, row, dst, mid); await idle()
            check(held and held['mode'] == FB and held['ghost'] and held['ghost']['visible'] and abs(held['ghost']['x'] - 37.5) < 1.5 and abs(held['ghost']['z'] - 32.5) < 1.5, 'while held his figure is in the hand, under the pointer on the street', held)
            check(held and 'Foggybottom from' in held['label'] and held['out'], '...the label names him and where he comes from, and the menu stepped aside', held and held['label'])
            t = await gm.evaluate(TOK + f"('{FB}')")
            check(t and abs(t['x'] - 37.5) < 0.6 and abs(t['z'] - 32.5) < 0.6 and t['y'] == 0, 'let go: he stands in New Jack City where he was let go', t)
            now = await gm.evaluate(f"(() => {{ const e = tw.entities()['{FB}']; return e && Object.fromEntries({json.dumps(FIELDS)}.map(k => [k, e[k] ?? null])); }})()")
            check(now == was, 'the same pawn: id, name, owner, figure, sheet, notes, conditions, damage', [now, was])
            n1 = await gm.evaluate("Object.values(tw.entities()).filter(e => e.kind === 'token').length")
            gone = await wait(gm, PAREA + f"('{FB}') === '{CITY}'", 5000, 'party view')
            check(n1 == n0 + 1 and gone, 'moved, not copied: one more pawn here, none left in the temple', [n0, n1, gone])
            check(await gm.evaluate(f"[...tw.sel].includes('{FB}')"), 'he arrives selected')
            check(await wait(to, f"!!tw.entities()['{FB}']", 8000, 'Tobias sees him arrive'), 'Tobias, watching the city, sees him arrive')
            check(await wait(fo, f"!tw.entities()['{FB}']", 8000, 'Foggy sees him leave'), 'Foggy, in the temple, sees him leave')
            check(await wait(fo, "document.body.innerText.includes('Follow Foggybottom')", 6000, 'follow offer'), 'and is offered "Follow Foggybottom to New Jack City" (her view never moves by itself)')
            await close_p(gm); await shot(gm, '3-arrived-selected'); await shot(to, '3b-tobias-sees-him')
            await gm.keyboard.press('Escape'); await gm.mouse.click(700, 120); await gm.wait_for_timeout(200)
            await gm.keyboard.press('Control+z'); await idle()
            await wait(fo, f"!!tw.entities()['{FB}']", 8000, 'Foggy sees him come back')
            back = await fo.evaluate(TOK + f"('{FB}')")
            check(back and back['x'] == pos0['x'] and back['z'] == pos0['z'] and not await gm.evaluate(f"!!tw.entities()['{FB}']"), 'Ctrl+Z in the city sends him back to where he stood in the temple (Foggy, there, sees him come back)', back)
            # Esc while he is in the hand: nothing
            await open_p(gm)
            await portrait_drag(gm, row, dst, esc=True); await idle()
            check(not await gm.evaluate(f"!!tw.entities()['{FB}']") and await gm.evaluate(PAREA + f"('{FB}')") == TEMPLE and await gm.evaluate("tw.lastDragOut?.done") is False, 'Esc while he is in the hand: he stays in the temple, nothing sent')
            await close_p(gm)

        if 'upper' in ONLY:
            print('UPPER: onto the upper floor of the city building')
            await gm.evaluate("tw.goLevel(10, 'test')"); await view(gm, 12, 10, 70, 62, 0, 10); await gm.wait_for_timeout(2500)  # (a level change opens the level meter wide for a moment, over the menu's left edge)
            await open_p(gm)
            async def umid(pg): await shot(pg, '4a-upper-in-hand'); return await pg.evaluate(HELD)
            uh = await portrait_drag(gm, f'#pawnsTray .prow[data-seat="{S["Foggy"]}"] .pface', await scr(gm, 12.5, 7.5, 10), umid); await idle()
            t = await gm.evaluate(TOK + f"('{FB}')") or [uh, await gm.evaluate("({ across: tw.lastAcross || null, drag: tw.lastDragOut || null, refusal: tw.lastRefusal || null })")]
            check(isinstance(t, dict) and t['y'] == 10 and abs(t['x'] - 12.5) < 0.6 and abs(t['z'] - 7.5) < 0.6, 'he stands on the upper floor, at 10 ft (the floor that shows under the pointer)', t)
            await close_p(gm); await shot(gm, '4-upper-floor')
            await wait(to, f"(tw.entities()['{FB}']?.y || 0) === 10", 8000, 'Tobias sees him upstairs')
            check(await to.evaluate(f"(tw.entities()['{FB}']?.y || 0) === 10"), 'Tobias sees him up there')
            await gm.keyboard.press('Escape'); await gm.keyboard.press('Control+z'); await idle()
            check(await wait(gm, PAREA + f"('{FB}') === '{TEMPLE}'", 6000, 'back'), 'undo: back in the temple')
            await gm.evaluate("tw.setCut(null, { by: 'test' })"); await view(gm, 30, 30, 80, 58)

        if 'hidden' in ONLY:
            print('HIDDEN: a pawn the GM hid, dragged across, stays hidden')
            await open_p(gm)
            pet = f'#pawnsTray .prow[data-seat="{S["Tobias"]}"] .ppet[data-go="{HID}"]'
            have = await gm.evaluate(f"(() => {{ const el = document.querySelector('{pet}'); return el ? el.classList.contains('across') : null; }})()")
            check(have, "the hidden pawn's small portrait (in Tobias's row, for the GM) can be grabbed too", have)
            await portrait_drag(gm, pet, await scr(gm, 42.5, 27.5, 0)); await idle()
            h = await gm.evaluate(f"(() => {{ const e = tw.entities()['{HID}']; return e ? {{ x: e.x, z: e.z, hidden: !!e.hidden }} : null; }})()")
            check(h and h['hidden'] and abs(h['x'] - 42.5) < 0.6, 'it is in the city where it was let go, still hidden', h)
            await to.wait_for_timeout(800)
            leak = {n: await pg.evaluate(f"window.__rx.some(t => t.includes('{HID}') || t.includes('Secret twin'))") for n, pg in players.items()}
            ents = {n: await pg.evaluate(f"!!tw.entities()['{HID}']") for n, pg in players.items()}
            check(not any(leak.values()) and not any(ents.values()), 'no player was sent it (traffic and state, its owner included)', [leak, ents])
            await close_p(gm); await shot(gm, '5-hidden-arrived')

        if 'player' in ONLY:
            print("PLAYER: Foggy, looking at the city, drags her own Foggybottom across")
            await go_area(fo, CITY); await view(fo, 30, 30, 80, 58); await settle(fo)
            await open_p(fo)
            mine = await fo.evaluate(f"(() => {{ const el = [...document.querySelectorAll('#pawnsTray [data-mine]')].find(x => x.classList.contains('across')); return el ? el.dataset.mine : null; }})()")
            check(mine is not None, 'her Mine tile of him (he is in the temple) can be dragged', mine)
            other = await fo.evaluate(f"(() => {{ const el = document.querySelector('#pawnsTray .prow[data-seat=\"{S['Tobias']}\"] .pface'); return el ? el.classList.contains('across') || el.classList.contains('seize') : null; }})()")
            check(other is False, "Tobias's portrait is not hers to grab", other)
            await portrait_drag(fo, f'#pawnsTray .prow[data-seat="{S["Tobias"]}"] .pface', await scr(fo, 32.5, 32.5, 0)); await idle(fo)
            check(await gm.evaluate(PAREA + f"('{EL}')") == TEMPLE, "dragging Tobias's portrait moved nothing: Elowen stays in the temple")
            if mine is not None:
                await portrait_drag(fo, f'#pawnsTray [data-mine="{mine}"]', await scr(fo, 27.5, 32.5, 0)); await idle(fo)
            t = await fo.evaluate(TOK + f"('{FB}')")
            check(t and abs(t['x'] - 27.5) < 0.6 and abs(t['z'] - 32.5) < 0.6, 'she let go on the street: he is there', t)
            check(await wait(gm, f"!!tw.entities()['{FB}']", 8000, 'GM sees'), 'the GM (in the city) sees him arrive')
            await close_p(fo); await shot(fo, '6-player-own-pawn')
            await fo.keyboard.press('Escape'); await fo.keyboard.press('Control+z'); await idle(fo)
            check(await wait(gm, PAREA + f"('{FB}') === '{TEMPLE}'", 6000, 'back'), 'her own undo takes him back to the temple')
            # travel locked: her drag moves nothing
            await gm.evaluate("tw.sync.submit('campaign.set', { defaults: { travelLocked: true } })"); await idle()
            await wait(fo, "tw.sync.campaign.defaults?.travelLocked === true", 6000, 'lock reaches her')
            await open_p(fo)
            n = await fo.evaluate("[...document.querySelectorAll('#pawnsTray [data-mine].across, #pawnsTray .pface.across')].length")
            check(n == 0, 'with travel locked by the GM, nothing of hers in another area can be grabbed', n)
            await close_p(fo)
            await gm.evaluate("tw.sync.submit('campaign.set', { defaults: { travelLocked: false } })"); await idle()

        check(not errors, 'no page errors', '; '.join(errors[:3]))
        await browser.close()

async def harry(tab, page, errors):
    cid = os.path.basename(A.harry.rstrip('/'))
    snap = json.load(open(os.path.join(DATA, cid, 'snapshot.json')))['state']
    seats = snap['seats']; GMS = next(s for s in seats.values() if s.get('kind') == 'human' and s.get('role') == 'gm' and s.get('name') == 'Harry' and not s.get('revoked'))
    PL = next((s for s in seats.values() if s.get('kind') == 'human' and s.get('role') == 'player' and s.get('name') == 'Foggy' and not s.get('revoked')), None)
    gm = await tab(page + f"#s={mint(cid, GMS['id'])}")
    check(await wait(gm, 'window.tw && tw.ready && tw.ready()', 90000), f'the copy of "{snap["name"]}" opens for its GM, {GMS["name"]}')
    async def idle(pg=None): await wait(pg or gm, "tw.sync.pendingCount() === 0", 30000, 'commands settled'); await (pg or gm).wait_for_timeout(500)
    areas = {a['id']: a['name'] for a in await gm.evaluate("tw.sync.campaign.areas.map(a => ({ id: a.id, name: a.name }))")}
    NJC = next(i for i, n in areas.items() if n == 'New Jack City'); DT = next(i for i, n in areas.items() if n == 'Dragon Temple')
    fb = await gm.evaluate("(tw.sync.campaign.party?.pawns || []).find(p => p.name === 'Foggybottom') || null")
    check(fb and fb['area'] != NJC, f"Foggybottom is in {areas.get(fb and fb['area'])}, not New Jack City", fb)
    if fb and fb['area'] == NJC: return
    FB, FROM = fb['id'], fb['area']
    other = await tab(page + f"#s={mint(cid, PL['id'])}") if PL else None
    if other:
        await wait(other, 'window.tw && tw.ready && tw.ready()', 90000)
        await go_area(other, NJC)
    await go_area(gm, NJC); await gm.evaluate("tw.setCut(null, { by: 'test' })"); await gm.wait_for_timeout(500)
    # a street: open ground at level 0 with no room on it, near the middle of what is built
    spot = await gm.evaluate("""(() => { const E = Object.values(tw.entities()), R = E.filter(e => e.kind === 'room' && !(e.recipe.y > 0)), cx = R.reduce((a, r) => a + (r.recipe.x + r.recipe.w / 2) * 5, 0) / R.length, cz = R.reduce((a, r) => a + (r.recipe.z + r.recipe.d / 2) * 5, 0) / R.length;
      const inRoom = (x, z) => E.some(e => e.kind === 'room' && x > e.recipe.x * 5 - 2.5 && x < (e.recipe.x + e.recipe.w) * 5 + 2.5 && z > e.recipe.z * 5 - 2.5 && z < (e.recipe.z + e.recipe.d) * 5 + 2.5);
      const busy = (x, z) => E.some(e => (e.kind === 'token' || e.kind === 'object') && Math.hypot(e.x - x, e.z - z) < 4);
      for (let r = 0; r < 40; r++) for (let k = 0; k < 8 * (r + 1); k++) { const a = k / (8 * (r + 1)) * 2 * Math.PI, x = Math.floor((cx + Math.cos(a) * r * 5) / 5) * 5 + 2.5, z = Math.floor((cz + Math.sin(a) * r * 5) / 5) * 5 + 2.5; if (!inRoom(x, z) && !busy(x, z)) return { x, z, cx, cz }; } return null; })()""")
    check(spot, 'a street spot in New Jack City (open ground, no room, nothing standing there)', spot)
    await view(gm, spot['x'], spot['z'], 70, 60); await settle(gm); await gm.wait_for_timeout(800)
    await open_p(gm)
    row = f'#pawnsTray .across[data-go="{FB}"]'
    check(await gm.evaluate(f"!!document.querySelector('{row}')"), "the GM's Pawns menu offers Foggybottom's portrait to grab, from New Jack City")
    await shot(gm, 'harry-1-menu')
    dst = await scr(gm, spot['x'], spot['z'], 0)
    async def mid(pg): await shot(pg, 'harry-2-in-hand'); return await pg.evaluate(HELD)
    held = await portrait_drag(gm, row, dst, mid); await idle()
    check(held and held['mode'] == FB and held['ghost'] and held['ghost']['visible'], f"Foggybottom in the hand over New Jack City: {held and held['label']}", held)
    t = await gm.evaluate(TOK + f"('{FB}')")
    check(t and abs(t['x'] - spot['x']) < 0.6 and abs(t['z'] - spot['z']) < 0.6, 'let go on the street: he stands there, in New Jack City', t)
    check(await wait(gm, PAREA + f"('{FB}') === '{NJC}' && [...tw.sel].includes('{FB}')", 5000, 'moved'), f'gone from {areas[FROM]} (the campaign view has him in New Jack City), and selected')
    if other: check(await wait(other, f"!!tw.entities()['{FB}']", 8000, 'the player tab sees him'), f"a second tab ({PL['name']}'s, watching the city) sees him arrive")
    await close_p(gm); await shot(gm, 'harry-3-on-street')
    if other: await shot(other, 'harry-3b-second-tab')
    # onto an upper level: a room of New Jack City above the ground
    up = await gm.evaluate("(() => { const R = Object.values(tw.entities()).filter(e => e.kind === 'room' && e.recipe.y >= 10 && e.recipe.w >= 2 && e.recipe.d >= 2).sort((a, b) => a.recipe.y - b.recipe.y); const r = R[0]; return r ? { id: r.id, y: r.recipe.y, x: (r.recipe.x + Math.floor(r.recipe.w / 2)) * 5 + 2.5, z: (r.recipe.z + Math.floor(r.recipe.d / 2)) * 5 + 2.5, name: r.label || r.recipe.type } : null; })()")
    check(up, 'New Jack City has an upper floor to drop onto', up)
    await gm.keyboard.press('Escape'); await gm.keyboard.press('Control+z'); await idle()
    check(await wait(gm, PAREA + f"('{FB}') === '{FROM}'", 6000, 'back'), f'Ctrl+Z: he is back in {areas[FROM]}')
    if up:
        await gm.evaluate(f"tw.goLevel({up['y']}, 'test')"); await view(gm, up['x'], up['z'], 60, 62, 0, up['y']); await settle(gm); await gm.wait_for_timeout(2500)
        await open_p(gm)
        await portrait_drag(gm, row, await scr(gm, up['x'], up['z'], up['y'])); await idle()
        t = await gm.evaluate(TOK + f"('{FB}')")
        check(t and t['y'] >= up['y'] - 0.1 and abs(t['x'] - up['x']) < 3 and abs(t['z'] - up['z']) < 3, f"onto the upper level ({up['name']}, {up['y']} ft): he stands on it", [t, up])
        await close_p(gm); await shot(gm, 'harry-4-upper')
        await gm.keyboard.press('Escape'); await gm.keyboard.press('Control+z'); await idle()
        check(await gm.evaluate(f"!tw.entities()['{FB}']"), 'undo: he left New Jack City again')
    check(not errors, 'no page errors', '; '.join(errors[:3]))

try:
    asyncio.run(main())
finally:
    for pr in procs: pr.terminate()
    if DATA and A.harry: shutil.rmtree(DATA, ignore_errors=True)
bad = [r for r in results if not r[0]]
print(f"pawnacross: {len(results) - len(bad)}/{len(results)} passed")
sys.exit(1 if bad else 0)
