#!/usr/bin/env python3
"""The area exits' ring and Build pictures (2026-11-29; Harry on dev: every new exit control needs a proper graphical icon
in the house ring-icon style, "Leads to is just a little linky thing"). The 2026-10-29 round-3 prompt template, word for
word, only the metaphor differs; three of our own charcoal icons as style references. Writes plan.json, audit.json and
aliases.json for gen.py / package.py / blind.py (copies of that folder's gen3 / package3 / blind3)."""
import json
from pathlib import Path
HERE = Path(__file__).resolve().parent
TEMPLATE = json.loads((HERE.parent / '2026-10-29-ring-attack-target/plan-round3.json').read_text())['pictures'][0]['prompt']
OLD = TEMPLATE.split('pictogram: ')[1].split(' Heroic hand-painted')[0]
ARROW = 'a broad flat translucent slate-blue arrow lying on the floor (the table\'s area-exit marker)'
TINTS = {'slate': 'muted slate blue', 'sage': 'muted sage green', 'sand': 'warm sand yellow', 'rose': 'dusty rose', 'lilac': 'soft lilac violet', 'steel': 'cool steel grey'}
PICS = {
    'exit.relink': ('Leads to…', 'link', f'{ARROW.capitalize()} at the lower left pointing up and right, its tip touching ONE small folded teal map with ONE red pin in it at the upper right: choose where this exit leads.'),
    'exit.': ('Exit settings', 'log-out', f'{ARROW.capitalize()} pointing right, with ONE chunky ochre cogwheel overlapping its lower right corner: the settings of an area exit.'),
    'exit.new': ('Exit to an area', 'log-out', f'{ARROW.capitalize()} pointing right toward ONE small teal doorway arch, with ONE bold ivory plus sign above the arrow: add a way out to another area.'),
    'exit.ask': ('Ask first', 'hand', f'{ARROW.capitalize()} pointing right, with ONE plump ivory speech bubble holding three dark dots floating above it: ask before going.'),
    'exit.oneway': ('One-way', 'arrow-up', 'ONE thick ivory arrow pointing right on top; below it ONE smaller faded slate arrow pointing left with ONE thick red diagonal slash across it: one way only, no way back.'),
    'exit.twoway': ('Two-way', 'refresh-cw', 'TWO thick parallel arrows pointing in opposite directions, the ivory one on top pointing right and the ochre one below pointing left, a small teal doorway arch at each end: there and back.'),
    'exit.use.all': ('Everyone may use it', 'users', f'THREE small muted-teal pawns standing side by side on {ARROW}: everyone may use it.'),
    'exit.use.gm': ('Only the GM may use it', 'shield', f'ONE tall three-panel ochre wooden game master\'s screen standing behind {ARROW}: only the game master may use it.'),
    'exit.use.locked': ('Locked', 'lock', f'ONE stout iron padlock with a brass keyhole plate, closed, resting on the middle of {ARROW}: this exit is locked.'),
    'exit.goto': ('Go to the other end', 'map-pin', f'ONE brass spyglass pointing along {ARROW} toward ONE small teal doorway arch in the distance at the upper right: look at the other end.'),
    'exit.unlink': ('Unlink', 'x', 'ONE thick iron chain of three links broken in the middle, the two halves pulled apart with a clear red gap between them: unlink.'),
    'pawn.exit': ('Go by the exit', 'log-out', f'ONE muted-teal pawn (round head, bell body) standing on {ARROW}, ONE short ivory motion swoosh behind it: this pawn goes by the exit.'),
    **{f'exit.tint.{k}': (f'Tint: {k}', 'droplet', f'ONE broad flat floor arrow pointing right, painted entirely in {c}, crisp pale outline, nothing else: an exit marker of this tint.') for k, c in TINTS.items()},
}
REFS = {'charcoal': ['tools/spawn-tuner/assets/ui-icons/charcoal/pawn.travel.webp', 'tools/spawn-tuner/assets/ui-icons/charcoal/thing.replace.webp', 'tools/spawn-tuner/assets/ui-icons/charcoal/edit.resize.webp'],
        'parchment': ['tools/spawn-tuner/assets/ui-icons/parchment/pawn.travel.webp', 'tools/spawn-tuner/assets/ui-icons/parchment/thing.replace.webp', 'tools/spawn-tuner/assets/ui-icons/parchment/edit.resize.webp']}
# the commands each picture serves (2026-11-29: the settings split into Where it goes / Who can use it / Colour; a
# list's own button shares a member's picture in another arc, the 10-15 sharing rule; the old one-list cog is unused)
ACTIONS = {'exit.relink': ['exit.relink', 'exit.where.'], 'exit.': [], 'exit.oneway': ['exit.where.oneway'], 'exit.twoway': ['exit.where.twoway'],
           'exit.goto': ['exit.where.goto'], 'exit.unlink': ['exit.where.unlink'], 'exit.use.all': ['exit.who.all', 'exit.who.'], 'exit.use.gm': ['exit.who.gm'],
           'exit.use.locked': ['exit.who.locked'], 'exit.ask': ['exit.who.ask'], 'exit.tint.slate': ['exit.tint.slate', 'exit.tint.']}
pics = []
for s in ('charcoal', 'parchment'):
    for i, (title, icon, met) in PICS.items():
        prompt = TEMPLATE.replace(OLD, met)
        if s == 'parchment': prompt = prompt.replace('dark charcoal circular ground, quiet thin slate rim', 'pale warm parchment circular ground, thin antique brass rim')
        pics.append({'id': i, 'title': title, 'actions': ACTIONS.get(i, [i]), 'set': s, 'alt': 0, 'metaphor': met, 'prompt': prompt, 'category': 'object',
                     'source': f'experiments/2026-11-29-exit-icons/sources/{s}--{i}.png', 'references': REFS[s]})
(HERE / 'plan.json').write_text(json.dumps({'pictures': pics}, indent=1))
TITLES = {'exit.where.': 'Where it goes', 'exit.who.': 'Who can use it', 'exit.tint.': 'Colour', 'exit.who.hide': 'Hidden from players / Shown to players'}
(HERE / 'audit.json').write_text(json.dumps({'missing': [{'id': a, 'title': TITLES.get(a, t), 'icon': c} for i, (t, c, _) in PICS.items() for a in ACTIONS.get(i, [i])] + [{'id': 'exit.who.hide', 'title': TITLES['exit.who.hide'], 'icon': 'eye-off'}]}, indent=1))
(HERE / 'aliases.json').write_text(json.dumps({'exit.who.hide': 'thing.hide'}, indent=1))
print(len(pics), 'pictures')
