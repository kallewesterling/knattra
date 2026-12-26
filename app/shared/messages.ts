// Types only: the sandboxed preload imports this and cannot load other files at run time.
import type { Settings } from './settings';

/** `locking` lasts until the desktop is out of reach, so `play` always means locked where there is a lock.
    `goodnight` is the quick sunset after the exit word, and `dark` the black screen it ends in. */
export type AppState = 'setup' | 'locking' | 'play' | 'winddown' | 'night' | 'goodnight' | 'dark';
/** What keeps the desktop's own shortcuts away: working, working but for the volume or notifications,
    not made for this system, failed, or a web page, which can never have one. On a Mac also: waiting for the
    adult to allow it, or from the App Store, which has only what the system gives every app. */
export type LockStatus = 'ready' | 'partial' | 'missing' | 'failed' | 'web' | 'permission' | 'kiosk';

/** A newer version of the app. `ready` is put in place when the app quits. */
export type UpdateStatus = { is: 'none' | 'ready' | 'failed' } | { is: 'available'; version: string } | { is: 'fetching'; percent: number };

/** What the preload script gives the page. */
export interface Bridge {
  /** `age` is how long ago the state began, in ms: more than nothing when a page has crashed and come back. */
  onState(listener: (state: AppState, age: number) => void): void;
  /** True while Q and P are held and the lock is about to toggle. */
  onHold(listener: (holding: boolean) => void): void;
  onLock(listener: (status: LockStatus) => void): void;
  onUpdate(listener: (status: UpdateStatus) => void): void;
  /** Fetch the newer version and start it. */
  update(): void;
  /** Have macOS ask the adult to allow the lock. */
  allow(): void;
  /** Say that the listeners are in place; the state and the lock status come in reply. */
  ready(): void;
  start(): void;
  quit(): void;
  load(): Promise<Settings>;
  save(settings: Settings): void;
  /** A sound file: the parent's own recording first, unless only the built-in one will do, or null. */
  clip(id: string, builtIn?: boolean): Promise<ArrayBuffer | null>;
  /** Ids the parent has recorded. */
  recorded(): Promise<string[]>;
  /** Null deletes the recording. False if it was refused. */
  record(id: string, sound: ArrayBuffer | null): Promise<boolean>;
  /** Speeds up the session clock in tests. */
  timeScale: number;
  /** Keep the pointer inside the page while locked, whatever is chosen: a Mac does things when it touches the edge. */
  grab?: boolean;
  /** Tests and tries: this weather comes at once and stays. */
  weather?: string;
  /** On a web page there is no system volume to set, nowhere to keep recordings, and maybe no keyboard. */
  web?: boolean;
}
