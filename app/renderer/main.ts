import './core/alarm'; // first
import type { SceneName, Season } from '../shared/content';
import type { AppState, Bridge } from '../shared/messages';
import { WINDDOWN_MS } from '../shared/settings';
import { GOODNIGHT_SUNSET_MS, isLocked } from '../shared/state';
import { browserBridge } from './browser';
import { AudioEngine, semitone } from './core/audio';
import { keyAt, KeyboardModel, type KeyEvent } from './core/keyboard';
import { Turn } from './core/turn';
import { Friends } from './scenes/friends';
import { Ord } from './scenes/ord';
import { QUIET_MS, type Scene } from './scenes/scene';
import { Speldosan } from './scenes/speldosan';
import { Setup } from './setup/setup';
import { FILM_FPS, isFelt, setFelt } from './world/felt';
import { clamp01, smooth } from './world/kit';
import { Stage } from './world/stage';
import { asWeather, Weather } from './world/weather';

declare global {
  interface Window {
    /** Set by the preload script in Electron, missing in a browser. */
    knattra?: Bridge;
  }
}

const SUNRISE_S = 6;
/** The fade to black takes 5 seconds in style.css; after this nothing is drawn. */
const DARK_MS = 5500;
/** The last line of Blinka lilla stjärna, as half steps. */
const LULLABY = [5, 5, 4, 4, 2, 2, 0];
const LULLABY_MS = 620;
/** Pictures a second at night and in a menu that is left alone. */
const RESTING_FPS = 20;
/** What a key or a choice set going has settled after this. */
const BUSY_MS = 4000;
/** A page that comes back after a crash skips ahead this far, past the way out of the hut. */
const SETTLED_S = 9;
const bridge = window.knattra ?? browserBridge();
const stage = new Stage(document.querySelector('canvas')!);
const audio = new AudioEngine(bridge.clip);
const keyboard = new KeyboardModel();
const settings = await bridge.load();
await document.fonts.load('700 40px Andika', 'AÅÄÖ');

if (bridge.web) {
  document.body.dataset.web = 'yes';
  if (matchMedia('(any-pointer: coarse)').matches) document.querySelector('#tip')!.prepend('Meny: håll fingret här i två sekunder', document.createElement('br'));
}

let state: AppState = 'setup';
let stateSince = performance.now();
let scene: Scene;
/** The sea has none. */
let weather: Weather | null = null;
let shown = '';
let quietTimer: number | undefined;
/** How light and how sleepy it was when the state last changed: the goodnight goes on from there. */
let before = { time: 1, sleepy: 0 };
let lullaby: number[] = [];
let last = performance.now();
/** Time that has passed since the world last moved, in seconds, and whether a key wants it to move now. */
let waited = 0;
let hurry = false;
/** Until when to draw every picture. */
let busyUntil = 0;
const turn = new Turn();
let grabbed = 0;

function makeScene(name: SceneName): Scene {
  const world = { audio, settings };
  if (name === 'speldosan') return new Speldosan(world);
  if (name === 'ord') return new Ord(world);
  return new Friends(name, world);
}
function look(): void {
  setFelt(settings.look === 'filt', settings.calm);
  document.body.dataset.look = settings.look;
  stage.setCalm(settings.calm);
}
/** In the menu a weather that is chosen is there at once, so that it can be seen. In play it begins, and is heard. */
function makeWeather(playing: boolean): Weather {
  const tried = asWeather(bridge.weather);
  if (tried) return new Weather(settings.season, audio, tried);
  const { weather: chosen } = settings;
  return new Weather(settings.season, audio, chosen === 'vaxlande' ? null : chosen, playing ? 'clouds' : 'all');
}
/** `fresh` is a new session, which always starts from a fresh scene; in Setup it is rebuilt when a choice changes. */
function openScene(fresh = false): void {
  const key = `${settings.scene} ${settings.season satisfies Season} ${settings.weather}`;
  if (!fresh && key === shown) return;
  if (scene) {
    stage.scene.remove(scene.root);
    scene.dispose();
  }
  scene = makeScene(settings.scene);
  shown = key;
  document.body.dataset.scene = settings.scene;
  stage.setUnderWater(scene.underWater ?? false);
  stage.scene.add(scene.root);
  if (weather) {
    stage.scene.remove(weather.root);
    weather.dispose();
  }
  weather = scene.underWater ? null : makeWeather(fresh);
  if (weather) stage.scene.add(weather.root);
  void audio.prepare(scene.clips);
}

