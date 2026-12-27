import {
  BrowserWindow,
  Menu,
  Tray,
  app,
  dialog,
  ipcMain,
  nativeImage,
  screen,
} from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PanelType, Task, WidgetSettings, WindowMode } from '../src/types/task';
import {
  loadSettingsFromDisk,
  loadTasksFromDisk,
  parseBackupData,
  replaceFromBackup,
  saveSettingsToDisk,
  saveTasksToDisk,
} from './store';
import { applyWindowMode, sendWindowToBottom } from './winDesktop';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let currentSettings: WidgetSettings = loadSettingsFromDisk();
// For a small, mostly static window the GPU process can cost more than the UI.
// Keep an escape hatch for display drivers that need hardware compositing.
if (!currentSettings.hardwareAcceleration && !process.argv.includes('--gpu')) {
  app.disableHardwareAcceleration();
}
let isQuitting = false;
let isFormOpen = false;
let boundsSaveTimer: NodeJS.Timeout | null = null;
let opacitySaveTimer: NodeJS.Timeout | undefined;

// Prevent multiple instances
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function resolveAssetPath(filename: string): string {
  const packagedPath = join(process.resourcesPath, 'assets', filename);
  if (app.isPackaged && existsSync(packagedPath)) {
    return packagedPath;
  }
  return join(__dirname, '../assets', filename);
}

function loadTrayIcon() {
  const icoPath = resolveAssetPath('icon.ico');
  if (process.platform === 'win32' && existsSync(icoPath)) {
    return nativeImage.createFromPath(icoPath);
  }
  const pngPath = resolveAssetPath('tray-icon.png');
  return nativeImage.createFromPath(pngPath);
}

function loadAppIcon() {
  const pngPath = resolveAssetPath('icon.png');
  if (existsSync(pngPath)) {
    return nativeImage.createFromPath(pngPath);
  }
  return loadTrayIcon();
}

function getSafeInitialBounds(settings: WidgetSettings) {
  const width = Math.min(Math.max(settings.bounds.width || 360, 290), 680);
  const height = Math.min(Math.max(settings.bounds.height || 480, 280), 900);
  const primary = screen.getPrimaryDisplay().workArea;

  let x = settings.bounds.x;
  let y = settings.bounds.y;

  if (typeof x === 'number' && typeof y === 'number') {
    const displays = screen.getAllDisplays();
    const visibleOnAny = displays.some((d) => {
      const wa = d.workArea;
      return x! + 80 > wa.x && x! < wa.x + wa.width - 40 && y! + 60 > wa.y && y! < wa.y + wa.height - 40;
    });
    if (!visibleOnAny) {
      x = undefined;
      y = undefined;
    }
  }

  if (typeof x !== 'number' || typeof y !== 'number') {
    // Default top-right corner of primary desktop with neat margin
    x = primary.x + primary.width - width - 28;
    y = primary.y + 28;
  }

  return { x, y, width, height };
}

function syncAutoLaunch(enabled: boolean): void {
  try {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: app.getPath('exe'),
      args: app.isPackaged ? [] : [app.getAppPath()],
    });
  } catch (err) {
    console.warn('[main] setLoginItemSettings failed:', err);
  }
}

function applySettingsToWindow(next: WidgetSettings): void {
  saveSettingsToDisk(next);
  reflectSettings(next);
}

function reflectSettings(next: WidgetSettings): void {
  const prev = currentSettings;
  currentSettings = next;

  if (mainWindow && !mainWindow.isDestroyed()) {
    if (next.locked !== prev.locked) {
      mainWindow.setResizable(!next.locked);
      mainWindow.setMovable(!next.locked);
    }
    if (next.windowMode !== prev.windowMode) applyWindowMode(mainWindow, next.windowMode);
    mainWindow.webContents.send('settings:changed', next);
  }

  if (prev.autoLaunch !== next.autoLaunch) syncAutoLaunch(next.autoLaunch);
  if (prev.locked !== next.locked || prev.windowMode !== next.windowMode ||
      prev.autoLaunch !== next.autoLaunch || prev.boards !== next.boards ||
      prev.activeBoardId !== next.activeBoardId) rebuildTrayMenu();
}

function openRendererPanel(panel: PanelType): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  mainWindow.webContents.send('ui:open-panel', panel);
}

