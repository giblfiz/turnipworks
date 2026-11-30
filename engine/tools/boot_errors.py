#!/usr/bin/env python3
"""The start-up failure reports (engine/client/index.html "WHY THE GAME'S CODE DID NOT RUN"; client/fog.js "FOG REPORTS").

The page sends them as GETs to /engine/client/__boot-error?k=…, which nginx answers 404 and keeps in its access log
(no server code, nothing stored but the log line: kind, detail, the browser's flags, its user agent and referer).
  sudo python3 engine/tools/boot_errors.py                  every report in /var/log/nginx/access.log* (gz too)
  sudo python3 engine/tools/boot_errors.py --kind why       only the diagnoses (k=why: the cause, the module, the flags)
  sudo python3 engine/tools/boot_errors.py --since 2026-11-29 --host dev
Kinds: code (the game's code did not run; m = what the page saw first), slow-code (25 s and the code never ran),
why (the diagnosis that follows either: m = the cause, bad = more failing modules, imp = import()'s own message,
cdn = whether cdn.jsdelivr.net answers, e = errors before the game ran, f = feature flags, n = modules checked), probe
(?bootprobe=1 on a start that worked), fog (client/fog.js: a worker error, or sight late; on dev also the first sight).
"""
import argparse, datetime, glob, gzip, re, urllib.parse

LINE = re.compile(r'\[(?P<ts>[^\]]+)\] "GET (?P<path>/engine/client/__boot-error\?\S*) HTTP/[^"]*" \d+ \d+ "(?P<ref>[^"]*)" "(?P<ua>[^"]*)"')


def lines(paths):
    for p in sorted(paths):
        op = gzip.open if p.endswith('.gz') else open
        try:
            with op(p, 'rt', errors='replace') as f: yield from f
        except PermissionError: raise SystemExit(f'{p}: run with sudo')


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--logs', default='/var/log/nginx/access.log*'); ap.add_argument('--kind'); ap.add_argument('--since')
    ap.add_argument('--host', choices=['dev', 'prod', 'local'])
    a = ap.parse_args(); since = datetime.datetime.fromisoformat(a.since).date() if a.since else None
    rows = []
    for l in lines(glob.glob(a.logs)):
        m = LINE.search(l)
        if not m: continue
        ts = datetime.datetime.strptime(m['ts'], '%d/%b/%Y:%H:%M:%S %z'); q = dict(urllib.parse.parse_qsl(m['path'].split('?', 1)[1]))
        host = 'local' if '127.0.0.1' in m['ref'] else 'dev' if 'dev.turnipworks' in m['ref'] else 'prod' if 'turnipworks.net' in m['ref'] else m['ref'][:30]
        if (a.kind and q.get('k') != a.kind) or (since and ts.date() < since) or (a.host and host != a.host): continue
        rows.append((ts, host, q, m['ref'], m['ua']))
    rows.sort(key=lambda r: r[0])
    for ts, host, q, ref, ua in rows:
        ad = ' AD' if re.search(r'gclid|gad_source|utm_medium=(video|cpc)', ref) else ''
        print(f"{ts:%m-%d %H:%M:%S} {host:5} k={q.get('k')}{'/' + q['of'] if q.get('of') else ''}{ad}  {q.get('m', '')[:300]}")
        for k in ('bad', 'imp', 'cdn', 'e', 'n', 't', 'f'):
            if q.get(k): print(f'      {k}: {q[k][:400]}')
        print(f'      ua: {ua[:150]}')
    print(f'{len(rows)} reports')


if __name__ == '__main__':
    main()
