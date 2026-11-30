# charcoal-b1-t1 generation log

Recorded: 2026-11-29T16:35:02-08:00

Used built-in image_gen only. Each of the four calls used the brief prompt verbatim and all three named local style references. One generation attempt per icon; no generation failures or regenerations. All final files are unmodified copies of the original tool outputs, verified byte-for-byte. Exact prompts, reference paths, and original output paths are in the adjacent `<path>.json` files.

## QA

Inspected all four generated images at native resolution, including reopening the saved PNGs. Each contains one charcoal circular badge with slate rim, matte painted bevels, upper-left lighting, the requested subject and no unrequested text, numbers or symbols. Relink has one folded teal map and red pin at the upper right, touched by the up-right arrow; settings has one ochre cog at the arrow lower right; new has one teal arch and ivory plus; ask has one ivory bubble containing exactly three dark dots. All images are 1254 × 1254, all four sampled corner alpha values are 0, and every sampled center alpha is 253.

31-pixel verification remains incomplete: a read-only HTML preview used the unchanged source files at CSS width/height 31, but Playwright Chromium could not launch in the managed sandbox (`sandbox_host_linux.cc:41`, `shutdown: Operation not permitted`). No screenshot was produced. Native inspection suggests the broad silhouettes will read, but this is not a verified 31-pixel pass. This is a QA environment limitation, not a demonstrated image failure; regenerating would not resolve it. Kept all first attempts, with none missing. No pixel post-processing, resizing, recoloring, masking or background removal was performed on any deliverable.

## Final files and attempts

### exit.relink — try 1 retained

- Final: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.relink.png`
- Metadata: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.relink.png.json`
- Original output: `~/.codex/generated_images/01a229dc-a383-7fd2-9fdf-63fe505c17c5/exec-0d32d8f7-3fde-44aa-90cd-3ac9e333855e.png`
- SHA-256: `938ec3e2da2dd939fbea497af1bb3e79d12c3054fd64f7ace718278a2a4ad6cf`
- Alpha: corners `[0, 0, 0, 0]`; center `253`. Native visual QA passed; actual 31-pixel display QA blocked as above.

### exit. — try 1 retained

- Final: `experiments/2026-11-29-exit-icons/sources/charcoal--exit..png`
- Metadata: `experiments/2026-11-29-exit-icons/sources/charcoal--exit..png.json`
- Original output: `~/.codex/generated_images/01a229dc-a383-7fd2-9fdf-63fe505c17c5/exec-c30b28bd-1bf8-41e7-83fc-b9069d6c77f9.png`
- SHA-256: `be00f2541a944dfd02dbf9820344fa89c314d106ee457bb203e65344b197dc47`
- Alpha: corners `[0, 0, 0, 0]`; center `253`. Native visual QA passed; actual 31-pixel display QA blocked as above.

### exit.new — try 1 retained

- Final: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.new.png`
- Metadata: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.new.png.json`
- Original output: `~/.codex/generated_images/01a229dc-a383-7fd2-9fdf-63fe505c17c5/exec-47f9e59c-c1d6-4779-962b-6e9398908983.png`
- SHA-256: `e79cf104e90d1266eed94652eebcbfe76bab54d2d719203eb2aabe65efa36466`
- Alpha: corners `[0, 0, 0, 0]`; center `253`. Native visual QA passed; actual 31-pixel display QA blocked as above.

### exit.ask — try 1 retained

- Final: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.ask.png`
- Metadata: `experiments/2026-11-29-exit-icons/sources/charcoal--exit.ask.png.json`
- Original output: `~/.codex/generated_images/01a229dc-a383-7fd2-9fdf-63fe505c17c5/exec-e47e6238-83e8-4fd3-867f-8a54901f16e4.png`
- SHA-256: `8cc709ab54cc8301550f3c728d617fc1197a14be2f24fbe4243ba2b4a8d83526`
- Alpha: corners `[0, 0, 0, 0]`; center `253`. Native visual QA passed; actual 31-pixel display QA blocked as above.