function rebuildTrayMenu(): void {
  if (!tray) return;

  const setMode = (mode: WindowMode) => {
    applySettingsToWindow({ ...currentSettings, windowMode: mode });
  };

  const menu = Menu.buildFromTemplate([
    {
      label: '显示 / 聚焦挂件',
      click: () => {
        if (!mainWindow) return;
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      },
    },
    {
      label: '新建 DDL 日程',
      click: () => openRendererPanel('add'),
    },
    {
      label: '已完成历史',
      click: () => openRendererPanel('history'),
    },
    {
      label: '挂件设置',
      click: () => openRendererPanel('settings'),
    },
    ...(currentSettings.boards.length > 1
      ? [
          {
            label: '切换任务分栏',
            submenu: currentSettings.boards.map((board) => ({
              label: board.name,
              type: 'radio' as const,
              checked: currentSettings.activeBoardId === board.id,
              click: () => {
                applySettingsToWindow({ ...currentSettings, activeBoardId: board.id });
              },
            })),
          },
        ]
      : []),
    { type: 'separator' },
    {
      label: '窗口层级',
      submenu: [
        {
          label: '贴附桌面（默认）',
          type: 'radio',
          checked: currentSettings.windowMode === 'desktop',
          click: () => setMode('desktop'),
        },
        {
          label: '置顶悬浮',
          type: 'radio',
          checked: currentSettings.windowMode === 'top',
          click: () => setMode('top'),
        },
        {
          label: '普通窗口',
          type: 'radio',
          checked: currentSettings.windowMode === 'normal',
          click: () => setMode('normal'),
        },
      ],
    },
    {
      label: '锁定位置与尺寸',
      type: 'checkbox',
      checked: currentSettings.locked,
      click: (item) => {
        applySettingsToWindow({ ...currentSettings, locked: item.checked });
      },
    },
    {
      label: '开机自动启动',
      type: 'checkbox',
      checked: currentSettings.autoLaunch,
      click: (item) => {
        applySettingsToWindow({ ...currentSettings, autoLaunch: item.checked });
      },
    },
    { type: 'separator' },
    {
      label: '重置到右上角位置',
      click: () => {
        if (!mainWindow) return;
        const primary = screen.getPrimaryDisplay().workArea;
        const [w] = mainWindow.getSize();
        const x = primary.x + primary.width - w - 28;
        const y = primary.y + 28;
        mainWindow.setPosition(x, y);
        applySettingsToWindow({
          ...currentSettings,
          bounds: { ...currentSettings.bounds, x, y },
        });
      },
    },
    {
      label: '退出 DDL 挂件',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
}

function createWindow(): void {
  const bounds = getSafeInitialBounds(currentSettings);

  mainWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 290,
    minHeight: 280,
    maxWidth: 680,
    maxHeight: 900,
    title: '',
    icon: loadAppIcon(),
    frame: false,
    thickFrame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    skipTaskbar: true,
    resizable: !currentSettings.locked,
    movable: !currentSettings.locked,
    show: false,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl =
    process.env.VITE_DEV_SERVER_URL ||
    (process.argv.includes('--dev') ? 'http://127.0.0.1:5173' : undefined);
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(join(__dirname, '../dist/index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    mainWindow.show();
    applyWindowMode(mainWindow, currentSettings.windowMode);
  });

  // In desktop mode, gently push back to bottom when focus leaves
  // (skip while the add/edit form is open so native date/time popups are never interrupted)
  mainWindow.on('blur', () => {
    if (mainWindow && currentSettings.windowMode === 'desktop' && !isFormOpen) {
      sendWindowToBottom(mainWindow);
    }
  });

  const scheduleBoundsSave = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (boundsSaveTimer) clearTimeout(boundsSaveTimer);
    boundsSaveTimer = setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      const b = mainWindow.getBounds();
      currentSettings = {
        ...currentSettings,
        bounds: { x: b.x, y: b.y, width: b.width, height: b.height },
      };
      saveSettingsToDisk(currentSettings);
    }, 300);
  };

  mainWindow.on('move', scheduleBoundsSave);
  mainWindow.on('resize', scheduleBoundsSave);

  // Prevent accidental Alt+F4 closing unless quitting from tray
  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });
}

