import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  Layers,
  Lock,
  Monitor,
  Pin,
  Plus,
  Settings,
  Unlock,
} from 'lucide-react';
import {
  DEFAULT_BOARD,
  DEFAULT_SETTINGS,
  type Board,
  type PanelType,
  type Task,
  type WidgetSettings,
  type WindowMode,
} from './types/task';
import {
  cycleBoardId,
  filterTasksByBoard,
  countDueBy,
  DAY_MS,
  MINUTE_MS,
  resolveTaskBoardId,
  sortActiveTasks,
  sortCompletedTasks,
} from './utils/ddl';
import { TaskCard } from './components/TaskCard';
import { TaskList } from './components/TaskList';
import { TaskForm } from './components/TaskForm';
import { HistoryPanel } from './components/HistoryPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { BoardMenu } from './components/BoardMenu';

const STORAGE_TASKS_KEY = 'ddl-widget:tasks';
const STORAGE_SETTINGS_KEY = 'ddl-widget:settings';

interface UndoToast {
  message: string;
  previousTasks: Task[];
  previousBoards?: Board[];
  previousActiveBoardId?: string;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function ensureSettings(partial?: Partial<WidgetSettings>): WidgetSettings {
  const merged = { ...DEFAULT_SETTINGS, ...(partial ?? {}) };
  const boards =
    Array.isArray(merged.boards) && merged.boards.length > 0
      ? merged.boards
      : [DEFAULT_BOARD];
  const activeBoardId = boards.some((b) => b.id === merged.activeBoardId)
    ? merged.activeBoardId
    : boards[0].id;
  return {
    ...merged,
    boards,
    activeBoardId,
  };
}

export default function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [settings, setSettings] = useState<WidgetSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<'history' | 'settings' | null>(null);
  const [showBoardMenu, setShowBoardMenu] = useState(false);
  const [renamingTitle, setRenamingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [slideDir, setSlideDir] = useState<'next' | 'prev' | null>(null);
  const [undoToast, setUndoToast] = useState<UndoToast | null>(null);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);

  const undoTimerRef = useRef<number | null>(null);
  const swipeLockRef = useRef<number>(0);
  const titleClickTimerRef = useRef<number | null>(null);
  const listScrollRef = useRef<HTMLElement>(null);

  const boards = settings.boards.length > 0 ? settings.boards : [DEFAULT_BOARD];
  const activeBoard = useMemo(
    () => boards.find((b) => b.id === settings.activeBoardId) ?? boards[0],
    [boards, settings.activeBoardId]
  );

