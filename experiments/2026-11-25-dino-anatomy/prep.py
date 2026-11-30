#!/usr/bin/env python3
"""Plates in, meshes home (dino-anatomy lane, 2026-11-25). The plates are painted by a Codex worker (BRIEF.md, built-in
image_gen, ChatGPT plan) into the USB folder's raw/; each plate is COUNTED (legs, wings) by Fauna and by a blind reader
before it may go to the pod.
    python3 prep.py accept ID [ID ...]   raw/<id>.png -> set/inputs/<id>.jpg,
                         set/masked/<id>.png (BiRefNet, the set's matte), set/work/<id>.comp.jpg, pod/figs/masked + gate-manifest.json
    python3 prep.py home                                       pod/figs/models/<id>.glb -> set/models/<id>.glb (USB)
Pod (one session for all): cd pod && tools/pod_up.sh 1.5 && PIPE=1024_cascade TEX=2048 tools/launch_wave.sh figs auto auto
                           ; tools/harvest.sh figs auto auto ; tools/pod_down.sh ; ./verify_gone.sh <id>"""
import json, shutil, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]; SET = HERE / "set"; T = HERE / "pod" / "figs"
USB = Path("/mnt/usb/turnip-works/lanes-2026-11-25/dino-anatomy")
if sys.argv[1] == "accept":
    sys.path.insert(0, str(ROOT / "src")); import plate_gate_batch as pgb
    from PIL import Image
    for d in ("inputs", "masked", "work"): (SET / d).mkdir(parents=True, exist_ok=True)
    (T / "masked").mkdir(parents=True, exist_ok=True)
    for i in sys.argv[2:]:
        jpg = SET / "inputs" / f"{i}.jpg"; Image.open(USB / "raw" / f"{i}.png").convert("RGB").save(jpg, quality=94)
        m = pgb.birefnet(jpg, SET / "masked" / f"{i}.png"); pgb.composite(SET / "masked" / f"{i}.png", SET / "work" / f"{i}.comp.jpg")
        print(i, "matte:", {k: m.get(k) for k in ("verdict", "fg_share", "removed")} if isinstance(m, dict) else m)
        if "-fly" not in i or True: shutil.copy2(SET / "masked" / f"{i}.png", T / "masked" / f"{i}.png")
    have = sorted(p.stem for p in (T / "masked").glob("*.png"))
    (T / "gate-manifest.json").write_text(json.dumps({"assets": {i: {"status": "accepted"} for i in have}}, indent=1) + "\n")
    print(len(have), "plates staged for the pod:", " ".join(have))
elif sys.argv[1] == "home":
    M = USB / "models"; M.mkdir(parents=True, exist_ok=True)
    if not (SET / "models").exists(): (SET / "models").symlink_to(M)
    n = 0
    for g in sorted((T / "models").glob("*.glb")):
        d = M / g.name
        if not d.exists(): shutil.copy2(g, d); n += 1      # (never overwrite: a patched mesh must not be replaced by the pod's original; 11-07 trap)
    print(n, "meshes brought home to", M)
