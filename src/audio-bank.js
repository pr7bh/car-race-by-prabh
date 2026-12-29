// Where to find each sound inside the audio files in public/audio (all recordings are CC0, see README).

// Engine recordings, cut into short seamless loops that each hold one engine speed:
// [pitch in Hz, start, length], times in seconds
export const ENGINES = {
  viper: {
    url: '/audio/engine-viper.mp3',
    loops: [
      [37.0, 0.07, 1.8096],
      [47.3, 2.0696, 1.9243],
      [60.3, 4.1839, 1.9309],
      [77.1, 6.3048, 1.9208],
      [98.4, 8.4156, 1.8763],
      [125.7, 10.4819, 3.7088],
      [160.5, 14.3807, 3.747],
      [205.0, 18.3177, 3.5749],
    ],
  },
  apex911: {
    url: '/audio/engine-apex911.mp3',
    loops: [
      [40.0, 0.07, 1.8305],
      [49.9, 2.0905, 1.9347],
      [62.1, 4.2151, 1.9205],
      [77.5, 6.3257, 1.9312],
      [96.5, 8.4469, 3.5274],
      [120.3, 12.1643, 3.6179],
      [150.0, 15.9722, 3.5166],
    ],
  },
  valkyrie: {
    url: '/audio/engine-valkyrie.mp3',
    loops: [
      [70.7, 0.07, 1.8617],
      [89.1, 2.1217, 1.9035],
      [112.5, 4.2151, 1.9101],
      [141.9, 6.3153, 1.9],
      [179.0, 8.4053, 3.6215],
      [225.9, 12.2167, 3.5227],
      [285.0, 15.9295, 3.5479],
    ],
  },
};

// Sounds of the menus: [start, length]. A file of its own, so that it is ready before anything is clicked.
export const MENU_URL = '/audio/menu.mp3';
export const MENU_SOUNDS = {
  move0: [0.07, 0.05],
  move1: [0.25, 0.028],
  move2: [0.408, 0.035],
  move3: [0.573, 0.05],
  choose: [0.753, 0.2],
  back: [1.083, 0.12],
  start: [1.333, 1],
};

// For the slow motion
export const SLOWMO_URL = '/audio/slowmo.mp3';
export const SLOWMO_SOUNDS = {
  boom: [0.07, 4.6],
  whoosh: [4.79, 2.4], // loudest after 0.66 s
};

// Rain and thunder, only downloaded for a circuit in the rain
export const STORM_URL = '/audio/storm.mp3';
export const STORM_SOUNDS = {
  thunder0: [0.07, 8.5],
  thunder1: [8.69, 10.5],
  thunder2: [19.31, 12.5],
  rain: [32, 8], // loop
};

export const EFFECTS_URL = '/audio/effects.mp3';

// Effects: [start, length]. The loops repeat seamlessly.
export const EFFECTS = {
  pop0: [0.07, 0.176],
  pop1: [0.366, 0.176],
  pop2: [0.662, 0.176],
  pop3: [0.958, 0.176],
  skid: [1.2539, 3.2913], // loop
  screech: [4.7353, 1.35],
  launch: [6.2053, 2.6],
  crash: [8.9253, 1.605],
  crashHeavy: [10.6503, 2.15],
  bump: [12.9203, 0.78],
  scrape: [13.8203, 1.5],
  nitro: [15.4403, 2.4],
  nitroLoop: [17.9603, 1.7079], // loop
  curb: [19.8582, 2.6089], // loop
  gravel: [22.6571, 3.4033], // loop
  wind: [26.2504, 3.9988], // loop
  pass: [30.4392, 3.4],
  crowd: [33.9592, 6.9091], // loop
  cheer: [41.0583, 6.3],
};
