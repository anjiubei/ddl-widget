export interface Board {
  id: string;
  name: string;
  urgentDays: number;
  createdAt: string;
}

export const DEFAULT_BOARD_ID = 'default-ddl';

export const DEFAULT_BOARD: Board = {
  id: DEFAULT_BOARD_ID,
  name: 'DDL',
  urgentDays: 3,
  createdAt: '2026-01-01T00:00:00.000Z',
};

export interface Task {
  id: string;
  boardId?: string;
  title: string;
  deadline: string | null;
  hasTime: boolean;
  note?: string;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type WindowMode = 'desktop' | 'top' | 'normal';
export type ThemeMode = 'dark' | 'light';
export type PanelType = 'add' | 'history' | 'settings';

export interface WindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
}

export interface WidgetSettings {
  windowMode: WindowMode;
  locked: boolean;
  theme: ThemeMode;
  opacity: number;
  pageSize: number;
  autoLaunch: boolean;
  hardwareAcceleration: boolean;
  boards: Board[];
  activeBoardId: string;
  bounds: WindowBounds;
}

export const DEFAULT_SETTINGS: WidgetSettings = {
  windowMode: 'desktop',
  locked: false,
  theme: 'dark',
  opacity: 0.78,
  pageSize: 5,
  autoLaunch: false,
  hardwareAcceleration: false,
  boards: [DEFAULT_BOARD],
  activeBoardId: DEFAULT_BOARD_ID,
  bounds: {
    width: 360,
    height: 480,
  },
};

export interface BackupResult {
  ok: boolean;
  path?: string;
  canceled?: boolean;
  error?: string;
}

export interface ImportResult {
  ok: boolean;
  tasks?: Task[];
  canceled?: boolean;
  error?: string;
}

export interface DdlElectronApi {
  loadTasks: () => Promise<Task[]>;
  saveTasks: (tasks: Task[]) => Promise<boolean>;
  loadSettings: () => Promise<WidgetSettings>;
  updateSettings: (partial: Partial<WidgetSettings>) => Promise<void>;
  exportBackup: () => Promise<BackupResult>;
  importBackup: () => Promise<ImportResult>;
  resizeWindow: (width: number, height: number) => void;
  setFormOpen: (open: boolean) => void;
  onOpenPanel: (cb: (panel: PanelType) => void) => () => void;
  onSettingsChanged: (cb: (settings: WidgetSettings) => void) => () => void;
}

declare global {
  interface Window {
    ddlApi?: DdlElectronApi;
  }
}
