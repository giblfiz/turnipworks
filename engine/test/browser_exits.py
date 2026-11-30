#!/usr/bin/env python3
"""AREA EXITS IN REAL BROWSERS (2026-11-27; core/exits.js, client/exitfx.js, client/surfaces/exits.js; docs/UI.md "Area
exits"). Harry: "an arrow that goes on the floor, a big translucent arrow that says 'to wherever' ... if you drop your
pawn onto it, it goes to a different area". The relay side: engine/test/exits.test.mjs.

  python3 engine/test/browser_exits.py --local [--shots DIR] [--only make,drop,...]
  ... --page http://127.0.0.1:8180/          the same against the dev server (a throwaway campaign)
  TW_PORTS=a,b   free ports when another run holds the defaults

  MAKE    the GM: Build ▸ "Exit to an area" ▸ New Jack City (the list under the bar) ▸ a click by the inn (the arrow on the
          pointer points out of the map) ▸ taken to the city ▸ a click there: a PAIR, "To New Jack City" / "To The Inn"
          chips; the bar's "exit to Zxqcrypt" (a hidden area) ▸ a click ▸ "Skip: one-way"
  DROP    a player drags her pawn onto the exit (desktop mouse): she is in the city, beside the way back, her view went
          with her; a second player in the city sees her arrive; back by the way back; Ctrl+Z undoes it
  ASK     the GM sets the exit to "Ask first": a drop is offered "Go to New Jack City" beside the pawn; the button takes it
  PERMS   locked and GM-only refuse the player's drop (a toast; the pawn stays); a hidden exit: no arrow, no chip, a drop
          there does nothing for her; the GM sees it violet and dashed. An exit into a hidden area: no chip for players
          and a drop does nothing
  LEVELS  a pair from the city's upper floor (10 ft) to a cave under the inn (-10 ft), made with the same clicks at those
          levels; the GM drags a pawn onto it upstairs and it arrives in the cave
  SAME    an exit to elsewhere in the same area (the list's "(elsewhere here)"): one move, one undo
  FLOORS  leaving from one level and arriving on another (2026-11-29, Harry: "if you exit from a different level than
          you should arrive on we get some issues"), the GM and a player, there and back: from lv 2 of a tower to the
          inn's ground (the inn last seen on lv 2), from the ground up onto a roof, from a terrace down to the ground of
          the same area, down into a cave, onto the ground over a cave. Each time: the pawn's stored height, the level
          you are on (where paste and placing go) and the cut are the pawn's, it is shown, selected and centred; the
          GM's "go to the far end" and "Show the area entrance" go to the ground's level too
  PHONE   a player on a phone (390 x 844, touch): the chip reads; her finger drags her pawn onto the exit and she goes;
          a tap on an "ask" exit her pawn stands on offers the way; a tap on the offer takes it
"""
import argparse, asyncio, json, os, subprocess, sys, tempfile, time, urllib.parse, urllib.request
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); ENGINE = os.path.dirname(HERE); REPO = os.path.dirname(ENGINE)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'tests')); import tw_sandbox  # noqa: E402,F401  test writes go to the server's sandbox
tw_sandbox.pawn_snap('always')
tw_sandbox.remove_campaigns()
GL = ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] if os.environ.get('TW_GPU', '1') != '0' else ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
ap = argparse.ArgumentParser(); ap.add_argument('--local', action='store_true'); ap.add_argument('--page', default='http://127.0.0.1:8180/'); ap.add_argument('--shots'); ap.add_argument('--headed', action='store_true'); ap.add_argument('--only', default='make,drop,ask,perms,levels,lift,same,floors,phone')
A = ap.parse_args(); ONLY = set(A.only.split(','))
results = []; procs = []
def check(ok, name, detail=''):
    results.append((bool(ok), name, detail)); print(f"  {'ok  ' if ok else 'FAIL'} {name}{' — ' + str(detail)[:400] if detail else ''}", flush=True)

RP, SP = (int(v) for v in os.environ.get('TW_PORTS', '18493,18994').split(','))
def start_local():
    for port in (RP, SP):
        try: urllib.request.urlopen(f'http://127.0.0.1:{port}/', timeout=0.5); sys.exit(f'port {port} is busy (a stale test server?)')
        except urllib.error.HTTPError: sys.exit(f'port {port} is busy (a stale test server?)')
        except Exception: pass
    data = tempfile.mkdtemp(prefix='tw-exits-'); site = tempfile.mkdtemp(prefix='tw-site-')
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
    os.makedirs(A.shots, exist_ok=True); await pg.screenshot(path=os.path.join(A.shots, f'exits-{name}.png'))
async def go_area(pg, area):
    await pg.evaluate(f"tw.setMain('{area}')"); await wait(pg, f"tw.area() === '{area}' && !!tw.sync.view('{area}')", 20000, f'in {area}'); await pg.wait_for_timeout(500)
async def drag(pg, a, b, steps=14):
    await pg.mouse.move(a['x'], a['y']); await pg.mouse.down()
    for i in range(1, steps + 1): await pg.mouse.move(a['x'] + (b['x'] - a['x']) * i / steps, a['y'] + (b['y'] - a['y']) * i / steps); await pg.wait_for_timeout(30)
    await pg.wait_for_timeout(120); await pg.mouse.up(); await pg.wait_for_timeout(500)
async def click_at(pg, x, z, y=0):
    s = await scr(pg, x, z, y); await pg.mouse.move(s['x'] - 15, s['y']); await pg.mouse.move(s['x'], s['y']); await pg.wait_for_timeout(200); await pg.mouse.click(s['x'], s['y']); await pg.wait_for_timeout(400)
EXITS = "Object.values(tw.entities()).filter(e => e.exit).map(e => ({ id: e.id, x: e.x, z: e.z, y: e.y || 0, rot: e.rot, hidden: !!e.hidden, exit: e.exit }))"
TOK = "((id) => { const e = tw.entities()[id]; return e ? { x: e.x, y: e.y || 0, z: e.z, area: tw.area() } : null; })"
BEHIND = "((x, p) => { if (!x || !p) return false; const fx = Math.sin(x.rot || 0), fz = Math.cos(x.rot || 0); return ((p.x - x.x) * fx + (p.z - x.z) * fz) < 0 && Math.hypot(p.x - (x.x - fx * 7.5), p.z - (x.z - fz * 7.5)) <= 7.6 && Math.abs((p.y || 0) - (x.y || 0)) < 0.01; })"

