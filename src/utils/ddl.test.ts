import { describe, expect, it } from 'vitest';
import type { Board, Task } from '../types/task';
import {
  DAY_MS,
  HOUR_MS,
  MINUTE_MS,
  countDueBy,
  cycleBoardId,
  filterTasksByBoard,
  getCountdownInfo,
  paginateTasks,
  parseDeadlineInput,
  sortActiveTasks,
  sortCompletedTasks,
} from './ddl';

function makeTask(overrides: Partial<Task> & { id: string; title: string }): Task {
  return {
    deadline: null,
    hasTime: false,
    completed: false,
    completedAt: null,
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

describe('parseDeadlineInput', () => {
  it('returns null when date is empty', () => {
    expect(parseDeadlineInput('')).toEqual({ deadline: null, hasTime: false });
    expect(parseDeadlineInput('   ', '14:00')).toEqual({ deadline: null, hasTime: false });
  });

  it('defaults to local 23:59:59 when only date is provided', () => {
    const res = parseDeadlineInput('2026-12-05');
    expect(res.hasTime).toBe(false);
    expect(res.deadline).not.toBeNull();
    const d = new Date(res.deadline!);
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(11);
    expect(d.getDate()).toBe(5);
    expect(d.getHours()).toBe(23);
    expect(d.getMinutes()).toBe(59);
  });

  it('uses explicit HH:mm when time is provided', () => {
    const res = parseDeadlineInput('2026-12-05', '09:30');
    expect(res.hasTime).toBe(true);
    const d = new Date(res.deadline!);
    expect(d.getHours()).toBe(9);
    expect(d.getMinutes()).toBe(30);
  });
});

describe('getCountdownInfo', () => {
  const now = Date.parse('2026-11-29T12:00:00.000Z');

  it('leaves fields blank when deadline is null', () => {
    const info = getCountdownInfo(null, false, now);
    expect(info.urgency).toBe('none');
    expect(info.isUrgent).toBe(false);
    expect(info.countdownText).toBe('');
    expect(info.deadlineLabel).toBe('');
  });

  it('marks > 3 days as normal and shows days remaining', () => {
    const target = new Date(now + 4 * DAY_MS + 2 * HOUR_MS).toISOString();
    const info = getCountdownInfo(target, false, now);
    expect(info.urgency).toBe('normal');
    expect(info.isUrgent).toBe(false);
    expect(info.countdownText).toBe('剩 5 天');
  });

  it('marks <= 72h as urgent with dynamic precision', () => {
    const target72h = new Date(now + 3 * DAY_MS).toISOString();
    const info72 = getCountdownInfo(target72h, true, now);
    expect(info72.urgency).toBe('urgent');
    expect(info72.isUrgent).toBe(true);
    expect(info72.countdownText).toBe('剩 3 天');

    const target2d5h = new Date(now + 2 * DAY_MS + 5 * HOUR_MS).toISOString();
    expect(getCountdownInfo(target2d5h, true, now).countdownText).toBe('剩 2天5时');

    const target3h20m = new Date(now + 3 * HOUR_MS + 20 * MINUTE_MS).toISOString();
    expect(getCountdownInfo(target3h20m, true, now).countdownText).toBe('剩 3小时20分');

    const target18m = new Date(now + 18 * MINUTE_MS).toISOString();
    expect(getCountdownInfo(target18m, true, now).countdownText).toBe('剩 18 分钟');
  });

  it('marks past deadline as overdue and urgent', () => {
    const past3h = new Date(now - 3 * HOUR_MS).toISOString();
    const info = getCountdownInfo(past3h, true, now);
    expect(info.urgency).toBe('overdue');
    expect(info.isUrgent).toBe(true);
    expect(info.countdownText).toBe('已逾期 3 小时');

    const past2d4h = new Date(now - (2 * DAY_MS + 4 * HOUR_MS)).toISOString();
    expect(getCountdownInfo(past2d4h, true, now).countdownText).toBe('已逾期 2天4时');
  });
});

describe('sortActiveTasks & sortCompletedTasks', () => {
  it('sorts overdue & soonest DDL first, then undated tasks by newest createdAt, excluding completed', () => {
    const tasks: Task[] = [
      makeTask({ id: 'no-ddl-old', title: '无DDL旧', createdAt: '2026-11-20T00:00:00.000Z' }),
      makeTask({ id: 'done', title: '已完成', deadline: '2026-11-28T00:00:00.000Z', completed: true, completedAt: '2026-11-29T01:00:00.000Z' }),
      makeTask({ id: 'later', title: '较远DDL', deadline: '2026-12-10T00:00:00.000Z' }),
      makeTask({ id: 'overdue', title: '逾期', deadline: '2026-11-27T00:00:00.000Z' }),
      makeTask({ id: 'no-ddl-new', title: '无DDL新', createdAt: '2026-11-25T00:00:00.000Z' }),
      makeTask({ id: 'soon', title: '近期DDL', deadline: '2026-11-30T12:00:00.000Z' }),
    ];

    expect(sortActiveTasks(tasks).map((t) => t.id)).toEqual([
      'overdue',
      'soon',
      'later',
      'no-ddl-new',
      'no-ddl-old',
    ]);

    expect(sortCompletedTasks(tasks).map((t) => t.id)).toEqual(['done']);
  });
});

describe('paginateTasks', () => {
  it('clamps out-of-range pages gracefully', () => {
    const items = Array.from({ length: 7 }, (_, i) => i + 1);
    expect(paginateTasks(items, 1, 5)).toEqual({
      items: [1, 2, 3, 4, 5],
      page: 1,
      totalPages: 2,
      totalItems: 7,
    });
    expect(paginateTasks(items, 99, 5)).toEqual({
      items: [6, 7],
      page: 2,
      totalPages: 2,
      totalItems: 7,
    });
    expect(paginateTasks([], 3, 5)).toEqual({
      items: [],
      page: 1,
      totalPages: 1,
      totalItems: 0,
    });
  });
});

describe('multi-board helpers & custom urgentDays', () => {
  const boards: Board[] = [
    { id: 'default-ddl', name: 'DDL', urgentDays: 3, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'exam', name: '考试安排', urgentDays: 7, createdAt: '2026-01-02T00:00:00.000Z' },
    { id: 'daily', name: '日常', urgentDays: 1, createdAt: '2026-01-03T00:00:00.000Z' },
  ];

  it('respects per-board urgentDays threshold', () => {
    const now = Date.parse('2026-12-09T08:00:00.000Z');
    const in5Days = new Date(now + 5 * DAY_MS).toISOString();

    const ddlInfo = getCountdownInfo(in5Days, false, now, 3);
    expect(ddlInfo.urgency).toBe('normal');
    expect(ddlInfo.isUrgent).toBe(false);

    const examInfo = getCountdownInfo(in5Days, false, now, 7);
    expect(examInfo.urgency).toBe('urgent');
    expect(examInfo.isUrgent).toBe(true);
    expect(examInfo.countdownText).toBe('剩 5 天');
  });

  it('cycles board ids in a loop forward and backward', () => {
    expect(cycleBoardId(boards, 'default-ddl', 1)).toBe('exam');
    expect(cycleBoardId(boards, 'daily', 1)).toBe('default-ddl');
    expect(cycleBoardId(boards, 'default-ddl', -1)).toBe('daily');
    expect(cycleBoardId(boards, 'exam', -1)).toBe('default-ddl');
  });

  it('assigns legacy tasks without boardId to the first board', () => {
    const tasks: Task[] = [
      makeTask({ id: 'legacy', title: '旧DDL任务' }),
      makeTask({ id: 'exam1', title: '高数期末', boardId: 'exam' }),
      makeTask({ id: 'orphan', title: '孤儿任务', boardId: 'deleted-board' }),
    ];

    expect(filterTasksByBoard(tasks, 'default-ddl', boards).map((t) => t.id)).toEqual([
      'legacy',
      'orphan',
    ]);
    expect(filterTasksByBoard(tasks, 'exam', boards).map((t) => t.id)).toEqual(['exam1']);
  });
});

describe('countDueBy', () => {
  it('includes overdue and equal deadlines, excludes completed and undated tasks', () => {
    const now = Date.parse('2026-12-15T00:00:00Z');
    const sorted = sortActiveTasks([-1, 0, 0, 1, null].map((offset, i) =>
      makeTask({ id: String(i), title: 'Sample', deadline: offset === null ? null : new Date(now + offset).toISOString() })
    ).concat(makeTask({ id: 'done', title: 'Done', completed: true, deadline: new Date(now).toISOString() })));
    expect(countDueBy([], now)).toBe(0);
    expect(countDueBy(sorted, now - 2)).toBe(0);
    expect(countDueBy(sorted, now)).toBe(3);
    expect(countDueBy(sorted, now + DAY_MS)).toBe(4);
  });
});
