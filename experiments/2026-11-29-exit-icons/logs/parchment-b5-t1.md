# parchment-b5-t1 — generation and QA log

Date: 2026-11-29 (America/Los_Angeles).

Used the built-in image generator, one edit call per icon. Each call received its accepted charcoal original as image 1 and all three specified parchment style references as images 2–4. Exact prompts, reference paths, and original output paths are saved in the adjacent `.png.json` sidecars. Generated PNGs were copied byte-for-byte; no resizing, recolouring, masking, background removal, or other pixel post-processing was performed.

## exit.tint.sage

- Try 1: selected; no generation failure, no regeneration.
- Original generated file: `~/.codex/generated_images/01a22a0b-9ffa-7e03-bd35-0a5ae59714a5/exec-1ad63ceb-685f-4028-a23b-f93318c70277.png`.
- Final file: `experiments/2026-11-29-exit-icons/sources/parchment--exit.tint.sage.png`.
- Native dimensions: 1254 × 1254; corner alphas: [0, 0, 0, 0]; centre alpha: 253. Alpha check passed.
- Opened and visually inspected the original edit source and final saved PNG. One broad right-pointing sage arrow, parchment circular ground, brass rim, matte brushwork and upper-left lighting. Pale edging retained with dark slate contrast outline. No text, numbers, extra objects or symbols. Source arrow layout and bevels visually retained; exact pixel-level geometry equality is not claimed for a generative edit.
- Full-size style/subject QA passed. The simple thick silhouette supports small-size legibility, but literal 31px rendered verification remains incomplete (see below).

## exit.tint.sand

- Try 1: selected; no generation failure, no regeneration.
- Original generated file: `~/.codex/generated_images/01a22a0b-9ffa-7e03-bd35-0a5ae59714a5/exec-bc0ecd16-f646-4496-8e16-580b3221d43a.png`.
- Final file: `experiments/2026-11-29-exit-icons/sources/parchment--exit.tint.sand.png`.
- Native dimensions: 1254 × 1254; corner alphas: [0, 0, 0, 0]; centre alpha: 253. Alpha check passed.
- Opened and visually inspected the original edit source and final saved PNG. One broad right-pointing sand arrow, parchment circular ground, brass rim, matte brushwork and upper-left lighting. Pale edging retained with dark slate contrast outline. No text, numbers, extra objects or symbols. Source arrow layout and bevels visually retained; exact pixel-level geometry equality is not claimed for a generative edit.
- Full-size style/subject QA passed. The simple thick silhouette supports small-size legibility, but literal 31px rendered verification remains incomplete (see below).

## exit.tint.rose

- Try 1: selected; no generation failure, no regeneration.
- Original generated file: `~/.codex/generated_images/01a22a0b-9ffa-7e03-bd35-0a5ae59714a5/exec-6d0e8034-95f9-41e0-b836-85d04e97ca51.png`.
- Final file: `experiments/2026-11-29-exit-icons/sources/parchment--exit.tint.rose.png`.
- Native dimensions: 1254 × 1254; corner alphas: [0, 0, 0, 0]; centre alpha: 253. Alpha check passed.
- Opened and visually inspected the original edit source and final saved PNG. One broad right-pointing rose arrow, parchment circular ground, brass rim, matte brushwork and upper-left lighting. Pale edging retained with dark slate contrast outline. No text, numbers, extra objects or symbols. Source arrow layout and bevels visually retained; exact pixel-level geometry equality is not claimed for a generative edit.
- Full-size style/subject QA passed. The simple thick silhouette supports small-size legibility, but literal 31px rendered verification remains incomplete (see below).

## Verification limitation

A display-only browser QA attempted to render the untouched images and style references at 31 × 31 CSS pixels. Chromium failed to launch: `sandbox_host_linux.cc:41 ... shutdown: Operation not permitted`. No screenshot was produced. No image resizing or pixel processing was substituted. This is a QA environment failure, not an image generation failure; the three selected images are present, and none is missing.

The final PNG byte hashes were checked against their original generated files, and all sidecars were parsed and checked for all four input paths.
