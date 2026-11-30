#!/usr/bin/env python3
"""TAKE OVER THE 11-07 ROWS (dino-anatomy lane, 2026-11-25), and give them back.
    python3 takeover.py            the ids this lane publishes leave the 11-07 pack's manifests (standing and fly); their
                                   11-07 rows are kept, word for word, in set/rollback-2026-11-07.json
    python3 takeover.py --rollback put the 11-07 rows back and move this lane's manifests aside (*.rolled-back), so the
                                   old figures return under the same ids. Then: build_figures.py, delivery.py, the tuner deploy.
Figure ids must be unique across packs (build_figures.py stops on a duplicate), so the same id cannot sit in both.
Nothing is deleted: the 11-07 meshes, tiers and pictures stay where they are (only their manifest rows move), and
this lane's files stay under its own folder. Idempotent both ways."""
import json, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent; OLD = HERE.parent / "2026-11-07-dinos/set/published"; NEW = HERE / "set/published"
KEEP = HERE / "set/rollback-2026-11-07.json"
M = {"standing": "manifest.json", "fly": "fly/manifest.json"}


def rd(p): return json.loads(p.read_text())
def wr(p, j): p.write_text(json.dumps(j, indent=1) + "\n")


if "--rollback" not in sys.argv:
    ids = {k: [f["id"] for f in rd(NEW / v)["figures"]] if (NEW / v).exists() else [] for k, v in M.items()}
    keep = rd(KEEP) if KEEP.exists() else {"why": "the 11-07 rows this lane replaced (2026-11-25: a playtester found wings on the spinosaurus and four legs plus wings on the standing pterosaurs); takeover.py --rollback puts them back", "standing": [], "fly": []}
    for k, v in M.items():
        man = rd(OLD / v); out = []
        for f in man["figures"]:
            if f["id"] in ids[k]:
                if not any(r["id"] == f["id"] for r in keep[k]): keep[k].append(f)
            else: out.append(f)
        moved = len(man["figures"]) - len(out); man["figures"] = out; wr(OLD / v, man)
        print(f"{k}: {moved} row(s) moved out of the 11-07 pack ({', '.join(ids[k])}); it now has {len(out)}")
    wr(KEEP, keep)
else:
    keep = rd(KEEP)
    for k, v in M.items():
        man = rd(OLD / v); have = {f["id"] for f in man["figures"]}
        man["figures"] += [f for f in keep[k] if f["id"] not in have]; wr(OLD / v, man)
        if (NEW / v).exists(): (NEW / v).rename((NEW / v).with_suffix(".json.rolled-back"))
        print(f"{k}: {len([f for f in keep[k] if f['id'] not in have])} 11-07 row(s) restored; this lane's {v} set aside")
