# charcoal-b2-t1 — generation and QA log

Recorded: 2026-11-29T16:38:43.087969-08:00

Built-in image_gen only. One generation per icon; all three style reference paths attached to every call. Prompts passed verbatim from briefs/charcoal-b2-t1.md. No edit source. All selected PNGs copied byte-for-byte, with no pixel post-processing. Exact prompts, references, and original generated paths are in the adjacent .png.json files.

| Icon | Try | Size | Corner alpha | Centre alpha | Visual QA |
| --- | --- | --- | --- | --- | --- |
| exit.oneway | 1 (selected) | 1254 × 1254 | [0, 0, 0, 0] | 253 | One ivory right arrow above a smaller faded slate left arrow, crossed by one red slash; no extras or text. |
| exit.twoway | 1 (selected) | 1254 × 1254 | [0, 0, 0, 0] | 253 | Ivory right arrow above ochre left arrow, with teal doorway arches at both ends; no extras or text. |
| exit.use.all | 1 (selected) | 1254 × 1254 | [0, 0, 0, 0] | 253 | Exactly three muted-teal pawns side by side on a broad slate-blue floor arrow with a glass-like bevel; no extras or text. |

All three saved files were opened with view_image. Each is one circular charcoal badge with slate rim, matte painted surfaces, upper-left light, and the reference palette. The rim is somewhat broader than in the small reference thumbnails; the set’s overall material and colour treatment is retained. Thick silhouettes and separated shapes appear suitable for miniature use, but this is a full-size visual judgment.

## Verification limit and failures

No generation tool failures or regenerations. A malformed JavaScript wrapper caused one alpha-check invocation to fail before executing; corrected invocation passed. The actual 31-pixel browser preview failed to launch: Chromium sandbox_host_linux.cc reported `shutdown: Operation not permitted (1)`. Therefore rendered 31-pixel legibility is **unverified**, not a claimed pass. Regeneration cannot resolve this preview-environment failure. The best available generation for each icon is retained, with no missing deliverables.

## Final files

- `experiments/2026-11-29-exit-icons/sources/charcoal--exit.oneway.png`
- `experiments/2026-11-29-exit-icons/sources/charcoal--exit.oneway.png.json`
- `experiments/2026-11-29-exit-icons/sources/charcoal--exit.twoway.png`
- `experiments/2026-11-29-exit-icons/sources/charcoal--exit.twoway.png.json`
- `experiments/2026-11-29-exit-icons/sources/charcoal--exit.use.all.png`
- `experiments/2026-11-29-exit-icons/sources/charcoal--exit.use.all.png.json`