/** 0 before the wind-down, 1 when it is over. */
function sleepiness(now: number): number {
  if (state === 'night' || state === 'dark') return 1;
  if (state === 'goodnight') return before.sleepy + (1 - before.sleepy) * clamp01((now - stateSince) / GOODNIGHT_SUNSET_MS);
  return state === 'winddown' ? clamp01(((now - stateSince) * bridge.timeScale) / WINDDOWN_MS) : 0;
}
/** Morning, day, golden light in the last tenth, dusk and night (spec §6.5). */
function timeOfDay(now: number): number {
  const age = (now - stateSince) / 1000;
  if (state === 'setup' || state === 'locking') return scene.daylight;
  if (state === 'dark') return 4;
  if (state === 'goodnight') return before.time + (4 - before.time) * smooth(clamp01((now - stateSince) / GOODNIGHT_SUNSET_MS));
  if (state !== 'play') return Math.max(scene.daylight, 2) + (4 - Math.max(scene.daylight, 2)) * smooth(sleepiness(now));
  const rising = Math.max(0, scene.daylight - 1 + smooth(clamp01(age / SUNRISE_S)));
  if (!settings.minutes) return rising;
  const golden = clamp01(((age * bridge.timeScale) / (settings.minutes * 60) - 0.9) / 0.1);
  return Math.max(rising, scene.daylight + (Math.max(2, scene.daylight) - scene.daylight) * golden);
}

function respond(event: KeyEvent): void {
  if (state === 'dark' || state === 'locking') return;
  busyUntil = performance.now() + BUSY_MS;
  if (state === 'night' || state === 'goodnight') return stage.twinkle(event.x);
  const sleepy = sleepiness(performance.now());
  event.energy *= 1 - sleepy;
  scene.press(event, sleepy);
  hurry = true;
  clearTimeout(quietTimer);
  quietTimer = setTimeout(() => (state === 'play' || state === 'winddown') && scene.quiet(sleepy), QUIET_MS);
}

/** Moves everything on by the time that has been waited for. */
function move(now: number): void {
  const sleepy = sleepiness(now), time = timeOfDay(now);
  if (weather) {
    weather.muted = state === 'setup' || state === 'locking';
    // The menu shows a weather that was chosen, but nothing comes and goes there.
    weather.update(waited, time, state === 'play' || (weather.muted && settings.weather !== 'vaxlande'), bridge.timeScale);
  }
  for (; waited > 0.0001; waited -= Math.min(0.05, waited)) scene.update(Math.min(0.05, waited), sleepy);
  waited = 0;
  stage.gloom = weather?.gloom ?? 0;
  stage.light(time);
  scene.root.rotation.y = turn.angle;
  stage.tilt(turn.tilt);
  const sky = scene.root.getObjectByName('sky');
  if (sky) sky.rotation.y = -turn.angle;
}
function draw(now: number): void {
  requestAnimationFrame(draw);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (document.hidden || (state === 'dark' && now - stateSince > DARK_MS)) return; // nothing to see, so rest
  waited += dt;
  if (turn.update(dt)) hurry = true;
  // The felt world moves like a film made by hand, but answers a key at once. In between, the last
  // picture stays and nothing is drawn.
  if (isFelt() && waited < (hurry ? 1 / 24 : 1 / FILM_FPS) - 0.004) return;
  if ((state === 'night' || state === 'setup') && !hurry && now > busyUntil && waited < 1 / RESTING_FPS - 0.004) return;
  hurry = false;
  const passed = waited;
  move(now);
  stage.render(passed, isFelt());
}

