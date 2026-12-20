# Subway Rush 🚇

A 3D endless runner in the style of Subway Surfers, built with plain JavaScript and [three.js](https://threejs.org).
It runs in any modern browser on desktop and mobile. There's no build step and no install.

![gameplay](https://img.shields.io/badge/engine-three.js-black) ![license](https://img.shields.io/badge/license-MIT-green)

## How to play

| Action | Keyboard | Touch |
|---|---|---|
| Change lane | ← → or A D | Swipe left / right |
| Jump | ↑, W or Space | Swipe up |
| Roll / fast-drop | ↓ or S | Swipe down |

- **Red-white barriers** → jump over them
- **Yellow-black signs** → roll under them
- **Trains** are too tall to jump. Switch lanes, or run up a **grey ramp** to ride on top of them
- **Trains with red lights are moving toward you**
- Bumping into the side of a train makes you stumble. Do it twice within a few seconds and you're busted
- The game speeds up the longer you survive. Your best score is saved in your browser

## Run it locally

ES modules need a local web server. Opening `index.html` by double-clicking won't work.

```bash
# any one of these, from the repo folder
python3 -m http.server 8000
npx serve .
```

Then open <http://localhost:8000>.

## Private preview

Serve locally with the command above. For a phone on the same trusted Wi-Fi, use the Mac’s LAN address and port 8000; stop the server when finished. Do not enable public hosting for this repository.

## Use your own 3D character (e.g. Meshy / Tripo / Mixamo)

1. Export your character as a **GLB** with animations included (one file, all clips)
2. Save it as `assets/player.glb`
3. Reload. It replaces the built-in runner automatically

Animations are matched by name: clips containing `run`/`walk` are used while running, `jump` in the air, and `roll`/`slide`/`crouch` when rolling.
If there's no roll clip, the character squashes down instead.
Size and facing are set in the `CONFIG` block at the top of `src/main.js` (`playerModelHeight`, `playerModelRotationY`).

## Tweak the game

Everything that controls the feel is in `CONFIG` at the top of [`src/main.js`](src/main.js): start and max speed, acceleration, gravity, jump height, roll time, and moving-train speed.

## Project structure

```
index.html        UI overlays + import map
src/main.js       the whole game (world, spawning, physics, input, camera)
vendor/three/     three.js r187 (MIT), vendored so the game works offline
assets/           put player.glb here
```

## Credits

- Game code: MIT
- [three.js](https://github.com/mrdoob/three.js) © three.js authors, MIT (`vendor/three/LICENSE`)
- Fan-made project inspired by *Subway Surfers*. Not affiliated with or endorsed by SYBO Games. All art is procedurally generated. No original game assets are used.

## Private family build (phase 1)

The runner is L's approved, checksum-verified refined GLB from the owner's Fácil project. The separate basketball prop and all photos, voice files, and Fácil application code are excluded. The GLB is a private family asset and is not granted under the upstream software license. Keep this repository and any served preview private; do not deploy to a public static host.

Existing gameplay is unchanged. The runner uses L's idle, running and a trimmed in-place jump clip, plus procedural slide and landing poses built from his own skeleton (see version 3 below).

Upstream: https://github.com/AmineDehane/subway-surfers (commit 50c8933bc448f49ccd4d1bc5cebf7ea1e635f9c0). The original MIT license and vendored Three.js license are retained.

## Holiday Rush version 2

- Halloween (0–220m), blended winter transition (220–480m), Christmas (480m+).
- Original procedural pumpkins, spooky trees, snowy evergreens, gifts and striped candy canes.
- L uses a generated, full-scale skeletal slide pose, with smooth animation blending. The normal game collision rules are retained.
- Adaptive render resolution, shared instanced holiday props, one snow draw call, pooled collectibles, and a cheap contact shadow reduce rendering overhead. Performance varies by device.
- Generate the private standalone HTML with `python tools/build_private_preview.py Holiday-Rush-Play.html`.

## Holiday Rush version 3

**L's movement (src/character.js)**
- New slide built from L's own skeleton: crouch → lead leg out, back leg tucked, hand trailing → skid → rise. Nothing is scaled; mesh, textures and proportions are untouched. Measured height during the slide is 1.13 m (overhead signs start at 1.35 m) and his feet stay on the ground through every transition, including a fast-drop from a jump.
- Short landing crouch after jumps, lean and slight turn into lane changes, per-transition cross-fades.
- Slide collision height is 1.1 m to match the pose.

**Performance**
- `assets/player.glb` is the same model with 1024 px textures (was 2048), quantized vertex data, the unused lip-sync blendshapes (all at zero weight) and nine unused gesture clips removed: 11.5 MB → 4.5 MB, GPU texture memory ~67 MB → ~17 MB. Close-up renders are visually identical (mean pixel difference 0.45/255).
- The world is drawn with shared instanced batches packed so only visible items are drawn; obstacles are pooled and reused; candy is two instanced batches; weather and glows animate on the GPU. Draw calls went from ~290 to ~35–75 per frame.
- Adaptive resolution (up to 1.6× on phones) lowers resolution only if that actually speeds frames up, so frame-capped devices (e.g. iPhone Low Power Mode) are not blurred for nothing.

**Halloween → Christmas (src/world.js, src/props.js)**
- Halloween (0–200 m): haunted houses with crooked turrets, glowing windows, jack-o'-lanterns, gravestones, bare trees, iron fences, lamps, moon, purple fog, falling leaves and bats.
- Transition (200–560 m): leaves and bats thin out, snow starts falling and settles on roofs and fences, pumpkins become rarer, houses, decorations, obstacles, trains and candy switch over one by one.
- Christmas (560 m+): snowy streets and rooftops, string lights, decorated trees with stars, wreaths, snowmen, presents, giant candy canes, garlands.
- Themed obstacles keep the original hit boxes: jump the striped pumpkin barricade / gift stack, slide under the bat sign / garland arch.
- All new art is original and procedural (no third-party assets).

**Tests**
- `tests/browser_smoke.py`: desktop keyboard and emulated iPhone touch swipes, slide height, overhead gate, season states.
- `tests/gameplay_test.py`: every collision rule, slide grounding, ramps, side bumps, input response, candy pickup, and a long autopilot run through all seasons with GPU/heap leak checks. `LONG_RUN_SECONDS` sets its length.
- Offline tooling used: gltf-transform (MIT) to optimise the GLB; it is not shipped with the game.

## Holiday Rush version 4: Cruz

- **Character picker** on the menu: L or Cruz (remembered between visits).
- **Cruz** was made in Meshy the same way as L (image-to-3D, Private license, A-pose, 30k quad remesh, auto-rig, Idle / Running / Jump_with_Arms_Open). His source photo is not stored in this repository.
- `tools/build_cruz.mjs` turns the four Meshy downloads into `assets/cruz.glb`: merges the clips, renames bones to the names L uses, locks every head/face vertex to the Head bone (fixes the "soggy" face when he jumps), slims his lower cheeks by 9%, and shrinks textures to 1024 px (2.9 MB).
- `src/cruz.js`: his watch (modelled by Meshy on his left wrist) is repainted in red-and-blue Spidey colours, with no logo or character art; his open plaid shirt flutters in the wind on the GPU, more the faster he runs and more in the air. Jeans, tee and skin are excluded.
- Both runners: slide transitions use extra grounded in-between poses, a light foot lock stops animation blends from sinking feet or hands into the ground, and the jump's hip cap now uses each character's own standing height.
- Tests run for either runner: `GAME_CHARACTER=Cruz python tests/gameplay_test.py`.

## Version 5 – the family house

- `assets/house.glb` (private family asset, made in Meshy with the Private licence) is the real
  family house, built from a photo, simplified to ~22k triangles / 0.8 MB.
- It appears in every season and on both sides: 150 m (Halloween, right), 400 m (Winter magic,
  left), 700 m (Christmas, right), then every 330 m, alternating sides (`src/landmark.js`, `LANDMARK`).
  Procedural houses are skipped where it stands, no trains or ramps spawn in the lane beside it,
  and snow settles on its roof at Christmas.
- The front door is a separate hinged piece (`DoorHinge` node). It bursts open when the runner
  is 38 m away. `landmark.doorExit()` gives the spot and direction for a future chasing character.
- Rebuild from a new Meshy download: `node tools/build_house.mjs in.glb door_leaf.jpg assets/house.glb`.
- Pause: the II button (top right), P or Esc; the game also pauses when the app goes to the background.

## Version 6 – Hoka

- `assets/hoka.glb` (private family asset, Meshy Private licence, A-pose, 30K quad remesh, auto-rig,
  Mixamo skeleton export with Running/Idle/Jump) is a third selectable runner.
- `tools/build_hoka.mjs` applies the same face fix as Cruz (head and chin follow the Head bone
  rigidly, no "soggy" face on jumps) and optimises to 1.7 MB.

## Version 7: holiday trains

Nine trains made in Meshy from our own concept pictures (Private licence): an engine,
a coach and a freight car each for Halloween, Day of the Dead and Christmas, in
`assets/trains/`. Each car was rebuilt at about 3,000 triangles with its colours baked
from the full-detail model (`tools/train_lowpoly.mjs`, then `tools/train_bake.py`),
about 200 KB per car. `src/trains.js` draws every car type as one instanced mesh, so
all trains on screen cost at most one draw call per car type. Moving trains lead with
an engine; parked trains are coaches and freight cars, sometimes with an engine.
Hitboxes are unchanged. The Day of the Dead set is loaded and ready for that holiday.

## Version 8: five holidays, the house run, and missions

- **Holidays in calendar order** (`src/holidays.js`): Halloween → Day of the Dead →
  Thanksgiving → Christmas → Easter, then a new year starts at Halloween. Each holiday
  is 800 m; the street turns into the next holiday over the last 200 m. Every holiday
  has its own sky, light, houses, yard decorations, weather (leaves, marigold petals,
  snow, blossom), barriers and treats (candy, sugar skulls, candy corn, candy canes,
  eggs). All decorations are made in code.
- **House run**: the family house stands at the end of every holiday (790 m, 1590 m, …,
  alternating sides). The runner slows down, runs up the walk and in the front door, the
  next holiday is announced, and the runner comes back out and keeps going.
- **Missions** (`src/missions.js`): three everyday missions that get harder each time,
  plus three missions for each holiday. Finishing one earns stars (1 everyday, 2 holiday).
  Saved on the device. Missions screen from the menu and the game-over screen; a pop-up
  shows mid-run when one is finished.
- Trains: Thanksgiving borrows the Halloween engine and pumpkin wagons; Easter uses the
  simple pastel box trains until its own Meshy set is made.

## Version 10: Perro the chihuahua

Perro was made in Meshy from a photo (picture via the image tool, then Image to 3D, Private
licence). Meshy can't rig four-legged animals, so `tools/build_perro.mjs` gives him his own
skeleton (hips, spine, neck, head, tail, four legs) with skin weights from where each vertex
sits on his body, and four animations made in code: a gallop, an idle with a wagging tail,
a stretched-out leap and a belly slide. He is a playable runner (the fifth card), and in
`src/chaser.js` he guards the family house: when any other runner comes back out of the
house, Perro runs out of the door after them, barking (a real small-dog bark from the
public-domain Red Library collection, see `assets/sounds/LICENSE.txt`), follows their
exact path a couple of metres behind, then gives up: he cuts across to the fence on the
house's side, hops it, and trots back home along the sidewalk. He trots like a real dog
(diagonal pairs of legs, lower legs folding as they swing) and is smaller when chasing
than when you play as him. The
character select is now a carousel showing three runners at a time (L, Cruz, Miles, Hoka,
Perro). Miles's skateboard art (`assets/private/`) is kept out of the repository.
