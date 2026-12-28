# APEX GT — 3D Browser Car Racing

A 3D browser car racing game built with **Three.js** and **Vite**.

## Features
- **3 Procedural 3D Circuits:** Suncoast GP, Alpine Hairpins, and Neon Harbor with reflective sky environment maps, dynamic shadows, chevron apex signs, tire stacks, fluttering flags, clouds/starfields, palms, mountains, and lit skyscrapers.
- **3 GT Cars:** GT-R Viper, Apex 911, and Valkyrie V8 with clearcoat paint, steering/spinning wheels, flared arches, rear LED lightbar, multi-spoke rims with red calipers, suspension pitch & roll, and nitro exhaust flames.
- **Driving Physics & AI:** Arcade-sim drifting (`Space`) that charges **Nitro** (`Shift` / `E` / `N`), launch boost on green, 3 AI opponents (Club / Pro / Ace), spark collisions, and persistent best-time records.
- **Procedural Web Audio:** Warm GT engine synth with gearshift pops, pink-noise tire scrub, nitro rush, and race chimes.

## Controls
- `W A S D` / Arrow Keys — Drive & steer
- `Space` — Drift
- `Shift` / `E` / `N` — Nitro boost
- `C` — Switch camera (Chase / Far / Hood)
- `R` — Reset onto track
- `M` — Mute / unmute audio
- `P` / `Esc` — Pause

## Run Locally
```bash
npm install
npm run dev
```

## Live Demo
Deployed at [car-race-by-prabh.vercel.app](https://car-race-by-prabh.vercel.app)

## Credits
- **Blonde Woman In Jeans** 3D model by [Grauwolf](https://sketchfab.com/Grauwolf) ([source](https://sketchfab.com/3d-models/blonde-woman-in-jeans-cf9c809c57b74bc8a2a32c0c2e2a8d8d)), licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/) (simplified, rigged, dressed in a painted racing jacket & Draco-compressed for real-time web use).
- **Ferrari 458 Italia** model from [Three.js examples](https://github.com/mrdoob/three.js).
- **Porsche 911** model from [ASouthernCat/Porsche911-carshow-threejs](https://github.com/ASouthernCat/Porsche911-carshow-threejs).
- **CarConcept** hypercar model from [KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets).
- HDRIs & PBR textures from [Poly Haven](https://polyhaven.com) (CC0).
