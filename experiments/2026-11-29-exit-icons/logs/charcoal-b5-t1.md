# charcoal-b5-t1 — generation log

Completed: 2026-11-29T16:56:51.650186-08:00

Built-in imagegen; the three prompts were passed verbatim from the brief, each with all three named style references. One generation attempt per image; no regeneration. Originals copied byte-for-byte, with no pixel post-processing.

| Tint | Try | Size | Corner alpha | Centre alpha | Result |
| --- | --- | --- | --- | --- | --- |
| sage | 1 | 1254 × 1254 | 0, 0, 0, 0 | 253 | Accepted; native alpha preserved |
| sand | 1 | 1254 × 1254 | 0, 0, 0, 0 | 253 | Accepted; native alpha preserved |
| rose | 1 | 1254 × 1254 | 0, 0, 0, 0 | 253 | Accepted; native alpha preserved |

Visual QA: opened and inspected all three generated images. Each has exactly one broad right-pointing arrow in the requested tint, a pale outline, charcoal circular ground, slate rim, matte painted brushwork, and upper-left lighting. No text, numbers, or extra symbols. Subject occupies roughly 80% of the disc; circle nearly fills the square. The set is visually coherent with the references, with some natural variation in bevel treatment.

31 px QA limitation: thick, uncomplicated silhouettes appear suitable at small size, but actual 31 px browser preview was not verified. Playwright Chromium failed at launch with `sandbox_host_linux.cc:41 ... shutdown: Operation not permitted`; no preview screenshot was produced. This is a verification-tool failure, not an observed image defect. No image pixels were resized or altered.

## Final files

- PNG: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.tint.sage.png`
  - Provenance: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.tint.sage.png.json`
  - Original: `~/.codex/generated_images/01a229f1-72a9-7ab3-af76-27210547133f/exec-f6978dcd-926f-4515-bfef-3871d257db81.png`
  - SHA-256: `cb33bcce4d7f2d367326d18959ff0847fe8ee00ea7c565bc664f1390187d10a7`
- PNG: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.tint.sand.png`
  - Provenance: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.tint.sand.png.json`
  - Original: `~/.codex/generated_images/01a229f1-72a9-7ab3-af76-27210547133f/exec-c9b4b323-3ad0-4402-9d0b-cab8f6594ed9.png`
  - SHA-256: `b62a9bbaef0fc6882bcf59681c6f1793707cfffbdc6c328b1ba870d179069096`
- PNG: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.tint.rose.png`
  - Provenance: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.tint.rose.png.json`
  - Original: `~/.codex/generated_images/01a229f1-72a9-7ab3-af76-27210547133f/exec-cb77e7f0-2a19-4c2e-9dde-c131f7a0a0ec.png`
  - SHA-256: `88ebc4f3ac4dc7d67f62a0cf1fdb58c29833ef8550368b40f2825558d39f3bcd`
