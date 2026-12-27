import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Board, Task, ThemeMode } from '../types/task';
import { DAY_MS } from '../utils/ddl';

interface BoardMenuProps {
  theme: ThemeMode;
  boards: Board[];
  activeBoardId: string;
  tasks: Task[];
  nowMs: number;
  onSelect: (boardId: string) => void;
  onCreate: (name: string, urgentDays: number) => void;
  onUpdate: (boardId: string, name: string, urgentDays: number) => void;
  onDelete: (boardId: string, strategy: 'move' | 'delete') => void;
  onClose: () => void;
}

const URGENT_DAY_PRESETS = [1, 3, 7, 14];

export function BoardMenu({
  theme,
  boards,
  activeBoardId,
  tasks,
  nowMs,
  onSelect,
  onCreate,
  onUpdate,
  onDelete,
  onClose,
}: BoardMenuProps) {
  const isDark = theme === 'dark';
  const menuRef = useRef<HTMLDivElement>(null);

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDays, setNewDays] = useState(7);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDays, setEditDays] = useState(3);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map = new Map(boards.map(b => [b.id, {
      activeCount: 0, totalCount: 0, hasUrgent: false, cutoff: nowMs + b.urgentDays * DAY_MS,
    }]));
    const fallback = map.get(boards[0].id)!;
    for (const task of tasks) {
      const stats = map.get(task.boardId ?? '') ?? fallback;
      stats.totalCount++;
      if (task.completed) continue;
      stats.activeCount++;
      if (!stats.hasUrgent && task.deadline && Date.parse(task.deadline) <= stats.cutoff) {
        stats.hasUrgent = true;
      }
    }
    return map;
  }, [boards, tasks, nowMs]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  const inputClass = isDark
    ? 'bg-white/10 border-white/15 text-slate-100 placeholder:text-slate-400 focus:border-sky-400'
    : 'bg-black/5 border-black/15 text-slate-800 placeholder:text-slate-400 focus:border-sky-500';

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreate(trimmed, Math.max(1, Math.min(90, newDays || 3)));
    setNewName('');
    setCreating(false);
  };

  const handleEditSubmit = (e: React.FormEvent, boardId: string) => {
    e.preventDefault();
    const trimmed = editName.trim();
    if (!trimmed) return;
    onUpdate(boardId, trimmed, Math.max(1, Math.min(90, editDays || 3)));
    setEditingId(null);
  };

  const fallbackBoard = (deletingId: string) =>
    boards.find((b) => b.id !== deletingId) ?? boards[0];

  return (
    <div
      ref={menuRef}
      className={`no-drag thin-scroll absolute left-3 top-11 z-30 max-h-[calc(100%-64px)] w-64 overflow-y-auto rounded-xl border p-2 shadow-2xl backdrop-blur-xl ${
        isDark
          ? 'border-white/16 bg-slate-900/96 text-slate-100'
          : 'border-black/12 bg-white/97 text-slate-800'
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between px-1.5">
        <span
          className={`text-[11px] font-semibold ${
            isDark ? 'text-slate-400' : 'text-slate-500'
          }`}
        >
          任务分栏（双击标题可改名）
        </span>
        <button
          type="button"
          onClick={onClose}
          className={`rounded p-0.5 transition ${
            isDark ? 'text-slate-400 hover:bg-white/10' : 'text-slate-500 hover:bg-black/8'
          }`}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-1">
        {boards.map((board) => {
          const { activeCount, totalCount, hasUrgent } = counts.get(board.id)!;
          const isActive = board.id === activeBoardId;

          if (editingId === board.id) {
            return (
              <form
                key={board.id}
                onSubmit={(e) => handleEditSubmit(e, board.id)}
                className={`rounded-lg border p-2 ${
                  isDark ? 'border-white/12 bg-white/6' : 'border-black/10 bg-black/4'
                }`}
              >
                <input
                  type="text"
                  autoFocus
                  value={editName}
                  maxLength={24}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="分栏名称"
                  className={`mb-1.5 w-full rounded-md border px-2 py-1 text-xs outline-none ${inputClass}`}
                />
                <div className="mb-2 flex items-center justify-between gap-1 text-[11px]">
                  <span className="opacity-75">标红阈值:</span>
                  <div className="flex items-center gap-1">
                    {URGENT_DAY_PRESETS.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setEditDays(d)}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                          editDays === d
                            ? 'bg-rose-500 text-white'
                            : isDark
                              ? 'bg-white/10 hover:bg-white/18'
                              : 'bg-black/8 hover:bg-black/14'
                        }`}
                      >
                        {d}天
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className={`rounded-md px-2 py-0.5 text-[11px] ${
                      isDark ? 'hover:bg-white/10' : 'hover:bg-black/8'
                    }`}
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={!editName.trim()}
                    className="rounded-md bg-sky-500 px-2.5 py-0.5 text-[11px] font-medium text-white hover:bg-sky-400 disabled:opacity-45"
                  >
                    保存
                  </button>
                </div>
              </form>
            );
          }

          if (confirmDeleteId === board.id) {
            const target = fallbackBoard(board.id);
            return (
              <div
                key={board.id}
                className={`rounded-lg border p-2 text-[11px] ${
                  isDark
                    ? 'border-rose-500/40 bg-rose-950/40'
                    : 'border-red-300 bg-red-50'
                }`}
              >
                <div className="mb-1.5 font-medium">
                  「{board.name}」下有 {totalCount} 条日程，如何处理？
                </div>
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(board.id, 'move');
                      setConfirmDeleteId(null);
                    }}
                    className="rounded-md bg-sky-500 px-2 py-1 text-left font-medium text-white hover:bg-sky-400"
                  >
                    移至「{target.name}」并删除分栏
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(board.id, 'delete');
                      setConfirmDeleteId(null);
                    }}
                    className="rounded-md bg-rose-500 px-2 py-1 text-left font-medium text-white hover:bg-rose-400"
                  >
                    连同日程一并删除
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className={`rounded-md px-2 py-1 text-center ${
                      isDark ? 'hover:bg-white/10' : 'hover:bg-black/8'
                    }`}
                  >
                    取消
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={board.id}
              onClick={() => {
                onSelect(board.id);
                onClose();
              }}
              className={`group flex cursor-pointer items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 transition ${
                isActive
                  ? isDark
                    ? 'bg-sky-500/20 text-sky-200'
                    : 'bg-sky-500/12 text-sky-700'
                  : isDark
                    ? 'hover:bg-white/8'
                    : 'hover:bg-black/5'
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                  {isActive && <Check className="h-3.5 w-3.5 text-sky-400" />}
                </span>
                <span className="truncate text-xs font-medium">{board.name}</span>
                {hasUrgent && (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <span
                  className={`rounded px-1 py-0.5 text-[10px] tabular-nums ${
                    isDark ? 'bg-white/8 text-slate-400' : 'bg-black/6 text-slate-500'
                  }`}
                  title={`剩余 ≤ ${board.urgentDays} 天标红，当前 ${activeCount} 项未完成`}
                >
                  {activeCount} · {board.urgentDays}天
                </span>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCreating(false);
                    setConfirmDeleteId(null);
                    setEditingId(board.id);
                    setEditName(board.name);
                    setEditDays(board.urgentDays);
                  }}
                  title="编辑分栏名称与标红天数"
                  className={`rounded p-1 opacity-0 transition group-hover:opacity-100 ${
                    isDark ? 'hover:bg-white/15' : 'hover:bg-black/10'
                  }`}
                >
                  <Pencil className="h-3 w-3" />
                </button>

                {boards.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (totalCount === 0) {
                        onDelete(board.id, 'delete');
                      } else {
                        setEditingId(null);
                        setCreating(false);
                        setConfirmDeleteId(board.id);
                      }
                    }}
                    title="删除分栏"
                    className={`rounded p-1 opacity-0 transition group-hover:opacity-100 ${
                      isDark
                        ? 'text-rose-300 hover:bg-rose-500/25'
                        : 'text-red-600 hover:bg-red-100'
                    }`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create new board */}
      <div
        className={`mt-2 border-t pt-2 ${
          isDark ? 'border-white/10' : 'border-black/8'
        }`}
      >
        {creating ? (
          <form onSubmit={handleCreateSubmit} className="space-y-1.5">
            <input
              type="text"
              autoFocus
              value={newName}
              maxLength={24}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="输入分栏名，如：考试安排"
              className={`w-full rounded-md border px-2 py-1 text-xs outline-none ${inputClass}`}
            />
            <div className="flex items-center justify-between gap-1 text-[11px]">
              <span className="opacity-75">标红提前:</span>
              <div className="flex items-center gap-1">
                {URGENT_DAY_PRESETS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setNewDays(d)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                      newDays === d
                        ? 'bg-rose-500 text-white'
                        : isDark
                          ? 'bg-white/10 hover:bg-white/18'
                          : 'bg-black/8 hover:bg-black/14'
                    }`}
                  >
                    {d}天
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-1 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setCreating(false);
                  setNewName('');
                }}
                className={`rounded-md px-2 py-1 text-[11px] ${
                  isDark ? 'hover:bg-white/10' : 'hover:bg-black/8'
                }`}
              >
                取消
              </button>
              <button
                type="submit"
                disabled={!newName.trim()}
                className="rounded-md bg-sky-500 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-sky-400 disabled:opacity-45"
              >
                创建
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setConfirmDeleteId(null);
              setCreating(true);
            }}
            className={`flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition ${
              isDark
                ? 'bg-white/8 text-sky-300 hover:bg-white/14'
                : 'bg-black/5 text-sky-600 hover:bg-black/10'
            }`}
          >
            <Plus className="h-3.5 w-3.5" /> 新建任务分栏
          </button>
        )}
      </div>
    </div>
  );
}
