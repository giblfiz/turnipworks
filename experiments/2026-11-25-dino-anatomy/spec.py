#!/usr/bin/env python3
"""THE DINOSAUR ANATOMY FIX (2026-11-25). A playtester, through Harry: the Spinosaurus has wings, and the standing
Quetzalcoatlus and Pterodactyl have "4 legs AND wings". This lane re-makes the figures whose anatomy is wrong, under the
SAME ids, so every pawn already on a map updates by itself.
    python3 spec.py      -> set/assets.json (this lane's spec: the 11-07 pack's rows for these ids, anatomy corrected)
Rows are copied from ../2026-11-07-dinos/set/assets.json (sizes, bases, tags, search words unchanged) and only the
subject / design / gate words change. Root cause found in the 11-07 spec: the pterosaurs were specced kind "quad",
whose gate demanded "FOUR separate legs all visible" (COMMON["quad"]), and the edit model painted four legs PLUS wings.
Here a pterosaur's FRONT LIMBS ARE ITS FOLDED WINGS, and the gate says so."""
import json
from pathlib import Path
HERE = Path(__file__).resolve().parent; PACK = HERE.parent / "2026-11-07-dinos"
A = {a["id"]: a for a in json.loads((PACK / "set/assets.json").read_text())["assets"]}
NOT = ["any base, ground disc, plinth, pedestal, rock or patch of ground under the feet", "a cast shadow or dark blob under the feet",
       "the figure cropped by the frame anywhere", "more than one creature, or several views of it", "an unpainted grey, metal or stone statue look", "feathers"]
PTERO_GROUND = ["standing on all fours where the FRONT limbs ARE the folded wings (on the wing-hand knuckles)", "exactly two hind legs and two folded wing-arms: NO separate front legs", "no long tail"]
FIX = {
    "foe-spinosaurus": dict(subject="a spinosaurus (a sail-backed theropod)",
        desc="one big two-legged predatory dinosaur with a long crocodile-like snout and ONE tall sail along the middle of its back",
        must=["two hind legs and two short clawed arms", "ONE single sail standing up along the midline of the back"],
        must_not=["wings, or anything spreading out from the shoulders or sides", "two sails, or spines fanned out sideways"]),
    "foe-velociraptor": dict(subject="a velociraptor",
        desc="one lean two-legged raptor dinosaur with a long low narrow snout, a stiff tail held out behind and a sickle claw on each foot",
        must=["a long, low, narrow snout (not a boxy tyrannosaur head)", "two legs and two clawed arms"], must_not=["a big boxy tyrannosaur head", "wings"]),
    "foe-quetzalcoatlus": dict(subject="a quetzalcoatlus (a giant azhdarchid pterosaur) standing on the ground",
        desc="one giraffe-tall pterosaur standing on all fours on its folded wings and hind feet, a very long stiff neck and a huge long beak",
        must=["a very long stiff neck held high and a huge long pointed beak"] + PTERO_GROUND, must_not=["four legs as well as wings", "feathers"]),
    "foe-pterodactyl": dict(subject="a pterodactyl (a small pterosaur) standing on the ground",
        desc="one small pterosaur standing on all fours on its folded wings and hind feet, a long narrow beak and a backswept crest",
        must=["a long narrow beak"] + PTERO_GROUND, must_not=["four legs as well as wings"]),
    "foe-quetzalcoatlus-fly": dict(subject="a quetzalcoatlus, flying",
        desc="the same giant pterosaur in flight, body level, neck and huge beak stretched forward, both wings spread wide to the sides, seen from above",
        must=["two wings spread out to the sides", "two hind legs trailing", "the long neck and huge beak forward"], must_not=["the body upright with wings raised over it", "a base, stand or ground"]),
    "foe-pterodactyl-fly": dict(subject="a pterodactyl, flying",
        desc="the same small pterosaur in flight, body level, both wings spread wide to the sides, seen from above",
        must=["two wings spread out to the sides", "two hind legs trailing"], must_not=["the body upright with wings raised over it", "a base, stand or ground"]),
}
out = []
for i, f in FIX.items():
    a = dict(A[i]); a["subject"] = f["subject"]
    a["gate"] = {"desc": f["desc"], "must": ["the whole creature, nothing cut off"] + f["must"] + ["fully painted in colour"], "must_not": NOT + f["must_not"]}
    a["refs"] = []; a.pop("qwen", None); a["prompt"] = "see ../BRIEF.md (Codex image_gen, 2026-11-25)"; a["lane"] = "2026-11-25-dino-anatomy"
    out.append(a)
(HERE / "set").mkdir(exist_ok=True)
(HERE / "set/assets.json").write_text(json.dumps({"lane": "2026-11-25-dino-anatomy", "replaces": "2026-11-07-dinos (same ids)", "assets": out}, indent=1) + "\n")
print(len(out), "rows ->", HERE / "set/assets.json")
