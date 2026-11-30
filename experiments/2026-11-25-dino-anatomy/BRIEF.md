# Brief: six dinosaur / pterosaur figure plates (Turnip Works), 2026-11-25

You are an image worker. Use your BUILT-IN image generation tool (never an API key, never code that draws shapes).
Each picture is a "plate": the single input image from which an image-to-3D model will build a tabletop miniature.
The 3D model copies EXACTLY what is painted, so ANATOMY MUST BE RIGHT: every extra or missing limb becomes a real extra
or missing limb on the miniature. Previous plates failed on anatomy (wings on a Spinosaurus, four legs plus wings on
pterosaurs). Anatomy below is the whole point of this job.

## Style (match the set exactly)
`ref/style-tyrannosaur.jpg`, `ref/style-triceratops.jpg`, `ref/style-stegosaurus.jpg`, `ref/style-ankylosaurus.jpg` are
figures ALREADY IN the set. Use them for STYLE ONLY (painting, chunkiness, lighting, camera, background), never for
anatomy: do not copy their heads, frills, horns, plates, tails or poses onto the new animals.
- Heroic tabletop-miniature proportions: stout and chunky, thick sturdy limbs, broad simple shapes, every part thick
  enough to survive as a printed piece (wing membranes drawn THICK and opaque, like a cast miniature's wing).
- Fully painted, diffuse hand-painted game art, soft gradients, subtle brush texture, mostly matte. Scaly skin, NO feathers
  and NO fur anywhere.
- Palette: the set's moss green, ochre, warm brown, burgundy and cream. NO blue, teal or cyan anywhere on the animal.
- Background: perfectly uniform flat chroma blue (about RGB 0,32,254, like the refs), edge to edge. No floor, no base,
  no rock, no grass, no cast shadow, no dark blob under the feet: it stands on nothing. No horizon.
- Exactly ONE whole animal, centred, generous clear blue space round every edge, nothing cut off by the frame.
  No text, no logos, no glow, no scenery, no turnaround sheet, no second view. Square image.
- Neutral even lighting, no coloured light casts, no dark shadowed side.

## Shot list (save in ./raw/, PNG). Do them IN THIS ORDER (4 and 6 use 3 and 5 as references).

1. `raw/foe-spinosaurus.png` — SPINOSAURUS, a huge predatory dinosaur (15 ft tall).
   - Body plan: a big THEROPOD standing on its TWO strong hind legs, body leaning forward, a long thick tail curving round
     close beside its legs to the ground. TWO short muscular ARMS with big curved thumb claws held in front of the chest.
   - Head: a long, low, narrow CROCODILE-LIKE snout with conical teeth, nostrils set back, a small bump of crest above the eyes.
   - THE SAIL: ONE single tall sail standing straight UP along the MIDLINE of its back, from the shoulders to the hips,
     like a ship's sail or a fin: tall bony spines joined by one continuous sheet of skin, its top edge a gentle arch.
     It is ONE flat vertical fin on the spine, NOT two, NOT a fan, NOT spikes sticking out sideways.
   - ABSOLUTELY NO WINGS. Nothing grows from its shoulders or sides. Nothing spreads outward from the body.
   - Camera: three-quarter SIDE view (turned about 60 degrees from front, so the sail is seen broadside, not edge-on),
     very slightly above eye level. Paint: moss-green body, cream belly, burgundy-and-ochre sail with darker spine lines.
   - Limb count to check: 2 legs + 2 small arms + 1 sail. ZERO wings.

2. `raw/foe-velociraptor.png` — VELOCIRAPTOR, a lean man-sized pack hunter (5 ft tall at the head).
   - Two long bird-like hind legs, each foot with a big curved SICKLE CLAW held raised off the ground on the second toe.
   - Body held fairly LEVEL (horizontal), a long STIFF straight tail held out behind for balance, slightly lowered.
   - Head: LONG, LOW, NARROW snout (like a long wedge), small sharp teeth, NOT a boxy tyrannosaur head, no brow horns.
   - Two long arms with three long clawed fingers, folded in front of the chest.
   - SCALY, no feathers. Ochre-tan hide with dark moss-green stripes along the back, cream belly.
   - Camera: three-quarter front view from slightly above. Compact: the tail may run out behind, but nothing cut off.
   - Limb count: 2 legs + 2 arms. No wings.

3. `raw/foe-quetzalcoatlus.png` — QUETZALCOATLUS standing on the ground (a giant azhdarchid pterosaur, giraffe-tall,
   16 ft to the top of the head).
   - It WALKS ON ALL FOURS, and its FRONT LIMBS ARE ITS FOLDED WINGS: each long arm is folded, the very long wing-finger
     folded back up along the arm, and it stands on the KNUCKLES of the small clawed hand. The leathery wing membrane is
     folded up tight along the side of the arm and body. There are NO separate front legs: the folded wings ARE the front legs.
   - Two shorter HIND LEGS with small clawed feet, planted flat.
   - Front limbs long and nearly straight, so the shoulders are high and the back slopes DOWN towards the hips (like a giraffe).
   - A VERY LONG, STIFF, STRAIGHT neck rising steeply upward from the shoulders, and a HUGE, LONG, straight, pointed,
     toothless beak (the head and beak together about as long as the neck is), a small low rounded crest at the back of the head.
   - Short body, NO tail (at most a tiny stub). No feathers.
   - Paint: ochre and cream neck and body, moss-green and warm-brown folded wings, burgundy crest, cream beak.
   - Camera: three-quarter SIDE view (about 60 degrees from front) from slightly above, the whole animal in frame from beak
     tip to hind feet.
   - Count: exactly FOUR points on the ground: 2 hind feet + 2 wing-hand knuckles. 2 folded wings (which are those front
     limbs). NO other legs. NO tail.

4. `raw/foe-quetzalcoatlus-fly.png` — the SAME quetzalcoatlus (use `raw/foe-quetzalcoatlus.png` as the reference: same
   colours, markings, head, beak and crest) now FLYING.
   - Body LEVEL (horizontal), the long neck stretched FORWARD and slightly up, the huge beak pointing forward.
   - Both great WINGS SPREAD OUT WIDE TO THE SIDES, nearly flat, gliding (a shallow V), each wing ONE thick opaque leathery
     membrane from the long wing-finger tip back to the hind leg, a thick bony leading edge, a small clawed hand on that edge.
   - The two hind legs TRAILING straight back under/behind the body. No tail.
   - Camera: seen from in FRONT and ABOVE, about 35 degrees above the animal (as a player looks down on a table), slightly
     to one side, so the upper surface of both wings shows broadly and the body is seen from above. Both wing tips inside
     the frame with blue space round them. No ground, no base, no stand, no shadow.
   - Count: 2 wings, 2 hind legs. Nothing else.

5. `raw/foe-pterodactyl.png` — PTERODACTYL standing on the ground (a SMALL pterosaur, 6 ft tall at the head on the ground).
   - Same body plan as shot 3, smaller and lighter: it walks ON ALL FOURS, the FRONT LIMBS ARE ITS FOLDED WINGS (arm folded,
     wing-finger folded back along it, standing on the knuckles of the small clawed hand, membrane folded tight alongside).
     NO separate front legs.
   - Two small HIND LEGS with clawed feet.
   - Head: a LONG, NARROW, pointed beak, and a backswept pointed CREST behind the head (burgundy). A short S-curved neck.
   - Short tail stub only.
   - Paint: moss-green back and folded wings with ochre membranes, cream throat and belly, cream-and-ochre beak.
   - Camera: three-quarter SIDE view (about 60 degrees from front) from slightly above.
   - Count: exactly FOUR points on the ground: 2 hind feet + 2 wing-hand knuckles. NO other legs.

6. `raw/foe-pterodactyl-fly.png` — the SAME pterodactyl (use `raw/foe-pterodactyl.png` as the reference) now FLYING:
   body LEVEL, neck and beak forward, both WINGS SPREAD WIDE TO THE SIDES nearly flat (a shallow V), each wing ONE thick
   opaque membrane from the wing-finger tip to the hind leg with a thick bony leading edge and a small clawed hand on it,
   hind legs trailing behind. Camera: from in FRONT and ABOVE, about 35 degrees above it, slightly to one side, the upper
   surface of both wings broadly visible. Both wing tips inside the frame. Count: 2 wings, 2 hind legs.

## Checklist (look at EACH result yourself before moving on; retry up to 3 times if it fails)
- COUNT the limbs and wings and compare to the shot's count line. Any extra leg, a missing leg, wings on the
  Spinosaurus, separate front legs on a pterosaur, or a long tail on a pterosaur = FAIL, retry with the fix named.
- one whole animal, nothing cropped; flat chroma-blue background; no base or shadow; no blue/teal on the animal;
  no feathers; matches the refs' painted-miniature style.
- the flying ones: body horizontal, wings out to the SIDES (not raised straight up over the back), seen from above-front.
Log every attempt (file, PASS/FAIL, the counts you saw, one line why) to ./LOG.md. Keep failed attempts as
`raw/<name>.try<N>.png`, and the final accepted one under the exact name above.
ONE request at a time. If you hit a usage or rate limit, write the exact text to QUOTA_STOP.txt and stop.
