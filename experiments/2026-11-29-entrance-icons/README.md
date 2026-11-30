# Area entrance icons (2026-11-29)

Every area has exactly one ENTRANCE: a GM-only translucent slate circle on the floor with chevrons pointing INWARD
(where pawns sent to the area without a specific spot arrive); a one-way exit may also have its own LANDING circle in
the destination area. Three pictures in the house ring style, made exactly the area-exits way
(experiments/2026-11-29-exit-icons, itself the 2026-10-29 round-3 way): that folder copied, only the pictures changed.

- `make_plan.py` writes `plan.json`: 3 pictures x 2 sets (charcoal, parchment), the round-3 prompt template word for
  word, only the metaphor differs, the same three charcoal / parchment style references. `actions`:
  `entrance` -> area.entrance, area.arrival, exit.landing.entrance (and `entrance` itself);
  `entrance.reset` -> entrance.reset; `exit.landing` -> exit.landing.place (and `exit.landing` itself). The picture id
  is also an action so `app.paintedIcon('<picture id>')` resolves (paintedIcon reads manifest.actions[id]).
- `gen.py`, `run_batches.sh`: Codex's built-in image tool, `-m gpt-6-astra`, one session at a time; parchment pictures
  are EDITS of the accepted charcoal ones. Codex transcripts git-ignored.
- `package.py`: the 10-15 `process.py prepare()`: native alpha, fifteen sizes, lossless WebP into
  tools/spawn-tuner/assets/ui-icons/<set>/ (git-ignored), provenance, the 10-15 plan / inventory, manifest.json.
- `blind.py`: Gemini via agy-run: set match (checks/match-*) and blind 31 px reads (checks/blind-*); `review.py`
  writes the decisions into the 10-15 review.json.
- Spend: $0 (Codex and Gemini on subscriptions; no fal, no RunPod).

Results (2026-11-29). Set match (checks/match-*): 6/6 YES, both sets. Blind 31 px reads (checks/blind-*), the same in both
sets: entrance "Shrink / scale down" (learned: the inward chevrons read as contracting out of context), entrance.reset
"Rotate piece" (learned; Gemini's alternative was "reset to default"), exit.landing "Drop to ground / snap to surface"
(accepted). Charcoal session charcoal-b1-t1 painted all three (entrance on its 2nd try: the 1st drew full arrows) and
then hit a ChatGPT Codex usage-limit error before saving; the unmodified outputs were copied from
~/.codex/generated_images byte for byte (see sources/*.json `note`). The limit was transient: the parchment session
right after ran clean.
