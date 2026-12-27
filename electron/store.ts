import { app } from 'electron';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEFAULT_BOARD,
  DEFAULT_SETTINGS,
  type Board,
  type Task,
  type WidgetSettings,
} from '../src/types/task';

function getDataDir(): string {
  const dir = join(app.getPath('userData'), 'ddl-widget-data');
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function atomicWriteJson(filePath: string, data: unknown): void {
  const tmpPath = `${filePath}.tmp`;
  writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  renameSync(tmpPath, filePath);
}

export function getTasksPath(): string {
  return join(getDataDir(), 'tasks.json');
}

export function getSettingsPath(): string {
  return join(getDataDir(), 'settings.json');
}

export function isValidBoard(item: unknown): item is Board {
  if (!item || typeof item !== 'object') return false;
  const obj = item as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.name === 'string' &&
    obj.name.trim().length > 0 &&
    typeof obj.urgentDays === 'number' &&
    Number.isFinite(obj.urgentDays) &&
    obj.urgentDays >= 1
  );
}

export function loadTasksFromDisk(): Task[] {
  const path = getTasksPath();
  if (!existsSync(path)) {
    return [];
  }
  try {
    const raw = readFileSync(path, 'utf-8');
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidTask);
  } catch {
    return [];
  }
}

export function saveTasksToDisk(tasks: Task[]): void {
  atomicWriteJson(getTasksPath(), tasks);
}

export function loadSettingsFromDisk(): WidgetSettings {
  const path = getSettingsPath();
  if (!existsSync(path)) {
    return {
      ...DEFAULT_SETTINGS,
      boards: [{ ...DEFAULT_BOARD }],
      bounds: { ...DEFAULT_SETTINGS.bounds },
    };
  }
  try {
    const raw = readFileSync(path, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<WidgetSettings>;
    const rawBoards = Array.isArray(parsed.boards) ? parsed.boards.filter(isValidBoard) : [];
    const boards = rawBoards.length > 0 ? rawBoards : [{ ...DEFAULT_BOARD }];
    const activeBoardId =
      typeof parsed.activeBoardId === 'string' && boards.some((b) => b.id === parsed.activeBoardId)
        ? parsed.activeBoardId
        : boards[0].id;

    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      boards,
      activeBoardId,
      bounds: {
        ...DEFAULT_SETTINGS.bounds,
        ...(parsed.bounds ?? {}),
      },
    };
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      boards: [{ ...DEFAULT_BOARD }],
      bounds: { ...DEFAULT_SETTINGS.bounds },
    };
  }
}

export function saveSettingsToDisk(settings: WidgetSettings): void {
  atomicWriteJson(getSettingsPath(), settings);
}

export function isValidTask(item: unknown): item is Task {
  if (!item || typeof item !== 'object') return false;
  const obj = item as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.title === 'string' &&
    (obj.deadline === null || typeof obj.deadline === 'string') &&
    typeof obj.hasTime === 'boolean' &&
    typeof obj.completed === 'boolean' &&
    typeof obj.createdAt === 'string' &&
    typeof obj.updatedAt === 'string'
  );
}

function validDate(value: unknown): boolean {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

export function parseBackupData(rawJson: string): { tasks: Task[]; boards?: Board[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('文件不是有效的 JSON');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('备份格式错误');
  // Older exports were plain arrays or objects without a boards field.
  const obj: { tasks?: unknown; boards?: unknown; version?: unknown } =
    Array.isArray(parsed) ? { tasks: parsed } : parsed;
  if (obj.version !== undefined && obj.version !== 1 && obj.version !== 2) {
    throw new Error('暂不支持此备份版本');
  }
  if (!Array.isArray(obj.tasks) || obj.tasks.length === 0) {
    throw new Error('备份中没有日程，已阻止覆盖');
  }
  const boardIds = new Set<string>();
  let boards: Board[] | undefined;
  if (obj.boards !== undefined || obj.version === 2) {
    if (!Array.isArray(obj.boards) || !obj.boards.length) throw new Error('缺少分栏数据');
    boards = [];
    for (const board of obj.boards) {
      if (!isValidBoard(board) || !board.id.trim() || boardIds.has(board.id) ||
          !validDate(board.createdAt) || board.urgentDays > 90) {
        throw new Error('分栏信息无效或编号重复');
      }
      boardIds.add(board.id);
      boards.push(board);
    }
  }
  const tasks: Task[] = [];
  const ids = new Set<string>();
  for (const task of obj.tasks) {
    if (!isValidTask(task) || !task.id.trim() || ids.has(task.id) || !task.title.trim() ||
        !validDate(task.createdAt) || !validDate(task.updatedAt) ||
        (task.deadline !== null && !validDate(task.deadline)) ||
        (task.completedAt != null && !validDate(task.completedAt)) ||
        (task.note !== undefined && typeof task.note !== 'string') ||
        (task.boardId !== undefined && (typeof task.boardId !== 'string' ||
          !task.boardId.trim() || (boards && !boardIds.has(task.boardId))))) {
      throw new Error(`第 ${tasks.length + 1} 条日程无效或编号重复，已停止导入`);
    }
    ids.add(task.id);
    tasks.push(task);
  }
  return { tasks, boards };
}

// Keep one recoverable snapshot and roll back if the second write fails.
export function replaceFromBackup(tasks: Task[], current: WidgetSettings, next?: WidgetSettings) {
  const path = getTasksPath();
  const previous = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
  if (!Array.isArray(previous)) throw new Error('本地日程格式异常，已停止导入');
  if (previous.length) {
    atomicWriteJson(join(getDataDir(), 'before-import.json'), {
      version: 2, exportedAt: new Date().toISOString(), boards: current.boards, tasks: previous,
    });
  }
  saveTasksToDisk(tasks);
  if (next) {
    try {
      saveSettingsToDisk(next);
    } catch (err) {
      saveTasksToDisk(previous);
      throw err;
    }
  }
}
