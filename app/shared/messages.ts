// Types only: the sandboxed preload imports this and cannot load other files at run time.

export type AppState = 'setup' | 'play' | 'winddown' | 'night';

/** What the preload script gives the page. */
export interface Bridge {
  onState(listener: (state: AppState) => void): void;
  /** True while Q and P are held and the lock is about to toggle. */
  onHold(listener: (holding: boolean) => void): void;
  start(): void;
}
