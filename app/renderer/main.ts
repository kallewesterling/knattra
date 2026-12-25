import type { AppState, Bridge } from '../shared/messages';
import { browserBridge } from './browser';
import { AudioEngine } from './core/audio';
import { KeyboardModel, type KeyEvent } from './core/keyboard';

// Placeholder scene for milestone M1: each key drops a ball at its own place and rings a note.
// Hagen replaces it in M2.

declare global {
  interface Window {
    /** Set by the preload script in Electron, missing in a browser. */
    knattra?: Bridge;
  }
}

interface Ball {
  x: number;
  y: number;
  speed: number;
  radius: number;
  color: string;
  age: number;
}

const COLORS = ['#e4572e', '#f28f3b', '#f6c445', '#e86a92', '#c8553d'];
const MAX_BALLS = 8;
const LIFE_S = 3;

const bridge = window.knattra ?? browserBridge();
const canvas = document.querySelector('canvas')!;
const g = canvas.getContext('2d')!;
const keyboard = new KeyboardModel();
const audio = new AudioEngine();
let state: AppState = 'setup';
let balls: Ball[] = [];
let last = performance.now();

function resize(): void {
  canvas.width = innerWidth * devicePixelRatio;
  canvas.height = innerHeight * devicePixelRatio;
}

function respond(event: KeyEvent): void {
  const quiet = event.kind === 'quiet';
  if (quiet) audio.tick();
  else audio.chime(event.x);
  balls.push({
    x: event.x,
    y: 0.12 + event.row * 0.1,
    speed: 0,
    radius: quiet ? 0.012 : event.kind === 'big' ? 0.14 : 0.08,
    color: quiet ? '#fff6d8' : COLORS[Math.floor(event.x * COLORS.length)]!,
    age: 0,
  });
  balls = balls.slice(-MAX_BALLS);
}

function draw(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const { width: w, height: h } = canvas;
  g.globalAlpha = 1;
  g.fillStyle = '#a9d8ec';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#7dbb5e';
  g.fillRect(0, h * 0.85, w, h * 0.15);

  for (const ball of balls) {
    ball.age += dt;
    ball.speed += 1.6 * dt;
    ball.y += ball.speed * dt;
    const floor = 0.9 - ball.radius;
    if (ball.y > floor) {
      ball.y = floor;
      ball.speed = ball.speed > 0.15 ? -0.55 * ball.speed : 0;
    }
    g.globalAlpha = Math.max(0, Math.min(1, LIFE_S - ball.age));
    g.fillStyle = ball.color;
    g.beginPath();
    g.arc(ball.x * w, ball.y * h, ball.radius * h, 0, Math.PI * 2);
    g.fill();
  }
  balls = balls.filter((ball) => ball.age < LIFE_S);
  requestAnimationFrame(draw);
}

// While locked, every key is cancelled so that Chromium does nothing with it.
for (const type of ['keydown', 'keyup'] as const) {
  addEventListener(
    type,
    (key) => {
      if (state === 'setup') return;
      key.preventDefault();
      if (type === 'keyup' || key.repeat) return;
      const event = keyboard.press(key.code, performance.now());
      if (event) respond(event);
    },
    { capture: true },
  );
}
bridge.onState((newState) => {
  state = newState;
  document.body.dataset.state = state;
});
bridge.onHold((holding) => document.body.classList.toggle('holding', holding));
document.querySelector('button')!.addEventListener('click', () => {
  audio.resume(); // browsers allow sound only after a click
  bridge.start();
});
addEventListener('contextmenu', (event) => event.preventDefault());
addEventListener('resize', resize);
resize();
requestAnimationFrame(draw);
