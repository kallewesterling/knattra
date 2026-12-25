import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { LockStatus } from '../shared/messages';

const HELPERS = join(__dirname, '../../lock').replace('app.asar', 'app.asar.unpacked');
/** A helper that has not locked after this long never will. */
const PATIENCE_MS = 5000;

/**
 * Where this system's lock helper is, or would be, or undefined if none is planned. Only Hyprland has one so far.
 *
 * Every helper takes the same commands. `check` prints ready, partial or failed. `hold PID VOLUME [touchpad]` locks,
 * prints "locked", stays until its stdin closes, and then puts everything back. `restore` ends a lock that was left.
 */
export function helperFor(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): string | undefined {
  if (platform === 'linux' && env.HYPRLAND_INSTANCE_SIGNATURE) return join(HELPERS, 'hyprland/knattra-lock');
  if (platform === 'darwin') return join(HELPERS, 'macos/knattra-lock');
  return undefined;
}

/** Runs the system's lock helper while the app is locked. */
export class SystemLock {
  readonly available: boolean;
  /** What to tell the adult before anything has been locked. */
  readonly status: LockStatus;
  /** The helper in use. One that has been let go is no longer here, though it may still be restoring. */
  private child: ChildProcess | undefined;
  private leaving: Promise<void> = Promise.resolve();
  private wanted = false;

  constructor(private onLocked: () => void, private onFailed: () => void, private helper = helperFor(process.platform, process.env) ?? '') {
    this.available = !process.env.KNATTRA_NO_LOCK && existsSync(helper);
    if (!this.available) {
      this.status = 'missing';
      return;
    }
    // A lock whose app and script were both killed may have left the desktop locked.
    this.restore();
    const said = spawnSync(helper, ['check'], { timeout: PATIENCE_MS }).stdout?.toString().trim();
    this.status = said === 'ready' || said === 'partial' ? said : 'failed';
  }
  private restore(): void {
    spawnSync(this.helper, ['restore'], { timeout: PATIENCE_MS });
  }

  /** With `touchpad` it stays on; other pointers are always switched off. */
  async engage(volume: number, touchpad: boolean): Promise<void> {
    if (!this.available || this.wanted) return;
    this.wanted = true;
    await this.leaving;
    if (!this.wanted || this.child) return;
    // Its stdin closes when this process ends in any way, and that makes it restore the desktop.
    const child = spawn(this.helper, ['hold', String(process.pid), (volume / 100).toFixed(2), ...(touchpad ? ['touchpad'] : [])], {
      stdio: ['pipe', 'pipe', 'inherit'], detached: true,
    });
    this.child = child;
    const late = setTimeout(() => child.kill('SIGKILL'), PATIENCE_MS);
    child.stdin.on('error', () => {});
    child.stdout.on('data', (text: Buffer) => {
      if (!text.includes('locked')) return;
      clearTimeout(late);
      if (this.child === child) this.onLocked();
    });
    this.leaving = new Promise((done) => {
      const ended = (): void => {
        clearTimeout(late);
        // Only the helper in use can have failed. One that was let go has just finished.
        if (this.child === child) {
          this.child = undefined;
          this.wanted = false;
          this.restore();
          this.onFailed();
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
    this.child = undefined;
  }
}
