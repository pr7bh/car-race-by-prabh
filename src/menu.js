import * as THREE from 'three';
import { formatTime, ordinal } from './hud.js';

// The menu: a list of big entries, and a screen for each of them. It only shows and reports choices,
// the game itself (main.js) holds them and acts on them.

const $ = (id) => document.getElementById(id);

const TITLES = { home: '', garage: 'Garage', circuit: 'Circuit', setup: 'Race setup', records: 'Records', controls: 'Controls' };

// Arrow keys that do something on each screen
const ARROWS = { home: '↑↓', garage: '←→', circuit: '←→', setup: '↑↓←→', records: '↑↓←→', controls: '' };

const CAR_TEXT = {
  viper: 'Balanced. Quick everywhere and easy to trust.',
  apex911: 'Drift specialist. Grips hard, then slides on command.',
  valkyrie: 'Highest top speed. Needs a steady hand in corners.',
};
const TRACK_TEXT = {
  suncoast: 'Fast bends along the sea',
  alpine: 'Tight hairpins in the snow',
  neon: 'Night race at the docks',
  tokyo: 'Wet expressway in the rain',
};
const RIVALS = {
  easy: ['Club', 'Relaxed rivals, good for learning a circuit.'],
  normal: ['Pro', 'They keep up and punish mistakes.'],
  hard: ['Ace', 'Faster than you unless you drift well.'],
};
const TRAFFIC = {
  off: ['no traffic', 'Only the four racers on the road.'],
  light: ['light traffic', 'A few everyday cars to get past.'],
  heavy: ['heavy traffic', 'A busy road. Close passes earn drift points.'],
};

const laps = (n) => `${n} ${n === 1 ? 'lap' : 'laps'}`;

// The course of a circuit, scaled to fit a square of 100 x 100
function trackPath(points) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), true, 'catmullrom', 0.45);
  const line = curve.getPoints(160);
  const box = new THREE.Box3().setFromPoints(line);
  const size = box.getSize(new THREE.Vector3());
  const scale = 88 / Math.max(size.x, size.z);
  const at = (p) => [
    50 + (p.x - (box.min.x + box.max.x) / 2) * scale,
    50 + (p.z - (box.min.z + box.max.z) / 2) * scale,
  ].map((v) => v.toFixed(1));
  return { d: `M${line.map((p) => at(p).join(' ')).join('L')}Z`, start: at(line[0]) };
}

export function leaderboardRows(entries) {
  if (!entries.length) return '<p class="lb-empty">No times yet. Finish a race to set the first one.</p>';
  return entries.map((e, i) => `
    <div class="res-row ${i === 0 ? 'first' : ''}">
      <b>${ordinal(i + 1)}</b>
      <span>${e.car}</span>
      <small>${e.topSpeed} km/h</small>
      <span class="res-time">${formatTime(e.time)}</span>
    </div>`).join('');
}

