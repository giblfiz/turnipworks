# parchment-b3-t1

2026-11-29. Built-in imagegen; one edit call per icon. Each call supplied its accepted charcoal source followed by all three specified parchment style references. Prompts and original output paths are recorded in the adjacent `.png.json` sidecars. Generated PNGs were copied without image processing; SHA-256 equality with tool originals was verified for all three.

| Icon | Tries | Corner alpha | Center alpha | Result |
|---|---:|---|---:|---|
| exit.use.gm | 1 | 0, 0, 0, 0 | 253 | Kept first edit |
| exit.use.locked | 1 | 0, 0, 0, 0 | 253 | Kept first edit |
| exit.goto | 1 | 0, 0, 0, 0 | 253 | Kept first edit |

All outputs are 1254 × 1254 RGBA. Inspected generated images and opened saved files. Visual comparison: original object arrangements are retained, with warm parchment circular grounds, antique brass rims, matte brushwork, slate/teal arrows and dark contrast outlines. GM has exactly three screen panels; locked has one closed padlock and brass keyhole plate; goto has one spyglass and one upper-right teal arch. No text, numbers or extra symbols. Composition preservation is a visual judgment, not a claim of pixel-identical contours.

Small-size QA limitation: the silhouettes have thick, distinct features, but the actual 31 CSS pixel browser check could not complete. Playwright stalled and was interrupted; a second attempt using Chrome directly failed with `setsockopt: Operation not permitted` from crashpad in the sandbox (exit 133). No screenshot was produced. No image defect was identified that warranted regeneration; actual 31-pixel readability remains unverified. No pixels were resized or otherwise processed, including for previews.

## Final files

- PNG: `experiments/2026-11-29-exit-icons/sources/parchment--exit.use.gm.png`
- Sidecar: `experiments/2026-11-29-exit-icons/sources/parchment--exit.use.gm.png.json`
- Original tool output: `~/.codex/generated_images/01a22a03-058e-7d70-8020-1f07e76277d3/exec-72753f26-0109-4f19-a5f9-10f6353c1aaa.png`
- PNG: `experiments/2026-11-29-exit-icons/sources/parchment--exit.use.locked.png`
- Sidecar: `experiments/2026-11-29-exit-icons/sources/parchment--exit.use.locked.png.json`
- Original tool output: `~/.codex/generated_images/01a22a03-058e-7d70-8020-1f07e76277d3/exec-74c7ef5a-3552-47ef-bc26-29ae5e02527d.png`
- PNG: `experiments/2026-11-29-exit-icons/sources/parchment--exit.goto.png`
- Sidecar: `experiments/2026-11-29-exit-icons/sources/parchment--exit.goto.png.json`
- Original tool output: `~/.codex/generated_images/01a22a03-058e-7d70-8020-1f07e76277d3/exec-d694a0f3-12db-476a-a723-18984cf850b1.png`

