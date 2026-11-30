#!/usr/bin/env python3
"""Explicit decisions on the area exits' blind reads, written into the 10-15 batch's review.json (its way: accepted = the
action or its operation read; learned = the picture is right, the exact option comes from its name on the ring)."""
import json, sys
from pathlib import Path
B = Path(__file__).resolve().parents[1] / '2026-10-15-ring-icons' / 'review.json'
D = {'exit.relink': ('accepted', 'read as "link transition/exit to a location on another map"'), 'exit.new': ('accepted', 'read as "add/create a doorway transition link"'),
     'exit.ask': ('accepted', 'read as "set or trigger a travel prompt on a transition"'), 'exit.twoway': ('accepted', 'read as "two-way link"'), 'exit.oneway': ('accepted', 'read as "one-way transition (no return path)"'),
     'exit.unlink': ('accepted', 'read as "unlink"'), 'exit.use.locked': ('accepted', 'read as a lock on it'), 'exit.use.all': ('learned', 'read as a party transition; "everyone may use it" comes from its name'),
     'exit.use.gm': ('learned', 'read as the GM screen; "only the GM" comes from its name'), 'exit.goto': ('learned', 'read as "focus view"; the far end comes from its name'),
     'pawn.exit': ('learned', 'read as "move piece" (a pawn on the exit arrow); "go by the exit" comes from its name'),
     **{f'exit.tint.{t}': ('learned', 'read as an arrow of that colour; the tint is the point, named on the ring') for t in ('slate', 'sage', 'sand', 'rose', 'lilac', 'steel')}}
sets = sys.argv[1:] or ['charcoal']
r = json.loads(B.read_text())
for s in sets:
    for k, (st, note) in D.items(): r[f'{s}/{k}'] = {'status': st, 'note': f'2026-11-29 area exits: {note}'}
B.write_text(json.dumps(r, indent=2) + '\n'); print('review:', len(D) * len(sets))