// Up and down between the rows of a screen, left and right between the options of a row.
// Works for every element with `data-row`: a single button, or a group of them. True if it went to another row.
export function moveFocus(root, key) {
  const rows = [...root.querySelectorAll('[data-row]')].filter((row) => row.offsetParent);
  if (!rows.length) return false;
  const options = (row) => (row.matches('button') ? [row] : [...row.querySelectorAll('button')]);
  const current = document.activeElement;
  const at = rows.findIndex((row) => row.contains(current));
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const next = rows[at < 0 ? 0 : (at + (key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length];
    const list = options(next);
    (list.find((b) => b.getAttribute('aria-pressed') === 'true') ?? list[0]).focus();
    return document.activeElement !== current;
  }
  if (at >= 0) {
    const list = options(rows[at]);
    if (list.length < 2) return false;
    const step = key === 'ArrowRight' ? 1 : list.length - 1;
    const button = list[(list.indexOf(current) + step) % list.length];
    button.focus();
    button.click();
  }
  return false;
}

export class Menu {
  // `pick`: functions for every choice, `race`: start, `opened`: called with the name of each screen,
  // `play`: a sound for what the keyboard does (clicks have theirs already)
  constructor({ tracks, cars, pick, race, opened, play, toggleSound, bestTime, board }) {
    Object.assign(this, { tracks, cars, opened, play, bestTime, board });
    this.root = $('menu-overlay');
    this.screens = [...this.root.querySelectorAll('.menu-screen')];
    this.screen = 'home';
    this.paths = tracks.map((t) => trackPath(t.points));

    $('car-selector').innerHTML = cars.map((c, i) => this.#card(i, `/menu/car-${c.id}.webp`, c.name)).join('');
    $('track-selector').innerHTML = tracks.map((t, i) => this.#card(i, `/menu/track-${t.id}.webp`, t.name)).join('');
    $('board-tracks').innerHTML = tracks.map((t, i) => `<button type="button" data-value="${i}">${t.name}</button>`).join('');

    const choose = (id, act, leave = true) => $(id).addEventListener('click', (e) => {
      const button = e.target.closest('button');
      if (!button) return;
      // Enter on what is chosen already confirms it (clicks from the keyboard have no `detail`)
      if (leave && e.detail === 0 && button.getAttribute('aria-pressed') === 'true') this.open('home');
      else act(button.dataset.value);
    });
    choose('car-selector', (v) => pick.car(Number(v)));
    choose('track-selector', (v) => pick.track(Number(v)));
    choose('lap-selector', (v) => pick.laps(Number(v)));
    choose('diff-selector', pick.difficulty);
    choose('traffic-selector', pick.traffic);
    choose('board-tracks', (v) => this.#showBoard({ track: Number(v) }), false);
    choose('board-laps', (v) => this.#showBoard({ laps: Number(v) }), false);

    $('start-btn').addEventListener('click', race);
    $('menu-race').addEventListener('click', race);
    $('menu-back').addEventListener('click', () => this.open('home'));
    $('menu-sound').addEventListener('click', toggleSound);
    for (const button of this.root.querySelectorAll('[data-open]')) {
      button.addEventListener('click', () => this.open(button.dataset.open));
    }
    // The mouse moves the same highlight as the keyboard
    this.root.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'mouse') e.target.closest('.nav-item')?.focus({ preventScroll: true });
    });
  }

  #card(value, picture, name) {
    return `<button type="button" class="card" data-value="${value}"><img src="${picture}" alt="" width="320" height="180" /><span>${name}</span></button>`;
  }

  get visible() {
    return !this.root.classList.contains('hidden');
  }

  open(screen) {
    const from = this.screen;
    this.screen = screen;
    this.root.dataset.screen = screen;
    this.root.classList.remove('hidden');
    $('menu-title').textContent = TITLES[screen];
    $('hint-choose').innerHTML = [...ARROWS[screen]].map((key) => `<kbd>${key}</kbd>`).join('');
    for (const el of this.screens) el.classList.toggle('current', el.dataset.screen === screen);
    if (screen === 'records') this.#showBoard({ track: this.choices.track, laps: this.choices.laps });
    this.root.scrollTop = 0;
    this.focus(from);
    this.opened(screen);
  }

  // Highlight the entry you came from, or what is selected right now
  focus(from = 'home') {
    const current = this.screens.find((el) => el.dataset.screen === this.screen);
    const target = this.screen === 'home'
      ? current.querySelector(`[data-open="${from}"]`) ?? $('start-btn')
      : current.querySelector('[aria-pressed="true"]') ?? $('menu-back');
    target.focus({ preventScroll: true });
  }

  hide() {
    document.activeElement?.blur(); // or the next Enter still presses a button nobody sees
    this.root.classList.add('hidden');
  }

  // Returns true if the key was meant for the menu
  key(code) {
    if (code.startsWith('Arrow')) {
      if (moveFocus(this.screens.find((el) => el.dataset.screen === this.screen), code)) this.play('move');
      return true;
    }
    if ((code === 'Escape' || code === 'Backspace') && this.screen !== 'home') {
      this.play('back');
      this.open('home');
      return true;
    }
    return false;
  }

  // Show the current choices: { track, car, laps, difficulty, traffic }
  update(choices) {
    this.choices = choices;
    const track = this.tracks[choices.track];
    const car = this.cars[choices.car];
    const best = this.bestTime(choices.track, choices.laps);

    $('note-race').textContent = `${track.name}, ${laps(choices.laps)}`;
    $('note-garage').textContent = car.name;
    $('note-circuit').textContent = track.name;
    $('note-setup').textContent = `${RIVALS[choices.difficulty][0]}, ${TRAFFIC[choices.traffic][0]}`;
    $('note-records').textContent = best ? formatTime(best) : '';

    this.#press('car-selector', choices.car);
    this.#press('track-selector', choices.track);
    this.#press('lap-selector', choices.laps);
    this.#press('diff-selector', choices.difficulty);
    this.#press('traffic-selector', choices.traffic);
    $('diff-text').textContent = RIVALS[choices.difficulty][1];
    $('traffic-text').textContent = TRAFFIC[choices.traffic][1];

    $('car-name').textContent = car.name;
    $('car-text').textContent = CAR_TEXT[car.id];
    const stats = [
      ['Top speed', car.stats.spd, `${Math.round(car.topSpeed * 3.6)} km/h`],
      ['Acceleration', car.stats.acc, car.stats.acc],
      ['Grip', car.stats.grp, car.stats.grp],
    ];
    const list = $('car-stats');
    if (!list.children.length) list.innerHTML = stats.map(([name]) => `<div><dt>${name}</dt><dd></dd><i></i></div>`).join('');
    stats.forEach(([, amount, label], i) => {
      list.children[i].style.setProperty('--amount', amount / 100);
      list.children[i].querySelector('dd').textContent = label;
    });

    const { d, start } = this.paths[choices.track];
    for (const path of $('track-map').querySelectorAll('path')) path.setAttribute('d', d);
    const dot = $('track-map').querySelector('circle');
    dot.setAttribute('cx', start[0]);
    dot.setAttribute('cy', start[1]);
    $('track-name').textContent = track.name;
    $('track-text').textContent = [
      TRACK_TEXT[track.id], track.lengthLabel.toLowerCase(), best ? `your best over ${laps(choices.laps)}: ${formatTime(best)}` : null,
    ].filter(Boolean).join(', ');
  }

  #press(id, value) {
    for (const button of $(id).querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.value === String(value)));
    }
  }

  #showBoard({ track = this.boardTrack, laps: count = this.boardLaps }) {
    this.boardTrack = track;
    this.boardLaps = count;
    this.#press('board-tracks', track);
    this.#press('board-laps', count);
    $('menu-leaderboard').innerHTML = leaderboardRows(this.board(track, count));
  }
}
