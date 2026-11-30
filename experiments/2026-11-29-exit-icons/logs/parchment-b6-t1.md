# parchment-b6-t1

Date: 2026-11-29
Generator: built-in image_gen; one edit call per image, each with its accepted charcoal source and all three specified parchment style references.

## Tries and selected files

| Asset | Try | Result | Final file |
| --- | --- | --- | --- |
| exit.tint.lilac | 1 | Accepted on full-size visual and alpha inspection | sources/parchment--exit.tint.lilac.png |
| exit.tint.steel | 1 | Accepted on full-size visual and alpha inspection | sources/parchment--exit.tint.steel.png |

Both images are 1254 × 1254. Corner alpha values at the four prescribed coordinates are [0, 0, 0, 0]; centre alpha is 253 for both. Opened each original output with view_image and inspected it. Each has one broad right-pointing arrow, a pale warm parchment ground, an antique brass rim, matte brushwork, dark slate contrast outlines, and no text or extra symbols. Lilac and cool steel grey subjects remain distinct. Composition and contours visually follow their respective edit sources; exact pixel geometry equivalence was not established.

31-pixel readability assessment: broad arrow silhouettes and thick outlines should remain readable. Attempted an actual 31 × 31 CSS display of the unmodified PNGs in Playwright, but Chromium could not launch in the sandbox (sandbox_host_linux.cc: shutdown: Operation not permitted). No 31-pixel screenshot was produced; actual-size visual verification remains uncompleted. No generated asset failed the full-size visual or alpha checks, and no regeneration was performed.

Original outputs:
- Lilac: ~/.codex/generated_images/01a22a0f-0a7b-7252-9c61-aa41d873fe01/exec-4630f0c8-6af5-47db-9bde-4370bc432c25.png
- Steel: ~/.codex/generated_images/01a22a0f-0a7b-7252-9c61-aa41d873fe01/exec-92f68306-c420-4ea9-b68d-3712b0b9012a.png

Final files are byte-for-byte copies of the original generated PNGs, with no resizing, recolouring, masking, alpha removal, or pixel post-processing. Each final PNG has a .png.json sidecar containing the exact prompt, all four input paths, and the original output path. No application code changed.
