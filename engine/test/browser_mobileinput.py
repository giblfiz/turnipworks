"""Phone input, 2026-11-25 (Harry on dev): "The orbital menus don't stay synced to the pawn that they are from when you
drag it around on mobile" and "The long click to ping an area on mobile is too short ... needs to be a really long click
to ping". Real touch sequences (CDP Input.dispatchTouchEvent, phonekit) on an emulated Pixel 7 and iPhone 13, a local
relay and a throwaway table; then a computer's mouse, which must be as it was.
  RING     a selected pawn dragged by a finger: its ring steps aside for the drag and is back round it at the drop (shut
           and with ☰ open); a second finger during a drag drops it (nothing sent, the ring back)
  PAWN     a press on a pawn never pings: a slow press-then-drag on an unselected pawn (held past the half-second
           long press) drags it; on a selected pawn held past the ping's time, then dragged, it drags; a long press
           and lift selects (the ring comes up)
  PING     empty ground: a hold short of TOUCH_PING_MS does not ping (the filling ring showed, then went); a hold past it
           pings once, the ring shown on the way; a few px of jitter still pings; a drag after the half second (a box)
           or early (a pan) cancels it, and the ring goes at once; a room's label: held half a second then dragged moves
           the room, and never pings on the way
  DESK     a computer: holding the mouse still half a second pings as before; dragging a selected pawn, its ring rides
           with it every frame and stays shown
Usage: python3 engine/test/browser_mobileinput.py [--shots DIR] (TW_PORTS=relay,site to move the local servers)"""
import argparse, asyncio, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from phonekit import async_playwright, start_local, cleanup, wait, touch, tap, gm_table, GL  # noqa: E402

ap = argparse.ArgumentParser(); ap.add_argument('--shots', default=''); A = ap.parse_args()
if A.shots: os.makedirs(A.shots, exist_ok=True)
results = []
def check(ok, what, info=None):
    results.append(bool(ok)); print(f"  {'PASS' if ok else 'FAIL'}  {what}" + ('' if ok else f'  -> {info}'))

PAWN, PAWN2 = 'tok_mobin0001', 'tok_mobin0002'
SCR = lambda id, h=2: f"(() => {{ const e = tw.entities()['{id}']; return tw.screenOf(e.x, e.z, tw.main, {h}); }})()"
# where the pawn is DRAWN (a drag's preview included) and the ring's centre and buttons, as the screen has them
LOOK = """(id => { const w = tw.worldOf(tw.area()), r = w.recs.get(id), p = r.group.position, s = tw.screenOf(p.x, p.z, tw.main, 2), L = document.getElementById('ring');
  const b = [...L.querySelectorAll('.rbtn')].filter(e => e.getBoundingClientRect().width).map(e => { const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
  return { p: [s.x, s.y], c: tw.ringCenter(), hidden: L.hidden, carried: tw.ringCarried?.() || false, b, g: tw.touchState?.().gesture || null, state: tw.ringState() }; })"""
HOLD = "({ ...(tw.lastTouchHold || {}), live: !!tw.touchPing?.live(), ring: !!tw.touchPing?.ring(), ping: tw.lastPing })"

async def hold_at(pg, cdp, x, y, ms, jitter=0, then=None):
    """a finger down at (x, y), held ms (wandering by up to `jitter` px), then optionally dragged to `then`, then lifted"""
    await touch(cdp, 'touchStart', [(x, y)]); t = 0; i = 0
    while t < ms:
        await asyncio.sleep(0.1); t += 100; i += 1
        if jitter: await touch(cdp, 'touchMove', [(x + jitter * math.cos(i * 1.7), y + jitter * math.sin(i * 2.3))])
    mid = await pg.evaluate(HOLD)
    if then:
        for s in range(1, 21):
            f = s / 20; await touch(cdp, 'touchMove', [(x + (then[0] - x) * f, y + (then[1] - y) * f)]); await asyncio.sleep(0.05)
    await touch(cdp, 'touchEnd', []); await pg.wait_for_timeout(400)
    return mid

