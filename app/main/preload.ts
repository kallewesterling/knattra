import { contextBridge, ipcRenderer } from 'electron';
import type { AppState, Bridge } from '../shared/messages';

const bridge: Bridge = {
  onState: (listener) => void ipcRenderer.on('state', (_e, state: AppState) => listener(state)),
  onHold: (listener) => void ipcRenderer.on('hold', (_e, holding: boolean) => listener(holding)),
  start: () => ipcRenderer.send('start'),
};

contextBridge.exposeInMainWorld('knattra', bridge);