function registerIpc(): void {
  ipcMain.handle('tasks:load', () => loadTasksFromDisk());

  ipcMain.handle('tasks:save', (_event, tasks: Task[]) => {
    saveTasksToDisk(tasks);
    return true;
  });

  ipcMain.on('ui:form-open', (_event, open: boolean) => {
    isFormOpen = Boolean(open);
  });

  ipcMain.on('window:resize', (_event, width: number, height: number) => {
    if (!mainWindow || mainWindow.isDestroyed() || currentSettings.locked) return;
    const clampedW = Math.min(Math.max(Math.round(width), 290), 680);
    const clampedH = Math.min(Math.max(Math.round(height), 280), 900);
    const b = mainWindow.getBounds();
    mainWindow.setBounds({ x: b.x, y: b.y, width: clampedW, height: clampedH });
  });

  ipcMain.handle('settings:load', () => currentSettings);

  ipcMain.handle('settings:update', (_event, partial: Partial<WidgetSettings>) => {
    // The slider already previews locally. Persist only the latest value per drag.
    if (typeof partial.opacity === 'number' && Object.keys(partial).length === 1) {
      currentSettings = { ...currentSettings, opacity: partial.opacity };
      clearTimeout(opacitySaveTimer);
      opacitySaveTimer = setTimeout(() => {
        opacitySaveTimer = undefined;
        saveSettingsToDisk(currentSettings);
      }, 200);
      return;
    }
    const merged: WidgetSettings = {
      ...currentSettings,
      ...partial,
      bounds: {
        ...currentSettings.bounds,
        ...(partial.bounds ?? {}),
      },
    };
    applySettingsToWindow(merged);
  });

  ipcMain.handle('backup:export', async () => {
    try {
      const targetWin = mainWindow ?? undefined;
      const res = await dialog.showSaveDialog(targetWin!, {
        title: '导出 DDL 日程备份',
        defaultPath: `ddl-backup-${new Date().toISOString().slice(0, 10)}.json`,
        filters: [{ name: 'JSON 文件', extensions: ['json'] }],
      });
      if (res.canceled || !res.filePath) {
        return { ok: false, canceled: true };
      }
      const payload = {
        version: 2,
        exportedAt: new Date().toISOString(),
        boards: currentSettings.boards,
        tasks: loadTasksFromDisk(),
      };
      writeFileSync(res.filePath, JSON.stringify(payload, null, 2), 'utf-8');
      return { ok: true, path: res.filePath };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('backup:import', async () => {
    try {
      const targetWin = mainWindow ?? undefined;
      const res = await dialog.showOpenDialog(targetWin!, {
        title: '导入 DDL 日程备份',
        properties: ['openFile'],
        filters: [{ name: 'JSON 文件', extensions: ['json'] }],
      });
      if (res.canceled || res.filePaths.length === 0) {
        return { ok: false, canceled: true };
      }
      const raw = readFileSync(res.filePaths[0], 'utf-8');
      const { tasks, boards } = parseBackupData(raw);
      const response = dialog.showMessageBoxSync(targetWin!, {
        type: 'warning',
        title: '确认导入备份',
        message: `用备份中的 ${tasks.length} 条日程${boards ? '和 ' + boards.length + ' 个分栏' : ''}替换当前数据？`,
        detail: '当前待办和已完成历史将被覆盖，不会合并。导入前会自动保留一份原有日程。',
        buttons: ['取消', '确认替换'],
        defaultId: 0,
        cancelId: 0,
      });
      if (response !== 1) return { ok: false, canceled: true };
      const next = boards ? { ...currentSettings, boards, activeBoardId: boards[0].id } : undefined;
      replaceFromBackup(tasks, currentSettings, next);
      if (next) reflectSettings(next);
      return { ok: true, tasks };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
}

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('DDL 桌面提醒挂件');
  }
  registerIpc();
  createWindow();

  tray = new Tray(loadTrayIcon());
  tray.setToolTip('DDL 桌面提醒挂件');
  tray.on('click', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.moveTop();
    mainWindow.focus();
  });
  rebuildTrayMenu();

  if (process.platform === 'win32') {
    tray.displayBalloon({
      icon: loadAppIcon(),
      iconType: 'custom',
      title: 'DDL 桌面挂件已启动',
      content: '挂件位于桌面右上角（按 Win+D 可直接查看）。右键托盘图标可切换置顶或设置。',
    });
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  if (opacitySaveTimer) {
    clearTimeout(opacitySaveTimer);
    saveSettingsToDisk(currentSettings);
  }
});

app.on('window-all-closed', () => {
  // Keep alive in system tray on Windows
});
