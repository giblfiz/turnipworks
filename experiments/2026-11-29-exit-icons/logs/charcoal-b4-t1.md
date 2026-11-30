# Charcoal batch b4-t1 — generation and QA

Recorded: 2026-11-29T16:53:28.342159

Built-in imagegen only; each of nine calls used the corresponding brief prompt verbatim and all three supplied style-reference paths. No edit source. Three attempts per icon, the permitted maximum. Selected PNGs were copied byte-for-byte; no resizing, recoloring, masking, background removal, or pixel post-processing.

## Result

Best tries retained; none earns an unqualified pass. All have a broader, brighter slate rim and more prominent diagonal brushwork than the reference set. All nine have transparent corners and near-solid centers. Every generated output was visually inspected in the image tool display. No text, numbers, watermarks, additional badges, or unrelated symbols were seen.

The intended 31 px browser display check could not be completed: Playwright stalled and was interrupted; direct Chromium failed with `sandbox_host_linux.cc:41 ... Operation not permitted`. The thick silhouettes look suitable for small display, but actual 31 px readability is NOT verified. No raster thumbnail was created, respecting the no-resize/no-post-processing instruction.

## Attempts

### exit.unlink

- Try 1: `~/.codex/generated_images/01a229e8-c4b3-7603-9ac6-a227cbf1c0dc/exec-c4e97aab-7b0d-4765-9b4f-7da9dbd687c1.png`
  - FAIL material/style: ivory outer links and teal broken center link do not read as iron; broad rim. Clear red gap.
  - Alpha: corners [0, 0, 0, 0]; center 253; dimensions (1254, 1254).
- Try 2: `~/.codex/generated_images/01a229e8-c4b3-7603-9ac6-a227cbf1c0dc/exec-c3e7f28d-0a50-4408-8e7a-ca320c0c7200.png`
  - SELECTED best fallback: clearest red separation, balanced three-link composition, strong silhouette. FAIL iron material and reference rim fidelity.
  - Alpha: corners [0, 0, 0, 0]; center 253; dimensions (1254, 1254).
- Try 3: `~/.codex/generated_images/01a229e8-c4b3-7603-9ac6-a227cbf1c0dc/exec-0ebd0aee-8d1a-4074-9024-4aafab8eb8b2.png`
  - FAIL: same iron/rim mismatch; red is painted on fracture faces rather than filling the gap. Prefer try 2.
  - Alpha: corners [0, 0, 0, 0]; center 253; dimensions (1254, 1254).

Final: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.unlink.png`

Provenance: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.unlink.png.json`

SHA-256: `f41041ed4e67b3f6f24309c5e26e641cf6f38d064e2cce74ad9fdf47fc701079`

### pawn.exit

- Try 1: `~/.codex/generated_images/01a229e8-c4b3-7603-9ac6-a227cbf1c0dc/exec-fe40010c-8911-438b-95aa-2e87e3ab0b1a.png`
  - FAIL: floor arrow reads as a thick opaque slab; rim too broad. Correct pawn and single ivory swoosh.
  - Alpha: corners [0, 0, 0, 0]; center 252; dimensions (1254, 1254).
- Try 2: `~/.codex/generated_images/01a229e8-c4b3-7603-9ac6-a227cbf1c0dc/exec-5ea2bd75-8da7-4bff-8de7-2a7aefa3f907.png`
  - SELECTED best fallback: thinner floor arrow than alternatives, one muted-teal pawn and one ivory swoosh. FAIL/uncertain translucency and reference rim fidelity.
  - Alpha: corners [0, 0, 0, 0]; center 253; dimensions (1254, 1254).
- Try 3: `~/.codex/generated_images/01a229e8-c4b3-7603-9ac6-a227cbf1c0dc/exec-c5929504-83f1-452d-b7d7-b7e7fea7f973.png`
  - FAIL: floor arrow thicker and opaque-looking again; broad rim. Prefer try 2.
  - Alpha: corners [0, 0, 0, 0]; center 253; dimensions (1254, 1254).

Final: `experiments/2026-11-29-exit-icons/sources/charcoal--pawn.exit.png`

Provenance: `experiments/2026-11-29-exit-icons/sources/charcoal--pawn.exit.png.json`

SHA-256: `9079a6bcf95a75dd8878dbc44a67802670f57d1eee9639ee8019a833993a6ecd`

### exit.tint.slate

- Try 1: `~/.codex/generated_images/01a229e8-c4b3-7603-9ac6-a227cbf1c0dc/exec-507acdfb-360a-4561-ba7d-0b3979312af2.png`
  - Subject PASS: one broad right-pointing slate-blue arrow with pale outline. FAIL reference rim fidelity; outlines and brushwork heavier.
  - Alpha: corners [0, 0, 0, 0]; center 253; dimensions (1254, 1254).
- Try 2: `~/.codex/generated_images/01a229e8-c4b3-7603-9ac6-a227cbf1c0dc/exec-7850342d-74c6-4a13-bfd6-2184a17ba561.png`
  - SELECTED best fallback: simple flat silhouette, restrained slate fill, pale outline, no extra marks. FAIL exact reference rim/brushwork match.
  - Alpha: corners [0, 0, 0, 0]; center 253; dimensions (1254, 1254).
- Try 3: `~/.codex/generated_images/01a229e8-c4b3-7603-9ac6-a227cbf1c0dc/exec-a1b7bbde-2029-4fef-a828-827e78625895.png`
  - FAIL reference style: heavier faceted bevel and rim; correct single slate arrow. Prefer try 2.
  - Alpha: corners [0, 0, 0, 0]; center 252; dimensions (1254, 1254).

Final: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.tint.slate.png`

Provenance: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.tint.slate.png.json`

SHA-256: `8b367b3314a00a48e7050dc49cd4f33e84e8b4e788f696c79133d9a66c51aa43`

## Operational notes

After-task BM25 recall attempted for Turnip Works painted icons alpha; local search failed with SQLite unable to open database file. This did not affect generation or saved artifact verification.
