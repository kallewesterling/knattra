import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { LockStatus } from '../shared/messages';

const HELPER = join(__dirname, '../../lock/hyprland/knattra-lock').replace('app.asar', 'app.asar.unpacked');

/** Runs the system's lock helper while the app is locked. Only Hyprland has one so far. */
export class SystemLock {
  readonly available = Boolean(process.env.HYPRLAND_INSTANCE_SIGNATURE) && !process.env.KNATTRA_NO_LOCK && existsSync(HELPER);
  private child: ChildProcess | undefined;
  private leaving: Promise<void> = Promise.resolve();
  private wanted = false;

  constructor(private onStatus: (status: LockStatus) => void) {
    // A lock whose app and script were both killed may have left the desktop locked.
    if (this.available) spawnSync(HELPER, ['restore'], { timeout: 5000 });
  }

  /** With `touchpad` it stays on; other pointers are always switched off. */
  async engage(volume: number, touchpad: boolean): Promise<void> {
    if (!this.available || this.wanted) return;
    this.wanted = true;
    await this.leaving;
    if (!this.wanted) return;
    // Its stdin closes when this process ends in any way, and that makes it restore the desktop.
    const child = spawn(HELPER, ['hold', String(process.pid), (volume / 100).toFixed(2), ...(touchpad ? ['touchpad'] : [])], {
      stdio: ['pipe', 'pipe', 'inherit'], detached: true,
    });
    this.child = child;
    child.stdin.on('error', () => {});
    child.stdout.on('data', (text: Buffer) => text.includes('locked') && this.onStatus('ready'));
    this.leaving = new Promise((done) => {
      const ended = (): void => {
        if (this.child === child) this.child = undefined;
        if (this.wanted) {
          this.wanted = false;
          spawnSync(HELPER, ['restore'], { timeout: 5000 });
          this.onStatus('failed');
        }
        done();
      };
      child.once('exit', ended);
      child.once('error', ended);
    });
  }

  release(): void {
    this.wanted = false;
    this.child?.stdin?.end();
  }
}
