import type { BrowserWindow } from 'electron';
import type { WindowMode } from '../src/types/task';

/**
 * Windows native desktop-pin helper using koffi (user32.dll).
 * Attaches the widget's owner (GWLP_HWNDPARENT) to the desktop shell host
 * (Progman or WorkerW holding SHELLDLL_DefView), adds WS_EX_TOOLWINDOW,
 * and positions at HWND_BOTTOM so it stays visible even after Win+D
 * on Windows 10 and Windows 11 (including 24H2).
 */

const GWL_STYLE = -16;
const GWL_EXSTYLE = -20;
const GWLP_HWNDPARENT = -8;
const WS_CAPTION = 0x00c00000n;
const WS_THICKFRAME = 0x00040000n;
const WS_BORDER = 0x00800000n;
const WS_DLGFRAME = 0x00400000n;
const WS_SYSMENU = 0x00080000n;
const WS_MINIMIZEBOX = 0x00020000n;
const WS_MAXIMIZEBOX = 0x00010000n;
const WS_POPUP = 0x80000000n;
const WS_EX_TOOLWINDOW = 0x00000080n;
const WS_EX_APPWINDOW = 0x00040000n;
const WS_EX_WINDOWEDGE = 0x00000100n;
const WS_EX_CLIENTEDGE = 0x00000200n;
const WS_EX_DLGMODALFRAME = 0x00000001n;

const HWND_BOTTOM = 1n;
const SWP_NOSIZE = 0x0001;
const SWP_NOMOVE = 0x0002;
const SWP_NOACTIVATE = 0x0010;
const SWP_FRAMECHANGED = 0x0020;

const DWMWA_NCRENDERING_POLICY = 2;
const DWMNCRP_DISABLED = 1;
const DWMWA_BORDER_COLOR = 34;
const DWMWA_COLOR_NONE = 0xfffffffe;

interface User32Api {
  GetShellWindow: () => bigint;
  FindWindowW: (cls: string | null, title: string | null) => bigint;
  FindWindowExW: (
    parent: bigint,
    childAfter: bigint,
    cls: string | null,
    title: string | null
  ) => bigint;
  GetWindowLongPtrW: (hwnd: bigint, index: number) => bigint;
  SetWindowLongPtrW: (hwnd: bigint, index: number, value: bigint) => bigint;
  SetWindowPos: (
    hwnd: bigint,
    hwndInsertAfter: bigint,
    x: number,
    y: number,
    cx: number,
    cy: number,
    flags: number
  ) => number;
  disableDwmFrame: (hwnd: bigint) => void;
}

let cachedUser32: User32Api | null = null;

function getUser32(): User32Api | null {
  if (process.platform !== 'win32') return null;
  if (cachedUser32) return cachedUser32;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const koffi = require('koffi') as {
      load: (dll: string) => {
        func: (sig: string) => (...args: unknown[]) => unknown;
      };
    };
    const lib = koffi.load('user32.dll');
    const is64 = process.arch === 'x64' || process.arch === 'arm64';
    const ptrT = is64 ? 'uint64' : 'uint32';
    const longPtrT = is64 ? 'int64' : 'int32';
    const getLongName = is64 ? 'GetWindowLongPtrW' : 'GetWindowLongW';
    const setLongName = is64 ? 'SetWindowLongPtrW' : 'SetWindowLongW';

    const rawGetShellWindow = lib.func(`${ptrT} __stdcall GetShellWindow()`);
    const rawFindWindowW = lib.func(`${ptrT} __stdcall FindWindowW(str16, str16)`);
    const rawFindWindowExW = lib.func(
      `${ptrT} __stdcall FindWindowExW(${ptrT}, ${ptrT}, str16, str16)`
    );
    const rawGetLong = lib.func(`${longPtrT} __stdcall ${getLongName}(${ptrT}, int)`);
    const rawSetLong = lib.func(
      `${longPtrT} __stdcall ${setLongName}(${ptrT}, int, ${longPtrT})`
    );
    const rawSetWindowPos = lib.func(
      `int __stdcall SetWindowPos(${ptrT}, ${ptrT}, int, int, int, int, uint32)`
    );

    let rawDwmSetAttr: ((...args: unknown[]) => unknown) | null = null;
    try {
      const dwm = koffi.load('dwmapi.dll');
      rawDwmSetAttr = dwm.func(
        `int __stdcall DwmSetWindowAttribute(${ptrT}, uint32, void*, uint32)`
      );
    } catch {
      rawDwmSetAttr = null;
    }

    cachedUser32 = {
      GetShellWindow: () => BigInt(rawGetShellWindow() as number | bigint),
      FindWindowW: (cls, title) => BigInt(rawFindWindowW(cls, title) as number | bigint),
      FindWindowExW: (parent, childAfter, cls, title) =>
        BigInt(
          rawFindWindowExW(
            is64 ? parent : Number(parent),
            is64 ? childAfter : Number(childAfter),
            cls,
            title
          ) as number | bigint
        ),
      GetWindowLongPtrW: (hwnd, index) =>
        BigInt(rawGetLong(is64 ? hwnd : Number(hwnd), index) as number | bigint),
      SetWindowLongPtrW: (hwnd, index, value) =>
        BigInt(
          rawSetLong(
            is64 ? hwnd : Number(hwnd),
            index,
            is64 ? value : Number(value)
          ) as number | bigint
        ),
      SetWindowPos: (hwnd, after, x, y, cx, cy, flags) =>
        Number(
          rawSetWindowPos(
            is64 ? hwnd : Number(hwnd),
            is64 ? after : Number(after),
            x,
            y,
            cx,
            cy,
            flags
          )
        ),
      disableDwmFrame: (hwnd) => {
        if (!rawDwmSetAttr) return;
        try {
          const policyBuf = Buffer.alloc(4);
          policyBuf.writeUInt32LE(DWMNCRP_DISABLED, 0);
          rawDwmSetAttr(is64 ? hwnd : Number(hwnd), DWMWA_NCRENDERING_POLICY, policyBuf, 4);

          const borderBuf = Buffer.alloc(4);
          borderBuf.writeUInt32LE(DWMWA_COLOR_NONE, 0);
          rawDwmSetAttr(is64 ? hwnd : Number(hwnd), DWMWA_BORDER_COLOR, borderBuf, 4);
        } catch {
          // ignore on older Windows builds
        }
      },
    };

    return cachedUser32;
  } catch (err) {
    console.warn('[winDesktop] koffi user32 load failed:', err);
    return null;
  }
}

