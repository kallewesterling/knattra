// Turns raw key presses into the events a scene reacts to (spec §5).
// Keys are physical positions (KeyboardEvent.code), so the us/se layout switch does not matter.

export type KeyKind = 'grid' | 'big' | 'quiet';

export interface KeyPosition {
  kind: KeyKind;
  /** 0 to 3 from the number row down; 4 is the space bar's row. */
  row: number;
  /** 0 at the left edge of the keyboard, 1 at the right. */
  x: number;
}

export interface KeyEvent extends KeyPosition {
  code: string;
  /** 0 for one press at a time, up to 1 when many keys come at once or in quick succession. */
  energy: number;
}

/** Presses this close to the first one are the same slap of the hand. */
export const MASH_MS = 80;
export const MAX_PER_SECOND = 5;
/** When playing along, every key counts, up to this. Two hands reach about 20. */
export const LIVELY_PER_SECOND = 24;
const ENERGY_MS = 700;
/** This many presses in that time is full energy; three or fewer is none. */
const FULL_ENERGY = 9;

// Each row's keys and how far its first key sits from the left edge, in key widths.
const ROWS: [number, string[]][] = [
  [0, ['Backquote', ...digits(), 'Minus', 'Equal']],
  [1.5, [...letters('QWERTYUIOP'), 'BracketLeft', 'BracketRight']],
  [1.75, [...letters('ASDFGHJKL'), 'Semicolon', 'Quote', 'Backslash']],
  [1.25, ['IntlBackslash', ...letters('ZXCVBNM'), 'Comma', 'Period', 'Slash']],
];
const WIDTH = 15;

const POSITIONS = new Map<string, KeyPosition>([
  ['Space', { kind: 'big', row: 4, x: 0.45 }],
  ['Enter', { kind: 'big', row: 2, x: 0.95 }],
  ['Backspace', { kind: 'big', row: 0, x: 0.93 }],
]);
ROWS.forEach(([offset, codes], row) =>
  codes.forEach((code, i) => POSITIONS.set(code, { kind: 'grid', row, x: (offset + i + 0.5) / WIDTH })),
);

function letters(row: string): string[] {
  return [...row].map((letter) => `Key${letter}`);
}

function digits(): string[] {
  return [...'1234567890'].map((digit) => `Digit${digit}`);
}

export function positionOf(code: string): KeyPosition {
  return POSITIONS.get(code) ?? { kind: 'quiet', row: 4, x: 0.5 };
}

/** The key at the same place on the keyboard as this place on the screen, both from 0 to 1. For a touch screen. */
export function keyAt(x: number, y: number): string {
  const [offset, codes] = ROWS[Math.max(0, Math.min(ROWS.length - 1, Math.floor(y * ROWS.length)))]!;
  return codes[Math.max(0, Math.min(codes.length - 1, Math.floor(x * WIDTH - offset)))]!;
}

export class KeyboardModel {
  private lastEventAt = -Infinity;
  private recent: number[] = [];

  /**
   * The event for this press, or null if it belongs to a slap already answered or comes too fast.
   * The first key of a slap answers at once. Waiting to average the slap's position would cost
   * 80 ms on every press, against rule I1.
   */
  press(code: string, now: number, lively = false): KeyEvent | null {
    if (!lively && now - this.lastEventAt < MASH_MS) return null;
    this.recent = this.recent.filter((t) => now - t < 1000);
    if (this.recent.length >= (lively ? LIVELY_PER_SECOND : MAX_PER_SECOND)) return null;
    this.recent.push(now);
    this.lastEventAt = now;
    const lately = this.recent.filter((t) => now - t < ENERGY_MS).length;
    const energy = lively ? Math.max(0, Math.min(1, (lately - 3) / (FULL_ENERGY - 3))) : 0;
    return { code, energy, ...positionOf(code) };
  }
}
