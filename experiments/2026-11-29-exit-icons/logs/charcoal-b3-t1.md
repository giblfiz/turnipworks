# charcoal-b3-t1 generation log

Written: 2026-11-29T16:44:04.366295

Built-in image_gen only. Each call received the corresponding brief prompt verbatim and all three named style references. No edit source. Selected PNGs copied without pixel changes; SHA-256 equality checked against original generated files. No resizing, recolouring, masking, or background removal.

## Attempts

### exit.use.gm — try 1
- Original: `~/.codex/generated_images/01a229e3-ef2e-7a80-ac59-d5cb10863de0/exec-cd64b094-5d5b-4144-89f4-5e65cdf63054.png`
- Opened and visually inspected the generated image. Dimensions: 1254 × 1254. Corner alphas: [0, 0, 0, 0]. Centre alpha: 252.
- Selected. Three ochre panels behind a slate-blue floor arrow; clear subject, no extra symbols or text.

### exit.use.locked — try 1
- Original: `~/.codex/generated_images/01a229e3-ef2e-7a80-ac59-d5cb10863de0/exec-7fbed7ff-6eb1-41f4-8940-1ecd012acba8.png`
- Opened and visually inspected the generated image. Dimensions: 1254 × 1254. Corner alphas: [0, 0, 0, 0]. Centre alpha: 253.
- Selected. Closed chunky iron padlock, brass keyhole plate, on floor arrow; clear subject, no extra symbols or text.

### exit.goto — try 1
- Original: `~/.codex/generated_images/01a229e3-ef2e-7a80-ac59-d5cb10863de0/exec-9087f337-8918-4a07-94a4-66090c89aeec.png`
- Opened and visually inspected the generated image. Dimensions: 1254 × 1254. Corner alphas: [0, 0, 0, 0]. Centre alpha: 253.
- Rejected for direction: large objective lens faces lower left, away from upper-right doorway.

### exit.goto — try 2
- Original: `~/.codex/generated_images/01a229e3-ef2e-7a80-ac59-d5cb10863de0/exec-4eccec56-7cb5-4982-a359-80de6e265418.png`
- Opened and visually inspected the generated image. Dimensions: 1254 × 1254. Corner alphas: [0, 0, 0, 0]. Centre alpha: 253.
- Rejected: repeats reversed spyglass direction.

### exit.goto — try 3
- Original: `~/.codex/generated_images/01a229e3-ef2e-7a80-ac59-d5cb10863de0/exec-40f28ef2-614b-4c9d-94a3-3d7d4fa8b0a6.png`
- Opened and visually inspected the generated image. Dimensions: 1254 × 1254. Corner alphas: [0, 0, 0, 0]. Centre alpha: 253.
- Selected as best available after the three-try limit: clear separation and readable spyglass/arrow/arch, but objective still faces away from doorway. Subject direction check fails.

## Visual QA

All outputs have one charcoal circular badge, slate rim, matte painted bevels, upper-left lighting, and the warm ochre/brass and muted blue/teal palette. The rim is somewhat broader and simpler than the references. No lettering, numbers, watermark, decorative flourishes, or extra subjects were observed. GM screen and lock silhouettes are thick and simple. The spyglass image is recognizable but fails the requested viewing direction; no attempt fully passed, so try 3 is retained as required.

Literal 31-pixel display verification remains unverified: attempted browser-only display scaling (without modifying PNGs) with Playwright Chromium, then with --no-zygote/--single-process. Both launches failed under the filesystem/process sandbox with sandbox_host_linux.cc:41, shutdown: Operation not permitted. No preview image was produced. Full-size visual assessment suggests the main silhouettes will remain legible, but that is not a completed 31-pixel check.

## Final files

- PNG: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.use.gm.png`
  Metadata: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.use.gm.png.json`
  SHA-256: `5d4945b76ff46f3c96053fa3731d4c8499bda4a832d6f2e321bce37e409ac00b`
- PNG: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.use.locked.png`
  Metadata: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.use.locked.png.json`
  SHA-256: `2216a6f1db470ea36c4c5e200f79500890aa39513469250803f9a409572ba4a7`
- PNG: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.goto.png`
  Metadata: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.goto.png.json`
  SHA-256: `e0d9305efc8766df3739087bdf831df0df99c126297bff3f6587913489dccfbc`
