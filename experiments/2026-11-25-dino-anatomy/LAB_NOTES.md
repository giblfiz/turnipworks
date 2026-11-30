# Dinosaur anatomy fix, 2026-11-25 (Fauna, Claude Opus 5.5)

A playtester, relayed by Harry: the **Spinosaurus has wings**; the standing **Quetzalcoatlus** and **Pterodactyl** "had
like 4 legs AND wings". Pterosaurs on the ground walk on all fours, the FRONT limbs being the FOLDED WINGS (standing on
the wing-hand's knuckles). Harry: check the flying poses too; list every figure that is wrong, not only these three.

## Audit (the 11-07 meshes: 6-view Blender renders + in-game table/leaning-in shots; then a blind Codex read)
Own read first, then a fresh `codex exec -i` given only the unlabelled 6-view image and "count its legs and its wings;
describe its anatomy" (header strip with the name cropped off first: the first montages carried the id).
| figure | my read | blind read (verbatim gist) | verdict |
|---|---|---|---|
| spinosaurus | crocodile-headed upright theropod; its "sail" is two red fans of spines either side of the shoulders | "two legs and two wings, plus two short arms ... crocodile-like dragon" | WRONG: wings |
| quetzalcoatlus (standing) | four legs + folded feathered wings + a long looped tail, short neck | "four legs and two wings ... bird-dinosaur hybrid" | WRONG |
| pterodactyl (standing) | served = its FLYING mesh parked on the disc (11-07 decision); the thrown-away ground mesh: 4 legs + wings + tail | (old ground mesh) "four legs and two wings" | WRONG |
| pterodactyl (flying) | 2 legs + 2 wings, but the body UPRIGHT with the wings raised flat above it (heraldic); edge-on from the table camera | "two legs and two wings ... held upright" | WRONG pose |
| quetzalcoatlus (flying) | same upright pose; small crested head, not an azhdarchid's long neck and huge beak | "two legs and two wings ... posed upright" | WRONG pose/head |
| velociraptor | 2 legs, 2 arms, but a big boxy tyrannosaur head | "a stylized Tyrannosaurus rex" | WRONG species read |
| ankylosaurus, stegosaurus, brontosaurus | correct | 4 legs, no wings; named correctly | OK |
Root cause in the 11-07 spec: pterosaurs were kind "quad", whose gate demanded "FOUR separate legs all visible"
(COMMON["quad"]); the edit model obliged with four legs and added wings. The spinosaurus's two-reference fix (tyrannosaur
body + crocodile snout) gave a sail that splits into two fans. Velociraptor round 1 already noted "three were small tyrannosaurs".

