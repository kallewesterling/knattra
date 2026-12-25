// Types only: the sandboxed preload imports this and cannot load other files at run time.
import type { Settings } from './settings';

/** `goodnight` is the quick sunset after the exit word, and `dark` the black screen it ends in. */
export type AppState = 'setup' | 'play' | 'winddown' | 'night' | 'goodnight' | 'dark';
/** What keeps the desktop's own shortcuts away: working, not made for this system, or failed. */
export type LockStatus = 'ready' | 'missing' | 'failed';

/** What the preload script gives the page. */
export interface Bridge {
  onState(listener: (state: AppState) => void): void;
  /** True while Q and P are held and the lock is about to toggle. */
  onHold(listener: (holding: boolean) => void): void;
  onLock(listener: (status: LockStatus) => void): void;
  /** Say that the listeners are in place; the state and the lock status come in reply. */
  ready(): void;
  start(): void;
  quit(): void;
  load(): Promise<Settings>;
  save(settings: Settings): void;
  /** A sound file: the parent's own recording first, then the built-in one, or null. */
  clip(id: string): Promise<ArrayBuffer | null>;
  /** Ids the parent has recorded. */
  recorded(): Promise<string[]>;
  /** Null deletes the recording. */
  record(id: string, sound: ArrayBuffer | null): Promise<void>;
  /** In a browser: nothing can be recorded, and there is no program to quit. */
  web?: boolean;
  /** Speeds up the session clock in tests. */
  timeScale: number;
  /** Tests and tries: this weather comes at once and stays. */
  weather?: string;
}