function getHwnd(win: BrowserWindow): bigint {
  const buf = win.getNativeWindowHandle();
  if (buf.length >= 8) {
    return buf.readBigUInt64LE(0);
  }
  return BigInt(buf.readUInt32LE(0));
}

/**
 * Finds the desktop host window containing SHELLDLL_DefView.
 * Works on both Windows 11 24H2 (child of Progman) and earlier Windows 10/11 (child of WorkerW).
 */
function findDesktopHostHwnd(user32: User32Api): bigint {
  const shellWin = user32.GetShellWindow();
  if (shellWin !== 0n) {
    const defView = user32.FindWindowExW(shellWin, 0n, 'SHELLDLL_DefView', null);
    if (defView !== 0n) {
      return shellWin;
    }
  }

  const progman = user32.FindWindowW('Progman', null);
  if (progman !== 0n) {
    const defView = user32.FindWindowExW(progman, 0n, 'SHELLDLL_DefView', null);
    if (defView !== 0n) {
      return progman;
    }
  }

  let workerW = 0n;
  for (let i = 0; i < 64; i++) {
    workerW = user32.FindWindowExW(0n, workerW, 'WorkerW', null);
    if (workerW === 0n) break;
    const defView = user32.FindWindowExW(workerW, 0n, 'SHELLDLL_DefView', null);
    if (defView !== 0n) {
      return workerW;
    }
  }

  return shellWin !== 0n ? shellWin : progman;
}

export function applyToolWindowStyle(win: BrowserWindow): void {
  const user32 = getUser32();
  if (!user32) return;
  try {
    const hwnd = getHwnd(win);

    // Strip all Win32 titlebar/border frame bits so Windows never renders a ghost rectangular frame
    const style = user32.GetWindowLongPtrW(hwnd, GWL_STYLE);
    const frameMask =
      WS_CAPTION |
      WS_THICKFRAME |
      WS_BORDER |
      WS_DLGFRAME |
      WS_SYSMENU |
      WS_MINIMIZEBOX |
      WS_MAXIMIZEBOX;
    const nextStyle = (style & ~frameMask) | WS_POPUP;

    const exStyle = user32.GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
    const nextExStyle =
      (exStyle | WS_EX_TOOLWINDOW) &
      ~(WS_EX_APPWINDOW | WS_EX_WINDOWEDGE | WS_EX_CLIENTEDGE | WS_EX_DLGMODALFRAME);

    if (nextStyle !== style) {
      user32.SetWindowLongPtrW(hwnd, GWL_STYLE, nextStyle);
    }
    if (nextExStyle !== exStyle) {
      user32.SetWindowLongPtrW(hwnd, GWL_EXSTYLE, nextExStyle);
    }
    user32.disableDwmFrame(hwnd);

    if (nextStyle !== style || nextExStyle !== exStyle) {
      user32.SetWindowPos(
        hwnd,
        0n,
        0,
        0,
        0,
        0,
        SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED
      );
    }
  } catch (err) {
    console.warn('[winDesktop] applyToolWindowStyle failed:', err);
  }
}

export function sendWindowToBottom(win: BrowserWindow): void {
  const user32 = getUser32();
  if (!user32) return;
  try {
    const hwnd = getHwnd(win);
    user32.SetWindowPos(
      hwnd,
      HWND_BOTTOM,
      0,
      0,
      0,
      0,
      SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE
    );
  } catch {
    // ignore
  }
}

export function applyWindowMode(win: BrowserWindow, mode: WindowMode): void {
  const user32 = getUser32();
  applyToolWindowStyle(win);

  if (mode === 'top') {
    if (user32) {
      try {
        user32.SetWindowLongPtrW(getHwnd(win), GWLP_HWNDPARENT, 0n);
      } catch {
        // ignore
      }
    }
    win.setAlwaysOnTop(true, 'floating');
    return;
  }

  win.setAlwaysOnTop(false);

  if (mode === 'normal') {
    if (user32) {
      try {
        user32.SetWindowLongPtrW(getHwnd(win), GWLP_HWNDPARENT, 0n);
      } catch {
        // ignore
      }
    }
    return;
  }

  // mode === 'desktop': attach owner to desktop host so Win+D does not hide the widget
  if (user32) {
    try {
      const hwnd = getHwnd(win);
      const desktopHost = findDesktopHostHwnd(user32);
      if (desktopHost !== 0n) {
        user32.SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, desktopHost);
      }
      sendWindowToBottom(win);
    } catch (err) {
      console.warn('[winDesktop] attach to desktop failed:', err);
    }
  }
}
