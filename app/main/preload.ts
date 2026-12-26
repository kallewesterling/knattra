import { contextBridge, ipcRenderer } from 'electron';
import type { AppState, Bridge, LockStatus, UpdateStatus } from '../shared/messages';

const bridge: Bridge = {
  onState: (listener) => void ipcRenderer.on('state', (_e, state: AppState, age: number) => listener(state, age)),
  onHold: (listener) => void ipcRenderer.on('hold', (_e, holding: boolean) => listener(holding)),
  onLock: (listener) => void ipcRenderer.on('lock', (_e, status: LockStatus) => listener(status)),
  onUpdate: (listener) => void ipcRenderer.on('update', (_e, status: UpdateStatus) => listener(status)),
  update: () => ipcRenderer.send('update'),
  ready: () => ipcRenderer.send('ready'),
  allow: () => ipcRenderer.send('allow'),
  start: () => ipcRenderer.send('start'),
  quit: () => ipcRenderer.send('quit'),
  load: () => ipcRenderer.invoke('load'),
  save: (settings) => ipcRenderer.send('save', settings),
  clip: (id, builtIn) => ipcRenderer.invoke('clip', id, builtIn),
  recorded: () => ipcRenderer.invoke('recorded'),
  record: (id, sound) => ipcRenderer.invoke('record', id, sound),
  timeScale: Number(process.argv.find((arg) => arg.startsWith('--time-scale='))?.slice(13) ?? 1),
  grab: process.argv.includes('--grab'),
  weather: process.argv.find((arg) => arg.startsWith('--weather='))?.slice(10),
};

contextBridge.exposeInMainWorld('knattra', bridge);