async def phone(p, page, W, H, which):
    tag = f'{which} {"portrait" if H > W else "landscape"}'
    print(f'--- {tag} {W} x {H}')
    br, ctx, pg, cdp, errs = await gm_table(p, page, W, H, f'mobileinput {which}', which)
    shot = lambda name: pg.screenshot(path=os.path.join(A.shots, f'{which}-{"p" if H > W else "l"}-{name}.png')) if A.shots else asyncio.sleep(0)
    await pg.evaluate(f"tw.batch([{{type:'token.create', args:{{id:'{PAWN}', name:'Brakka', x:22.5, z:22.5}}}}, {{type:'token.create', args:{{id:'{PAWN2}', name:'Mira', x:12.5, z:27.5}}}}])")
    await wait(pg, f"tw.entities()['{PAWN2}'] && tw.sync.pendingCount() === 0", 10000, 'pawns')
    view = "(() => { const g = tw.main.grab; g.focus.set(20, 0, 22.5); g.yaw = 0; g.pitch = 55; g.dist = 70; g.update(); tw.main.rule = 'free'; })()"
    await pg.evaluate(view); await pg.wait_for_timeout(700)
    tp = await pg.evaluate("tw.touchPing")
    check(tp and tp['ms'] >= 1000 and tp['ms'] >= 2 * tp['long'] and tp['slop'] <= 10, f'CONST {tag}: the finger\'s ping is a really long hold (>= 1 s, at least twice the half-second long press), slop a few px', tp)

    # ================= RING: a selected pawn dragged by a finger =================
    for opened in (False, True):
        s = await pg.evaluate(SCR(PAWN)); await tap(cdp, s['x'], s['y']); await pg.wait_for_timeout(800)
        if opened:
            mb = await pg.evaluate("(() => { const b = document.querySelector('#ring .rbtn[data-menu]'); if (!b) return null; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()")
            if mb: await tap(cdp, *mb); await pg.wait_for_timeout(900)
        lk0 = await pg.evaluate(LOOK, PAWN); e0 = await pg.evaluate(f"tw.entities()['{PAWN}']")
        word = 'with ☰ open' if opened else 'shut'
        check(not lk0['hidden'] and lk0['c'] and lk0['state'] == ('expanded' if opened else 'closed'), f'RING {tag}: a tap on the pawn brings its ring ({word})', lk0)
        off0 = [lk0['c'][0] - lk0['p'][0], lk0['c'][1] - lk0['p'][1]]
        dx, dy = (W * 0.18, H * 0.08) if not opened else (-W * 0.16, H * 0.06)
        x0, y0 = s['x'], s['y']; during = []
        await touch(cdp, 'touchStart', [(x0, y0)])
        for i in range(1, 25):
            f = i / 24; await touch(cdp, 'touchMove', [(x0 + dx * f, y0 + dy * f)]); await asyncio.sleep(0.03)
            if i in (6, 12, 18, 24): during.append(await pg.evaluate(LOOK, PAWN))
            if i == 12: await shot(f'ring-drag-{"open" if opened else "shut"}-mid')
        await touch(cdp, 'touchEnd', []); await pg.wait_for_timeout(900)
        lk1 = await pg.evaluate(LOOK, PAWN); e1 = await pg.evaluate(f"tw.entities()['{PAWN}']")
        await shot(f'ring-drag-{"open" if opened else "shut"}-dropped')
        moved = math.hypot(e1['x'] - e0['x'], e1['z'] - e0['z'])
        check(moved > 3 and all(d['g'] == 'move' and d['hidden'] and d['carried'] for d in during), f'RING {tag}: dragging the pawn ({word}) moves it, and its ring is out of the way for the whole drag', {'moved ft': round(moved, 1), 'during': [{k: d[k] for k in ('g', 'hidden', 'carried')} for d in during]})
        off1 = lk1['c'] and [lk1['c'][0] - lk1['p'][0], lk1['c'][1] - lk1['p'][1]]
        back = off1 and math.hypot(off1[0] - off0[0], off1[1] - off0[1])
        check(not lk1['hidden'] and not lk1['carried'] and lk1['state'] == lk0['state'] and back is not None and back < 6 and lk1['b'], f'RING {tag}: at the drop the ring is back ({word}), its centre on the pawn where it now stands (offset change {back and round(back, 1)} px)', {'before': off0, 'after': off1, 'state': lk1['state']})
        # THE BUTTONS, not just the centre: exactly where a fresh tap on the pawn at its new place puts them (a portrait
        # phone's ring is as wide as the screen, so near an edge it is slid back on screen: the same slide either way)
        await pg.evaluate("tw.select([])"); await pg.wait_for_timeout(300)
        s1 = await pg.evaluate(SCR(PAWN)); await tap(cdp, s1['x'], s1['y']); await pg.wait_for_timeout(800)
        if opened: await pg.evaluate("tw.ringOpen('expanded')"); await pg.wait_for_timeout(900)
        lk2 = await pg.evaluate(LOOK, PAWN)
        same = len(lk2['b']) == len(lk1['b']) and max((math.hypot(a[0] - b[0], a[1] - b[1]) for a, b in zip(lk1['b'], lk2['b'])), default=99)
        above = opened or lk1['b'] and max(b[1] for b in lk1['b']) < lk1['p'][1]
        check(same is not False and same < 3 and above, f'RING {tag}: and its buttons stand where a fresh tap on the pawn there puts them (largest difference {same if same is False else round(same, 1)} px), above the pawn', {'dropped': [[round(v) for v in b] for b in lk1['b']], 'fresh': [[round(v) for v in b] for b in lk2['b']], 'pawn': lk1['p']})
        if opened: await pg.evaluate("tw.ringOpen('closed')")
        await pg.evaluate("tw.select([])"); await pg.wait_for_timeout(300)

    # a second finger during a drag: the drag is dropped (nothing sent, the pawn back, the ring back)
    s = await pg.evaluate(SCR(PAWN)); await tap(cdp, s['x'], s['y']); await pg.wait_for_timeout(700)
    e0 = await pg.evaluate(f"tw.entities()['{PAWN}']")
    await touch(cdp, 'touchStart', [(s['x'], s['y'])])
    for i in range(1, 10): await touch(cdp, 'touchMove', [(s['x'] + i * 5, s['y'])]); await asyncio.sleep(0.03)
    await touch(cdp, 'touchStart', [(s['x'] + 45, s['y']), (s['x'] - 80, s['y'] + 60)]); await asyncio.sleep(0.1)
    await touch(cdp, 'touchMove', [(s['x'] + 45, s['y']), (s['x'] - 120, s['y'] + 90)]); await asyncio.sleep(0.1)
    await touch(cdp, 'touchEnd', []); await pg.wait_for_timeout(700)
    e1 = await pg.evaluate(f"tw.entities()['{PAWN}']"); st = await pg.evaluate("({ drags: tw.localDrags.size, md: !!tw.moveDrag, hidden: document.getElementById('ring').hidden, sel: [...tw.sel] })")
    check((e1['x'], e1['z']) == (e0['x'], e0['z']) and st['drags'] == 0 and not st['md'] and not st['hidden'], f'RING {tag}: a second finger during a drag drops it: nothing sent, the pawn shown where it stands, the ring back', {**st, 'at': [e1['x'], e1['z']]})
    await pg.evaluate("tw.select([])"); await pg.evaluate(view); await pg.wait_for_timeout(500)

    # ================= PAWN: a press on a pawn never pings =================
    await pg.evaluate("tw.lastPing = null; tw.lastTouchHold = null")
    s = await pg.evaluate(SCR(PAWN2)); e0 = await pg.evaluate(f"tw.entities()['{PAWN2}']")
    mid = await hold_at(pg, cdp, s['x'], s['y'], 800, then=(s['x'] + W * 0.15, s['y'] + 30))
    e1 = await pg.evaluate(f"tw.entities()['{PAWN2}']"); h = await pg.evaluate(HOLD)
    check(not h['ping'] and not mid['ring'] and math.hypot(e1['x'] - e0['x'], e1['z'] - e0['z']) > 3 and await pg.evaluate(f"tw.sel.has('{PAWN2}')"), f'PAWN {tag}: a slow press-then-drag on an unselected pawn (held 0.8 s, then dragged) drags it, selected; no ping, no filling ring', {'hold': h, 'mid': mid, 'moved': [e0['x'], e0['z'], e1['x'], e1['z']]})
    await pg.evaluate(view); await pg.wait_for_timeout(400)
    s = await pg.evaluate(SCR(PAWN2)); e0 = e1
    mid = await hold_at(pg, cdp, s['x'], s['y'], 1700, then=(s['x'] - W * 0.12, s['y'] - 20))
    e1 = await pg.evaluate(f"tw.entities()['{PAWN2}']"); h = await pg.evaluate(HOLD)
    check(not h['ping'] and not mid['ring'] and math.hypot(e1['x'] - e0['x'], e1['z'] - e0['z']) > 3, f'PAWN {tag}: on the selected pawn, held 1.7 s (past the ping\'s time) and then dragged: it drags, never a ping', {'hold': h, 'mid': mid})
    await pg.evaluate("tw.select([])"); await pg.wait_for_timeout(300)
    s = await pg.evaluate(SCR(PAWN2)); await hold_at(pg, cdp, s['x'], s['y'], 700)
    st = await pg.evaluate("({ sel: [...tw.sel], ring: !document.getElementById('ring').hidden, ping: tw.lastPing })")
    check(st['sel'] == [PAWN2] and st['ring'] and not st['ping'], f'PAWN {tag}: a long press (0.7 s) on a pawn and lift selects it, its ring comes up; no ping', st)
    await pg.evaluate("tw.select([])"); await pg.evaluate(view); await pg.wait_for_timeout(700)

    # ================= PING: on empty ground =================
    gx, gy = W * 0.5, H * 0.72 if H > W else H * 0.78
    clear = await pg.evaluate(f"(() => {{ const h = tw.worldOf(tw.area()).pickAll(tw.rayAt({gx}, {gy})); return h.length === 0; }})()")
    check(clear, f'PING {tag}: the probe spot is open ground', [gx, gy])
    await pg.wait_for_timeout(700); await pg.evaluate("tw.lastPing = null; tw.lastTouchHold = null")
    mid = await hold_at(pg, cdp, gx, gy, 900); h = await pg.evaluate(HOLD)
    check(not h['ping'] and mid['shown'] and mid['ring'] and not h['ring'] and h.get('off') == 'lifted', f'PING {tag}: a 0.9 s hold on open ground does not ping; the ring was filling and went at the lift', {'mid': mid, 'after': h})
    await pg.wait_for_timeout(700); await pg.evaluate("tw.lastPing = null; tw.lastTouchHold = null")
    await touch(cdp, 'touchStart', [(gx, gy)]); await asyncio.sleep(0.85)
    fill = await pg.evaluate("(() => { const c = document.querySelector('#pingHold .ph-fill'); const r = document.getElementById('pingHold').getBoundingClientRect(); return { shown: !document.getElementById('pingHold').hidden, off: parseFloat(getComputedStyle(c).strokeDashoffset), at: [r.left + r.width / 2, r.top + r.height / 2], color: getComputedStyle(c).stroke }; })()")
    await shot('ping-filling')
    await asyncio.sleep(0.65); h = await pg.evaluate(HOLD); await touch(cdp, 'touchEnd', []); await pg.wait_for_timeout(300)
    check(fill['shown'] and 5 < fill['off'] < 95 and math.hypot(fill['at'][0] - gx, fill['at'][1] - gy) < 3, f'PING {tag}: on the way, a ring round the finger is part filled ({fill["off"]:.0f}% to go at 0.85 s)', fill)
    check(h['ping'] and h['fired'] and h['sent'] and 1150 <= h['at'] <= 1500, f'PING {tag}: a 1.5 s hold on open ground pings, once, at {h.get("at") and round(h["at"])} ms', h)
    await shot('ping-sent')
    await pg.wait_for_timeout(800); await pg.evaluate("tw.lastPing = null; tw.lastTouchHold = null")
    await hold_at(pg, cdp, gx, gy, 1500, jitter=3); h = await pg.evaluate(HOLD)
    check(h['ping'] and h['fired'], f'PING {tag}: a few px of jitter during the hold still pings', h)
    await pg.wait_for_timeout(800); await pg.evaluate("tw.lastPing = null; tw.lastTouchHold = null")
    mid = await hold_at(pg, cdp, gx, gy, 700, then=(gx + 70, gy - 50)); h = await pg.evaluate(HOLD)
    check(not h['ping'] and h.get('off') == 'moved' and mid['ring'] and not h['ring'], f'PING {tag}: held 0.7 s then dragged (a box): the ping is off at the first move past the slop, its ring gone', {'mid': mid, 'after': h})
    await pg.wait_for_timeout(700); await pg.evaluate("tw.lastPing = null; tw.lastTouchHold = null")
    f0 = await pg.evaluate("[tw.main.grab.focus.x, tw.main.grab.focus.z]")
    await touch(cdp, 'touchStart', [(gx, gy)])
    for i in range(1, 16): await touch(cdp, 'touchMove', [(gx + i * 6, gy - i * 4)]); await asyncio.sleep(0.05)
    await asyncio.sleep(1.3); h = await pg.evaluate(HOLD); await touch(cdp, 'touchEnd', []); await pg.wait_for_timeout(300)
    f1 = await pg.evaluate("[tw.main.grab.focus.x, tw.main.grab.focus.z]")
    check(not h['ping'] and math.hypot(f1[0] - f0[0], f1[1] - f0[1]) > 1, f'PING {tag}: a pan that then rests for 1.3 s never pings', {'hold': h, 'pan': [f0, f1]})
    await pg.evaluate(view); await pg.wait_for_timeout(500)

    # ================= a room's label: held, then dragged, moves the room; no ping on the way =================
    await pg.evaluate("tw.spawnRoom('common', 6, 0, 4, 3, 4242)"); await wait(pg, "Object.values(tw.entities()).some(e => e.kind === 'room')", 15000, 'room')
    await pg.evaluate("(() => { const g = tw.main.grab; g.focus.set(40, 0, 7.5); g.yaw = 0; g.pitch = 60; g.dist = 90; g.update(); tw.main.rule = 'free'; })()"); await pg.wait_for_timeout(1500)
    lab = await pg.evaluate("(() => { const l = tw.labelInfo().find(l => l.kind === 'room' && l.visible); if (!l) return null; return { id: l.id, at: [(l.rect[0] + l.rect[2]) / 2, (l.rect[1] + l.rect[3]) / 2] }; })()")
    if lab:
        r0 = await pg.evaluate(f"({{ ...tw.entities()['{lab['id']}'].recipe }})"); await pg.evaluate("tw.lastPing = null; tw.lastTouchHold = null")
        await hold_at(pg, cdp, lab['at'][0], lab['at'][1], 700, then=(lab['at'][0] + 60, lab['at'][1] + 60))
        r1 = await pg.evaluate(f"({{ ...tw.entities()['{lab['id']}'].recipe }})"); h = await pg.evaluate(HOLD)
        check((r1['x'], r1['z']) != (r0['x'], r0['z']) and not h['ping'], f'LABEL {tag}: a room\'s label held 0.7 s then dragged moves the room (as before) and does not ping', {'from': [r0['x'], r0['z']], 'to': [r1['x'], r1['z']], 'hold': h})
    else: check(False, f'LABEL {tag}: a room label on screen')
    check(not errs, f'{tag}: no page errors', errs)
    await br.close()

