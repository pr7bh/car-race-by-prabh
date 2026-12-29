# APEX GT — 3D Browser Car Racing

A 3D browser car racing game built with **Three.js** and **Vite**.

## Features
- **Night-City Menu:** A live 3D cover scene behind the menu: the race starter sits on the hood of the car you chose, on wet asphalt, with the other two cars and a neon skyline behind her. Garage, circuit, race setup and records each have their own camera move. Works with mouse, keyboard and touch.
- **Race Display:** Rev counter with speed, gear and nitro ring, live standings, minimap, lap times, and results with your five best times per circuit.
- **4 Procedural 3D Circuits:** Suncoast GP, Alpine Hairpins, Neon Harbor, and Rainy Tokyo with reflective sky environment maps, dynamic shadows, chevron apex signs, tire stacks, fluttering flags, clouds/starfields, palms, mountains, and lit skyscrapers.
- **Slow Motion:** Time nearly stands still at the finish line and in heavy crashes. The camera swings around the car, and the sound goes deep.
- **City in Time with the Music:** In Neon Harbor and Rainy Tokyo, the windows show the song like an equalizer, and signs, street lamps and curbs pulse with its bass. Tail lights draw long red streaks into the night.
- **Storm over Tokyo:** The wet road mirrors the city, with puddles and rings around the raindrops. Lightning strikes behind the skyline, and its thunder arrives as much later as in real life.
- **Nitro:** Blue jets of fire light up the road, and the picture stretches and blurs toward the edges.
- **3 GT Cars:** GT-R Viper, Apex 911, and Valkyrie V8 with clearcoat paint, wheels that steer and roll, flared arches, rear LED lightbar, multi-spoke rims with red calipers, suspension pitch & roll, and nitro exhaust flames.
- **Driving Physics & AI:** Arcade-sim drifting (`Space`) that charges **Nitro** (`Shift` / `E` / `N`), launch boost on green, 3 AI opponents (Club / Pro / Ace), spark collisions, and persistent best-time records.
- **Recorded Sound:** Real engine recordings blended by revs through a six-speed gearbox, exhaust backfires, tire squeal, curbs, gravel, crashes, passing traffic with Doppler, and a grandstand crowd. The menus click with a handbrake, a seat belt and an impact gun.
- **Music:** Songs play in a loop all the time, in the menus and in the race. They come from `src/music/`: put your own files (mp3, m4a or ogg) there. Git ignores new ones, because this repository is public and most songs may not be published.
- **Race Starter:** A motion-captured starter in a red bikini and red stiletto heels walks onto the grid with a checkered flag, points out both rows of cars, throws her arms up and drops the flag for GO. Flag and hair move in the wind of the passing cars.
- **Reduced Motion:** If the device asks for less motion, the city lights stay steady, lightning is a soft glow, and there is no blur or slow motion.

## Controls
- `W A S D` / Arrow Keys — Drive & steer
- `Space` — Drift
- `Shift` / `E` / `N` — Nitro boost
- `C` — Switch camera (Chase / Far / Hood)
- `R` — Reset onto track
- `M` — Mute / unmute audio
- `F` — Full screen
- `P` / `Esc` — Pause

## Run Locally
```bash
npm install
npm run dev
```

## Live Demo
Deployed at [car-race-by-prabh.vercel.app](https://car-race-by-prabh.vercel.app)

## Credits
- **Race starter**: [Azure Horizon Bikini Portrait](https://sketchfab.com/3d-models/azure-horizon-bikini-portrait-3eb692eed94f49e9982f8d3a050e82f8) 3D model by [markrobust10](https://sketchfab.com/markrobust10), used under the [Sketchfab Standard License](https://sketchfab.com/licenses). Rebuilt with a skeleton for this game on the [MakeHuman](http://www.makehumancommunity.org) base mesh (CC0), with the bikini recolored red and stiletto heels added. The license doesn't allow offering the model as a separate file, so `starter.bin` is stored scrambled.
- **Race starter motion**: walking, running, waiting and raising the flag from the [Open Motion Project](https://accad.osu.edu/research/motion-lab/mocap-system-and-data) by ACCAD/The Ohio State University ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), adapted). Hand signals, bow and turn were obtained from [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu); the database was created with funding from NSF EIA-0196217.
- **Ferrari 458 Italia** model from [Three.js examples](https://github.com/mrdoob/three.js).
- **Porsche 911** model from [ASouthernCat/Porsche911-carshow-threejs](https://github.com/ASouthernCat/Porsche911-carshow-threejs).
- **CarConcept** hypercar model from [KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets).
- HDRIs & PBR textures from [Poly Haven](https://polyhaven.com) (CC0). The skyline behind the menu is [Shanghai Bund](https://polyhaven.com/a/shanghai_bund) by Greg Zaal.
- **Font**: [Saira](https://github.com/Omnibus-Type/Saira) by Omnibus-Type, under the [SIL Open Font License](public/fonts/OFL.txt).
- **Songs:** "CEO", "Customs" and "G-Star" by Cheema Y and "XYZ" by Real Boss, used with the artists' permission. They are not free to reuse.
- **Sound recordings** from [Freesound](https://freesound.org) (all CC0): [Ferrari 360 Spider](https://freesound.org/s/241083/) by PritzProductions, [Lotus Elise](https://freesound.org/s/113205/) by victormalloy, [sports car acceleration](https://freesound.org/s/457560/) by florianreichelt, [anti-lag](https://freesound.org/s/797835/) by modusmogulus, [tire squeal](https://freesound.org/s/71739/) by audible-edge, [handbrake turn](https://freesound.org/s/71741/) by audible-edge, [burnout](https://freesound.org/s/71740/) by audible-edge, [car crash](https://freesound.org/s/237375/) by squareal, [car crash with glass](https://freesound.org/s/592388/) by magnuswaker, [collision](https://freesound.org/s/332058/) by qubodup, [metal crunch](https://freesound.org/s/675475/) by craigsmith, [nitro](https://freesound.org/s/404333/) by strexet, [rumble strip](https://freesound.org/s/62652/) by bsumusictech, [gravel road](https://freesound.org/s/251661/) by OBXJohn, [wind](https://freesound.org/s/361487/) by FunWithSound, [car pass-by](https://freesound.org/s/176215/) by sengjinn, [stadium crowd](https://freesound.org/s/649156/) by tylermyers1992, [crowd cheer](https://freesound.org/s/678545/) by mglennsound. In the menus: [handbrake clicks](https://freesound.org/s/173007/) by ninebilly, [car seatbelt click](https://freesound.org/s/50900/) by RutgerMuller, [hand brake](https://freesound.org/s/126043/) by mhtaylor67, [impact gun](https://freesound.org/s/466716/) by dudebrobrodude. In the storm: [close thunder strike](https://freesound.org/s/840628/) by loganzsound, thunder [#7](https://freesound.org/s/760214/) and [#9](https://freesound.org/s/760216/) by Kinoton, [light rain](https://freesound.org/s/167034/) by soundrecorder7. In slow motion: [cinematic boom](https://freesound.org/s/559529/) by Rizzard, [deep whoosh](https://freesound.org/s/877977/) by Qvantor.
