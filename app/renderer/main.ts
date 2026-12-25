import type { SceneName, Season } from '../shared/content';
import type { AppState, Bridge } from '../shared/messages';
import { WINDDOWN_MS } from '../shared/settings';
import { GOODNIGHT_SUNSET_MS, isLocked } from '../shared/state';
import { browserBridge } from './browser';
import { AudioEngine, semitone } from './core/audio';
import { KeyboardModel, type KeyEvent } from './core/keyboard';
import { Friends } from './scenes/friends';
import { Ord } from './scenes/ord';
import { QUIET_MS, type Scene } from './scenes/scene';
import { Speldosan } from './scenes/speldosan';
import { Setup } from './setup/setup';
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
const bridge = window.knattra ?? browserBridge();
const stage = new Stage(document.querySelector('canvas')!);
const audio = new AudioEngine(bridge.clip);
const keyboard = new KeyboardModel();
const settings = await bridge.load();
await document.fonts.load('700 40px Andika', 'AÅÄÖ');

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

function makeScene(name: SceneName): Scene {
  const world = { audio, settings };
  if (name === 'speldosan') return new Speldosan(world);
  if (name === 'ord') return new Ord(world);
  return new Friends(name, world);
}
/** A new session always starts from a fresh scene; in Setup it is rebuilt when a choice changes. */
function openScene(fresh = false): void {
  const key = `${settings.scene} ${settings.season satisfies Season}`;
  if (!fresh && key === shown) return;
  if (scene) stage.scene.remove(scene.root);
  scene = makeScene(settings.scene);
  shown = key;
  document.body.dataset.scene = settings.scene;
  stage.setUnderWater(scene.underWater ?? false);
  stage.scene.add(scene.root);
  if (weather) {
    stage.scene.remove(weather.root);
    weather.dispose();
  }
  weather = scene.underWater ? null : new Weather(settings.season, audio, asWeather(bridge.weather));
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
  if (state === 'setup') return scene.daylight;
  if (state === 'dark') return 4;
  if (state === 'goodnight') return before.time + (4 - before.time) * smooth(clamp01((now - stateSince) / GOODNIGHT_SUNSET_MS));
  if (state !== 'play') return Math.max(scene.daylight, 2) + (4 - Math.max(scene.daylight, 2)) * smooth(sleepiness(now));
  const rising = Math.max(0, scene.daylight - 1 + smooth(clamp01(age / SUNRISE_S)));
  if (!settings.minutes) return rising;
  const golden = clamp01(((age * bridge.timeScale) / (settings.minutes * 60) - 0.9) / 0.1);
  return Math.max(rising, scene.daylight + (Math.max(2, scene.daylight) - scene.daylight) * golden);
}

function respond(event: KeyEvent): void {
  if (state === 'dark') return;
  if (state === 'night' || state === 'goodnight') return stage.twinkle(event.x);
  const sleepy = sleepiness(performance.now());
  event.energy *= 1 - sleepy;
  scene.press(event, sleepy);
  clearTimeout(quietTimer);
  quietTimer = setTimeout(() => (state === 'play' || state === 'winddown') && scene.quiet(sleepy), QUIET_MS);
}

function draw(now: number): void {
  requestAnimationFrame(draw);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state === 'dark' && now - stateSince > DARK_MS) return; // nothing to see, so rest
  const sleepy = sleepiness(now);
  scene.update(dt, sleepy);
  const time = timeOfDay(now);
  weather?.update(dt, time, state === 'play', bridge.timeScale);
  stage.gloom = weather?.gloom ?? 0;
  stage.light(time);
  stage.render(dt);
}

// While locked, every key is cancelled so that Chromium does nothing with it.
for (const type of ['keydown', 'keyup'] as const) {
  addEventListener(
    type,
    (key) => {
      if (state === 'setup') return;
      key.preventDefault();
      if (type === 'keyup' || key.repeat) return;
      const event = keyboard.press(key.code, performance.now(), settings.lively);
      if (event) respond(event);
    },
    { capture: true },
  );
}
for (const type of ['contextmenu', 'wheel', 'dragstart'] as const) {
  addEventListener(type, (event) => (state === 'setup' && type === 'wheel') || event.preventDefault(), { passive: false });
}

const setup = new Setup(bridge, audio, settings, () => {
  stage.setCalm(settings.calm);
  openScene();
});
stage.setCalm(settings.calm);
openScene();

bridge.onState((newState) => {
  const now = performance.now();
  before = { time: timeOfDay(now), sleepy: sleepiness(now) };
  lullaby.forEach(clearTimeout);
  lullaby = [];
  if (newState === 'play' && state !== 'play') openScene(true);
  if (newState === 'setup' || newState === 'goodnight') audio.hush();
  if (newState === 'goodnight') {
    clearTimeout(quietTimer);
    lullaby = LULLABY.map((n, i) => setTimeout(() => audio.note(semitone(n), 'speldosa', 1 - i * 0.08), 500 + i * LULLABY_MS));
  }
  state = newState;
  stateSince = now;
  document.body.dataset.state = state;
  audio.loudness(state === 'winddown' || state === 'goodnight' ? 0.6 : 1);
});
bridge.onHold((holding) => document.body.classList.toggle('holding', holding));
bridge.onLock((status) => setup.lock(status));
bridge.ready();
document.body.dataset.ready = 'yes';
requestAnimationFrame(draw);
