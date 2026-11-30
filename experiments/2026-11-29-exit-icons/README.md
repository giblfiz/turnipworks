# Area exit icons (2026-11-29)

Harry on dev: every new area-exit control needs a proper graphical icon in the house ring style ("Leads to is just a
little linky thing"). Made the 2026-10-29 round-3 way (experiments/2026-10-29-ring-attack-target), copied, not reinvented:

- `make_plan.py` writes `plan.json`: 18 pictures x 2 sets (charcoal, the house ring's set; parchment), the round-3 prompt
  template word for word, only the metaphor differs, three of our own charcoal / parchment icons as style references.
  `actions` maps each picture to the commands it serves (the settings split into Where it goes / Who can use it / Colour;
  a list's own button shares a member's painting in another arc). The single "Exit settings" cog (`exit.`) was painted
  and then left unused when Harry split the settings. `aliases.json`: Hidden from players shares the eye's painting.
- `gen.py` (round 3's gen3.py): Codex's built-in image tool, `-m gpt-6-astra` (gpt-6.2-sol, the config default, is refused
  on the ChatGPT login), one session at a time (`run_batches.sh`: four at once hit 429 Too Many Requests).
  Parchment pictures are EDITS of the accepted charcoal ones. Codex transcripts are git-ignored (logs/*.codex.txt).
- `package.py` (round 3's package3.py): the 10-15 `process.py prepare()`: native alpha, the fifteen sizes, lossless WebP
  into tools/spawn-tuner/assets/ui-icons/<set>/ (git-ignored), provenance, the 10-15 plan / inventory, manifest.json.
- `blind.py` (round 3's blind3.py), Gemini through agy-run: set match (checks/match-*): 34/34 YES, both sets.
  Blind 31 px reads (checks/blind-*): `review.py` writes the decisions into the 10-15 review.json: accepted where the
  action read (Leads to, Area exit, Ask first, One-way, Two-way, Unlink, Locked), learned where the picture is right and
  the exact option comes from its name (Everyone, GM only, Go to the other end, Go by the exit, the six tints).
- Spend: $0 (Codex and Gemini on subscriptions; no fal, no RunPod).