async def desktop(p, page):
    print('--- a computer, 1280 x 800, the mouse')
    br = await p.chromium.launch(headless=True, args=['--no-sandbox', *GL])
    ctx = await br.new_context(viewport={'width': 1280, 'height': 800}); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    await pg.goto(page); await pg.wait_for_selector('#newCampaign input[name=gm]', timeout=60000)
    await pg.fill('#newCampaign input[name=gm]', 'Harry')
    nm = await pg.query_selector('#newCampaign input[name=name]')
    if nm: await nm.fill('TEST mobileinput desk (throwaway)')
    await pg.click('#newCampaign button'); await wait(pg, 'window.tw && tw.ready && tw.ready()', 60000)
    await pg.evaluate("document.querySelector('.lmcard .lm-x')?.click()")
    await pg.evaluate(f"tw.batch([{{type:'token.create', args:{{id:'{PAWN}', name:'Desk', x:22.5, z:22.5}}}}])"); await wait(pg, f"tw.entities()['{PAWN}'] && tw.sync.pendingCount() === 0", 10000)
    await pg.evaluate("(() => { const g = tw.main.grab; g.focus.set(22.5, 0, 22.5); g.yaw = 0; g.pitch = 55; g.dist = 70; g.update(); tw.main.rule = 'free'; })()"); await pg.wait_for_timeout(800)
    tp = await pg.evaluate("({ hand: document.documentElement.classList.contains('tw-hand'), long: tw.touchPing?.long })")
    check(not tp['hand'] and tp['long'] == 500, 'DESK a computer: no phone layout; the mouse hold is still half a second', tp)
    # the mouse hold on open ground pings at half a second (unchanged)
    gx, gy = 640, 640
    await pg.evaluate("tw.lastPing = null"); await pg.mouse.move(gx, gy); await pg.mouse.down(); await pg.wait_for_timeout(700); await pg.mouse.up(); await pg.wait_for_timeout(300)
    lp = await pg.evaluate("tw.lastPing"); ring = await pg.evaluate("!!tw.touchPing?.ring()")
    check(lp and lp['local'] and not ring, 'DESK holding the mouse still 0.7 s on open ground pings, as before (no finger ring)', lp)
    await pg.wait_for_timeout(700); await pg.evaluate("tw.lastPing = null"); await pg.mouse.move(gx, gy); await pg.mouse.down(); await pg.wait_for_timeout(300); await pg.mouse.up(); await pg.wait_for_timeout(500)
    check(not await pg.evaluate("tw.lastPing"), 'DESK a 0.3 s press is a click: no ping')
    # dragging a selected pawn: the ring rides with it, every frame
    s = await pg.evaluate(SCR(PAWN)); await pg.mouse.click(s['x'], s['y']); await pg.wait_for_timeout(800)
    lk0 = await pg.evaluate(LOOK, PAWN); off0 = [lk0['c'][0] - lk0['p'][0], lk0['c'][1] - lk0['p'][1]]
    await pg.mouse.move(s['x'], s['y']); await pg.mouse.down(); offs = []; vis = []
    for i in range(1, 25):
        await pg.mouse.move(s['x'] + i * 9, s['y'] + i * 4); await pg.wait_for_timeout(40)
        if i % 4 == 0:
            lk = await pg.evaluate(LOOK, PAWN); vis.append(not lk['hidden'])
            offs.append(round(math.hypot(lk['c'][0] - lk['p'][0] - off0[0], lk['c'][1] - lk['p'][1] - off0[1]), 1))
    await pg.mouse.up(); await pg.wait_for_timeout(600)
    moved = await pg.evaluate(f"tw.entities()['{PAWN}'].x") - 22.5
    check(moved > 3 and all(vis) and max(offs) < 4, 'DESK dragging a selected pawn: its ring stays shown and rides with it every frame', {'moved': moved, 'offset drift px': offs, 'shown': vis})
    check(not errs, 'DESK no page errors', errs)
    await br.close()

async def main():
    page = start_local()
    try:
        async with async_playwright() as p:
            await phone(p, page, 412, 915, 'pixel')
            await phone(p, page, 390, 844, 'iphone')
            await phone(p, page, 915, 412, 'pixel')
            await desktop(p, page)
    finally: cleanup()
    n, ok = len(results), sum(results)
    print(f'\nmobileinput: {ok}/{n} passed')
    sys.exit(0 if ok == n else 1)

asyncio.run(main())
