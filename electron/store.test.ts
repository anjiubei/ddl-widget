import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_BOARD, DEFAULT_SETTINGS, type Task } from '../src/types/task';
import {
  getSettingsPath, getTasksPath, loadTasksFromDisk, parseBackupData,
  replaceFromBackup, saveTasksToDisk,
} from './store';

let temp: string;
vi.mock('electron', () => ({ app: { getPath: () => temp } }));

const date = '2026-12-01T08:00:00.000Z';
const task: Task = {
  id: 'first', title: '示例', deadline: null, hasTime: false, completed: false,
  createdAt: date, updatedAt: date, completedAt: null,
};
const backup = { version: 2, tasks: [task], boards: [DEFAULT_BOARD] };

describe('backup validation', () => {
  it('accepts legacy, current and BOM-prefixed backups', () => {
    for (const data of [[task], { version: 1, tasks: [task] }, backup]) {
      expect(parseBackupData('\uFEFF' + JSON.stringify(data)).tasks).toEqual([task]);
    }
  });
  it.each([
    ['broken JSON', '{'],
    ['empty', '[]'],
    ['empty tasks', '{"tasks":[]}'],
    ['unrelated file', '{"other":123}'],
    ['invalid task', '{"tasks":[{"invalid":true}]}'],
    ['partial corruption', JSON.stringify([task, {}])],
    ['duplicate ids', JSON.stringify([task, task])],
    ['bad date', JSON.stringify([{ ...task, deadline: 'invalid' }])],
    ['invalid note', JSON.stringify([{ ...task, note: {} }])],
    ['blank title', JSON.stringify([{ ...task, title: '  ' }])],
    ['bad board', JSON.stringify({ ...backup, boards: [DEFAULT_BOARD, {}] })],
    ['missing board', JSON.stringify({ ...backup, tasks: [{ ...task, boardId: 'orphan' }] })],
    ['unsupported version', JSON.stringify({ ...backup, version: 99 })],
  ])('rejects %s before saving', (_, raw) => {
    expect(() => parseBackupData(raw)).toThrow();
  });
});

describe('local recovery', () => {
  afterEach(() => rmSync(temp, { recursive: true, force: true }));
  const replacement = [{ ...task, id: 'new' }];
  it('keeps a readable snapshot', () => {
    temp = mkdtempSync(join(tmpdir(), 'ddl-test-'));
    saveTasksToDisk([task]);
    replaceFromBackup(replacement, DEFAULT_SETTINGS);
    expect(loadTasksFromDisk()).toEqual(replacement);
    const snapshot = join(getTasksPath(), '..', 'before-import.json');
    expect(parseBackupData(readFileSync(snapshot, 'utf8')).tasks).toEqual([task]);
  });
  it('restores tasks if the settings file cannot be replaced', () => {
    temp = mkdtempSync(join(tmpdir(), 'ddl-test-'));
    saveTasksToDisk([task]);
    mkdirSync(getSettingsPath());
    expect(() => replaceFromBackup(replacement, DEFAULT_SETTINGS, DEFAULT_SETTINGS)).toThrow();
    expect(loadTasksFromDisk()).toEqual([task]);
  });
});
