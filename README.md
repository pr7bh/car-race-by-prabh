# APEX GT — 3D Browser Car Racing

A 3D browser car racing game built with **Three.js** and **Vite**.

## Features
- **3 Procedural 3D Circuits:** Suncoast GP, Alpine Hairpins, and Neon Harbor with reflective sky environment maps, dynamic shadows, chevron apex signs, tire stacks, fluttering flags, clouds/starfields, palms, mountains, and lit skyscrapers.
- **3 GT Cars:** GT-R Viper, Apex 911, and Valkyrie V8 with clearcoat paint, steering/spinning wheels, flared arches, rear LED lightbar, multi-spoke rims with red calipers, suspension pitch & roll, and nitro exhaust flames.
- **Driving Physics & AI:** Arcade-sim drifting (`Space`) that charges **Nitro** (`Shift` / `E` / `N`), launch boost on green, 3 AI opponents (Club / Pro / Ace), spark collisions, and persistent best-time records.
- **Recorded Sound:** Real engine recordings blended by revs through a six-speed gearbox, exhaust backfires, tire squeal, curbs, gravel, crashes, passing traffic with Doppler, and a grandstand crowd.
- **Race Starter:** A motion-captured starter walks onto the grid, signals the countdown, and drops her arms for GO.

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
- **Race starter motion**: the data used in this project was obtained from [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu). The database was created with funding from NSF EIA-0196217.
- **Ferrari 458 Italia** model from [Three.js examples](https://github.com/mrdoob/three.js).
- **Porsche 911** model from [ASouthernCat/Porsche911-carshow-threejs](https://github.com/ASouthernCat/Porsche911-carshow-threejs).
- **CarConcept** hypercar model from [KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets).
- HDRIs & PBR textures from [Poly Haven](https://polyhaven.com) (CC0).
- **Sound recordings** from [Freesound](https://freesound.org) (all CC0): [Ferrari 360 Spider](https://freesound.org/s/241083/) by PritzProductions, [Lotus Elise](https://freesound.org/s/113205/) by victormalloy, [sports car acceleration](https://freesound.org/s/457560/) by florianreichelt, [anti-lag](https://freesound.org/s/797835/) by modusmogulus, [tire squeal](https://freesound.org/s/71739/) by audible-edge, [handbrake turn](https://freesound.org/s/71741/) by audible-edge, [burnout](https://freesound.org/s/71740/) by audible-edge, [car crash](https://freesound.org/s/237375/) by squareal, [car crash with glass](https://freesound.org/s/592388/) by magnuswaker, [collision](https://freesound.org/s/332058/) by qubodup, [metal crunch](https://freesound.org/s/675475/) by craigsmith, [nitro](https://freesound.org/s/404333/) by strexet, [rumble strip](https://freesound.org/s/62652/) by bsumusictech, [gravel road](https://freesound.org/s/251661/) by OBXJohn, [wind](https://freesound.org/s/361487/) by FunWithSound, [car pass-by](https://freesound.org/s/176215/) by sengjinn, [stadium crowd](https://freesound.org/s/649156/) by tylermyers1992, [crowd cheer](https://freesound.org/s/678545/) by mglennsound.
