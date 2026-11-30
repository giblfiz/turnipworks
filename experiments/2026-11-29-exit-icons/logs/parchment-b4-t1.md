# Parchment batch b4-t1

Recorded: 2026-11-29T17:22:06.241524-08:00

Used the built-in image generator once per icon. All three named parchment style references and the corresponding accepted charcoal edit source were passed on every call. Final PNGs are unmodified copies of the generator output; no resizing, recolouring, masking, background removal, or other pixel processing was performed.

## Visual QA

Opened every edit source, style reference, and saved output. All three outputs show one circular parchment badge with antique brass rim, matte painted texture, upper-left lighting, the requested subject and no text or unrelated symbols. Subject layout and major contours visually follow their accepted charcoal sources; added dark outlines provide parchment contrast. This is a visual comparison, not a pixel-identical geometry assertion.

- Unlink: the same two outer links and split central link; slate outer links, teal central halves, clear red break.
- Pawn exit: teal round-head bell-body pawn, broad slate-blue floor arrow, single ivory swoosh with a dark contour for contrast.
- Slate tint: one broad right-pointing slate-blue arrow, pale border with dark outer contour.

Alpha QA passed for each image. Thick silhouettes look suitable for small display, but **actual 31-pixel render QA remains unverified**: Playwright Chromium launch failed with `sandbox_host_linux.cc:41 ... shutdown: Operation not permitted`. No screenshot was produced. This was a verification environment failure, not an observed image defect, so no regeneration was spent on it. No derived thumbnails were created, in keeping with the prohibition on pixel post-processing.

## Tries and final files

### exit.unlink

- Tries: 1; selected try 1. No generation or image-content failures observed.
- Final: `experiments/2026-11-29-exit-icons/sources/parchment--exit.unlink.png`
- Provenance: `experiments/2026-11-29-exit-icons/sources/parchment--exit.unlink.png.json` (exact prompt, three style references plus charcoal edit source, original generator output).
- Original: `~/.codex/generated_images/01a22a07-df4f-7d23-b171-adb611c6611f/exec-f8d8a171-5687-4a9a-8303-37004164b73d.png`
- PNG: 1254 × 1254; corner alpha `[0, 0, 0, 0]`; centre alpha `253`.
- Byte-for-byte copy verified; SHA-256 `f16ce7acaf01180e69f74add45ea1c3098ca8f3a48ae9ec661a0acd8028bc463`.

### pawn.exit

- Tries: 1; selected try 1. No generation or image-content failures observed.
- Final: `experiments/2026-11-29-exit-icons/sources/parchment--pawn.exit.png`
- Provenance: `experiments/2026-11-29-exit-icons/sources/parchment--pawn.exit.png.json` (exact prompt, three style references plus charcoal edit source, original generator output).
- Original: `~/.codex/generated_images/01a22a07-df4f-7d23-b171-adb611c6611f/exec-f71d0b96-8e6d-45c9-a13d-22f3029f681b.png`
- PNG: 1254 × 1254; corner alpha `[0, 0, 0, 0]`; centre alpha `253`.
- Byte-for-byte copy verified; SHA-256 `af3616b05917ca6559976db09d188f0745e8990d02d53a44d1c32f26eddfa110`.

### exit.tint.slate

- Tries: 1; selected try 1. No generation or image-content failures observed.
- Final: `experiments/2026-11-29-exit-icons/sources/parchment--exit.tint.slate.png`
- Provenance: `experiments/2026-11-29-exit-icons/sources/parchment--exit.tint.slate.png.json` (exact prompt, three style references plus charcoal edit source, original generator output).
- Original: `~/.codex/generated_images/01a22a07-df4f-7d23-b171-adb611c6611f/exec-75c06dc2-e414-414d-9042-f5eabde14e2d.png`
- PNG: 1254 × 1254; corner alpha `[0, 0, 0, 0]`; centre alpha `253`.
- Byte-for-byte copy verified; SHA-256 `85c707980a6b42e6b2f67ad9a5ce25c872dc7b8d183b47a728bd93a6fe778643`.
