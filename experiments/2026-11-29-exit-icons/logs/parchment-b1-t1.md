# Parchment batch parchment-b1-t1

Generated 2026-11-29 using the built-in imagegen tool only. Each call supplied the accepted charcoal original first, followed by all three parchment style references named in the brief. All final PNGs were copied unmodified; byte equality with the original generated files was verified. No pixel post-processing was performed.

## Attempts and final files

### parchment--exit.relink.png

- Attempts: 1.
- Final: `experiments/2026-11-29-exit-icons/sources/parchment--exit.relink.png`
- Original generated output: `~/.codex/generated_images/01a229f9-202b-7b21-88fe-0c7662d67d19/exec-3b18cb3b-57df-4af3-b4c2-287bc13001d1.png`
- Prompt and all references: `experiments/2026-11-29-exit-icons/sources/parchment--exit.relink.png.json`
- Alpha QA: 1254 × 1254; four sampled corner alpha values `[0, 0, 0, 0]`; centre alpha `253`.
- Native visual review: one lower-left arrow touching a folded teal map with one red pin; arrangement retained. One parchment/brass circular badge; matte painted texture; no added objects, text, or numbers.

### parchment--exit..png

- Attempts: 1.
- Final: `experiments/2026-11-29-exit-icons/sources/parchment--exit..png`
- Original generated output: `~/.codex/generated_images/01a229f9-202b-7b21-88fe-0c7662d67d19/exec-557634f6-0dea-47c3-91b0-50aabf63e805.png`
- Prompt and all references: `experiments/2026-11-29-exit-icons/sources/parchment--exit..png.json`
- Alpha QA: 1254 × 1254; four sampled corner alpha values `[0, 0, 0, 0]`; centre alpha `253`.
- Native visual review: one right-pointing arrow with one ochre gear overlapping lower-right; arrangement retained. One parchment/brass circular badge; matte painted texture; no added objects, text, or numbers.

### parchment--exit.new.png

- Attempts: 2.
- Final: `experiments/2026-11-29-exit-icons/sources/parchment--exit.new.png`
- Original generated output: `~/.codex/generated_images/01a229f9-202b-7b21-88fe-0c7662d67d19/exec-a5cfb73b-ab07-4a97-ab7e-b98b237f6a7c.png`
- Prompt and all references: `experiments/2026-11-29-exit-icons/sources/parchment--exit.new.png.json`
- Alpha QA: 1254 × 1254; four sampled corner alpha values `[0, 0, 0, 0]`; centre alpha `253`.
- Attempt 1 rejected: plus remained ivory instead of the requested slate conversion. Original: `~/.codex/generated_images/01a229f9-202b-7b21-88fe-0c7662d67d19/exec-8f00c6cc-02f5-482c-9013-f0b56e0aaad1.png`. Attempt 2 explicitly required dark slate plus while preserving its geometry; selected.
- Native visual review: one right-pointing floor arrow, teal arch, and slate plus above-left; arrangement retained. One parchment/brass circular badge; matte painted texture; no added objects, text, or numbers.

### parchment--exit.ask.png

- Attempts: 1.
- Final: `experiments/2026-11-29-exit-icons/sources/parchment--exit.ask.png`
- Original generated output: `~/.codex/generated_images/01a229f9-202b-7b21-88fe-0c7662d67d19/exec-8ddc4ffd-aa01-4be7-b52a-bb33bf6c3d14.png`
- Prompt and all references: `experiments/2026-11-29-exit-icons/sources/parchment--exit.ask.png.json`
- Alpha QA: 1254 × 1254; four sampled corner alpha values `[0, 0, 0, 0]`; centre alpha `253`.
- Native visual review: one right-pointing floor arrow below one slate speech bubble with exactly three pale dots; arrangement retained. One parchment/brass circular badge; matte painted texture; no added objects, text, or numbers.

## Verification scope and limitations

All four selected paintings were opened visually through the built-in image result display and inspected against the source compositions and supplied style references. Composition and subject silhouettes appear preserved apart from the requested contrast outlines and palette changes; pixel-exact contour identity is not asserted. Parchment ground, brass rim, brushwork, light direction and palette were visually reviewed.

The 31-pixel display check is **unverified**. A Playwright page was prepared to display the unmodified images at 31 CSS pixels and 124 CSS pixels, but Chromium launch failed under the managed sandbox with `sandbox_host_linux.cc:41 ... shutdown: Operation not permitted (1)`. No screenshot was produced, no asset was resized, and no browser process remained. Native silhouettes are thick and simple, but this is not a substitute for viewing them at 31 px. This was a QA environment failure, not an image-generation rejection; no further image attempts were spent on it.

Other resolved tooling issues: an initial source-path construction added one extra dot to `charcoal--exit..png`; corrected immediately. Raw imagegen result logging exposed a very large base64 payload in tool output; remaining calls used the image display helper. Neither changed the deliverables.

Five image-generation calls in total; all four requested files and JSON sidecars saved. Stopped after this batch.

