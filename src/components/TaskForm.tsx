import { useEffect, useRef, useState } from 'react';
import { Calendar, Clock, FolderKanban, X } from 'lucide-react';
import type { Board, Task, ThemeMode } from '../types/task';
import {
  extractDateTimeInputs,
  getQuickDateString,
  parseDeadlineInput,
  resolveTaskBoardId,
} from '../utils/ddl';

interface TaskFormProps {
  theme: ThemeMode;
  boards: Board[];
  activeBoardId: string;
  editingTask: Task | null;
  onSubmit: (payload: {
    boardId: string;
    title: string;
    deadline: string | null;
    hasTime: boolean;
    note: string;
  }) => void;
  onCancel: () => void;
}

export function TaskForm({
  theme,
  boards,
  activeBoardId,
  editingTask,
  onSubmit,
  onCancel,
}: TaskFormProps) {
  const initialDT = editingTask
    ? extractDateTimeInputs(editingTask.deadline, editingTask.hasTime)
    : { dateStr: '', timeStr: '' };

  const [boardId, setBoardId] = useState(
    editingTask ? resolveTaskBoardId(editingTask, boards) : activeBoardId
  );
  const [title, setTitle] = useState(editingTask?.title ?? '');
  const [dateStr, setDateStr] = useState(initialDT.dateStr);
  const [timeStr, setTimeStr] = useState(initialDT.timeStr);
  const [note, setNote] = useState(editingTask?.note ?? '');
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
  }, [editingTask?.id]);

  const isDark = theme === 'dark';

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      titleRef.current?.focus();
      return;
    }
    const { deadline, hasTime } = parseDeadlineInput(dateStr, timeStr);
    onSubmit({
      boardId,
      title: trimmed,
      deadline,
      hasTime,
      note: note.trim(),
    });
  };

  const quickChips = [
    { label: '今天', offset: 0 },
    { label: '明天', offset: 1 },
    { label: '3天后', offset: 3 },
    { label: '7天后', offset: 7 },
  ];

  const inputBase = isDark
    ? 'bg-white/8 border-white/12 text-slate-100 placeholder:text-slate-400 focus:border-sky-400/70'
    : 'bg-black/5 border-black/12 text-slate-800 placeholder:text-slate-400 focus:border-sky-500';

  const chipBase = isDark
    ? 'bg-white/8 hover:bg-white/16 text-slate-200 border-white/10'
    : 'bg-black/5 hover:bg-black/10 text-slate-700 border-black/10';

  return (
    <form
      onSubmit={handleSave}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onCancel();
        }
      }}
      className={`no-drag thin-scroll mx-3 mb-2.5 max-h-[calc(100%-90px)] shrink-0 overflow-y-auto rounded-xl border p-3 transition-all ${
        isDark
          ? 'dark-inputs border-white/12 bg-slate-900/75'
          : 'border-black/10 bg-white/85 shadow-sm'
      }`}
    >
      <div className="mb-2 flex items-center justify-between">
        <span
          className={`text-xs font-semibold tracking-wide ${
            isDark ? 'text-slate-300' : 'text-slate-600'
          }`}
        >
          {editingTask ? '编辑日程' : '新建日程'}
        </span>
        <button
          type="button"
          onClick={onCancel}
          className={`rounded-md p-0.5 transition ${
            isDark ? 'text-slate-400 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-black/8'
          }`}
          title="取消 (Esc)"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <input
        ref={titleRef}
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="输入日程名称（必填）..."
        maxLength={100}
        className={`mb-2 w-full rounded-lg border px-2.5 py-1.5 text-sm outline-none transition ${inputBase}`}
      />

      {/* Quick date presets */}
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {quickChips.map((chip) => {
          const val = getQuickDateString(chip.offset);
          const active = dateStr === val;
          return (
            <button
              key={chip.label}
              type="button"
              onClick={() => setDateStr(val)}
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                active
                  ? 'border-sky-400/80 bg-sky-500/25 text-sky-300'
                  : chipBase
              }`}
            >
              {chip.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setDateStr('');
            setTimeStr('');
          }}
          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
            !dateStr
              ? isDark
                ? 'border-slate-400/50 bg-white/15 text-white'
                : 'border-slate-400 bg-black/12 text-slate-900'
              : chipBase
          }`}
        >
          无DDL
        </button>
      </div>

      {/* Date and optional time */}
      <div className="mb-2 grid grid-cols-2 gap-1.5">
        <label className="relative flex items-center">
          <Calendar className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="date"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className={`w-full rounded-lg border py-1 pl-7 pr-1.5 text-xs outline-none transition ${inputBase}`}
            title="截止日期（留空则无DDL）"
          />
        </label>
        <label className="relative flex items-center">
          <Clock className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="time"
            value={timeStr}
            onChange={(e) => {
              const nextTime = e.target.value;
              setTimeStr(nextTime);
              if (nextTime && !dateStr) {
                setDateStr(getQuickDateString(0));
              }
            }}
            className={`w-full rounded-lg border py-1 pl-7 pr-1.5 text-xs outline-none transition ${inputBase}`}
            title="可选时分（直接选时间会自动填入今天日期；不填默认当天 23:59）"
          />
        </label>
      </div>

      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="备注（可选，如考场/座位号）"
        maxLength={140}
        className={`mb-2 w-full rounded-lg border px-2.5 py-1 text-xs outline-none transition ${inputBase}`}
      />

      {boards.length > 1 && (
        <label className="mb-2.5 flex items-center gap-2 text-xs">
          <span
            className={`flex shrink-0 items-center gap-1 text-[11px] ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            <FolderKanban className="h-3.5 w-3.5" /> 所属分栏
          </span>
          <select
            value={boardId}
            onChange={(e) => setBoardId(e.target.value)}
            className={`min-w-0 flex-1 rounded-lg border px-2 py-1 text-xs outline-none transition ${
              isDark
                ? 'border-white/12 bg-slate-800 text-slate-100 focus:border-sky-400/70'
                : 'border-black/12 bg-white text-slate-800 focus:border-sky-500'
            }`}
          >
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          {dateStr
            ? timeStr
              ? '精确到所选时间'
              : '未选时间默认当天 23:59'
            : '不设截止时间将留空显示'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className={`rounded-lg px-2.5 py-1 text-xs transition ${
              isDark ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-black/8'
            }`}
          >
            取消
          </button>
          <button
            type="submit"
            disabled={!title.trim()}
            className="rounded-lg bg-sky-500 px-3 py-1 text-xs font-medium text-white shadow-sm transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {editingTask ? '保存' : '添加'}
          </button>
        </div>
      </div>
    </form>
  );
}
