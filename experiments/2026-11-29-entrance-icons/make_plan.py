#!/usr/bin/env python3
"""The area entrance's ring pictures (2026-11-29): every area has exactly one ENTRANCE, a GM-only translucent slate circle
on the floor with chevrons pointing INWARD (where pawns sent to the area without a spot arrive); a one-way exit may also
have its own LANDING circle in the destination area. A copy of experiments/2026-11-29-exit-icons/make_plan.py: the
2026-10-29 round-3 prompt template, word for word, only the metaphor differs; three of our own charcoal icons as style
references. Writes plan.json, audit.json and aliases.json for gen.py / package.py / blind.py."""
import json
from pathlib import Path
HERE = Path(__file__).resolve().parent
TEMPLATE = json.loads((HERE.parent / '2026-10-29-ring-attack-target/plan-round3.json').read_text())['pictures'][0]['prompt']
OLD = TEMPLATE.split('pictogram: ')[1].split(' Heroic hand-painted')[0]
CIRCLE = 'ONE broad flat translucent slate-blue circle lying on the floor, seen from slightly above as a wide oval'
PICS = {
    'entrance': ('Area entrance', 'log-in', f'{CIRCLE} (the table\'s area-entrance marker), with FOUR thick ivory chevrons around it, left, right, top and bottom, ALL pointing INWARD at its centre: where arrivals come in. The opposite of an arrow pointing out.'),
    'entrance.reset': ('Reset to default spot', 'rotate-ccw', f'{CIRCLE} (the table\'s area-entrance marker) with small inward-pointing ivory chevrons on it, and ONE thick ivory counter-clockwise curved arrow wrapping three quarters around it: put the entrance back on its home spot.'),
    'exit.landing': ('Place where they arrive', 'map-pin', f'{CIRCLE} (a landing spot), with ONE muted-teal pawn (round head, bell body) dropping straight down onto its centre from above, TWO short ivory vertical motion streaks above the pawn: place where travellers arrive.'),
}
REFS = {'charcoal': ['tools/spawn-tuner/assets/ui-icons/charcoal/pawn.travel.webp', 'tools/spawn-tuner/assets/ui-icons/charcoal/thing.replace.webp', 'tools/spawn-tuner/assets/ui-icons/charcoal/edit.resize.webp'],
        'parchment': ['tools/spawn-tuner/assets/ui-icons/parchment/pawn.travel.webp', 'tools/spawn-tuner/assets/ui-icons/parchment/thing.replace.webp', 'tools/spawn-tuner/assets/ui-icons/parchment/edit.resize.webp']}
# the commands each picture serves; the picture's own id is also an action, so app.paintedIcon('<picture id>') resolves
# (the manifest is keyed by action, and paintedIcon looks up manifest.actions[id])
ACTIONS = {'entrance': ['area.entrance', 'area.arrival', 'exit.landing.entrance', 'entrance'], 'entrance.reset': ['entrance.reset'],
           'exit.landing': ['exit.landing.place', 'exit.landing']}
pics = []
for s in ('charcoal', 'parchment'):
    for i, (title, icon, met) in PICS.items():
        prompt = TEMPLATE.replace(OLD, met)
        if s == 'parchment': prompt = prompt.replace('dark charcoal circular ground, quiet thin slate rim', 'pale warm parchment circular ground, thin antique brass rim')
        pics.append({'id': i, 'title': title, 'actions': ACTIONS.get(i, [i]), 'set': s, 'alt': 0, 'metaphor': met, 'prompt': prompt, 'category': 'object',
                     'source': f'experiments/2026-11-29-entrance-icons/sources/{s}--{i}.png', 'references': REFS[s]})
(HERE / 'plan.json').write_text(json.dumps({'pictures': pics}, indent=1))
TITLES = {'area.entrance': 'Area entrance', 'area.arrival': 'Move the area entrance here', 'exit.landing.entrance': 'Use the area entrance',
          'exit.landing.place': 'Place where they arrive', 'entrance.reset': 'Reset to default spot'}
(HERE / 'audit.json').write_text(json.dumps({'missing': [{'id': a, 'title': TITLES.get(a, t), 'icon': c} for i, (t, c, _) in PICS.items() for a in ACTIONS.get(i, [i])]}, indent=1))
(HERE / 'aliases.json').write_text(json.dumps({}, indent=1))
print(len(pics), 'pictures')