  // Load initial tasks and settings
  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        if (window.ddlApi) {
          const [loadedTasks, loadedSettings] = await Promise.all([
            window.ddlApi.loadTasks(),
            window.ddlApi.loadSettings(),
          ]);
          if (!cancelled) {
            setTasks(Array.isArray(loadedTasks) ? loadedTasks : []);
            setSettings(ensureSettings(loadedSettings));
            setLoaded(true);
          }
        } else {
          const rawTasks = localStorage.getItem(STORAGE_TASKS_KEY);
          const rawSettings = localStorage.getItem(STORAGE_SETTINGS_KEY);
          if (!cancelled) {
            setTasks(rawTasks ? (JSON.parse(rawTasks) as Task[]) : []);
            setSettings(
              ensureSettings(
                rawSettings
                  ? (JSON.parse(rawSettings) as Partial<WidgetSettings>)
                  : undefined
              )
            );
            setLoaded(true);
          }
        }
      } catch {
        if (!cancelled) {
          setLoaded(true);
        }
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, []);

  // Listen to Electron tray commands & setting syncs
  useEffect(() => {
    if (!window.ddlApi) return;

    const unsubPanel = window.ddlApi.onOpenPanel((panel: PanelType) => {
      setShowBoardMenu(false);
      if (panel === 'add') {
        setActiveDrawer(null);
        setEditingTask(null);
        setShowForm(true);
      } else if (panel === 'history') {
        setShowForm(false);
        setActiveDrawer('history');
      } else if (panel === 'settings') {
        setShowForm(false);
        setActiveDrawer('settings');
      }
    });

    const unsubSettings = window.ddlApi.onSettingsChanged((next) => {
      setSettings(ensureSettings(next));
    });

    return () => {
      unsubPanel();
      unsubSettings();
    };
  }, []);

  // Persist tasks helper
  const persistTasks = useCallback((nextTasks: Task[]) => {
    setTasks(nextTasks);
    if (window.ddlApi) {
      void window.ddlApi.saveTasks(nextTasks);
    } else {
      localStorage.setItem(STORAGE_TASKS_KEY, JSON.stringify(nextTasks));
    }
  }, []);

  // Update settings helper
  const updateSettings = useCallback((partial: Partial<WidgetSettings>) => {
    setSettings((prev) => {
      const merged = ensureSettings({ ...prev, ...partial });
      if (!window.ddlApi) {
        localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(merged));
      }
      return merged;
    });
    if (window.ddlApi) {
      // Confirmed settings arrive via the same event as tray actions.
      void window.ddlApi.updateSettings(partial);
    }
  }, []);

  // Sync interactive form/menu state to Electron so desktop-mode blur doesn't interrupt pickers or rename input
  useEffect(() => {
    window.ddlApi?.setFormOpen(showForm || showBoardMenu || renamingTitle);
  }, [showForm, showBoardMenu, renamingTitle]);

  // Derived lists for current board & global history
  const activeBoardTasks = useMemo(
    () => sortActiveTasks(filterTasksByBoard(tasks, activeBoard.id, boards)),
    [tasks, activeBoard.id, boards]
  );
  const completedTasks = useMemo(
    () => activeDrawer === 'history' ? sortCompletedTasks(tasks) : [],
    [tasks, activeDrawer]
  );
  const urgentCount = countDueBy(activeBoardTasks, nowMs + activeBoard.urgentDays * DAY_MS);

  // Countdown text has minute precision. Stop entirely when hidden or undated.
  useEffect(() => {
    let timer: number | undefined;
    const tick = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const now = Date.now();
      setNowMs(now);
      if (!activeBoardTasks[0]?.deadline && !showBoardMenu) return;
      const next = activeBoardTasks[countDueBy(activeBoardTasks, now)]?.deadline;
      const delay = Math.min(MINUTE_MS - now % MINUTE_MS, next ? Date.parse(next) - now : Infinity);
      timer = window.setTimeout(tick, delay + 50);
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [activeBoardTasks, showBoardMenu]);

  const selectBoard = useCallback(
    (boardId: string, dir: 'next' | 'prev' | null = null) => {
      if (boardId === activeBoard.id) return;
      setSlideDir(dir);
      updateSettings({ activeBoardId: boardId });
      listScrollRef.current?.scrollTo({ top: 0 });
    },
    [activeBoard.id, updateSettings]
  );

  const switchBoard = useCallback(
    (delta: -1 | 1) => {
      if (boards.length <= 1) return;
      const nextId = cycleBoardId(boards, activeBoard.id, delta);
      selectBoard(nextId, delta > 0 ? 'next' : 'prev');
    },
    [boards, activeBoard.id, selectBoard]
  );

  // Keyboard Left/Right arrows to cycle boards when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showForm || activeDrawer || showBoardMenu || renamingTitle) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        switchBoard(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        switchBoard(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showForm, activeDrawer, showBoardMenu, renamingTitle, switchBoard]);

  const showUndo = useCallback((toast: UndoToast) => {
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoToast(toast);
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, 3500);
  }, []);

  const handleUndo = () => {
    if (!undoToast) return;
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    persistTasks(undoToast.previousTasks);
    if (undoToast.previousBoards) {
      updateSettings({
        boards: undoToast.previousBoards,
        activeBoardId: undoToast.previousActiveBoardId ?? undoToast.previousBoards[0]?.id,
      });
    }
    setUndoToast(null);
  };

  // Board CRUD handlers
  const handleCreateBoard = (name: string, urgentDays: number) => {
    const newBoard: Board = {
      id: `board-${createId()}`,
      name,
      urgentDays,
      createdAt: new Date().toISOString(),
    };
    const nextBoards = [...boards, newBoard];
    setSlideDir('next');
    updateSettings({ boards: nextBoards, activeBoardId: newBoard.id });
    setShowBoardMenu(false);
  };

  const handleUpdateBoard = (boardId: string, name: string, urgentDays: number) => {
    const nextBoards = boards.map((b) =>
      b.id === boardId ? { ...b, name, urgentDays } : b
    );
    updateSettings({ boards: nextBoards });
  };

  const handleDeleteBoard = (boardId: string, strategy: 'move' | 'delete') => {
    if (boards.length <= 1) return;
    const deleting = boards.find((b) => b.id === boardId);
    if (!deleting) return;

    const remainingBoards = boards.filter((b) => b.id !== boardId);
    const fallbackId = remainingBoards[0].id;

    const prevTasks = tasks;
    const prevBoards = boards;
    const prevActive = activeBoard.id;

    let nextTasks: Task[];
    if (strategy === 'move') {
      nextTasks = tasks.map((t) =>
        resolveTaskBoardId(t, boards) === boardId ? { ...t, boardId: fallbackId } : t
      );
    } else {
      nextTasks = tasks.filter((t) => resolveTaskBoardId(t, boards) !== boardId);
    }

    persistTasks(nextTasks);
    updateSettings({
      boards: remainingBoards,
      activeBoardId: activeBoard.id === boardId ? fallbackId : activeBoard.id,
    });
    showUndo({
      message: `已删除分栏「${deleting.name}」`,
      previousTasks: prevTasks,
      previousBoards: prevBoards,
      previousActiveBoardId: prevActive,
    });
  };

  // Inline double-click rename on header title
  const startInlineRename = () => {
    if (titleClickTimerRef.current) {
      window.clearTimeout(titleClickTimerRef.current);
      titleClickTimerRef.current = null;
    }
    setShowBoardMenu(false);
    setTitleDraft(activeBoard.name);
    setRenamingTitle(true);
  };

  const commitInlineRename = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== activeBoard.name) {
      handleUpdateBoard(activeBoard.id, trimmed, activeBoard.urgentDays);
    }
    setRenamingTitle(false);
  };

  const handleTitleClick = () => {
    if (titleClickTimerRef.current) {
      window.clearTimeout(titleClickTimerRef.current);
      titleClickTimerRef.current = null;
      return;
    }
    titleClickTimerRef.current = window.setTimeout(() => {
      titleClickTimerRef.current = null;
      setShowBoardMenu((prev) => !prev);
    }, 180);
  };

  // Task CRUD handlers
  const handleFormSubmit = (payload: {
    boardId: string;
    title: string;
    deadline: string | null;
    hasTime: boolean;
    note: string;
  }) => {
    const nowIso = new Date().toISOString();
    if (editingTask) {
      const next = tasks.map((t) =>
        t.id === editingTask.id
          ? {
              ...t,
              boardId: payload.boardId,
              title: payload.title,
              deadline: payload.deadline,
              hasTime: payload.hasTime,
              note: payload.note || undefined,
              updatedAt: nowIso,
            }
          : t
      );
      persistTasks(next);
    } else {
      const newTask: Task = {
        id: createId(),
        boardId: payload.boardId,
        title: payload.title,
        deadline: payload.deadline,
        hasTime: payload.hasTime,
        note: payload.note || undefined,
        completed: false,
        completedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistTasks([newTask, ...tasks]);
    }
    setNowMs(Date.now());
    setShowForm(false);
    setEditingTask(null);
  };

  const handleComplete = (task: Task) => {
    const prev = tasks;
    const nowIso = new Date().toISOString();
    const next = tasks.map((t) =>
      t.id === task.id
        ? { ...t, completed: true, completedAt: nowIso, updatedAt: nowIso }
        : t
    );
    persistTasks(next);
    showUndo({ message: `已完成「${task.title}」`, previousTasks: prev });
  };

  const handleDelete = (task: Task) => {
    const prev = tasks;
    const next = tasks.filter((t) => t.id !== task.id);
    persistTasks(next);
    if (editingTask?.id === task.id) {
      setShowForm(false);
      setEditingTask(null);
    }
    showUndo({ message: `已删除「${task.title}」`, previousTasks: prev });
  };

  const handleRestore = (task: Task) => {
    const nowIso = new Date().toISOString();
    const next = tasks.map((t) =>
      t.id === task.id
        ? { ...t, completed: false, completedAt: null, updatedAt: nowIso }
        : t
    );
    persistTasks(next);
  };

  const handleDeletePermanent = (taskId: string) => {
    persistTasks(tasks.filter((t) => t.id !== taskId));
  };

  const handleClearCompleted = (scopeBoardId: string | null) => {
    const prev = tasks;
    const next = tasks.filter((t) => {
      if (!t.completed) return true;
      if (!scopeBoardId) return false;
      return resolveTaskBoardId(t, boards) !== scopeBoardId;
    });
    persistTasks(next);
    showUndo({
      message: scopeBoardId ? `已清空「${activeBoard.name}」已完成历史` : '已清空全部已完成历史',
      previousTasks: prev,
    });
  };

  const cycleWindowMode = () => {
    const order: WindowMode[] = ['desktop', 'top', 'normal'];
    const idx = order.indexOf(settings.windowMode);
    const nextMode = order[(idx + 1) % order.length];
    updateSettings({ windowMode: nextMode });
  };

  // Horizontal swipe (trackpad deltaX) or Shift + Wheel to switch boards; normal wheel scrolls tasks smoothly
  const handleListWheel = (e: React.WheelEvent) => {
    if (boards.length <= 1 || showForm || activeDrawer || showBoardMenu) return;

    const isHorizontalSwipe =
      Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) >= 18;
    const isShiftWheel = e.shiftKey && Math.abs(e.deltaY) >= 12;

    if (!isHorizontalSwipe && !isShiftWheel) return;

    const now = Date.now();
    if (now - swipeLockRef.current < 260) return;

    swipeLockRef.current = now;
    const rawDelta = isHorizontalSwipe ? e.deltaX : e.deltaY;
    switchBoard(rawDelta > 0 ? 1 : -1);
  };

  const handleExport = async () => {
    if (!window.ddlApi) {
      setBackupStatus('仅桌面应用模式支持文件导出');
      return;
    }
    const res = await window.ddlApi.exportBackup();
    if (res.canceled) return;
    if (res.ok) {
      setBackupStatus(`已导出至 ${res.path}`);
    } else {
      setBackupStatus(`导出失败：${res.error ?? '未知错误'}`);
    }
  };

  const handleImport = async () => {
    if (!window.ddlApi) {
      setBackupStatus('仅桌面应用模式支持文件导入');
      return;
    }
    const res = await window.ddlApi.importBackup();
    if (res.canceled) {
      setBackupStatus('已取消导入，原日程未变更');
      return;
    }
    if (res.ok && res.tasks) {
      // The main process already saved both files and sent settings:changed.
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      setUndoToast(null);
      setEditingTask(null);
      setShowForm(false);
      setTasks(res.tasks);
      setNowMs(Date.now());
      listScrollRef.current?.scrollTo({ top: 0 });
      setBackupStatus(`已成功导入 ${res.tasks.length} 条日程`);
    } else {
      setBackupStatus(`导入失败：${res.error ?? 'JSON 格式无效'}`);
    }
  };

  const isDark = settings.theme === 'dark';
  const bgRgba = isDark
    ? `rgba(15, 20, 30, ${settings.opacity})`
    : `rgba(248, 250, 253, ${settings.opacity})`;

  const modeMeta: Record<WindowMode, { label: string; Icon: typeof Monitor }> = {
    desktop: { label: '贴桌面模式（点击切换置顶）', Icon: Monitor },
    top: { label: '置顶悬浮模式（点击切换普通）', Icon: Pin },
    normal: { label: '普通窗口模式（点击切换贴桌面）', Icon: Layers },
  };
  const ActiveModeIcon = modeMeta[settings.windowMode].Icon;

  const iconBtnClass = isDark
    ? 'text-slate-300/75 hover:bg-white/12 hover:text-white'
    : 'text-slate-600/80 hover:bg-black/8 hover:text-slate-900';

  const handleResizeMouseDown = (e: React.MouseEvent) => {
    if (settings.locked || !window.ddlApi) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.screenX;
    const startY = e.screenY;
    const startW = window.innerWidth;
    const startH = window.innerHeight;

    const onMove = (ev: MouseEvent) => {
      window.ddlApi?.resizeWindow(startW + (ev.screenX - startX), startH + (ev.screenY - startY));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const activeBoardIdx = Math.max(
    0,
    boards.findIndex((b) => b.id === activeBoard.id)
  );

  return (
    <div className="h-screen w-screen overflow-hidden bg-transparent">
      <div
        style={{ backgroundColor: bgRgba }}
        className={`relative flex h-full w-full flex-col overflow-hidden rounded-2xl border backdrop-blur-xl transition-colors duration-200 ${
          isDark
            ? 'border-white/16 text-slate-100'
            : 'border-black/12 text-slate-800'
        }`}
      >
        {/* Header Bar */}
        <header
          className={`flex items-center justify-between gap-1 px-3 pb-2 pt-3 ${
            settings.locked ? '' : 'drag-region cursor-grab active:cursor-grabbing'
          }`}
        >
          <div className="no-drag flex min-w-0 items-center gap-1.5">
            {renamingTitle ? (
              <input
                type="text"
                autoFocus
                value={titleDraft}
                maxLength={24}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitInlineRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitInlineRename();
                  } else if (e.key === 'Escape') {
                    setRenamingTitle(false);
                  }
                }}
                className={`w-28 rounded-md border px-1.5 py-0.5 text-sm font-bold outline-none ${
                  isDark
                    ? 'border-sky-400/70 bg-slate-900/90 text-white'
                    : 'border-sky-500 bg-white text-slate-900'
                }`}
              />
            ) : (
              <button
                type="button"
                onClick={handleTitleClick}
                onDoubleClick={startInlineRename}
                title="点击切换/新建分栏 · 双击重命名"
                className={`flex max-w-[136px] items-center gap-1 rounded-lg px-1.5 py-0.5 text-left transition ${
                  isDark ? 'hover:bg-white/10' : 'hover:bg-black/8'
                }`}
              >
                <span className="truncate text-sm font-bold tracking-wide">
                  {activeBoard.name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-65" />
              </button>
            )}

            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                isDark ? 'bg-white/10 text-slate-300' : 'bg-black/8 text-slate-600'
              }`}
              title="当前分栏未完成日程数"
            >
              {activeBoardTasks.length}
            </span>

            {urgentCount > 0 && (
              <span
                className="flex shrink-0 items-center gap-1 rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-400"
                title={`剩余 ≤ ${activeBoard.urgentDays} 天或已逾期的强提醒日程`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                {urgentCount}
              </span>
            )}
          </div>

          <div className="no-drag flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={cycleWindowMode}
              title={modeMeta[settings.windowMode].label}
              className={`rounded-lg p-1.5 transition ${
                settings.windowMode === 'top'
                  ? 'bg-sky-500/20 text-sky-400'
                  : iconBtnClass
              }`}
            >
              <ActiveModeIcon className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ locked: !settings.locked })}
              title={settings.locked ? '已锁定位置（点击解锁）' : '锁定位置防误触'}
              className={`rounded-lg p-1.5 transition ${
                settings.locked ? 'bg-amber-500/20 text-amber-400' : iconBtnClass
              }`}
            >
              {settings.locked ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <Unlock className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowBoardMenu(false);
                setShowForm(false);
                setActiveDrawer('history');
              }}
              title="已完成历史"
              className={`rounded-lg p-1.5 transition ${iconBtnClass}`}
            >
              <History className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setBackupStatus(null);
                setShowBoardMenu(false);
                setShowForm(false);
                setActiveDrawer('settings');
              }}
              title="挂件设置"
              className={`rounded-lg p-1.5 transition ${iconBtnClass}`}
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowBoardMenu(false);
                if (showForm && !editingTask) {
                  setShowForm(false);
                } else {
                  setEditingTask(null);
                  setShowForm(true);
                }
              }}
              title={`向「${activeBoard.name}」添加日程`}
              className="ml-0.5 flex h-6 w-6 items-center justify-center rounded-lg bg-sky-500 text-white shadow-xs transition hover:bg-sky-400"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Board dropdown menu */}
        {showBoardMenu && (
          <BoardMenu
            theme={settings.theme}
            boards={boards}
            activeBoardId={activeBoard.id}
            tasks={tasks}
            nowMs={nowMs}
            onSelect={(id) => selectBoard(id, null)}
            onCreate={handleCreateBoard}
            onUpdate={handleUpdateBoard}
            onDelete={handleDeleteBoard}
            onClose={() => setShowBoardMenu(false)}
          />
        )}

        {/* Inline Add / Edit Form */}
        {showForm && (
          <TaskForm
            key={`${editingTask?.id ?? 'new'}-${activeBoard.id}`}
            theme={settings.theme}
            boards={boards}
            activeBoardId={activeBoard.id}
            editingTask={editingTask}
            onSubmit={handleFormSubmit}
            onCancel={() => {
              setShowForm(false);
              setEditingTask(null);
            }}
          />
        )}

        {/* Active Task List (smooth vertical scrolling inside active board) */}
        <main
          ref={listScrollRef}
          onWheel={handleListWheel}
          className="thin-scroll flex-1 overflow-y-auto px-3 pb-2 pt-0.5"
        >
          <div
            key={activeBoard.id}
            className={`space-y-1.5 ${
              slideDir === 'next'
                ? 'board-slide-next'
                : slideDir === 'prev'
                  ? 'board-slide-prev'
                  : ''
            } ${activeBoardTasks.length === 0 ? 'flex h-full flex-col' : ''}`}
          >
            {!loaded ? (
              <div className="flex h-full items-center justify-center text-xs opacity-50">
                加载中...
              </div>
            ) : activeBoardTasks.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
                <div
                  className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}
                >
                  「{activeBoard.name}」暂无待办 ✨
                </div>
                {!showForm && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTask(null);
                      setShowForm(true);
                    }}
                    className={`no-drag rounded-lg border px-3 py-1 text-xs font-medium transition ${
                      isDark
                        ? 'border-white/12 bg-white/8 text-slate-200 hover:bg-white/14'
                        : 'border-black/10 bg-white/80 text-slate-700 hover:bg-white'
                    }`}
                  >
                    + 添加到「{activeBoard.name}」
                  </button>
                )}
              </div>
            ) : (
              <TaskList tasks={activeBoardTasks}>{(task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  theme={settings.theme}
                  nowMs={nowMs}
                  urgentDays={activeBoard.urgentDays}
                  onComplete={handleComplete}
                  onEdit={(t) => {
                    setEditingTask(t);
                    setShowForm(true);
                  }}
                  onDelete={handleDelete}
                />
              )}</TaskList>
            )}
          </div>
        </main>

        {/* Undo Toast */}
        {undoToast && (
          <div className="no-drag pointer-events-auto absolute bottom-11 left-3 right-3 z-10 flex items-center justify-between rounded-xl bg-slate-900/95 px-3 py-2 text-xs text-slate-100 shadow-lg ring-1 ring-white/15">
            <span className="truncate pr-2">{undoToast.message}</span>
            <button
              type="button"
              onClick={handleUndo}
              className="shrink-0 rounded-md bg-sky-500/25 px-2 py-0.5 font-semibold text-sky-300 transition hover:bg-sky-500/40"
            >
              撤销
            </button>
          </div>
        )}

        {/* Footer Board Switcher Bar */}
        <footer
          className={`no-drag flex items-center justify-between border-t px-3.5 py-2 text-[11px] ${
            isDark
              ? 'border-white/8 text-slate-400'
              : 'border-black/8 text-slate-500'
          }`}
        >
          <span className="truncate">
            {boards.length > 1
              ? `左右翻栏 (${activeBoardIdx + 1}/${boards.length}) · 上下滚看全部`
              : `共 ${activeBoardTasks.length} 项 · 双击可编辑`}
          </span>

          {boards.length > 1 ? (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => switchBoard(-1)}
                className={`rounded-md p-1 transition ${iconBtnClass}`}
                title="上一分栏 (←)"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>

              <div className="flex items-center gap-1 px-0.5">
                {boards.map((b, idx) => {
                  const isCurrent = b.id === activeBoard.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() =>
                        selectBoard(b.id, idx > activeBoardIdx ? 'next' : 'prev')
                      }
                      title={b.name}
                      className={`h-1.5 rounded-full transition-all ${
                        isCurrent
                          ? 'w-4 bg-sky-400'
                          : isDark
                            ? 'w-1.5 bg-white/25 hover:bg-white/50'
                            : 'w-1.5 bg-black/20 hover:bg-black/45'
                      }`}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => switchBoard(1)}
                className={`rounded-md p-1 transition ${iconBtnClass}`}
                title="下一分栏 (→)"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowBoardMenu(true)}
              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium transition ${
                isDark
                  ? 'text-sky-400 hover:bg-white/10'
                  : 'text-sky-600 hover:bg-black/6'
              }`}
            >
              + 新建分栏
            </button>
          )}
        </footer>

        {/* Drawers */}
        {activeDrawer === 'history' && (
          <HistoryPanel
            theme={settings.theme}
            boards={boards}
            activeBoard={activeBoard}
            completedTasks={completedTasks}
            onRestore={handleRestore}
            onDeletePermanent={handleDeletePermanent}
            onClearCompleted={handleClearCompleted}
            onClose={() => setActiveDrawer(null)}
          />
        )}

        {activeDrawer === 'settings' && (
          <SettingsPanel
            settings={settings}
            activeBoard={activeBoard}
            statusMsg={backupStatus}
            onUpdate={updateSettings}
            onUpdateBoardUrgentDays={(boardId, days) => {
              const b = boards.find((x) => x.id === boardId);
              if (b) handleUpdateBoard(boardId, b.name, days);
            }}
            onExport={() => void handleExport()}
            onImport={() => void handleImport()}
            onClose={() => setActiveDrawer(null)}
          />
        )}

        {/* Custom bottom-right resize grip (hidden when locked) */}
        {!settings.locked && (
          <div
            onMouseDown={handleResizeMouseDown}
            title="拖拽调整挂件大小"
            className="no-drag absolute bottom-0.5 right-0.5 z-10 flex h-3.5 w-3.5 cursor-nwse-resize items-end justify-end p-0.5 opacity-30 transition hover:opacity-80"
          >
            <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 fill-current">
              <circle cx="8" cy="8" r="1.1" />
              <circle cx="4.5" cy="8" r="1.1" />
              <circle cx="8" cy="4.5" r="1.1" />
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
