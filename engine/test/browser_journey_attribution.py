#!/usr/bin/env python3
"""THE ATTRIBUTION JOURNEY (2026-11-25): one ad visitor, end to end, in real browsers, and the funnel's trace of it.
docs/NETCODE.md "The funnel"; relay/funnel.js journey(); engine/tools/funnel_report.mjs --journey.

  dev:   python3 engine/test/browser_journey_attribution.py --live http://127.0.0.1:8180 --data /var/lib/tw-relay-dev/data
  local: ... browser_journey_attribution.py          (its own relay + site from this checkout, TW_PORTS)

THE PHONE ARRIVAL (2026-11-25; docs/UI.md "The phone arrival"): a phone (Pixel UA, 390 x 844, touch) opens turnipworks.net
from a Google ad (gclid + utm_*, unique per run) → straight into a starter table of its own (the 'campaign' and 'phone' lines
carry the landing, the page id pg_… and the arm) → its first real action (the nudge: the tavern) → the ask: three handoffs,
Email / the share sheet (stubbed: Chrome on Linux has none) / Copy link (hd_… each, each naming the table) → each link
opened on a computer (desktop UA): THAT table, its GM seat; landing.js notes it and sends 'handoff_open' → a player invited
from the computer joins from a second browser → 'played' on the starter table (funnel.js: the GM opened the table and another
human seat joined). Then funnel_report.mjs --journey <gclid> must show ONE path carrying gclid + utm_* through every step
(exit 0 = coherent; complete: every handoff opened on a computer, its table played). (Until 2026-11-25 a front door page,
and the table was started on the computer.)

KEPT OUT OF THE REAL COUNT: every relay call carries X-TW-Test (tw_sandbox), so each line is `test: 'sandbox'`, the mail goes
to the relay's link-mail test-sandbox outbox and never out, and the tables are named "TEST … (throwaway)" and deleted at the
end (the funnel's append-only lines stay, marked). THE COUNTRY: Cloudflare sets CF-IPCountry on the public road; the
box-local door (:8180) passes the header through, so the test sends `cf-ipcountry: US` itself on every relay call (a click id
is kept only for an ad-eligible country).
"""
import argparse, glob, http.server, json, mimetypes, os, re, shutil, subprocess, sys, tempfile, threading, time, urllib.parse, urllib.request
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tests')); import tw_sandbox  # noqa: E402
tw_sandbox.remove_campaigns()

HERE = os.path.dirname(os.path.abspath(__file__)); ENGINE = os.path.dirname(HERE); REPO = os.path.dirname(ENGINE)
TUNER = os.path.join(REPO, 'tools', 'spawn-tuner')
ap = argparse.ArgumentParser(); ap.add_argument('--live'); ap.add_argument('--data')
A = ap.parse_args()
RP, SP = (int(v) for v in os.environ.get('TW_PORTS', '18296,18949').split(','))
RELAY = f'http://127.0.0.1:{RP}'
GL = ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] if os.environ.get('TW_GPU', '1') != '0' else ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
RUN = time.strftime('%m%d%H%M%S')
AD = {'utm_source': 'youtube', 'utm_medium': 'paid', 'utm_campaign': f'journey-{RUN}', 'utm_content': 'film-15c-4x5', 'gclid': f'GCLjourney{RUN}'}
PHONE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
DESK_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
results, procs, tmp = [], [], []
def check(ok, name, detail=''):
    results.append((bool(ok), name)); print(f"  {'ok  ' if ok else 'FAIL'} {name}{' — ' + str(detail)[:300] if detail != '' else ''}", flush=True)

class Site(http.server.BaseHTTPRequestHandler):   # (local mode: the site at /, as turnipworks.net serves it; browser_phone.py's)
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def out(self, code, body=b'', ctype='text/plain'):
        self.send_response(code); self.send_header('Content-Type', ctype); self.send_header('Content-Length', str(len(body))); self.send_header('Cache-Control', 'no-cache'); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if path in ('/', '/engine/client/'):
            s = open(os.path.join(ENGINE, 'client', 'index.html'), encoding='utf-8').read()
            s = s.replace('<head>', '<head>\n<base href="/engine/client/">', 1).replace('content="../../tuner/"', 'content="/look/"').replace('"../../tuner/js/', '"/look/js/')
            return self.out(200, s.encode(), 'text/html; charset=utf-8')
        m = re.match(r'^/look/((?:js|data|assets)/.+|version\.json)$', path)
        if m: f = os.path.join(TUNER, m.group(1))
        elif path.startswith('/engine/'): f = os.path.join(ENGINE, path[len('/engine/'):])
        else: return self.out(404, b'not found')
        f = os.path.realpath(f)
        if not (any(f.startswith(r + os.sep) for r in (os.path.realpath(REPO), os.path.realpath(os.path.join(TUNER, 'assets')))) and os.path.isfile(f)): return self.out(404, b'not found')
        self.out(200, open(f, 'rb').read(), mimetypes.guess_type(f)[0] or 'application/octet-stream')

