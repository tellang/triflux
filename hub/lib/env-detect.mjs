import { execFileSync } from "node:child_process";
import { platform as osPlatform } from "node:os";

let _cached = null;
let _shellCache = null;
let _terminalCache = null;

const PIPE_OPTS = { encoding: "utf8", timeout: 3000, stdio: "pipe" };

export function detectShell() {
  if (_shellCache) return _shellCache;

  const platform = osPlatform();

  if (platform === "win32") {
    try {
      const path = execFileSync("where", ["pwsh.exe"], PIPE_OPTS)
        .trim()
        .split(/\r?\n/)[0];
      _shellCache = { name: "pwsh", path };
    } catch {
      try {
        const path = execFileSync("where", ["powershell.exe"], PIPE_OPTS)
          .trim()
          .split(/\r?\n/)[0];
        _shellCache = { name: "powershell", path };
      } catch {
        _shellCache = {
          name: "powershell",
          path: "",
          installHint: "pwsh: winget install Microsoft.PowerShell",
        };
      }
    }
    return _shellCache;
  }

  const shellPath = process.env.SHELL || "/bin/sh";
  const name = shellPath.split("/").pop() || "sh";
  _shellCache = { name, path: shellPath };
  return _shellCache;
}

export function detectTerminal() {
  if (_terminalCache) return _terminalCache;

  const platform = osPlatform();
  if (platform === "win32") {
    try {
      execFileSync("where", ["wt.exe"], PIPE_OPTS);
      _terminalCache = { name: "windows-terminal", hasWt: true };
    } catch {
      _terminalCache = {
        name: "unknown",
        hasWt: false,
        installHint: "wt: winget install Microsoft.WindowsTerminal",
      };
    }
    return _terminalCache;
  }

  if (process.env.TERM_PROGRAM === "WarpTerminal") {
    _terminalCache = { name: "warp", hasWt: false };
  } else if (process.env.TERM_PROGRAM === "Alacritty") {
    _terminalCache = { name: "alacritty", hasWt: false };
  } else if (process.env.KITTY_WINDOW_ID) {
    _terminalCache = { name: "kitty", hasWt: false };
  } else if (process.env.TERM_PROGRAM === "iTerm.app") {
    _terminalCache = { name: "iterm2", hasWt: false };
  } else if (process.env.TERM_PROGRAM === "Apple_Terminal") {
    _terminalCache = { name: "terminal-app", hasWt: false };
  } else {
    _terminalCache = { name: "unknown", hasWt: false };
  }
  return _terminalCache;
}

export function getEnvironment() {
  if (_cached) return _cached;

  _cached = Object.freeze({
    shell: detectShell(),
    terminal: detectTerminal(),
    platform: osPlatform(),
  });

  return _cached;
}
