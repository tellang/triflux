import { existsSync } from "node:fs";

const GIT_BASH_PATHS = Object.freeze([
  "C:/Program Files/Git/bin/bash.exe",
  "C:/Program Files/Git/usr/bin/bash.exe",
  "C:/Program Files (x86)/Git/bin/bash.exe",
  "C:/Program Files (x86)/Git/usr/bin/bash.exe",
]);

export function resolveGitBashExecutable(opts = {}) {
  const { platform = process.platform, exists = existsSync } = opts;

  if (platform !== "win32") {
    return null;
  }

  return GIT_BASH_PATHS.find((candidate) => exists(candidate)) || null;
}