def start_local():
    data = tempfile.mkdtemp(prefix='tw-journey-'); tmp.append(data)
    env = {**{k: v for k, v in os.environ.items() if not k.startswith(('TW_MAIL', 'TW_SMTP'))}, 'PORT': str(RP), 'DATA_DIR': data, 'ORIENT_API': ''}
    procs.append(subprocess.Popen(['node', os.path.join(ENGINE, 'relay/server.js')], env=env, stdout=open(os.path.join(data, 'relay.log'), 'a'), stderr=subprocess.STDOUT))
    for _ in range(300):
        time.sleep(0.1)
        try: urllib.request.urlopen(f'{RELAY}/health', timeout=1); break
        except Exception: pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', SP), Site); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return data

def cleanup():
    for pr in procs:
        pr.terminate()
        try: pr.wait(5)
        except Exception: pr.kill()
    for d in tmp: shutil.rmtree(d, ignore_errors=True)

def main():
    live = A.live.rstrip('/') if A.live else None
    data = A.data if live else start_local()
    origin = live or f'http://127.0.0.1:{SP}'
    evf = os.path.join(data, 'funnel', 'events.jsonl')
    def events():
        try: return [json.loads(l) for l in open(evf) if l.strip()]
        except Exception: return []
    sbx = os.path.join(data, 'linkmail', 'test-sandbox', tw_sandbox.SID)
    def outbox(): return [json.load(open(f)) for f in sorted(glob.glob(os.path.join(sbx, 'outbox', '*.json')))]
    def here(link):   # a handoff link, opened on this site (the mail names https://dev.turnipworks.net/; the box-local door is the same server)
        q = urllib.parse.urlsplit(link).query
        return origin + '/?' + q + ('' if live else '&relay=' + urllib.parse.quote(RELAY, safe=''))
    n0 = len(events())
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required', *GL])
        def relay_route(route):   # every relay call: the sandbox, and the country Cloudflare would have set
            req = route.request; h = {**req.headers, 'cf-ipcountry': 'US', 'x-tw-test': tw_sandbox.SID}
            if req.method == 'POST' and re.search(r'/campaigns(\?|$)', req.url):
                r = route.fetch(headers=h)
                try:
                    b = r.json(); tw_sandbox._made.append((req.url.rsplit('/campaigns', 1)[0], b['campaign'], b['token'], 'TEST journey (throwaway)'))
                except Exception: pass
                return route.fulfill(response=r)
            route.continue_(headers=h)
        def ctx_page(phone, init=None):
            kw = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=PHONE_UA) if phone else dict(viewport={'width': 1280, 'height': 800}, device_scale_factor=1, user_agent=DESK_UA)
            ctx = browser.new_context(**kw, permissions=['clipboard-read', 'clipboard-write'])
            if init: ctx.add_init_script(init)
            pg = ctx.new_page(); pg.set_default_timeout(90000); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)[:200]))
            pg.route(tw_sandbox.LINKMAIL, relay_route); pg.route(re.compile(r'/campaigns(\?|$)'), relay_route)
            if not live: tw_sandbox.proxy(pg, 'http://127.0.0.1:8096')
            return ctx, pg
        def shut(ctx):   # (routes still in flight when a context closes raise in Playwright: let them go quietly first)
            for x in [*ctx.pages, ctx]:
                try: x.unroute_all(behavior='ignoreErrors')
                except Exception: pass
            try: ctx.close()
            except Exception: pass
        def wait_for(fn, t=10, pg=None):
            t0 = time.time()
            while time.time() - t0 < t:
                v = fn()
                if v: return v
                if pg: pg.wait_for_timeout(200)
                else: time.sleep(0.2)
            return fn()
        print(f'the attribution journey: {origin}  (gclid {AD["gclid"]}, utm_campaign {AD["utm_campaign"]}, sandbox {tw_sandbox.SID})')
        # ---------- J1: the phone, from the ad: straight into a table of its own ----------
        pctx, ph = ctx_page(True, init="navigator.share = async (d) => { window.__shared = d; };")
        ph.goto(origin + '/?' + urllib.parse.urlencode({**AD, **({} if live else {'relay': RELAY})}))
        ph.wait_for_function('window.twPhone && window.twPhone.pg && window.tw && tw.ready && tw.ready() && tw.loaded()', timeout=180000)
        PG = ph.evaluate('window.twPhone.pg'); C = ph.evaluate('tw.sync.campaign.id')
        pl = wait_for(lambda: [e for e in events()[n0:] if e.get('ev') == 'phone' and e.get('pg') == PG], 8, ph)
        L = (pl[0].get('landing') or {}) if pl else {}
        check(pl and all(L.get(k) == v for k, v in AD.items()) and L.get('click') == 'google' and pl[0].get('test') == 'sandbox' and pl[0].get('country') == 'US' and pl[0].get('c') == C, f'J1 the phone from the ad: its own table {C}; one "phone" line {PG} with gclid + utm_*, US, sandbox', pl)
        cl0 = next((e for e in events()[n0:] if e.get('ev') == 'campaign' and e.get('c') == C), None)
        check(cl0 and cl0.get('starter') == 'phone' and cl0.get('pg') == PG and all(((cl0.get('landing') or {}).get(k)) == v for k, v in AD.items()), 'J1b the starter table\'s "campaign" line carries the page id, gclid + utm_*', cl0)
        # ---------- J2: the moment, then the three handoffs ----------
        ph.wait_for_selector('#starterNudge', state='visible', timeout=30000); ph.tap('#starterNudge')
        ph.wait_for_function("window.twPhone.stage === 'ask' || document.getElementById('pill').classList.contains('ask')", timeout=20000)
        def ask():
            if ph.evaluate("window.twPhone.stage !== 'ask'"): ph.tap('#pill'); ph.wait_for_function("window.twPhone.stage === 'ask'")
        ask(); ph.tap('#shEmail'); ph.fill('#shAddr', 'fixture@example.invalid'); ph.tap('#shMail button[type=submit]')
        ph.wait_for_function("window.twPhone.handed === 'email'", timeout=30000)
        mail = (outbox() or [None])[-1]; link_e = (re.findall(r'https?://\S+#s=\S+', mail['text']) or [''])[0] if mail else ''
        h_e = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(link_e).query)).get('tw_handoff', '')
        check(mail and h_e and all(f'{k}={urllib.parse.quote_plus(v)}' in link_e for k, v in AD.items()) and '#s=' in link_e, f'J2a Email: the mail (test-sandbox outbox, never sent) carries the table\'s GM link, gclid + utm_* and {h_e}', link_e[:200])
        ask(); ph.tap('#shShare'); ph.wait_for_function("window.twPhone.handed === 'share'", timeout=10000)
        link_s = ph.evaluate('window.__shared.url'); h_s = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(link_s).query)).get('tw_handoff', '')
        ask(); ph.tap('#shCopy'); ph.wait_for_function("window.twPhone.handed === 'copy'", timeout=10000)
        link_c = ph.evaluate('navigator.clipboard.readText()'); h_c = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(link_c).query)).get('tw_handoff', '')
        HS = {'email': h_e, 'share': h_s, 'copy': h_c}
        lines = wait_for(lambda: (lambda hl: hl if len(hl) == 3 else None)([e for e in events() if e.get('ev') == 'handoff' and e.get('h') in HS.values()]), 8, ph) or []
        check(len(lines) == 3 and all(e.get('pg') == PG and e.get('c') == C and e.get('test') == 'sandbox' and all((e.get('landing') or {}).get(k) == v for k, v in AD.items()) for e in lines) and sorted(e.get('via') for e in lines) == ['copy', 'email', 'share'],
              'J2b three "handoff" lines (email, share, copy), each with the page id, the table, gclid + utm_*, sandbox', [(e.get('via'), e.get('h')) for e in lines])
        check(not ph.errs, 'J2c no page errors on the phone', ph.errs)
        shut(pctx)
        # ---------- J3-J4: each link on a computer → that table, its GM ----------
        dk_keep = None
        for via, link in (('email', link_e), ('share', link_s), ('copy', link_c)):
            h = HS[via]
            dctx, dk = ctx_page(False)
            frag = urllib.parse.urlsplit(link).fragment
            dk.goto(here(link) + '#' + frag); dk.wait_for_function('window.tw && tw.ready && tw.ready()', timeout=120000)
            note = dk.evaluate("JSON.parse(localStorage.getItem('tw.landing') || 'null')") or {}
            opened = wait_for(lambda: [e for e in events() if e.get('ev') == 'handoff_open' and e.get('h') == h], 8, dk)
            check(note.get('handoff') == h and all(note.get(k) == v for k, v in AD.items()) and 'gclid' not in dk.url and len(opened or []) == 1 and opened[0].get('device') == 'desktop' and opened[0].get('test') == 'sandbox',
                  f'J3 {via}: the link on a computer: the note keeps {h}, gclid, utm_*; one "handoff_open" (desktop, sandbox)', (note, opened))
            got = dk.evaluate("({ c: tw.sync.campaign.id, gm: tw.gm(), start: !document.getElementById('start').hidden })")
            check(got['c'] == C and got['gm'] and not got['start'], f'J4 {via}: the computer is in THE table made on the phone, as its GM (no start form)', got)
            if via == 'copy': dk_keep = (dctx, dk)
            else: shut(dctx)
        # ---------- J5: a player joins from a second browser → played ----------
        dctx, dk = dk_keep
        tok = dk.evaluate("tw.createSeat({ kind: 'human', role: 'player', name: 'Pat', color: '#33aa77', placeholder: false })")
        inv = dk.evaluate('t => tw.inviteLink(t)', tok) if tok else ''
        if inv and not live and 'relay=' not in inv: inv = inv.replace('#', ('&' if '?' in inv else '?') + 'relay=' + urllib.parse.quote(RELAY, safe='') + '#', 1)
        pctx2, pp = ctx_page(False)
        if inv: pp.goto(inv); wait_for(lambda: pp.evaluate('!!(window.tw && tw.ready && tw.ready())'), 90, pp)
        played = wait_for(lambda: next((e for e in events() if e.get('ev') == 'played' and e.get('c') == C), None), 20, dk)
        check(played and all(((played.get('landing') or {}).get(k)) == v for k, v in AD.items()), f'J5 a player joined from a second browser: "played" on the starter table {C}, with the ad\'s landing', played)
        shut(pctx2); shut(dctx)
        browser.close()
    # ---------- J6: the trace ----------
    cli = os.path.join(ENGINE, 'tools', 'funnel_report.mjs')
    r = subprocess.run(['node', cli, '--data', data, '--journey', AD['gclid']], capture_output=True, text=True)
    print('\n$ node engine/tools/funnel_report.mjs ' + ('--dev' if data == '/var/lib/tw-relay-dev/data' else '--data ' + data) + f" --journey {AD['gclid']}\n" + r.stdout + r.stderr)
    J = json.loads(subprocess.run(['node', cli, '--data', data, '--journey', AD['gclid'], '--json'], capture_output=True, text=True).stdout or '{}')
    check(r.returncode == 0 and J.get('coherent') and J.get('complete') and len(J.get('phones', [])) == 1 and len(J['phones'][0]['handoffs']) == 3 and (J['phones'][0].get('starter') or {}).get('played'), 'J6 funnel_report --journey <gclid>: ONE path, its starter table played, three handoffs, coherent and complete', {k: J.get(k) for k in ('coherent', 'complete', 'lost', 'gaps')})
    ours = [e for e in events()[n0:] if e.get('pg') == PG or e.get('h') in HS.values() or (e.get('c') and e.get('c') in {t['c'] for x in J.get('phones', [{}])[0].get('handoffs', []) for t in x['tables']})]
    check(ours and all(e.get('test') == 'sandbox' for e in ours if e.get('ev') in ('phone', 'phone_step', 'handoff', 'handoff_open', 'campaign')), f'J7 every line the journey wrote is marked test (sandbox): {len(ours)} lines', [e.get('ev') for e in ours if e.get('ev') in ('phone', 'phone_step', 'handoff', 'handoff_open', 'campaign') and e.get('test') != 'sandbox'])
    R = json.loads(subprocess.run(['node', cli, '--data', data, '--json', '--days', '2'], capture_output=True, text=True).stdout or '{}')
    X = R.get('excluded', {})
    check(X.get('sandbox', 0) >= 1 and X.get('phone sandbox', 0) >= 1 and X.get('handoff sandbox', 0) >= 3, 'J8 and the ordinary report leaves the journey out (its starter table, its phone and its three handoffs under "left out: sandbox")', X)

try: main()
finally: cleanup()
n = sum(1 for r in results if r[0])
print(f'journey: {n}/{len(results)} checks passed')
sys.exit(0 if n == len(results) and results else 1)
