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

Existing gameplay is unchanged. The runner uses idle, running and a trimmed in-place jump clip. The inherited visual squash for sliding is temporary pending a dedicated slide animation. No holiday features have been added.

Upstream: https://github.com/AmineDehane/subway-surfers (commit 50c8933bc448f49ccd4d1bc5cebf7ea1e635f9c0). The original MIT license and vendored Three.js license are retained.

## Holiday Rush version 2

- Halloween (0–220m), blended winter transition (220–480m), Christmas (480m+).
- Original procedural pumpkins, spooky trees, snowy evergreens, gifts and striped candy canes.
- L uses a generated, full-scale skeletal slide pose, with smooth animation blending. The normal game collision rules are retained.
- Adaptive render resolution, shared instanced holiday props, one snow draw call, pooled collectibles, and a cheap contact shadow reduce rendering overhead. Performance varies by device.
- Generate the private standalone HTML with `python tools/build_private_preview.py Holiday-Rush-Play.html`.
