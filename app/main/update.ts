import { app } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { UpdateStatus } from '../shared/messages';

/** The AppImage, the Mac app and the one installed on Windows can put a new version in their own place. Started from the code there is nothing to update. */
export const canUpdate = (): boolean => app.isPackaged && (process.platform !== 'linux' || Boolean(process.env.APPIMAGE));

/**
 * Asks GitHub once, when the start panel opens, whether there is a newer version. Nothing is fetched until
 * the adult says so. Play cannot begin during the download, and the app never restarts while it is locked.
 */
export class Updates {
  private status: UpdateStatus = { is: 'none' };
  private asked = false;
  private wanted = false;

  constructor(private tell: (status: UpdateStatus) => void, private locked: () => boolean) {
    autoUpdater.autoDownload = false;
    autoUpdater.logger = null;
    autoUpdater.on('update-available', ({ version }) => this.say({ is: 'available', version }));
    autoUpdater.on('download-progress', ({ percent }) => this.say({ is: 'fetching', percent: Math.floor(percent) }));
    autoUpdater.on('update-downloaded', () => {
      this.say({ is: 'ready' }); // if play has begun, it is put in place when the app quits
      if (!this.locked()) autoUpdater.quitAndInstall();
    });
    // Without a network there is nothing to tell, unless the adult is waiting for it.
    autoUpdater.on('error', () => this.wanted && this.fail());
  }
  /** The page listens, for the first time or after a crash. */
  hello(): void {
    this.tell(this.status);
    if (this.asked) return;
    this.asked = true;
    autoUpdater.checkForUpdates().catch(() => {});
  }
  get fetching(): boolean {
    return this.status.is === 'fetching';
  }
  fetch(): void {
    if (this.wanted || this.status.is !== 'available' || this.locked()) return;
    this.wanted = true;
    this.say({ is: 'fetching', percent: 0 });
    autoUpdater.downloadUpdate().catch(() => this.fail());
  }
  private fail(): void {
    this.wanted = false;
    this.say({ is: 'failed' });
  }
  private say(status: UpdateStatus): void {
    this.status = status;
    this.tell(status);
  }
}
