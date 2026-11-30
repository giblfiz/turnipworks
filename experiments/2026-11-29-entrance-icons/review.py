#!/usr/bin/env python3
"""Explicit decisions on the area entrance's blind reads, written into the 10-15 batch's review.json (its way: accepted = the
action or its operation read; learned = the picture is right, the exact option comes from its name on the ring)."""
import json, sys
from pathlib import Path
B = Path(__file__).resolve().parents[1] / '2026-10-15-ring-icons' / 'review.json'
D = {'entrance': ('learned', 'read as "shrink / scale down" (four chevrons converging on the floor oval: the entrance marker\'s own inward chevrons); "area entrance" comes from its name'),
     'entrance.reset': ('learned', 'read as "rotate piece" (the counter-clockwise arrow around the entrance oval; its alternative was "reset to default"); "reset to default spot" comes from its name'),
     'exit.landing': ('accepted', 'read as "drop to ground / snap to surface" (a pawn coming down onto a landing circle): place where they arrive')}
sets = sys.argv[1:] or ['charcoal']
r = json.loads(B.read_text())
for s in sets:
    for k, (st, note) in D.items(): r[f'{s}/{k}'] = {'status': st, 'note': f'2026-11-29 area entrance: {note}'}
B.write_text(json.dumps(r, indent=2) + '\n'); print('review:', len(D) * len(sets))