/** The touchpad may turn the world while playing, and in the menu to try it. */
const turns = (): boolean => settings.trackpad && (state === 'play' || state === 'winddown' || state === 'setup');
/** Holds the pointer inside the page, so that it can go on for ever and never reaches anything else.
    Escape lets go of it, so ask again now and then. */
function grab(): void {
  if (!settings.trackpad || state === 'setup' || document.pointerLockElement || performance.now() - grabbed < 1500) return;
  grabbed = performance.now();
  void Promise.resolve(document.documentElement.requestPointerLock()).catch(() => {});
}
addEventListener('mousemove', (event) => {
  if (state === 'setup') busyUntil = performance.now() + BUSY_MS;
  grab();
  // In the menu the pointer has other things to do, so there the world is dragged.
  if (turns() && (state !== 'setup' || (event.buttons && event.target instanceof HTMLCanvasElement))) turn.push(event.movementX, event.movementY);
});
addEventListener('wheel', (event) => {
  if (turns() && (state !== 'setup' || event.target instanceof HTMLCanvasElement)) turn.push(-event.deltaX, -event.deltaY);
}, { passive: true });

// While locked, every key is cancelled so that Chromium does nothing with it.
for (const type of ['keydown', 'keyup'] as const) {
  addEventListener(
    type,
    (key) => {
      if (state === 'setup') return;
      key.preventDefault();
      if (type === 'keyup' || key.repeat) return;
      grab();
      const event = keyboard.press(key.code, performance.now(), settings.lively);
      if (event) respond(event);
    },
    { capture: true },
  );
}
// A web page may be opened where there are no keys: then the screen is the keyboard.
if (bridge.web) {
  addEventListener('pointerdown', (touch) => {
    if (state === 'setup' || touch.pointerType === 'mouse' || (touch.target as Element).closest?.('#tip')) return;
    const event = keyboard.press(keyAt(touch.clientX / innerWidth, touch.clientY / innerHeight), performance.now(), settings.lively);
    if (event) respond(event);
  });
}
for (const type of ['contextmenu', 'wheel', 'dragstart'] as const) {
  addEventListener(type, (event) => (state === 'setup' && type === 'wheel') || event.preventDefault(), { passive: false });
}

const setup = new Setup(bridge, audio, settings, () => {
  busyUntil = performance.now() + BUSY_MS;
  look();
  openScene();
});
look();
openScene();
const aside = (atOnce = false): void => stage.aside(state === 'setup' ? setup.covers() : 0, atOnce);
aside(true);
addEventListener('resize', () => aside(true));

bridge.onState((newState, age) => {
  const now = performance.now();
  before = { time: timeOfDay(now), sleepy: sleepiness(now) };
  lullaby.forEach(clearTimeout);
  lullaby = [];
  if (newState === 'play' && state !== 'play') openScene(true);
  if (newState !== 'setup') {
    setup.leave();
    audio.resume(); // a browser allows sound only after a click or a key
  }
  if (newState === 'setup' || newState === 'goodnight') audio.hush();
  if (newState === 'goodnight') {
    clearTimeout(quietTimer);
    lullaby = LULLABY.map((n, i) => setTimeout(() => audio.note(semitone(n), 'speldosa', 1 - i * 0.08), 500 + i * LULLABY_MS));
  }
  state = newState;
  stateSince = now - age;
  busyUntil = now + BUSY_MS;
  if (isLocked(state) && age > 3000) for (let t = 0; t < SETTLED_S; t += 0.05) scene.update(0.05, sleepiness(now));
  document.body.dataset.state = state;
  aside();
  grabbed = 0;
  if (state === 'setup') document.exitPointerLock();
  else grab();
  if (state !== 'play' && state !== 'winddown') turn.home();
  audio.loudness(state === 'winddown' || state === 'goodnight' ? 0.6 : 1);
});
bridge.onHold((holding) => document.body.classList.toggle('holding', holding));
bridge.onLock((status) => setup.lock(status));
document.body.dataset.ready = 'yes';
bridge.ready();
requestAnimationFrame(draw);