async def main():
    page = start_local() if A.local else A.page + ('&' if '?' in A.page else '?') + 'nointro'
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=not A.headed, args=['--no-sandbox', *GL, '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'])
        errors = []
        async def tab(url, w=1400, h=900, phone=False):
            ctx = await browser.new_context(viewport={'width': w, 'height': h}, **({'is_mobile': True, 'has_touch': True, 'device_scale_factor': 2} if phone else {}))
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
            await pg.goto(url, timeout=180000, wait_until='domcontentloaded'); pg.ctx = ctx; return pg
        gm = await tab(page)
        await gm.fill('#newCampaign input[name=gm]', 'GM')
        nm = await gm.query_selector('#newCampaign input[name=name]')
        if nm: await nm.fill(f"TEST area exits {time.strftime('%m-%d %H:%M:%S')} (throwaway)")
        await gm.click('#newCampaign button')
        check(await wait(gm, 'window.tw && tw.ready && tw.ready()', 45000), 'GM tab live')
        INN = await gm.evaluate('tw.area()'); CITY, CRYPT = 'area_njcity001', 'area_qcrypt001'
        await gm.evaluate(f"tw.sync.submit('area.set', {{ area: '{INN}', name: 'The Inn' }})"); await idle(gm)
        await gm.evaluate(f"tw.sync.submit('area.create', {{ id: '{CITY}', name: 'New Jack City' }})"); await idle(gm)
        await gm.evaluate(f"tw.sync.submit('area.visibility', {{ area: '{CITY}', visibility: 'open' }})"); await idle(gm)
        await gm.evaluate(f"tw.sync.submit('area.create', {{ id: '{CRYPT}', name: 'Zxqcrypt' }})"); await idle(gm)  # stays hidden
        invites = {}
        for name in ('Foggy', 'Tobias'):
            await gm.keyboard.press('/'); await gm.keyboard.type(f'invite {name}', delay=8); await gm.wait_for_timeout(300); await gm.keyboard.press('Enter')
            await wait(gm, "!document.querySelector('#output').hidden", 10000, 'invite link')
            invites[name] = await gm.evaluate("document.querySelector('#output textarea').value"); await gm.keyboard.press('Escape'); await gm.wait_for_timeout(200)
        fo = await tab(invites['Foggy'] + '&nofx'); check(await wait(fo, 'window.tw && tw.ready && tw.ready()', 45000), 'Foggy joined')
        to = await tab(invites['Tobias'] + '&nofx'); check(await wait(to, 'window.tw && tw.ready && tw.ready()', 45000), 'Tobias joined')
        S = {'Foggy': await fo.evaluate('tw.me()'), 'Tobias': await to.evaluate('tw.me()')}
        # the inn: a room (furniture out), a cave under the ground to its west; the pawns
        r1 = await gm.evaluate("tw.spawnRoom('common', 0, 0, 6, 6, 5)"); await idle(gm)
        cave = await gm.evaluate("tw.spawnRoom('cave', -8, 0, 6, 5, 777, undefined, -10)"); await idle(gm)
        await gm.evaluate(f"Object.values(tw.entities()).filter(o => o.room === '{r1}').forEach(o => tw.dispatch('object.delete', {{ id: o.id }}))"); await idle(gm)
        FB, EL = 'tok_exfoggy01', 'tok_exelow001'
        await gm.evaluate(f"tw.dispatch('token.create', {{ id: '{FB}', name: 'Foggybottom', x: 22.5, z: 12.5, owner: '{S['Foggy']}', fig: 'hero-wizard-tiefling-m', main: true }})")
        await gm.evaluate(f"tw.dispatch('token.create', {{ id: '{EL}', name: 'Elowen', x: 22.5, z: 22.5, owner: '{S['Tobias']}', fig: 'hero-wizard-elf-f', main: true }})"); await idle(gm)
        await go_area(gm, CITY)
        c1 = await gm.evaluate("tw.spawnRoom('common', 0, 0, 8, 4, 11)"); await idle(gm)
        c2 = await gm.evaluate("tw.spawnRoom('common', 0, 0, 4, 4, 12, undefined, 10)"); await idle(gm)
        for rid in (c1, c2): await gm.evaluate(f"Object.values(tw.entities()).filter(o => o.room === '{rid}').forEach(o => tw.dispatch('object.delete', {{ id: o.id }}))")
        await idle(gm); await gm.evaluate("tw.condButtons?.hide('stair-offer')")
        await go_area(gm, INN); await go_area(fo, INN); await go_area(to, CITY)
        await view(gm, 25, 20, 85, 55); await view(fo, 25, 20, 85, 55); await view(to, 20, 15, 80, 55)
        IX = CX = None

        if 'make' in ONLY:
            print('MAKE: Build ▸ Area exit ▸ (the arrow on the pointer) a click ▸ Leads to at the arrow ▸ New Jack City ▸ Place the way back ▸ a click there')
            await gm.click('.launcher[data-l="build"]'); await gm.wait_for_timeout(600)
            hb = await gm.evaluate("(() => { const f = document.querySelector('#buildMenu [data-factions]').getBoundingClientRect(), x = document.querySelector('#buildMenu [data-exit]').getBoundingClientRect(), m = document.getElementById('buildMenu').getBoundingClientRect(), pins = [...document.querySelectorAll('#buildMenu .thead > *')].map(e => e.getBoundingClientRect().right); return { inside: Math.max(...pins) <= m.right - 2, f: [f.left, f.top, f.width, f.height].map(Math.round), x: [x.left, x.top, x.width, x.height].map(Math.round), text: document.querySelector('#buildMenu [data-exit]').innerText.trim(), pic: !!document.querySelector('#buildMenu [data-exit] img, #buildMenu [data-exit] svg'), font: [getComputedStyle(document.querySelector('#buildMenu [data-factions]')).fontSize, getComputedStyle(document.querySelector('#buildMenu [data-exit]')).fontSize] }; })()")
            check(hb['inside'], "the tray's header still fits: nothing of it past the tray's edge (the pin too)", hb)
            check(hb['text'] == 'Area exit' and abs(hb['x'][3] - hb['f'][3]) <= 1 and abs(hb['x'][1] - hb['f'][1]) <= 1 and hb['font'][0] == hb['font'][1] and hb['pic'], 'the Build header: "Area exit" sits beside Factions at its height and type, with its picture', hb)
            await shot(gm, '0-build-header')
            await gm.click('#buildMenu [data-exit]'); await gm.wait_for_timeout(400)
            s0 = await scr(gm, 40, 15); await gm.mouse.move(s0['x'] - 20, s0['y']); await gm.mouse.move(s0['x'], s0['y']); await gm.wait_for_timeout(400)
            st = await gm.evaluate("({ mode: tw.mode?.kind, exit: !!tw.mode?.exit, ghost: tw.modes.ghostInfo(), hint: document.getElementById('exitHint').hidden ? null : document.getElementById('exitHint').innerText, hb: tw.exitHintBox, bar: document.getElementById('underBar')?.getBoundingClientRect().bottom || 0 })")
            check(st['mode'] == 'place' and st['exit'] and st['ghost'] and st['ghost']['visible'] and abs(st['ghost']['x'] - 40) < 0.1, 'Build ▸ Area exit: the arrow is on the pointer at once, like any placeable', st)
            check(st['hint'] and 'click where it lies' in st['hint'] and st['hb'] and abs(st['hb']['anchor']['x'] - s0['x']) < 4 and st['hb']['y'] > st['bar'], 'a hint by the pointer says what to do ("Area exit: click where it lies · R turns it"), not under the bar', st)
            await shot(gm, '1-arrow-on-pointer')
            await gm.mouse.click(s0['x'], s0['y']); await gm.wait_for_timeout(700)
            ix = await gm.evaluate(EXITS)
            IX = ix[0]['id'] if ix else None
            check(len(ix) == 1 and ix[0]['exit'] == {} and ix[0]['x'] == 40 and ix[0]['z'] == 15 and ix[0]['y'] == 0 and abs(ix[0]['rot'] - 1.5708) < 0.01, 'one click puts it down where the arrow was, pointing out of the map (east), on the ground floor, not linked yet', ix)
            pk = await gm.evaluate(f"(() => {{ const p = tw.screenOf(40, 15, tw.main, 0), b = tw.exitPickerBox, el = document.getElementById('exitPick'); return {{ p, b, shown: !el.hidden, areas: [...el.querySelectorAll('button[data-area]')].map(x => x.innerText.trim()), W: innerWidth, H: innerHeight }}; }})()")
            b = pk['b'] or {}
            at_arrow = b and (abs(b['x'] - (pk['p']['x'] + 35 + 14)) < 3 or abs(b['x'] + b['w'] - (pk['p']['x'] - 35 - 14)) < 3) and b['x'] >= 8 and b['x'] + b['w'] <= pk['W'] - 8 and b['y'] + b['h'] <= pk['H'] - 8
            check(pk['shown'] and at_arrow and 'New Jack City' in pk['areas'] and 'Zxqcrypt' in pk['areas'] and any('Same area' in a for a in pk['areas']), 'the "Leads to" menu opens right at the arrow: the areas, and "Same area"', pk)
            await shot(gm, '2-leads-to-at-arrow')
            check(any(c['text'] == 'To …?' and c['shown'] for c in await gm.evaluate("tw.exitChips()")), 'not linked yet, its chip says "To …?" (the GM)')
            await gm.click(f'#exitPick button[data-area="{CITY}"]'); await gm.wait_for_timeout(500)
            how = await gm.evaluate("(() => { const el = document.getElementById('exitPick'); return { shown: !el.hidden, acts: [...el.querySelectorAll('button[data-act]')].map(b => [b.dataset.act, b.innerText.trim()]), box: tw.exitPickerBox }; })()")
            check(how['shown'] and ['back', 'Place the way back in New Jack City'] in how['acts'] and ['oneway', 'One-way'] in how['acts'], 'New Jack City picked: right there, "Place the way back in New Jack City" or "One-way"', how)
            check(await gm.evaluate(f"tw.entities()['{IX}']?.exit?.to?.area === '{CITY}'"), 'it already leads to New Jack City (its arrival point) while the way back is to come')
            await shot(gm, '3-way-back-or-one-way')
            await gm.click('#exitPick button[data-act="back"]')
            check(await wait(gm, f"tw.area() === '{CITY}' && !!tw.sync.view('{CITY}') && tw.mode?.exit", 20000, 'taken to the city'), '"Place the way back": New Jack City comes up with the return arrow on the pointer')
            await view(gm, 20, 15, 80, 55)
            s1 = await scr(gm, 5, 30); await gm.mouse.move(s1['x'] - 15, s1['y']); await gm.mouse.move(s1['x'], s1['y']); await gm.wait_for_timeout(400)
            h2 = await gm.evaluate("document.getElementById('exitHint').hidden ? null : document.getElementById('exitHint').innerText")
            check(h2 and 'way back to The Inn' in h2, 'the hint by the pointer: "The way back to The Inn: click where it lies"', h2)
            await shot(gm, '4-way-back-on-pointer')
            await gm.mouse.click(s1['x'], s1['y']); await idle(gm); await gm.wait_for_timeout(600)
            cx = await gm.evaluate(EXITS)
            CX = cx[0]['id'] if cx else None
            check(len(cx) == 1 and cx[0]['exit'].get('to') == {'area': INN, 'id': IX} and abs(cx[0]['rot']) < 0.01, 'the way back lies in the city, pointing out of the map (south), leading back to the inn exit', cx)
            check(any(c['text'] == 'To The Inn' and c['shown'] for c in await gm.evaluate("tw.exitChips()")), 'its chip: "To The Inn"')
            await shot(gm, '5-paired-way-back')
            await go_area(gm, INN); await view(gm, 25, 20, 85, 55); await gm.wait_for_timeout(500)
            ix = await gm.evaluate(EXITS)
            check(len(ix) == 1 and ix[0]['exit'].get('to') == {'area': CITY, 'id': CX}, 'and the inn exit is paired with it (two-way)', ix)
            check(any(c['text'] == 'To New Jack City' and c['shown'] for c in await gm.evaluate("tw.exitChips()")), 'its chip: "To New Jack City"')
            await shot(gm, '6-table-scale')
            await view(gm, 40, 15, 26, 50, 0.4); await gm.wait_for_timeout(500); await shot(gm, '7-close-up'); await view(gm, 25, 20, 85, 55)
            fog = await fo.evaluate(f"({{ fog: !!tw.worldOf(tw.area()).fogRule?.(tw.entities()['{IX}']), chip: tw.exitChips().find(c => c.id === '{IX}') || null }})")
            check(fog['fog'] and fog['chip'] and not fog['chip']['shown'], 'fog of war: an exit out where her pawn has not seen is not drawn for her, nor its chip', fog)
            await gm.evaluate("tw.sync.submit('campaign.set', { defaults: { fogOfWar: false } })"); await idle(gm); await fo.wait_for_timeout(800)
            check(await wait(fo, f"!!tw.entities()['{IX}'] && tw.exitChips().some(c => c.text === 'To New Jack City' && c.shown)", 8000, 'Foggy sees it'), 'fog off: the player in the inn sees the arrow and its chip')
            check(await fo.evaluate(f"JSON.stringify(tw.entities()['{IX}'].exit)") == json.dumps({'to': {'area': CITY}}, separators=(',', ':')), 'her copy says only the area it leads to')
            await shot(fo, '7b-player-sees')
            # THE EXIT'S RING: four main buttons (Leads to, Turn, Resize, Pin); in ☰ the three short lists
            await view(gm, 40, -5, 70, 55)  # (the arrow low in the view: its ring clear of the bar above)
            await gm.evaluate(f"tw.select(['{IX}'])"); await gm.wait_for_timeout(700)
            rg = await gm.evaluate("[...document.querySelectorAll('#ring .rbtn:not(.ex):not(.nest)')].map(b => b.dataset.id).filter(Boolean)")
            check(all(x in rg for x in ('exit.relink', 'edit.rotate', 'edit.resize', 'thing.pin', 'edit.lift')), "the exit's ring: Leads to beside Turn, Resize and Pin, and Raise / lower", rg)
            await shot(gm, '8-ring')
            await gm.evaluate("tw.ringOpen('expanded')"); await gm.wait_for_timeout(700)
            mn = await gm.evaluate("(() => ({ menu: tw.ringMenu(), roll: !!document.querySelector('#ring .rbtn[data-id=\"thing.tilt\"]'), grp: [...document.querySelectorAll('#ring .rbtn.grp')].map(g => [g.dataset.group, g.title]) }))()")
            gt = dict(mn['grp'] or [])
            check(not mn.get('roll'), 'an exit is never offered Roll (it lies flat on its floor)', mn.get('roll'))
            check(gt.get('exit.where.', '').startswith('Where it goes') and gt.get('exit.who.', '').startswith('Who can use it') and gt.get('exit.tint.', '').startswith('Colour'), '☰ holds "Where it goes", "Who can use it" and "Colour", each named for what it holds', mn['grp'])
            for g, name in (('exit.where.', 'where'), ('exit.who.', 'who')):
                await gm.click(f'#ring .rbtn.grp[data-group="{g}"]'); await gm.wait_for_timeout(600)
                kids = await gm.evaluate("[...document.querySelectorAll('#ring .rbtn.nest')].map(b => b.dataset.id)")
                want = {'where': ['exit.where.oneway', 'exit.where.goto', 'exit.where.unlink'], 'who': ['exit.who.gm', 'exit.who.locked', 'exit.who.ask', 'exit.who.hide']}[name]
                check(all(w in kids for w in want), f'"{gt.get(g)}" opens its own list', kids)
                await shot(gm, f'9-{name}-list')
                await gm.keyboard.press('Escape'); await gm.wait_for_timeout(300)
            await gm.evaluate("tw.ringOpen('closed')"); await gm.wait_for_timeout(400)
            await gm.click('#ring .rbtn[data-id="exit.relink"]'); await gm.wait_for_timeout(700)
            nest = await gm.evaluate("(() => { const t = [...document.querySelectorAll('#ring .rbtn.nest')]; const b = document.querySelector('#ring .rbtn[data-id=\"exit.relink\"]')?.getBoundingClientRect(); return { tiles: t.map(x => ({ id: x.dataset.id, r: [Math.round(x.getBoundingClientRect().left), Math.round(x.getBoundingClientRect().top)] })), at: b && [Math.round(b.left), Math.round(b.top)] }; })()")
            ids = [t['id'] for t in nest['tiles']]
            dist = min((((t['r'][0] - nest['at'][0]) ** 2 + (t['r'][1] - nest['at'][1]) ** 2) ** 0.5 for t in nest['tiles']), default=9999) if nest['at'] else 9999  # (the nearest tile, px: the house ring's arcs are wider than the built-in's)
            check(f'exitto:{CITY}' in ids and f'exitto:{CRYPT}' in ids and f'exitto:{INN}' in ids and dist < 280, 'Leads to on the ring opens the areas (and "Same area") right there, beside its button', nest)
            await shot(gm, '10-leads-to-on-ring')
            await gm.keyboard.press('Escape'); await gm.keyboard.press('Escape'); await gm.evaluate("tw.clearSelection()"); await gm.wait_for_timeout(300); await view(gm, 25, 20, 85, 55)
            # the bar: "area exit to Zxqcrypt" skips the list: the arrow, a click, "way back or one-way?" at it, One-way
            await gm.keyboard.press('/'); await gm.keyboard.type('area exit to Zxqcrypt', delay=8); await gm.wait_for_timeout(400); await gm.keyboard.press('Enter'); await gm.wait_for_timeout(400)
            check(await gm.evaluate("tw.exitMaking()?.step === 'place' && tw.exitMaking()?.to === '%s' && !!tw.mode?.exit" % CRYPT), 'the bar: "area exit to Zxqcrypt" puts the arrow on the pointer, the area chosen')
            await click_at(gm, 15, 45); await gm.wait_for_timeout(400)
            how2 = await gm.evaluate("[...document.querySelectorAll('#exitPick button[data-act]')].map(b => b.dataset.act)")
            check('back' in how2 and 'oneway' in how2 and 'area' not in how2, '... and once it is down, straight to "way back or one-way?" at the arrow (no list)', how2)
            await gm.click('#exitPick button[data-act="oneway"]'); await gm.wait_for_timeout(400)
            check(await gm.evaluate("!tw.exitMaking() && !tw.mode && tw.area() === '%s'" % INN), '"One-way": done, still here, nothing on the pointer')
            kx = [x for x in await gm.evaluate(EXITS) if x['exit'].get('to', {}).get('area') == CRYPT]
            check(len(kx) == 1 and kx[0]['exit']['to'] == {'area': CRYPT}, 'the crypt exit leads to the crypt (its arrival point), one-way', kx)
            KX = kx[0]['id'] if kx else None
            await fo.wait_for_timeout(800)
            fk = await fo.evaluate(f"(() => {{ const e = tw.entities()['{KX}'], r = tw.worldOf(tw.area()).recs.get('{KX}'); const pane = r?.visual?.children?.find(o => o.userData.exitArrow); return e ? {{ exit: e.exit, chip: tw.exitChips().find(c => c.id === '{KX}') || null, drawn: !!pane?.visible }} : null; }})()")
            check(fk and fk['exit'] == {} and fk['chip'] is None and not fk['drawn'], 'a player is not shown an exit into a hidden area: no arrow, no chip, told nothing of where it leads', fk)
            # placed and never linked: it stays, "To …?" for the GM; players are not shown it
            await gm.evaluate("tw.exitStart()"); await gm.wait_for_timeout(300); await click_at(gm, 55, 40); await gm.wait_for_timeout(500)
            await gm.keyboard.press('Escape'); await gm.wait_for_timeout(400)
            ux = [x for x in await gm.evaluate(EXITS) if not x['exit'].get('to')]
            UX = ux[0]['id'] if ux else None
            check(len(ux) == 1 and await gm.evaluate("!tw.exitMaking()") and any(c['id'] == UX and c['text'] == 'To …?' for c in await gm.evaluate("tw.exitChips()")), 'Esc at "Leads to": the arrow stays, unlinked, "To …?" for the GM', ux)
            await fo.wait_for_timeout(600)
            fu = await fo.evaluate(f"(() => {{ const r = tw.worldOf(tw.area()).recs.get('{UX}'); return {{ drawn: !!r?.visual?.children?.find(o => o.userData.exitArrow)?.visible, chip: tw.exitChips().some(c => c.id === '{UX}') }}; }})()")
            check(not fu['drawn'] and not fu['chip'], '... and the players are not shown it', fu)
            await gm.evaluate(f"tw.dispatch('object.delete', {{ id: '{UX}' }})"); await idle(gm)

        if 'drop' in ONLY and IX:
            print('DROP: Foggy drags Foggybottom onto the exit')
            await drag(fo, await scr(fo, 22.5, 12.5), await scr(fo, 37.5, 12.5))
            ok = await wait(fo, f"tw.area() === '{CITY}' && !!tw.entities()['{FB}']", 12000, 'Foggy in the city')
            pos = await fo.evaluate(TOK + f"('{FB}')")
            beh = await fo.evaluate(f"{BEHIND}(tw.entities()['{CX}'], tw.entities()['{FB}'])")
            check(ok and beh, 'dropped on the arrow, he goes: Foggy is in New Jack City (her view went with him), beside the way back', pos)
            check(await wait(to, f"!!tw.entities()['{FB}']", 8000, 'Tobias sees'), 'Tobias, watching the city, sees him arrive')
            await shot(fo, '7-arrived'); await shot(to, '7b-second-client-sees')
            await fo.keyboard.press('Control+z'); await idle(fo)
            check(await wait(gm, f"!!tw.entities()['{FB}'] && Math.abs(tw.entities()['{FB}'].x - 37.5) < 0.6", 8000, 'back in the inn'), 'Ctrl+Z: he is back in the inn, on the exit where he was dropped')
            await go_area(fo, INN); await view(fo, 25, 20, 85, 55)
            await fo.evaluate(f"tw.sync.submit('token.move', {{ id: '{FB}', x: 22.5, z: 12.5 }}, tw.area())"); await idle(fo)
            await drag(fo, await scr(fo, 22.5, 12.5), await scr(fo, 42.5, 17.5))
            await wait(fo, f"tw.area() === '{CITY}'", 12000)
            await view(fo, 20, 15, 80, 55)
            p0 = await fo.evaluate(TOK + f"('{FB}')")
            await drag(fo, await scr(fo, p0['x'], p0['z']), await scr(fo, 7.5, 32.5))
            ok = await wait(fo, f"tw.area() === '{INN}' && !!tw.entities()['{FB}']", 12000, 'back by the way back')
            check(ok and await fo.evaluate(f"{BEHIND}(tw.entities()['{IX}'], tw.entities()['{FB}'])"), 'and back by the way back: in the inn beside its exit', await fo.evaluate(TOK + f"('{FB}')"))
            await view(fo, 25, 20, 85, 55)

        if 'ask' in ONLY and IX:
            print('ASK: the exit asks first')
            await gm.evaluate(f"tw.select(['{IX}'])"); await gm.wait_for_timeout(200)
            check(await gm.evaluate("tw.registry.available().some(c => c.id === 'exit.who.ask')"), "the exit's ☰ has Who can use it ▸ Ask first")
            await gm.evaluate("tw.registry.run('exit.who.ask')"); await idle(gm); await gm.evaluate("tw.clearSelection()")
            await fo.wait_for_timeout(400)
            p0 = await fo.evaluate(TOK + f"('{FB}')")
            await drag(fo, await scr(fo, p0['x'], p0['z']), await scr(fo, 42.5, 12.5)); await fo.wait_for_timeout(500)
            off = await fo.evaluate("({ area: tw.area(), list: tw.condButtons.list().filter(b => b.key === 'exit-go') })")
            check(off['area'] == INN and off['list'] and off['list'][0]['text'] == 'Go to New Jack City' and off['list'][0]['visible'], 'dropped on an exit that asks: he stays, and "Go to New Jack City" is offered beside him', off)
            await shot(fo, '8-ask-offer')
            await fo.click('#app .cbtn.exitgo');
            check(await wait(fo, f"tw.area() === '{CITY}' && !!tw.entities()['{FB}']", 12000, 'went'), 'the offer takes him')
            await fo.keyboard.press('Control+z'); await idle(fo); await go_area(fo, INN); await view(fo, 25, 20, 85, 55)
            await gm.evaluate(f"tw.select(['{IX}'])"); await gm.evaluate("tw.registry.run('exit.who.ask')"); await idle(gm); await gm.evaluate("tw.clearSelection()")

        if 'perms' in ONLY and IX:
            print('PERMS: locked, GM only, hidden')
            for use, word in (('locked', 'locked'), ('gm', 'Only the GM')):
                await gm.evaluate(f"tw.select(['{IX}']); tw.registry.run('exit.who.{use}')"); await idle(gm); await gm.evaluate("tw.clearSelection()"); await fo.wait_for_timeout(500)
                await fo.evaluate(f"tw.sync.submit('token.move', {{ id: '{FB}', x: 22.5, z: 12.5 }}, tw.area())"); await idle(fo)
                await drag(fo, await scr(fo, 22.5, 12.5), await scr(fo, 37.5, 17.5)); await fo.wait_for_timeout(900)
                t = await fo.evaluate("document.getElementById('toast').textContent")
                check(await fo.evaluate(f"tw.area() === '{INN}' && !!tw.entities()['{FB}']") and word in t, f'{use}: her drop leaves him on the arrow, and a toast says why ("{t}")')
                if use == 'locked': await shot(fo, '9-locked-chip')
            await gm.evaluate(f"tw.select(['{IX}']); tw.registry.run('exit.who.all')"); await idle(gm); await gm.evaluate("tw.clearSelection()")
            # a hidden exit
            await gm.evaluate(f"tw.dispatch('object.place', {{ id: 'obj_exhidden1', name: 'Exit', place: 'exit', layer: 'floor', flat: true, pinned: true, x: 15, z: -10, y: 0, rot: 3.1416, dims: [10, 0.1, 10], hidden: true, exit: {{ to: {{ area: '{CITY}', id: '{CX}' }} }} }})"); await idle(gm); await fo.wait_for_timeout(600)
            check(await fo.evaluate("!tw.entities()['obj_exhidden1'] && !tw.exitChips().some(c => c.id === 'obj_exhidden1')"), 'a hidden exit: the player has no arrow and no chip')
            gc = await gm.evaluate("tw.exitChips().find(c => c.id === 'obj_exhidden1')")
            check(gc and 'hidden' in await gm.evaluate("document.querySelector('#exitChips .exitchip.hid')?.innerText || ''"), 'the GM sees it with the hidden look', gc)
            await view(gm, 20, 5, 70, 55); await shot(gm, '10-hidden-gm'); await view(gm, 25, 20, 85, 55)
            await fo.evaluate(f"tw.sync.submit('token.move', {{ id: '{FB}', x: 22.5, z: 12.5 }}, tw.area())"); await idle(fo)
            await drag(fo, await scr(fo, 22.5, 12.5), await scr(fo, 12.5, -7.5)); await fo.wait_for_timeout(900)
            check(await fo.evaluate(f"tw.area() === '{INN}' && !!tw.entities()['{FB}'] && Math.abs(tw.entities()['{FB}'].z + 7.5) < 0.6"), 'her drop on the hidden exit: he just stands there')
            # into the hidden crypt
            await fo.keyboard.press('Escape'); await fo.evaluate("tw.clearSelection()")
            await fo.evaluate(f"tw.sync.submit('token.move', {{ id: '{FB}', x: 22.5, z: 52.5 }}, tw.area())"); await idle(fo); await view(fo, 15, 45, 60, 60)
            await drag(fo, await scr(fo, 22.5, 52.5), await scr(fo, 12.5, 42.5)); await fo.wait_for_timeout(900)
            check(await fo.evaluate(f"tw.area() === '{INN}' && Math.abs(tw.entities()['{FB}'].z - 42.5) < 0.6"), 'her drop on the exit into the hidden crypt: nothing happens', await fo.evaluate(TOK + f"('{FB}')"))

        if 'levels' in ONLY:
            print('LEVELS: the level in view: lv 2 in the city, the cave under the inn (lv -1), solid rock refused; a pawn arrives at the far floor')
            await go_area(gm, CITY); await gm.evaluate("tw.goLevel(10, 'test')"); await view(gm, 10, 10, 70, 60, 0, 10); await gm.wait_for_timeout(1500)
            await gm.click('.launcher[data-l="build"]'); await gm.wait_for_timeout(500); await gm.click('#buildMenu [data-exit]'); await gm.wait_for_timeout(400)
            # over open air beside the upper storey: no floor on lv 2 there: red, and a click does nothing
            sa = await scr(gm, 40, 10, 10); await gm.mouse.move(sa['x'] - 10, sa['y']); await gm.mouse.move(sa['x'], sa['y']); await gm.wait_for_timeout(300)
            bad = await gm.evaluate("({ bad: !!tw.mode?.ghostBad, y: tw.mode?.ghostY, hint: document.getElementById('exitHint').innerText })")
            n0 = len(await gm.evaluate(EXITS)); await gm.mouse.click(sa['x'], sa['y']); await gm.wait_for_timeout(500)
            check(bad['bad'] and bad['y'] == 10 and 'No floor here on lv 2' in bad['hint'] and len(await gm.evaluate(EXITS)) == n0 and await gm.evaluate("!!tw.mode?.exit"), 'viewing lv 2, over open air: the arrow stays on lv 2 (red, "No floor here on lv 2"), a click puts nothing at lv 1', bad)
            await shot(gm, '11a-no-floor-red')
            await click_at(gm, 10, 10, 10); await gm.wait_for_timeout(500)
            up = [x for x in await gm.evaluate(EXITS) if x['y'] == 10]
            UP = up[0]['id'] if up else None
            check(len(up) == 1 and up[0]['x'] == 10 and up[0]['z'] == 10, 'viewing lv 2, the arrow lies on the upper floor, at 10 ft', up)
            await gm.click(f'#exitPick button[data-area="{INN}"]'); await gm.wait_for_timeout(400); await gm.click('#exitPick button[data-act="back"]')
            await wait(gm, f"tw.area() === '{INN}' && tw.mode?.exit", 20000, 'to the inn')
            await gm.evaluate("tw.goLevel(-10, 'test')"); await view(gm, -25, 12, 70, 60, 0, -10); await gm.wait_for_timeout(1500)
            sr = await scr(gm, -60, 12.5, -10); await gm.mouse.move(sr['x'] - 10, sr['y']); await gm.mouse.move(sr['x'], sr['y']); await gm.wait_for_timeout(300)
            rk = await gm.evaluate("({ bad: !!tw.mode?.ghostBad, y: tw.mode?.ghostY })")
            check(rk['bad'] and rk['y'] == -10, 'viewing the cave level, over solid rock: red on lv -1, never put at lv 1', rk)
            await click_at(gm, -25, 15, -10); await idle(gm); await gm.wait_for_timeout(500)
            cv = [x for x in await gm.evaluate(EXITS) if x['y'] == -10]
            check(len(cv) == 1 and cv[0]['exit'].get('to') == {'area': CITY, 'id': UP}, 'the way back lies on the cave floor, at -10 ft, paired with the upstairs exit', cv)
            await shot(gm, '11-cave-exit')
            await go_area(gm, CITY); await gm.evaluate("tw.goLevel(10, 'test')"); await view(gm, 10, 10, 60, 60, 0, 10); await gm.wait_for_timeout(1200)
            up = [x for x in await gm.evaluate(EXITS) if x['y'] == 10]
            check(len(up) == 1 and up[0]['exit'].get('to', {}).get('id') == (cv[0]['id'] if cv else None), 'the upstairs exit (10 ft) is paired with it', up)
            await gm.evaluate(f"tw.dispatch('token.create', {{ id: 'tok_exclimb01', name: 'Climber', x: 2.5, z: 2.5, y: 10 }})"); await idle(gm)
            await drag(gm, await scr(gm, 2.5, 2.5, 10), await scr(gm, 7.5, 7.5, 10))
            ok = await wait(gm, f"tw.area() === '{INN}' && !!tw.entities()['tok_exclimb01']", 12000, 'in the cave')
            pos = await gm.evaluate(TOK + "('tok_exclimb01')")
            check(ok and pos and pos['y'] == -10, "dropped on it upstairs, a pawn arrives in the cave under the inn, on the cave's floor (-10 ft)", pos)
            await shot(gm, '12-arrived-in-cave')
            await gm.keyboard.press('Escape'); await gm.evaluate("tw.clearSelection()")
            await gm.evaluate("tw.select(['tok_exclimb01'])"); await gm.wait_for_timeout(300); await gm.mouse.move(700, 870)
            await gm.keyboard.press('ArrowLeft')  # (the arrow keys walk it a square west, onto the cave exit: the same drop = go)
            ok = await wait(gm, f"tw.area() === '{CITY}' && !!tw.entities()['tok_exclimb01']", 12000, 'back upstairs')
            pos2 = await gm.evaluate(TOK + "('tok_exclimb01')")
            check(ok and pos2 and pos2['y'] == 10, 'the arrow keys walk it onto the cave exit: back on the upper floor of the city (10 ft)', pos2)
            await gm.evaluate("tw.goLevel(0, 'test')"); await go_area(gm, INN); await view(gm, 25, 20, 85, 55)

        if 'lift' in ONLY and IX:
            print('LIFT: raise / lower an exit from floor to floor (the ring handle, Shift+PageUp / PageDown), its pair following')
            await go_area(gm, CITY); await gm.evaluate("tw.goLevel(0, 'test')"); await view(gm, 15, 10, 60, 60); await gm.wait_for_timeout(1000)
            await gm.evaluate("tw.exitStart()"); await gm.wait_for_timeout(300); await click_at(gm, 15, 5); await gm.wait_for_timeout(400)
            await gm.click(f'#exitPick button[data-area="{INN}"]'); await gm.wait_for_timeout(300); await gm.click('#exitPick button[data-act="oneway"]'); await gm.wait_for_timeout(300)
            LX = next((x['id'] for x in await gm.evaluate(EXITS) if x['x'] == 15 and x['z'] == 5), None)
            check(LX and await gm.evaluate(f"tw.entities()['{LX}'].y") == 0, 'an exit on the ground floor of the city building', LX)
            await view(gm, 15, -12, 60, 60)  # (the arrow low in the view: room above it for the handle's drag)
            await gm.evaluate(f"tw.select(['{LX}'])"); await gm.wait_for_timeout(600)
            rg = await gm.evaluate("[...document.querySelectorAll('#ring .rbtn:not(.ex):not(.nest)')].map(b => b.dataset.id).filter(Boolean)")
            check('edit.lift' in rg and 'exit.relink' in rg, "its ring has Raise / lower as a fifth main button", rg)
            await shot(gm, '18-ring-raise-lower')
            # the ring's handle: dragged up about a storey, it snaps onto the upper floor (10 ft), never in between
            b = await gm.evaluate("(() => { const r = document.querySelector('#ring .rbtn[data-id=\"edit.lift\"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()")
            ppf = await gm.evaluate(f"(() => {{ const e = tw.entities()['{LX}'], a = tw.screenOf(e.x, e.z, tw.main, 0), c = tw.screenOf(e.x, e.z, tw.main, 1); return Math.max(4, Math.abs(a.y - c.y)); }})()")
            await gm.mouse.move(b['x'], b['y']); await gm.mouse.down()
            for i in range(1, 11): await gm.mouse.move(b['x'], b['y'] - ppf * 11.5 * i / 10); await gm.wait_for_timeout(30)
            mid = await gm.evaluate(f"tw.localDrags?.get('{LX}')?.y ?? null"); await gm.mouse.up(); print('    lift', b, ppf, await gm.evaluate('tw.ringDragLast')); await idle(gm); await gm.wait_for_timeout(400)
            y1 = await gm.evaluate(f"tw.entities()['{LX}'].y")
            check(mid == 10 and y1 == 10, 'the Raise / lower handle dragged up 11.5 ft: it snaps onto the upper floor (10 ft) while held and when let go', [mid, y1])
            await gm.keyboard.press('Shift+PageUp'); await idle(gm)
            y2 = await gm.evaluate(f"tw.entities()['{LX}'].y")
            check(y2 == 20, 'Shift+PageUp: up onto the roof of the upper storey (20 ft)', y2)
            await gm.keyboard.press('Shift+PageUp'); await gm.wait_for_timeout(400)
            check(await gm.evaluate(f"tw.entities()['{LX}'].y") == 20 and 'No floor above' in await gm.evaluate("document.getElementById('toast').textContent"), 'nothing above the roof: it stays, and says "No floor above it here"')
            await gm.keyboard.press('Shift+PageDown'); await idle(gm)
            check(await gm.evaluate(f"tw.entities()['{LX}'].y") == 10, 'Shift+PageDown: back to the upper floor (10 ft)')
            # a pawn arrives at the new height: the inn exit leads to it now
            await gm.evaluate(f"tw.sync.submitRaw({{ type: 'object.set', area: '{INN}', args: {{ id: '{IX}', exit: {{ to: {{ area: '{CITY}', id: '{LX}' }} }} }} }})"); await gm.wait_for_timeout(500)
            await gm.keyboard.press('Escape'); await gm.evaluate("tw.clearSelection()")
            await gm.evaluate(f"tw.sync.submitRaw({{ type: 'token.create', area: '{INN}', args: {{ id: 'tok_exlift001', name: 'Lifter', x: 37.5, z: 12.5 }} }})"); await gm.wait_for_timeout(500)
            r = await gm.evaluate(f"tw.sync.submit('travel', {{ id: 'tok_exlift001', from: '{INN}', to: '{CITY}', via: '{IX}' }})"); await gm.wait_for_timeout(1200)
            pl = await gm.evaluate(TOK + "('tok_exlift001')")
            check(pl and pl['y'] == 10 and pl['area'] == CITY, 'a pawn sent by the inn exit arrives at the raised exit, on the upper floor (10 ft)', pl)
            # undo: the last step comes off
            await gm.evaluate(f"tw.sync.submitRaw({{ type: 'travel', args: {{ id: 'tok_exlift001', from: '{CITY}', to: '{INN}', x: 32.5, z: 22.5 }} }})"); await gm.wait_for_timeout(600)
            await gm.evaluate(f"tw.select(['{LX}'])"); await gm.wait_for_timeout(300)
            await gm.keyboard.press('Shift+PageDown'); await idle(gm)
            check(await gm.evaluate(f"tw.entities()['{LX}'].y") == 0, 'Shift+PageDown again: the ground floor')
            await gm.keyboard.press('Escape'); await gm.mouse.click(700, 140); await gm.keyboard.press('Control+z'); await idle(gm)
            check(await gm.evaluate(f"tw.entities()['{LX}'].y") == 10, 'Ctrl+Z: one undo puts it back up a floor (10 ft)')
            # down into the cave under the inn, from the ground over it
            await go_area(gm, INN); await gm.evaluate("tw.goLevel(0, 'test')"); await view(gm, -25, 10, 70, 60); await gm.wait_for_timeout(800)
            await gm.evaluate("tw.exitStart()"); await gm.wait_for_timeout(300); await click_at(gm, -35, 5); await gm.wait_for_timeout(400); await gm.keyboard.press('Escape'); await gm.wait_for_timeout(300)
            DX = next((x['id'] for x in await gm.evaluate(EXITS) if x['x'] == -35 and x['z'] == 5), None)
            await gm.evaluate(f"tw.select(['{DX}'])"); await gm.wait_for_timeout(400); await gm.keyboard.press('Shift+PageDown'); await idle(gm)
            check(DX and await gm.evaluate(f"tw.entities()['{DX}'].y") == -10, 'Shift+PageDown over the cave: down from the ground onto the cave floor (-10 ft)', DX)
            await gm.keyboard.press('Shift+PageDown'); await gm.wait_for_timeout(400)
            check(await gm.evaluate(f"tw.entities()['{DX}'].y") == -10 and 'No floor below' in await gm.evaluate("document.getElementById('toast').textContent"), 'nothing under the cave: it stays, "No floor below it here"')
            await shot(gm, '19-lowered-into-cave')
            await gm.evaluate(f"tw.sync.submitRaw({{ type: 'object.set', area: '{INN}', args: {{ id: '{IX}', exit: {{ to: {{ area: '{CITY}', id: '{CX}' }} }} }} }})")  # (the inn exit paired with the street exit again)
            await gm.evaluate(f"tw.dispatch('object.delete', {{ id: '{DX}' }})"); await gm.keyboard.press('Escape'); await gm.evaluate("tw.clearSelection(); tw.goLevel(0, 'test')"); await idle(gm); await view(gm, 25, 20, 85, 55)

        if 'same' in ONLY:
            print('SAME: an exit to elsewhere in the same area')
            await go_area(gm, INN); await gm.evaluate("tw.goLevel(0, 'test')"); await view(gm, 25, 20, 85, 55)
            await gm.evaluate("tw.exitStart()"); await gm.wait_for_timeout(300)
            await click_at(gm, -10, 40); await gm.wait_for_timeout(400)
            await gm.click(f'#exitPick button[data-area="{INN}"]'); await gm.wait_for_timeout(300)
            check('Place the way back (here)' in await gm.evaluate("document.getElementById('exitPick').innerText"), '"Same area": "Place the way back (here)"')
            await gm.click('#exitPick button[data-act="back"]'); await gm.wait_for_timeout(300)
            await wait(gm, "tw.exitMaking()?.step === 'back' && tw.mode?.exit", 8000, 'the way back here')
            await click_at(gm, 55, 40); await idle(gm)
            sm = [x for x in await gm.evaluate(EXITS) if x['exit'].get('to', {}).get('area') == INN and x['y'] == 0]
            check(len(sm) == 2, 'a pair inside the inn', sm)
            b0 = next((x for x in sm if x['x'] == 55), None)
            await gm.evaluate(f"tw.dispatch('token.create', {{ id: 'tok_exsame001', name: 'Runner', x: 7.5, z: 42.5 }})"); await idle(gm)
            await drag(gm, await scr(gm, 7.5, 42.5), await scr(gm, -7.5, 42.5)); await idle(gm); await gm.wait_for_timeout(800)
            ok = b0 and await gm.evaluate(f"{BEHIND}(tw.entities()['{b0['id']}'], tw.entities()['tok_exsame001'])")
            check(ok, 'dropped on one, the pawn is beside the other, in the same area', await gm.evaluate(TOK + "('tok_exsame001')"))
            await gm.keyboard.press('Escape'); await gm.mouse.click(700, 140); await gm.keyboard.press('Control+z'); await idle(gm)
            p1 = await gm.evaluate(TOK + "('tok_exsame001')")
            check(p1 and abs(p1['x'] + 7.5) < 0.6, 'one undo puts it back on the first exit', p1)

        if 'floors' in ONLY:
            print('FLOORS: leaving from one level and arriving on another (the pawn, the level you act on, the cut, the camera)')
            TW_ = 'area_xtower001'
            await gm.evaluate(f"tw.sync.submit('area.create', {{ id: '{TW_}', name: 'The Tower' }})"); await idle(gm)
            await gm.evaluate(f"tw.sync.submit('area.visibility', {{ area: '{TW_}', visibility: 'open' }})"); await idle(gm)
            await go_area(gm, TW_)
            tg = await gm.evaluate("tw.spawnRoom('common', 0, 0, 8, 4, 21)"); await idle(gm)
            tu = await gm.evaluate("tw.spawnRoom('common', 0, 0, 4, 4, 22, undefined, 10)"); await idle(gm)
            tc = await gm.evaluate("tw.spawnRoom('cave', -8, 0, 6, 5, 778, undefined, -10)"); await idle(gm)
            for rid in (tg, tu): await gm.evaluate(f"Object.values(tw.entities()).filter(o => o.room === '{rid}').forEach(o => tw.dispatch('object.delete', {{ id: o.id }}))")
            await idle(gm); await gm.evaluate("tw.condButtons?.hide('stair-offer')")
            def XA(id, x, z, y, area, to, rot=0):
                return json.dumps({'id': id, 'name': 'Exit', 'place': 'exit', 'layer': 'floor', 'flat': True, 'pinned': True, 'x': x, 'y': y, 'z': z, 'rot': rot, 'dims': [10, 0.1, 10], 'exit': {'to': {'area': area, 'id': to}}})
            # pairs: the tower's lv 2 (10 ft) <-> the inn's ground; the tower's roof (20) <-> the inn's ground; the tower's
            # terrace (10, the ground storey's roof) <-> the tower's ground (the same area); the inn's ground <-> the tower's
            # cave (-10); the inn's ground <-> the tower's ground over the cave (0)
            P = [(TW_, 'obj_flup00001', 10, 10, 10, INN, 'obj_flinn0001', 0), (INN, 'obj_flinn0001', 55, 40, 0, TW_, 'obj_flup00001', 1.5708),
                 (TW_, 'obj_flroof001', 10, 10, 20, INN, 'obj_flinn0002', 0), (INN, 'obj_flinn0002', 55, 55, 0, TW_, 'obj_flroof001', 1.5708),
                 (TW_, 'obj_flterr001', 32.5, 10, 10, TW_, 'obj_flgrnd001', 0), (TW_, 'obj_flgrnd001', 60, 35, 0, TW_, 'obj_flterr001', 0),
                 (INN, 'obj_flinn0003', 70, 40, 0, TW_, 'obj_flcave001', 1.5708), (TW_, 'obj_flcave001', -25, 12.5, -10, INN, 'obj_flinn0003', 0),
                 (INN, 'obj_flinn0004', 70, 55, 0, TW_, 'obj_flover001', 1.5708), (TW_, 'obj_flover001', -25, 12.5, 0, INN, 'obj_flinn0004', 0)]
            for (ar, xid, x, z, y, ta, ti, rot) in P: await gm.evaluate(f"tw.sync.submitRaw({{ type: 'object.place', area: '{ar}', args: {XA(xid, x, z, y, ta, ti, rot)} }})")
            await idle(gm); await gm.wait_for_timeout(500)
            FP = 'tok_exfloor01'
            await gm.evaluate(f"tw.sync.submitRaw({{ type: 'token.create', area: '{TW_}', args: {{ id: '{FP}', name: 'Climber Two', x: 2.5, z: 2.5, y: 10, owner: '{S['Foggy']}', fig: 'hero-wizard-tiefling-m' }} }})"); await idle(gm)
            ST = f"""(() => {{ const e = tw.entities()['{FP}'], s = e && tw.screenOf(e.x, e.z, tw.main, e.y || 0);
              return {{ area: tw.area(), y: e ? e.y || 0 : null, x: e?.x, z: e?.z, level: tw.level, cut: tw.cut.y, hides: e ? tw.cutHides(e) : null, sel: tw.selected().some(o => o.id === '{FP}'),
                off: s ? Math.round(Math.hypot(s.x - innerWidth / 2, s.y - innerHeight / 2)) : null, offer: !!tw.condButtons?.list?.().some(b => b.key === 'cut-offer'),
                drawn: !!tw.worldOf(tw.area())?.pawnBaseInfo?.('{FP}')?.visible, roofs: tw.roofs, by: tw.cutLog.slice(-2).map(c => c.by), centre: tw.lastCentre?.point || null }}; }})()"""
            async def onto(pg, xid):  # the GM puts the pawn on the exit (in the area it stands in), then the seat takes it
                here = await pg.evaluate("tw.area()")
                xe = await pg.evaluate(f"(() => {{ const e = tw.entities()['{xid}']; return e && {{ x: e.x, z: e.z, y: e.y || 0 }}; }})()")
                await gm.evaluate(f"tw.sync.submitRaw({{ type: 'token.move', area: '{here}', args: {{ id: '{FP}', x: {xe['x']}, z: {xe['z']}, y: {xe['y']} }} }})"); await idle(gm); await pg.wait_for_timeout(400)
                await pg.evaluate(f"tw.exitGo(tw.entities()['{FP}'], tw.entities()['{xid}'])")
            async def landed(pg, area, y, what, who):
                ok = await wait(pg, f"tw.area() === '{area}' && (tw.entities()['{FP}']?.y || 0) === {y} && tw.level === {y}", 15000, what)
                await wait(pg, "!tw.viewAnim?.() && !tw.levelAnimating?.()", 8000, 'the level change settles'); await pg.wait_for_timeout(300)  # (the level's glide and the meter: the camera settles)
                st = await pg.evaluate(ST)
                good = ok and st['y'] == y and st['level'] == y and st['cut'] is not None and st['cut'] >= y and st['cut'] < y + 10 and st['hides'] is False and st['sel'] and st['off'] is not None and st['off'] < 40 and not st['offer'] and st['drawn']
                check(good, f"{who}: {what}: stored at {y} ft; the level you act on and the cut are its level; drawn, selected and centred", st)
                return st
            # 1. the GM drags it onto the lv 2 exit; the inn was last seen on lv 2 (its remembered cut must not win)
            await go_area(gm, INN); await gm.evaluate("tw.goLevel(10, 'test')"); await gm.wait_for_timeout(300)
            await go_area(gm, TW_); await gm.evaluate("tw.goLevel(10, 'test')"); await view(gm, 10, 10, 60, 60, 0, 10); await gm.wait_for_timeout(1200)
            await gm.evaluate("tw.clearSelection()")
            await drag(gm, await scr(gm, 2.5, 2.5, 10), await scr(gm, 7.5, 7.5, 10))
            await landed(gm, INN, 0, 'dropped on the lv 2 exit, it arrives on the inn\'s ground (the inn last seen on lv 2)', 'GM')
            await shot(gm, '20-floors-gm-lv2-to-ground')
            check(await gm.evaluate("tw.levelInfo().y === 0 && tw.levelInfo().label === 'lv 1'"), 'GM: the level a paste or a placed thing goes to is the ground (lv 1)')
            await onto(gm, 'obj_flinn0001'); await landed(gm, TW_, 10, 'and back by the way back: lv 2 of the tower', 'GM')
            await onto(gm, 'obj_flup00001'); await landed(gm, INN, 0, 'there again: the inn\'s ground', 'GM')
            await onto(gm, 'obj_flinn0002'); await landed(gm, TW_, 20, 'from the ground up onto the roof (20 ft)', 'GM')
            await shot(gm, '21-floors-gm-onto-roof')
            await onto(gm, 'obj_flroof001'); await landed(gm, INN, 0, 'and back down from the roof to the ground', 'GM')
            await onto(gm, 'obj_flinn0003'); await landed(gm, TW_, -10, 'from the ground down into the cave (-10)', 'GM')
            await onto(gm, 'obj_flcave001'); await landed(gm, INN, 0, 'and back up from the cave', 'GM')
            await onto(gm, 'obj_flinn0004'); await landed(gm, TW_, 0, 'onto the ground OVER the cave: on the ground, not down in the cave', 'GM')
            await gm.evaluate("tw.goLevel(10, 'test')"); await gm.wait_for_timeout(300)
            await onto(gm, 'obj_flgrnd001'); await landed(gm, TW_, 10, 'the same area: from the ground up onto the terrace (the roof of the ground storey, 10 ft), not into the room under it', 'GM')
            await onto(gm, 'obj_flterr001'); await landed(gm, TW_, 0, 'and down from the terrace to the ground again', 'GM')
            # the GM's other two ways of going to a spot: "go to the far end" of an exit, "Show the area entrance"
            await gm.evaluate("tw.goLevel(10, 'test')"); await gm.wait_for_timeout(300)
            await gm.evaluate("tw.exitGoto(tw.entities()['obj_flup00001'])")
            check(await wait(gm, f"tw.area() === '{INN}' && tw.level === 0 && tw.cut.y === 9", 15000, 'far end'), 'GM: "go to the far end" of the lv 2 exit: the inn on the ground (lv 1, cut 9), not on lv 2', await gm.evaluate("[tw.area(), tw.level, tw.cut.y]"))
            await gm.evaluate("tw.goLevel(10, 'test')"); await gm.wait_for_timeout(300); await gm.evaluate("tw.entranceFind()"); await gm.wait_for_timeout(500)
            check(await gm.evaluate("tw.level === 0 && tw.cut.y === 9"), 'GM: "Show the area entrance" (on the ground) from lv 2: the ground', await gm.evaluate("[tw.level, tw.cut.y]"))
            # 2. a player: her own pawn, the same trips
            await gm.evaluate("tw.goLevel(0, 'test')")
            await go_area(fo, INN); await fo.evaluate("tw.goLevel(10, 'test')"); await fo.wait_for_timeout(300)
            await go_area(fo, TW_); await fo.evaluate("tw.goLevel(10, 'test')"); await view(fo, 10, 10, 60, 60, 0, 10); await fo.wait_for_timeout(800)
            await onto(fo, 'obj_flup00001'); await landed(fo, INN, 0, 'from lv 2 of the tower to the inn\'s ground (the inn last seen on lv 2)', 'player')
            await shot(fo, '22-floors-player-lv2-to-ground')
            await onto(fo, 'obj_flinn0001'); await landed(fo, TW_, 10, 'and back: lv 2', 'player')
            await onto(fo, 'obj_flup00001'); await landed(fo, INN, 0, 'there again', 'player')
            await onto(fo, 'obj_flinn0002'); await landed(fo, TW_, 20, 'up onto the roof', 'player')
            await onto(fo, 'obj_flroof001'); await landed(fo, INN, 0, 'down from the roof', 'player')
            await onto(fo, 'obj_flinn0003'); await landed(fo, TW_, -10, 'down into the cave', 'player')
            await onto(fo, 'obj_flcave001'); await landed(fo, INN, 0, 'up from the cave', 'player')
            await onto(fo, 'obj_flinn0004'); await landed(fo, TW_, 0, 'onto the ground over the cave', 'player')
            await fo.evaluate("tw.goLevel(10, 'test')"); await fo.wait_for_timeout(300)
            await onto(fo, 'obj_flgrnd001'); await landed(fo, TW_, 10, 'the same area: up onto the terrace', 'player')
            await onto(fo, 'obj_flterr001'); await landed(fo, TW_, 0, 'and down to the ground', 'player')
            # 3. the GM sends her pawn (by the lv 2 exit, from the tower's ground) while she looks on: she is offered Follow;
            # pressing it takes her to the pawn, on its level (the inn last seen on lv 2), centred
            await go_area(fo, INN); await fo.evaluate("tw.goLevel(10, 'test')"); await fo.wait_for_timeout(300); await go_area(fo, TW_); await fo.evaluate("tw.goLevel(10, 'test')"); await fo.wait_for_timeout(600)
            await gm.evaluate(f"tw.sync.submit('travel', {{ id: '{FP}', from: '{TW_}', to: '{INN}', via: 'obj_flup00001' }})"); await idle(gm)
            offered = await wait(fo, "tw.condButtons.list().some(b => b.visible && /^Follow Climber Two/.test(b.text))", 10000, 'Follow offered')
            await fo.evaluate("document.querySelector('.afollow')?.click()")
            ok = await wait(fo, f"tw.area() === '{INN}' && tw.level === 0", 15000, 'followed'); await wait(fo, "!tw.viewAnim?.() && !tw.levelAnimating?.()", 8000, 'settles'); await fo.wait_for_timeout(300); st = await fo.evaluate(ST)
            check(offered and ok and st['level'] == 0 and st['cut'] == 9 and st['off'] is not None and st['off'] < 40 and st['drawn'], 'player: the GM sent her pawn from the tower to the inn\'s ground; "Follow" takes her to it, on the ground (the inn last seen on lv 2), centred', st)
            await fo.evaluate("tw.goLevel(0, 'test')"); await go_area(fo, INN); await go_area(gm, INN); await gm.evaluate("tw.goLevel(0, 'test')"); await view(gm, 25, 20, 85, 55)

        if 'phone' in ONLY and IX:
            print('PHONE: a player on a phone')
            ph = await tab(invites['Tobias'] + '&nofx', 390, 844, phone=True)
            check(await wait(ph, 'window.tw && tw.ready && tw.ready()', 45000), 'Tobias on a phone')
            await go_area(ph, INN)
            await gm.evaluate(f"tw.dispatch('token.move', {{ id: '{EL}', x: 32.5, z: 2.5 }})"); await idle(gm)
            await ph.evaluate("tw.condButtons?.list().forEach(b => tw.condButtons.hide(b.key))")
            await view(ph, 36, 10, 46, 60); await ph.wait_for_timeout(800)
            chip = await ph.evaluate(f"(() => {{ const c = tw.exitChips().find(c => c.id === '{IX}'); const el = [...document.querySelectorAll('#exitChips .exitchip')].find(e => e.innerText.includes('New Jack')); return {{ c, font: el && parseFloat(getComputedStyle(el).fontSize) }}; }})()")
            check(chip['c'] and chip['c']['shown'] and chip['font'] >= 14, 'the chip reads on a phone ("To New Jack City", 15 px)', chip)
            await shot(ph, '13-phone')
            tcdp = await ph.ctx.new_cdp_session(ph)
            async def touch(typ, pts): await tcdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
            a = await scr(ph, 32.5, 2.5); b = await scr(ph, 37.5, 12.5)
            await ph.touchscreen.tap(a['x'], a['y']); await ph.wait_for_timeout(500)  # (a finger drags a pawn that is selected: a tap first)
            await touch('touchStart', [(a['x'], a['y'])]); await ph.wait_for_timeout(250)
            for i in range(1, 16): await touch('touchMove', [(a['x'] + (b['x'] - a['x']) * i / 15, a['y'] + (b['y'] - a['y']) * i / 15)]); await ph.wait_for_timeout(30)
            await touch('touchEnd', []); await ph.wait_for_timeout(600)
            ok = await wait(ph, f"tw.area() === '{CITY}' && !!tw.entities()['{EL}']", 12000, 'phone drop went')
            check(ok, "his finger drags Elowen onto the arrow: she goes to New Jack City, and so does his view", await ph.evaluate(TOK + f"('{EL}')"))
            await shot(ph, '14-phone-arrived')
            # a tap on an exit that asks, with her standing on it
            await gm.evaluate(f"tw.select(['{CX}'])") if await gm.evaluate(f"tw.area() === '{CITY}'") else None
            await go_area(gm, CITY); await gm.evaluate(f"tw.select(['{CX}']); tw.registry.run('exit.who.ask'); tw.clearSelection()"); await idle(gm)
            await ph.evaluate(f"tw.sync.submit('token.move', {{ id: '{EL}', x: 2.5, z: 27.5 }}, tw.area())"); await idle(ph)
            await ph.evaluate("tw.clearSelection()"); await view(ph, 5, 30, 40, 60); await ph.wait_for_timeout(600)
            t = await scr(ph, 8, 32.5); await ph.touchscreen.tap(t['x'], t['y']); await ph.wait_for_timeout(700)
            off = await ph.evaluate("tw.condButtons.list().filter(b => b.key === 'exit-go')")
            check(off and off[0]['text'] == 'Go to The Inn', 'a tap on the exit she stands on (it asks): "Go to The Inn" is offered', off or await ph.evaluate(f"({{ sel: [...tw.sel], el: tw.entities()['{EL}'], x: tw.entities()['{CX}'], area: tw.area(), t: {json.dumps(t)} }})"))
            await shot(ph, '15-phone-tap-offer')
            bb = await ph.evaluate("(() => { const r = document.querySelector('#app .cbtn.exitgo').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()")
            await ph.touchscreen.tap(bb['x'], bb['y'])
            check(await wait(ph, f"tw.area() === '{INN}' && !!tw.entities()['{EL}']", 12000, 'phone offer'), 'a tap on the offer takes her back to The Inn')
            # a tap on her own pawn standing on an exit that asks: the same offer
            await ph.keyboard.press('Control+z'); await wait(ph, f"!!tw.sync.view('{CITY}')?.entities['{EL}'] || tw.area() === '{CITY}'", 8000)
            await go_area(ph, CITY); await ph.evaluate("tw.clearSelection(); tw.condButtons.hide('exit-go')"); await view(ph, 5, 30, 40, 60); await ph.wait_for_timeout(500)
            pe = await ph.evaluate(TOK + f"('{EL}')")
            if pe: t = await scr(ph, pe['x'], pe['z'], 2); await ph.touchscreen.tap(t['x'], t['y']); await ph.wait_for_timeout(700)
            off2 = await ph.evaluate("tw.condButtons.list().filter(b => b.key === 'exit-go').map(b => b.text)")
            check(pe and off2 == ['Go to The Inn'], 'a tap on her own pawn standing on it offers the same', [pe, off2, await ph.evaluate('[...tw.sel]')])
            # the GM on a phone: Build ▸ Area exit ▸ a tap on the map ▸ Leads to at the arrow ▸ New Jack City ▸ One-way
            gp = await tab(await gm.evaluate('location.href'), 390, 844, phone=True)
            check(await wait(gp, 'window.tw && tw.ready && tw.ready()', 45000), 'the GM on a phone')
            await go_area(gp, INN); await gp.evaluate("tw.goLevel(0, 'test')"); await view(gp, 45, 45, 45, 60); await gp.wait_for_timeout(800)
            await gp.tap('.launcher[data-l="build"]'); await gp.wait_for_timeout(600); await shot(gp, '16a-phone-build')
            ph_h = await gp.evaluate("(() => { const m = document.getElementById('buildMenu').getBoundingClientRect(), els = [...document.querySelectorAll('#buildMenu .thead button')].map(e => e.getBoundingClientRect()); const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; return { inside: els.every(r => r.right <= m.right - 2 && r.left >= m.left), overlap: els.some((a, i) => els.some((b, j) => j > i && hit(a, b))), n: els.length }; })()")
            check(ph_h['inside'] and not ph_h['overlap'], "on a phone the tray's header fits: no button over another, none past the tray's edge", ph_h)
            await gp.tap('#buildMenu [data-exit]'); await gp.wait_for_timeout(500)
            check(await gp.evaluate("!!tw.mode?.exit"), 'on a phone too: Build ▸ Area exit puts the arrow in the hand')
            t = await scr(gp, 45, 50); await gp.touchscreen.tap(t['x'], t['y']); await gp.wait_for_timeout(800)
            px = [x for x in await gp.evaluate(EXITS) if x['x'] == 45 and x['z'] == 50]
            pb = await gp.evaluate("({ b: tw.exitPickerBox, shown: !document.getElementById('exitPick').hidden, W: innerWidth, H: innerHeight, h: Math.round(document.querySelector('#exitPick button[data-area]')?.getBoundingClientRect().height || 0) })")
            b = pb['b'] or {}
            check(len(px) == 1 and pb['shown'] and b and b['x'] >= 8 and b['x'] + b['w'] <= pb['W'] - 8 and b['y'] + b['h'] <= pb['H'] - 8 and pb['h'] >= 44, 'a tap puts it down, and Leads to opens at it, on the screen, each area a 44 px target', [px, pb])
            await shot(gp, '16-phone-leads-to')
            await gp.tap(f'#exitPick button[data-area="{CITY}"]'); await gp.wait_for_timeout(400); await shot(gp, '17-phone-way-back-or-one-way')
            await gp.tap('#exitPick button[data-act="oneway"]'); await gp.wait_for_timeout(500)
            check(await gp.evaluate(f"tw.entities()['{px[0]['id'] if px else ''}']?.exit?.to?.area === '{CITY}' && !tw.exitMaking()"), 'a tap on One-way: done, it leads to New Jack City')
            if px: await gp.evaluate(f"tw.dispatch('object.delete', {{ id: '{px[0]['id']}' }})")

        for e in errors: print('  ', e)
        check(not errors, 'no page errors', errors[:3])
        await browser.close()

try: asyncio.run(main())
finally:
    for pr in procs: pr.terminate()
bad = [r for r in results if not r[0]]
print(f"browser_exits: {len(results) - len(bad)}/{len(results)} passed")
sys.exit(1 if bad else 0)
