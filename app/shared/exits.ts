// The adult's two ways out (spec §7.2). Keys are physical positions, times are in ms.

export const HOLD_KEYS = ['KeyQ', 'KeyP'];
export const HOLD_MS = 2000;
export const EXIT_WORD = ['KeyV', 'KeyU', 'KeyX', 'KeyE', 'KeyN'];
export const LETTER_GAP_MS = 2000;
/** Escape opens the menu only after this long without other keys, so that a mashing child does not. */
export const ESCAPE_ALONE_MS = 1000;

export class ExitWatcher {
  /** When Q and P became the only keys down, or null if they are not. */
  holdSince: number | null = null;
  private held = new Set<string>();
  /** This hold has been acted on, and Q or P must come up before the next one. */
  private used = false;
  private matched = 0;
  private lastLetterAt = 0;
  private lastOtherAt = -Infinity;

  /** `mac`: macOS does not tell when a key comes up while Cmd is down, nor always for Caps Lock. */
  constructor(private mac = false) {}

  /**
   * Returns true when this press completes the exit word. Leave auto-repeats out.
   * A press of a key already marked as held means its key-up was lost, so it still counts
   * for the word. Ignoring it could keep an adult locked in.
   * `cmd` is whether Cmd is down. On a Mac nothing counts as held then: after Cmd+Q, Q would stay
   * held for ever, and a child leaning on P would unlock the app.
   */
  down(code: string, now: number, cmd = false): boolean {
    if (this.mac && (cmd || code.startsWith('Meta'))) {
      this.held.clear();
      this.updateHold(now);
    } else if (!this.held.has(code) && !(this.mac && code === 'CapsLock')) {
      this.held.add(code);
      this.updateHold(now);
    }
    return this.matchWord(code, now);
  }

  /** Call before `down`. True for an Escape with no other key pressed just before it. */
  escape(code: string, now: number): boolean {
    if (code === 'Escape') return now - this.lastOtherAt >= ESCAPE_ALONE_MS;
    this.lastOtherAt = now;
    return false;
  }

  up(code: string, now: number): void {
    this.held.delete(code);
    this.updateHold(now);
  }

  /** Focus was lost, so key-ups may have been missed. */
  clear(): void {
    this.held.clear();
    this.used = false;
    this.holdSince = null;
    this.matched = 0;
  }

  /** Call when the hold has been acted on: the keys must come up before it counts again. */
  consumeHold(): void {
    this.holdSince = null;
    this.used = true;
  }

  private updateHold(now: number): void {
    const both = HOLD_KEYS.every((k) => this.held.has(k));
    if (!both) this.used = false;
    this.holdSince = both && this.held.size === HOLD_KEYS.length && !this.used ? now : null;
  }

  private matchWord(code: string, now: number): boolean {
    if (this.matched > 0 && now - this.lastLetterAt > LETTER_GAP_MS) this.matched = 0;
    if (code !== EXIT_WORD[this.matched]) this.matched = 0;
    if (code === EXIT_WORD[this.matched]) {
      this.matched++;
      this.lastLetterAt = now;
    }
    if (this.matched < EXIT_WORD.length) return false;
    this.matched = 0;
    return true;
  }
}
