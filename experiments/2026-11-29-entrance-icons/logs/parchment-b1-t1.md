# parchment-b1-t1

Completed 2026-11-29 (America/Los_Angeles). Built-in image_gen edits only. All calls passed the matching charcoal source plus all three named parchment style references. No pixel post-processing. Final prompts and reference paths are recorded in each PNG's .json sidecar.

## Attempts and QA

| Icon | Try | Outcome | Corner alpha | Centre alpha |
|---|---|---|---|---|
| entrance | 1 | Rejected palette: ivory faces retained with slate outlines; retried for full slate chevrons | 0,0,0,0 | 252 |
| entrance | 2 | Selected: four thick slate chevrons pointing inward at blue oval | 0,0,0,0 | 252 |
| entrance.reset | 1 | Rejected palette: ivory reset arrow retained; retried for slate arrow | 0,0,0,0 | 253 |
| entrance.reset | 2 | Selected: slate counter-clockwise arrow surrounding oval and four small ivory chevrons | 0,0,0,0 | 253 |
| exit.landing | 1 | Selected: teal pawn above blue oval; two dark slate motion streaks | 0,0,0,0 | 253 |

Opened and visually inspected every generated result. Selected images have one parchment circular badge, brass rim, matte painted surfaces, upper-left lighting, and no text or extra symbols. Composition and relative placement visually follow the corresponding charcoal originals; exact pixel-level geometry identity is not claimed for generative edits. Thick silhouettes and contrast were assessed for 31-pixel readability; no resized raster was created, consistent with the no-resizing instruction.

All final PNGs are 1254 × 1254. PIL alpha checks passed. Copies were verified byte-identical to their original generated files with SHA-256.

## Final files

- Final: `experiments/2026-11-29-entrance-icons/sources/parchment--entrance.png`
  - Sidecar: `experiments/2026-11-29-entrance-icons/sources/parchment--entrance.png.json`
  - Selected original: `~/.codex/generated_images/01a22a76-f5dd-7111-bc2a-4cb21d5dd3b5/exec-d7e37e4b-fa9c-47a4-b9f6-b8c8ccc76abd.png`
- Final: `experiments/2026-11-29-entrance-icons/sources/parchment--entrance.reset.png`
  - Sidecar: `experiments/2026-11-29-entrance-icons/sources/parchment--entrance.reset.png.json`
  - Selected original: `~/.codex/generated_images/01a22a76-f5dd-7111-bc2a-4cb21d5dd3b5/exec-8172fc21-5830-41c8-a10f-65001a0b9c3d.png`
- Final: `experiments/2026-11-29-entrance-icons/sources/parchment--exit.landing.png`
  - Sidecar: `experiments/2026-11-29-entrance-icons/sources/parchment--exit.landing.png.json`
  - Selected original: `~/.codex/generated_images/01a22a76-f5dd-7111-bc2a-4cb21d5dd3b5/exec-ce0f0b04-47ea-4286-804e-f37cbda14d27.png`

## Rejected originals

- entrance try 1: ~/.codex/generated_images/01a22a76-f5dd-7111-bc2a-4cb21d5dd3b5/exec-5802c113-a784-449b-ac82-ef381de24ab0.png
- entrance.reset try 1: ~/.codex/generated_images/01a22a76-f5dd-7111-bc2a-4cb21d5dd3b5/exec-5435f709-29ff-4c46-9cae-c6755a79cfd5.png

