import type { Board, Task } from '../types/task';

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
export const THREE_DAYS_MS = 3 * DAY_MS;

export type UrgencyLevel = 'none' | 'normal' | 'urgent' | 'overdue';

export interface CountdownInfo {
  urgency: UrgencyLevel;
  isUrgent: boolean;
  countdownText: string;
  deadlineLabel: string;
  remainingMs: number | null;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatLocalDateInput(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatLocalTimeInput(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function getQuickDateString(offsetDays: number, now: Date = new Date()): string {
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  return formatLocalDateInput(target);
}

/**
 * Parses YYYY-MM-DD and optional HH:mm into an ISO string (local timezone).
 * If dateStr is empty, returns deadline: null.
 * If timeStr is empty, defaults to 23:59 of that local date with hasTime: false.
 */
export function parseDeadlineInput(
  dateStr: string,
  timeStr?: string
): { deadline: string | null; hasTime: boolean } {
  const cleanDate = dateStr.trim();
  if (!cleanDate) {
    return { deadline: null, hasTime: false };
  }

  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleanDate);
  if (!dateMatch) {
    return { deadline: null, hasTime: false };
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);

  const cleanTime = (timeStr ?? '').trim();
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(cleanTime);

  const hour = timeMatch ? Number(timeMatch[1]) : 23;
  const minute = timeMatch ? Number(timeMatch[2]) : 59;
  const second = timeMatch ? 0 : 59;

  const localDate = new Date(year, month - 1, day, hour, minute, second, 0);
  if (Number.isNaN(localDate.getTime())) {
    return { deadline: null, hasTime: false };
  }

  return {
    deadline: localDate.toISOString(),
    hasTime: Boolean(timeMatch),
  };
}

export function extractDateTimeInputs(
  deadline: string | null,
  hasTime: boolean
): { dateStr: string; timeStr: string } {
  if (!deadline) {
    return { dateStr: '', timeStr: '' };
  }
  const d = new Date(deadline);
  if (Number.isNaN(d.getTime())) {
    return { dateStr: '', timeStr: '' };
  }
  return {
    dateStr: formatLocalDateInput(d),
    timeStr: hasTime ? formatLocalTimeInput(d) : '',
  };
}

export function formatDeadlineLabel(
  deadline: string,
  hasTime: boolean,
  nowMs: number = Date.now()
): string {
  const target = new Date(deadline);
  if (Number.isNaN(target.getTime())) return '';
  const now = new Date(nowMs);
  const sameYear = target.getFullYear() === now.getFullYear();

  const datePart = sameYear
    ? `${pad2(target.getMonth() + 1)}/${pad2(target.getDate())}`
    : `${target.getFullYear()}/${pad2(target.getMonth() + 1)}/${pad2(target.getDate())}`;

  if (hasTime) {
    return `${datePart} ${pad2(target.getHours())}:${pad2(target.getMinutes())}`;
  }
  return datePart;
}

export function getCountdownInfo(
  deadline: string | null,
  hasTime: boolean,
  nowMs: number = Date.now(),
  urgentDays: number = 3
): CountdownInfo {
  if (!deadline) {
    return {
      urgency: 'none',
      isUrgent: false,
      countdownText: '',
      deadlineLabel: '',
      remainingMs: null,
    };
  }

  const targetMs = Date.parse(deadline);
  if (Number.isNaN(targetMs)) {
    return {
      urgency: 'none',
      isUrgent: false,
      countdownText: '',
      deadlineLabel: '',
      remainingMs: null,
    };
  }

  const diffMs = targetMs - nowMs;
  const deadlineLabel = formatDeadlineLabel(deadline, hasTime, nowMs);
  const urgentThresholdMs = Math.max(1, urgentDays) * DAY_MS;

  // Overdue
  if (diffMs <= 0) {
    const overdueMs = Math.abs(diffMs);
    let countdownText: string;
    if (overdueMs < MINUTE_MS) {
      countdownText = '刚刚逾期';
    } else if (overdueMs < HOUR_MS) {
      countdownText = `已逾期 ${Math.floor(overdueMs / MINUTE_MS)} 分钟`;
    } else if (overdueMs < DAY_MS) {
      countdownText = `已逾期 ${Math.floor(overdueMs / HOUR_MS)} 小时`;
    } else {
      const days = Math.floor(overdueMs / DAY_MS);
      const hours = Math.floor((overdueMs % DAY_MS) / HOUR_MS);
      countdownText = days < 7 && hours > 0 ? `已逾期 ${days}天${hours}时` : `已逾期 ${days} 天`;
    }

    return {
      urgency: 'overdue',
      isUrgent: true,
      countdownText,
      deadlineLabel,
      remainingMs: diffMs,
    };
  }

  // Within urgent threshold (<= urgentDays * 24h): red strong reminder
  if (diffMs <= urgentThresholdMs) {
    let countdownText: string;
    if (diffMs >= DAY_MS) {
      const days = Math.floor(diffMs / DAY_MS);
      const hours = Math.floor((diffMs % DAY_MS) / HOUR_MS);
      countdownText = hours > 0 ? `剩 ${days}天${hours}时` : `剩 ${days} 天`;
    } else if (diffMs >= HOUR_MS) {
      const hours = Math.floor(diffMs / HOUR_MS);
      const mins = Math.floor((diffMs % HOUR_MS) / MINUTE_MS);
      countdownText = mins > 0 ? `剩 ${hours}小时${mins}分` : `剩 ${hours} 小时`;
    } else {
      const mins = Math.max(1, Math.ceil(diffMs / MINUTE_MS));
      countdownText = `剩 ${mins} 分钟`;
    }

    return {
      urgency: 'urgent',
      isUrgent: true,
      countdownText,
      deadlineLabel,
      remainingMs: diffMs,
    };
  }

  // Beyond urgent threshold
  const days = Math.ceil(diffMs / DAY_MS);
  return {
    urgency: 'normal',
    isUrgent: false,
    countdownText: `剩 ${days} 天`,
    deadlineLabel,
    remainingMs: diffMs,
  };
}

/**
 * Active tasks sorted by:
 * 1. Tasks with deadline ascending (overdue first, soonest next)
 * 2. Tasks without deadline at the bottom, sorted by createdAt descending
 */
export function sortActiveTasks(tasks: Task[]): Task[] {
  return tasks
    .filter((t) => !t.completed)
    .sort((a, b) => {
      const aHas = Boolean(a.deadline);
      const bHas = Boolean(b.deadline);

      if (aHas && !bHas) return -1;
      if (!aHas && bHas) return 1;

      if (aHas && bHas) {
        const diff = Date.parse(a.deadline!) - Date.parse(b.deadline!);
        if (diff !== 0) return diff;
        return Date.parse(a.createdAt) - Date.parse(b.createdAt);
      }

      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
}

export function sortCompletedTasks(tasks: Task[]): Task[] {
  return tasks
    .filter((t) => t.completed)
    .sort((a, b) => {
      const aTime = Date.parse(a.completedAt ?? a.updatedAt);
      const bTime = Date.parse(b.completedAt ?? b.updatedAt);
      return bTime - aTime;
    });
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  totalPages: number;
  totalItems: number;
}

export function paginateTasks<T>(
  items: T[],
  requestedPage: number,
  pageSize: number
): PaginatedResult<T> {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const page = Math.min(Math.max(1, Math.floor(requestedPage)), totalPages);
  const start = (page - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    page,
    totalPages,
    totalItems,
  };
}

// sortActiveTasks puts overdue and soonest tasks first, undated tasks last.
export function countDueBy(sorted: Task[], cutoff: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    const deadline = sorted[mid].deadline;
    if (deadline && Date.parse(deadline) <= cutoff) low = mid + 1;
    else high = mid;
  }
  return low;
}

export function resolveTaskBoardId(task: Task, boards: Board[]): string {
  const fallbackId = boards[0]?.id ?? 'default-ddl';
  if (!task.boardId) return fallbackId;
  return boards.some((b) => b.id === task.boardId) ? task.boardId : fallbackId;
}

export function filterTasksByBoard(tasks: Task[], boardId: string, boards: Board[]): Task[] {
  return tasks.filter((t) => resolveTaskBoardId(t, boards) === boardId);
}

export function cycleBoardId(boards: Board[], currentBoardId: string, delta: number): string {
  if (boards.length === 0) return currentBoardId;
  const idx = boards.findIndex((b) => b.id === currentBoardId);
  const startIdx = idx === -1 ? 0 : idx;
  const nextIdx = (startIdx + delta + boards.length * 100) % boards.length;
  return boards[nextIdx].id;
}
