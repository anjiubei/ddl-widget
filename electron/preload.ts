import { contextBridge, ipcRenderer } from 'electron';
import type {
  DdlElectronApi,
  PanelType,
  Task,
  WidgetSettings,
} from '../src/types/task';

const api: DdlElectronApi = {
  loadTasks: () => ipcRenderer.invoke('tasks:load'),
  saveTasks: (tasks: Task[]) => ipcRenderer.invoke('tasks:save', tasks),
  loadSettings: () => ipcRenderer.invoke('settings:load'),
  updateSettings: (partial: Partial<WidgetSettings>) =>
    ipcRenderer.invoke('settings:update', partial),
  exportBackup: () => ipcRenderer.invoke('backup:export'),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  resizeWindow: (width: number, height: number) =>
    ipcRenderer.send('window:resize', width, height),
  setFormOpen: (open: boolean) => ipcRenderer.send('ui:form-open', open),
  onOpenPanel: (cb: (panel: PanelType) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, panel: PanelType) => cb(panel);
    ipcRenderer.on('ui:open-panel', listener);
    return () => {
      ipcRenderer.removeListener('ui:open-panel', listener);
    };
  },
  onSettingsChanged: (cb: (settings: WidgetSettings) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, next: WidgetSettings) => cb(next);
    ipcRenderer.on('settings:changed', listener);
    return () => {
      ipcRenderer.removeListener('settings:changed', listener);
    };
  },
};

contextBridge.exposeInMainWorld('ddlApi', api);
