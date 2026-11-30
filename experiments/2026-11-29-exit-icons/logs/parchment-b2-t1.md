# parchment-b2-t1 — generation and QA log

Completed: 2026-11-30T01:12:41.719533+00:00

Built-in imagegen only. One edit call per icon, each using its accepted charcoal source plus all three named parchment references. All selected PNGs were copied byte-for-byte from the generated output; no pixel editing, resizing, recoloring, masking, or background removal. Prompts and all input paths are recorded in the adjacent `.png.json` sidecars.

The palette-only edit instruction takes precedence over the quoted original ivory-arrow color: the upper arrows are dark slate for contrast against parchment.

## Attempts and final files

| Icon | Tries | Size | Corner alpha | Center alpha | Selection |
| --- | --- | --- | --- | --- | --- |
| exit.oneway | 1 | 1254 × 1254 | [0, 0, 0, 0] | 252 | First generated edit retained |
| exit.twoway | 1 | 1254 × 1254 | [0, 0, 0, 0] | 253 | First generated edit retained |
| exit.use.all | 1 | 1254 × 1254 | [0, 0, 0, 0] | 253 | First generated edit retained |

## Visual inspection

- Opened each accepted charcoal source before editing. Inspected each native imagegen preview, then opened each saved PNG with `view_image`.
- Each generated preview shows one pale parchment disc, antique brass rim, matte painted bevels and upper-left lighting, consistent with the supplied style references. Original subject arrangements are visually closely retained; no claim of pixel-exact contour identity is made.
- `exit.oneway`: one large right-facing dark-slate arrow above one smaller faded-slate left-facing arrow crossed by one red diagonal slash. No text or extra symbols.
- `exit.twoway`: dark-slate right arrow above ochre left arrow, with one teal doorway at each end. No text or extra symbols.
- `exit.use.all`: exactly three muted-teal pawns on the broad slate-blue right-facing floor arrow. No text or extra symbols.
- Shapes remain broad and separated in the generated previews. **Actual 31-pixel display check is unverified:** the first Playwright run stalled and was stopped; the bounded retry failed at Chromium startup with `sandbox_host_linux.cc:41 ... Operation not permitted`. No browser screenshot was produced. No resized asset or pixel-processed substitute was created.
- Native `view_image` displayed partially black previews despite correct imagegen previews and decoded RGBA values. This is recorded as a preview-tool limitation, not evidence that the generated PNG itself is black.

## Failures and retry decisions

No generation or alpha-check failures; no regeneration used. The browser QA failure is environmental. All three requested images are present. Small-size readability is judged from the simple silhouette, but the requested literal 31-pixel display check remains unverified.

## Provenance and integrity

### exit.oneway

- Final PNG: `experiments/2026-11-29-exit-icons/sources/parchment--exit.oneway.png`
- Sidecar: `experiments/2026-11-29-exit-icons/sources/parchment--exit.oneway.png.json`
- Original generated output: `~/.codex/generated_images/01a229fe-85fe-7c33-82f8-6d6ce88caa8f/exec-fef2bd99-4c1d-47f6-a2f4-969997f6b62c.png`
- SHA-256: `bc264925aec51612b083d505f4bf4db2cba876bb8584cd2f7f83b510f3c75d74`
- Original and destination bytes: identical.

### exit.twoway

- Final PNG: `experiments/2026-11-29-exit-icons/sources/parchment--exit.twoway.png`
- Sidecar: `experiments/2026-11-29-exit-icons/sources/parchment--exit.twoway.png.json`
- Original generated output: `~/.codex/generated_images/01a229fe-85fe-7c33-82f8-6d6ce88caa8f/exec-c17db079-d545-438d-87b9-baa1f2e25ca8.png`
- SHA-256: `fd4f69eaef53b08524ba6540685305d9e67087d08e16836b807791d050106642`
- Original and destination bytes: identical.

### exit.use.all

- Final PNG: `experiments/2026-11-29-exit-icons/sources/parchment--exit.use.all.png`
- Sidecar: `experiments/2026-11-29-exit-icons/sources/parchment--exit.use.all.png.json`
- Original generated output: `~/.codex/generated_images/01a229fe-85fe-7c33-82f8-6d6ce88caa8f/exec-7cc81819-e56c-48e2-ac25-84eb1b285cff.png`
- SHA-256: `30e285ffe6c902eaa013b3476b7c98301456f4df8dfd5552dbe0b5fba007351e`
- Original and destination bytes: identical.

