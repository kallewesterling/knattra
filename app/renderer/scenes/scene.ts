import type * as THREE from 'three';
import type { Settings } from '../../shared/settings';
import type { AudioEngine } from '../core/audio';
import type { KeyEvent } from '../core/keyboard';

export interface World {
  audio: AudioEngine;
  settings: Settings;
}
export interface Scene {
  readonly root: THREE.Group;
  /** Sound files to have ready before the first key press. */
  readonly clips: string[];
  readonly underWater?: boolean;
  /** The time of day this scene is played in; 1 is day, 3 is dusk. */
  readonly daylight: number;
  /** `sleepy` runs from 0 to 1 through the wind-down, and stays 0 before it. */
  press(event: KeyEvent, sleepy: number): void;
  /** The keyboard has been quiet for a moment, so there is room to speak. */
  quiet(sleepy: number): void;
  update(dt: number, sleepy: number): void;
  /** Gives back the graphics memory when another scene takes its place. */
  dispose(): void;
}
/** How long the keys must rest before the voice speaks (spec §6.1). */
export const QUIET_MS = 600;