## Plates (Codex worker, built-in image_gen, BRIEF.md; $0)
Raw plates and the worker's LOG.md on USB: /mnt/usb/turnip-works/lanes-2026-11-25/dino-anatomy/. Each plate counted by
the worker, by me, and by a blind Codex read before matting (prep.py accept: BiRefNet, the set's matte).

| plate | worker tries | my count | blind count (fresh Codex, image only) |
|---|---|---|---|
| spinosaurus | 1 | 2 legs, 2 arms, one midline sail, no wings | "2 legs, 2 arms, 0 wings ... a stylized Spinosaurus" |
| velociraptor | 2 (1st: transparent background) | 2 legs, 2 three-fingered arms, sickle claws, long narrow snout | "Legs 2, arms 2, wings 0 ... a stylized velociraptor" |
| quetzalcoatlus | 3 (1st, 2nd: front hands were plain feet) | 2 hind feet + 2 knuckle-walking wing-hands, folded membranes, no tail | "two hind legs, two arms incorporated into two wings; four contacts: two feet and two wing-hands" |
| quetzalcoatlus flying | 2 (1st: too side-on) | level glide, 2 lateral wings, 2 trailing legs | "body level, wings spread broadly to either side ... two short legs trail behind" |
| pterodactyl | 1 | 2 hind feet + 2 knuckle wing-hands, crest, long narrow beak, tail stub | "two hind legs, two front arms, and two membranous wings attached along the arms; four contacts" ("pterosaur-dragon hybrid") |
| pterodactyl flying | 1 | level glide, 2 lateral wings, 2 trailing legs | "two legs, two arms incorporated into two wings ... body level ... hind legs trail behind" |
Eleven image requests, six accepted, five rejected by the worker itself (kept as raw/<id>.tryN.png).

## Meshes (TRELLIS.2 1024 cascade, 2048 px, 50k faces; ONE RunPod pod, all six in one wave)
- 21:00 pod lytcq44wbg8wwx, 1x A100 80 GB, EUR-IS-1, $2.19/h; deletion timer 1.5 h + the dead-man on the pod. Setup OK 187 s.
- 21:06 wave: 6 plates, 3 resident workers, seed 42; median 180 s a mesh. All 6 home 21:15; checked by eye (6-view renders) before letting the pod go.
- 21:19 pod DELETED, verified twice (pod_down's check, then verify_gone.sh: gone, none named tw-dinoanat). **Spent $0.66** (0.300 h x $2.19).
- matte.py: the quetzalcoatlus flier came out metallic (mean 146), patched to the set's level; the rest 1-87 (left).
- QA (the set's rules, qa.py): 4/4 standing accept. Size FLAGS, not rejections (Harry 2026-11-10: a size miss is a flag): spinosaurus
  reaches 5.1 ft outside its 15-ft square (11-07's: 3.7; the tail), quetzalcoatlus 4.4 (the beak), velociraptor 2.3 outside its 5 (the
  tail: the new raptor is level, not upright). Small loose shells near the body on three (noted, as on 11-07).
- Flying (measure_fly.py, the body-volume rule): pterodactyl span 12.5 ft, 2.9 ft tall (11-07: 11.6 x 9.2); quetzalcoatlus span 26.5,
  6.6 tall (11-07: 23.2 x 20.0). The quetzalcoatlus flier has many small loose shells (8% of its surface, the thin membranes); fine in the game.
- Blind reads of the MESHES (unlabelled 6-view renders): all six right (spinosaurus "2 legs, 2 arms, 0 wings ... a tall sail rises along its
  back"; both standing pterosaurs "two hind legs, two arms, two wings attached along the arms; four contacts: two feet and two hands";
  fliers "body horizontal, wings spread, hind legs trailing"; velociraptor "raptor-like ... narrow, toothed snout").
- In the game (table_shots.py at 110 ft and 45 ft; browser_dinos.py 41/41): all load on their discs; the raised pterosaurs wear the new
  flying poses. Blind reads of the 45-ft crops: spinosaurus, quetzalcoatlus, both fliers right; the pterodactyl "two legs and two folded
  wings, a crested pterosaur"; the velociraptor (about 40 px of figure, head-on) "two legs and two folded wings, a wyvern": noise at that size
  (11-07's control tyrannosaur read as a frog at table distance); its close read is right.

## Wiring (same ids, so pawns on maps update by themselves; rollback is one command)
- This lane is its OWN pack (set/published/manifest.json + fly/manifest.json, tiers, thumbs, models -> USB). Ids must be unique across
  packs, so `takeover.py` moved the six 11-07 rows (4 standing, 2 fly) out of the 11-07 manifests into set/rollback-2026-11-07.json,
  word for word. The 11-07 publish.py and measure_fly.py skip ids this lane publishes, so a re-run there cannot bring the old meshes back.
- ROLLBACK: `python3 takeover.py --rollback` (rows back, this lane's manifests set aside), then build_figures.py, delivery, the tuner
  deploy. Nothing was deleted: the 11-07 tiers, thumbs and originals are where they were.
- The pterodactyl stands on its own ground mesh again (on 11-07 Harry had it stand in its flying pose, the ground mesh being wrong).
- Tests: engine/test/dinos.test.mjs 2b rewritten (own ground pose; the six replaced 11-07 meshes named nowhere), 119/119;
  browser_dinos.py (the pterodactyl's own ground pose) 41/41; build_figures_sets.py 14/14.
- Worktree trap met: build_figures in a fresh worktree DROPS the 29 fly-lane poses (their source lane is gone; it keeps them "as built"
  only when assets/figures/fly/ is beside it). Linked main's built fly files first; then exactly the 4 intended rows changed.

## Spend
RunPod $0.66 (the six meshes). Codex image_gen $0 (ChatGPT plan), blind reads $0 (Codex). fal $0.

## Open for Harry
- The spinosaurus stands (on two legs). A swimming pose (it was semi-aquatic) would be a third pose type the game does not have; not made.
- The velociraptor is level now (head 5 ft up, about 8 ft nose to tail), so its tail overhangs its 5-ft square by 2.3 ft.
