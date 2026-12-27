import { useMemo, useState } from 'react';
import { RotateCcw, Trash2, X } from 'lucide-react';
import type { Board, Task, ThemeMode } from '../types/task';
import { formatDeadlineLabel, resolveTaskBoardId } from '../utils/ddl';
import { TaskList } from './TaskList';

interface HistoryPanelProps {
  theme: ThemeMode;
  boards: Board[];
  activeBoard: Board;
  completedTasks: Task[];
  onRestore: (task: Task) => void;
  onDeletePermanent: (taskId: string) => void;
  onClearCompleted: (scopeBoardId: string | null) => void;
  onClose: () => void;
}

export function HistoryPanel({
  theme,
  boards,
  activeBoard,
  completedTasks,
  onRestore,
  onDeletePermanent,
  onClearCompleted,
  onClose,
}: HistoryPanelProps) {
  const isDark = theme === 'dark';
  const [scope, setScope] = useState<'current' | 'all'>('current');

  const boardMap = useMemo(() => {
    const map = new Map<string, Board>();
    boards.forEach((b) => map.set(b.id, b));
    return map;
  }, [boards]);

  const currentBoardCompleted = useMemo(
    () => completedTasks.filter((t) => resolveTaskBoardId(t, boards) === activeBoard.id),
    [completedTasks, boards, activeBoard.id]
  );

  const visibleTasks = scope === 'current' ? currentBoardCompleted : completedTasks;

  return (
    <div
      className={`no-drag absolute inset-0 z-20 flex flex-col rounded-2xl backdrop-blur-xl ${
        isDark ? 'bg-slate-950/92 text-slate-100' : 'bg-white/95 text-slate-800'
      }`}
    >
      <div
        className={`flex items-center justify-between border-b px-3.5 py-2.5 ${
          isDark ? 'border-white/10' : 'border-black/8'
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">已完成历史</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
              isDark ? 'bg-white/10 text-slate-300' : 'bg-black/8 text-slate-600'
            }`}
          >
            {visibleTasks.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {visibleTasks.length > 0 && (
            <button
              type="button"
              onClick={() => onClearCompleted(scope === 'current' ? activeBoard.id : null)}
              className={`rounded-md px-2 py-1 text-[11px] transition ${
                isDark
                  ? 'text-rose-300 hover:bg-rose-500/20'
                  : 'text-red-600 hover:bg-red-50'
              }`}
            >
              清空
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`rounded-md p-1 transition ${
              isDark ? 'text-slate-400 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-black/8'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {boards.length > 1 && (
        <div
          className={`flex items-center gap-1.5 border-b px-3.5 py-2 text-[11px] ${
            isDark ? 'border-white/8' : 'border-black/6'
          }`}
        >
          <button
            type="button"
            onClick={() => setScope('current')}
            className={`rounded-md px-2 py-1 font-medium transition ${
              scope === 'current'
                ? 'bg-sky-500 text-white'
                : isDark
                  ? 'bg-white/6 text-slate-300 hover:bg-white/12'
                  : 'bg-black/5 text-slate-600 hover:bg-black/10'
            }`}
          >
            {activeBoard.name} ({currentBoardCompleted.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`rounded-md px-2 py-1 font-medium transition ${
              scope === 'all'
                ? 'bg-sky-500 text-white'
                : isDark
                  ? 'bg-white/6 text-slate-300 hover:bg-white/12'
                  : 'bg-black/5 text-slate-600 hover:bg-black/10'
            }`}
          >
            全部 ({completedTasks.length})
          </button>
        </div>
      )}

      <div className="thin-scroll flex-1 space-y-1.5 overflow-y-auto p-3">
        {visibleTasks.length === 0 ? (
          <div
            className={`flex h-full flex-col items-center justify-center text-xs ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            {scope === 'current' ? `「${activeBoard.name}」暂无已完成日程` : '暂无已完成的日程'}
          </div>
        ) : (
          <TaskList tasks={visibleTasks}>{(task) => {
            const bName = boardMap.get(resolveTaskBoardId(task, boards))?.name;
            return (
              <div
                key={task.id}
                className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 ${
                  isDark
                    ? 'border-white/8 bg-white/5'
                    : 'border-black/8 bg-black/3'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {scope === 'all' && bName && (
                      <span
                        className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-medium ${
                          isDark ? 'bg-white/10 text-slate-300' : 'bg-black/8 text-slate-600'
                        }`}
                      >
                        {bName}
                      </span>
                    )}
                    <div className="truncate text-xs font-medium line-through opacity-75">
                      {task.title}
                    </div>
                  </div>
                  <div
                    className={`mt-0.5 flex items-center gap-2 text-[10px] ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {task.deadline && (
                      <span>原DDL: {formatDeadlineLabel(task.deadline, task.hasTime)}</span>
                    )}
                    {task.completedAt && (
                      <span>完成于 {formatDeadlineLabel(task.completedAt, true)}</span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onRestore(task)}
                    title="恢复到桌面"
                    className={`rounded-md p-1.5 transition ${
                      isDark
                        ? 'text-slate-300 hover:bg-sky-500/20 hover:text-sky-300'
                        : 'text-slate-600 hover:bg-sky-100 hover:text-sky-700'
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePermanent(task.id)}
                    title="彻底删除"
                    className={`rounded-md p-1.5 transition ${
                      isDark
                        ? 'text-slate-400 hover:bg-rose-500/20 hover:text-rose-300'
                        : 'text-slate-500 hover:bg-red-100 hover:text-red-600'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          }}</TaskList>
        )}
      </div>
    </div>
  );
}
