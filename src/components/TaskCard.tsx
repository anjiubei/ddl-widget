import { Check, Pencil, Trash2 } from 'lucide-react';
import type { Task, ThemeMode } from '../types/task';
import { getCountdownInfo } from '../utils/ddl';

interface TaskCardProps {
  task: Task;
  theme: ThemeMode;
  nowMs: number;
  urgentDays: number;
  onComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

export function TaskCard({
  task,
  theme,
  nowMs,
  urgentDays,
  onComplete,
  onEdit,
  onDelete,
}: TaskCardProps) {
  const isDark = theme === 'dark';
  const info = getCountdownInfo(task.deadline, task.hasTime, nowMs, urgentDays);

  const isOverdue = info.urgency === 'overdue';
  const isUrgent3d = info.urgency === 'urgent';
  const isRed = info.isUrgent;

  const cardBg = isRed
    ? isDark
      ? `bg-rose-950/38 ${isOverdue ? 'border-red-500/75' : 'border-rose-500/45'} urgent-card-dark`
      : `bg-red-50/88 ${isOverdue ? 'border-red-500/75' : 'border-red-400/55'} urgent-card-light`
    : isDark
      ? 'bg-white/6 hover:bg-white/10 border-white/8'
      : 'bg-white/68 hover:bg-white/88 border-black/8';

  return (
    <div
      onDoubleClick={() => onEdit(task)}
      className={`group no-drag relative flex items-center gap-2.5 rounded-xl border px-2.5 py-2 transition-all duration-150 ${cardBg}`}
    >
      {/* Left urgency indicator bar */}
      {isRed && (
        <span
          className={`absolute bottom-1.5 left-0 top-1.5 w-[3px] rounded-r-full ${
            isOverdue ? 'bg-red-500' : 'bg-rose-500'
          }`}
        />
      )}

      {/* Complete checkbox */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onComplete(task);
        }}
        title="标记完成（从桌面移除）"
        className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition ${
          isRed
            ? isDark
              ? 'border-rose-400/70 hover:border-emerald-400 hover:bg-emerald-500/20'
              : 'border-red-400 hover:border-emerald-500 hover:bg-emerald-500/15'
            : isDark
              ? 'border-slate-400/55 hover:border-emerald-400 hover:bg-emerald-500/20'
              : 'border-slate-400/80 hover:border-emerald-500 hover:bg-emerald-500/15'
        }`}
      >
        <Check className="h-2.5 w-2.5 text-emerald-400 opacity-0 transition group-hover:opacity-60 hover:!opacity-100" />
      </button>

      {/* Title & optional note */}
      <div className="min-w-0 flex-1">
        <div
          className={`truncate text-[13px] font-medium leading-snug ${
            isDark ? 'text-slate-100' : 'text-slate-800'
          }`}
          title={task.title}
        >
          {task.title}
        </div>
        {task.note ? (
          <div
            className={`mt-0.5 truncate text-[11px] leading-tight ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
            title={task.note}
          >
            {task.note}
          </div>
        ) : null}
      </div>

      {/* Deadline & countdown area: left completely blank if no deadline is set */}
      {info.urgency !== 'none' && (
        <div className="flex shrink-0 flex-col items-end text-right transition-opacity group-hover:opacity-20">
          <span
            className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold leading-none ${
              isOverdue
                ? 'bg-red-500 text-white shadow-xs'
                : isUrgent3d
                  ? isDark
                    ? 'bg-rose-500/25 text-rose-300'
                    : 'bg-red-500/15 text-red-600'
                  : isDark
                    ? 'bg-white/8 text-slate-300'
                    : 'bg-black/6 text-slate-600'
            }`}
          >
            {info.countdownText}
          </span>
          <span
            className={`mt-1 text-[10px] font-medium leading-none tabular-nums ${
              isRed
                ? isDark
                  ? 'font-semibold text-rose-400'
                  : 'font-semibold text-red-600'
                : isDark
                  ? 'text-slate-400'
                  : 'text-slate-500'
            }`}
          >
            {info.deadlineLabel}
          </span>
        </div>
      )}

      {/* Hover action buttons */}
      <div
        className={`pointer-events-none absolute right-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(task);
          }}
          title="编辑"
          className={`rounded-lg p-1.5 backdrop-blur-md transition ${
            isDark
              ? 'bg-slate-800/90 text-slate-200 hover:bg-sky-500/30 hover:text-sky-300'
              : 'bg-white/95 text-slate-600 shadow-xs hover:bg-sky-50 hover:text-sky-600'
          }`}
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(task);
          }}
          title="删除"
          className={`rounded-lg p-1.5 backdrop-blur-md transition ${
            isDark
              ? 'bg-slate-800/90 text-slate-200 hover:bg-rose-500/30 hover:text-rose-300'
              : 'bg-white/95 text-slate-600 shadow-xs hover:bg-red-50 hover:text-red-600'
          }`}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
