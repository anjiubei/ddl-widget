import { Download, Moon, Sun, Upload, X } from 'lucide-react';
import type { Board, WidgetSettings, WindowMode } from '../types/task';

interface SettingsPanelProps {
  settings: WidgetSettings;
  activeBoard: Board;
  statusMsg: string | null;
  onUpdate: (partial: Partial<WidgetSettings>) => void;
  onUpdateBoardUrgentDays: (boardId: string, urgentDays: number) => void;
  onExport: () => void;
  onImport: () => void;
  onClose: () => void;
}

export function SettingsPanel({
  settings,
  activeBoard,
  statusMsg,
  onUpdate,
  onUpdateBoardUrgentDays,
  onExport,
  onImport,
  onClose,
}: SettingsPanelProps) {
  const isDark = settings.theme === 'dark';

  const modeOptions: { value: WindowMode; label: string }[] = [
    { value: 'desktop', label: '贴桌面' },
    { value: 'top', label: '置顶悬浮' },
    { value: 'normal', label: '普通窗口' },
  ];

  const sectionCard = isDark
    ? 'border-white/8 bg-white/5'
    : 'border-black/8 bg-black/3';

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
        <span className="text-sm font-semibold">挂件设置</span>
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

      <div className="thin-scroll flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
        {/* Window mode */}
        <div className={`rounded-xl border p-2.5 ${sectionCard}`}>
          <div className="mb-2 font-medium">窗口层级</div>
          <div className="grid grid-cols-3 gap-1.5">
            {modeOptions.map((opt) => {
              const active = settings.windowMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdate({ windowMode: opt.value })}
                  className={`rounded-lg py-1.5 text-[11px] font-medium transition ${
                    active
                      ? 'bg-sky-500 text-white shadow-xs'
                      : isDark
                        ? 'bg-white/6 text-slate-300 hover:bg-white/12'
                        : 'bg-black/5 text-slate-600 hover:bg-black/10'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className={`mt-1.5 text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            「贴桌面」模式下挂件沉底显示，按 Win+D 显示桌面时依然可见。
          </p>
        </div>

        {/* Appearance: theme & opacity */}
        <div className={`space-y-2.5 rounded-xl border p-2.5 ${sectionCard}`}>
          <div className="flex items-center justify-between">
            <span className="font-medium">外观主题</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => onUpdate({ theme: 'dark' })}
                className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] transition ${
                  isDark
                    ? 'bg-sky-500 text-white'
                    : 'bg-black/5 text-slate-600 hover:bg-black/10'
                }`}
              >
                <Moon className="h-3 w-3" /> 深色
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ theme: 'light' })}
                className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] transition ${
                  !isDark
                    ? 'bg-sky-500 text-white'
                    : 'bg-white/6 text-slate-300 hover:bg-white/12'
                }`}
              >
                <Sun className="h-3 w-3" /> 浅色
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="font-medium">背景不透明度</span>
              <span className="tabular-nums opacity-75">
                {Math.round(settings.opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={0.95}
              step={0.05}
              value={settings.opacity}
              onChange={(e) => onUpdate({ opacity: Number(e.target.value) })}
              className="w-full accent-sky-500"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-medium" title={`「${activeBoard.name}」标红提前天数`}>
              「{activeBoard.name}」标红提前
            </span>
            <div className="flex shrink-0 items-center gap-1">
              {[1, 3, 7, 14].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => onUpdateBoardUrgentDays(activeBoard.id, days)}
                  className={`rounded-md px-1.5 py-1 text-[11px] font-medium transition ${
                    activeBoard.urgentDays === days
                      ? 'bg-rose-500 text-white'
                      : isDark
                        ? 'bg-white/8 text-slate-300 hover:bg-white/15'
                        : 'bg-black/6 text-slate-700 hover:bg-black/12'
                  }`}
                >
                  {days}天
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Toggles */}
        <div className={`space-y-2 rounded-xl border p-2.5 ${sectionCard}`}>
          <label className="flex cursor-pointer items-center justify-between">
            <span>锁定挂件位置与尺寸</span>
            <input
              type="checkbox"
              checked={settings.locked}
              onChange={(e) => onUpdate({ locked: e.target.checked })}
              className="h-4 w-4 accent-sky-500"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between">
            <span>硬件加速（重启挂件后生效）</span>
            <input
              type="checkbox"
              checked={settings.hardwareAcceleration}
              onChange={(e) => onUpdate({ hardwareAcceleration: e.target.checked })}
              className="h-4 w-4 accent-sky-500"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between">
            <span>开机自动启动</span>
            <input
              type="checkbox"
              checked={settings.autoLaunch}
              onChange={(e) => onUpdate({ autoLaunch: e.target.checked })}
              className="h-4 w-4 accent-sky-500"
            />
          </label>
        </div>

        {/* JSON backup */}
        <div className={`rounded-xl border p-2.5 ${sectionCard}`}>
          <div className="mb-2 font-medium">本地数据备份 (JSON)</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onExport}
              className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-medium transition ${
                isDark
                  ? 'border-white/12 bg-white/6 hover:bg-white/14'
                  : 'border-black/10 bg-white hover:bg-black/5'
              }`}
            >
              <Download className="h-3.5 w-3.5" /> 导出备份
            </button>
            <button
              type="button"
              onClick={onImport}
              className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-medium transition ${
                isDark
                  ? 'border-white/12 bg-white/6 hover:bg-white/14'
                  : 'border-black/10 bg-white hover:bg-black/5'
              }`}
            >
              <Upload className="h-3.5 w-3.5" /> 导入备份
            </button>
          </div>
          {statusMsg && (
            <div className="mt-2 text-[11px] text-sky-400">{statusMsg}</div>
          )}
        </div>
      </div>
    </div>
  );
}
