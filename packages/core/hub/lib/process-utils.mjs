import { execSync, spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { IS_WINDOWS } from "../platform.mjs";

const FSMONITOR_DAEMON_MARKER = "fsmonitor--daemon run --detach";
const FSMONITOR_DAEMON_PATTERN =
  /(^|\s)fsmonitor--daemon\s+run\s+--detach(\s|$)/;
const DEFAULT_FSMONITOR_MIN_AGE_MS = 24 * 60 * 60 * 1000;
const LEGACY_ORPHAN_KILLABLE_NAMES = new Set([
  "node.exe",
  "bash.exe",
  "cmd.exe",
  "uvx.exe",
]);
const LIVE_CLI_SESSION_ROOT_NAMES = new Set([
  "codex.exe",
  "claude.exe",
  "gemini.exe",
]);

// EPERM은 프로세스는 있으나 signal 권한이 없는 상태이므로 alive로 본다.
export function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;

  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    if (e?.code === "EPERM") return true;
    if (e?.code === "ESRCH") return false;
    return false;
  }
}

export function isProcessAlive(pid) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch (e) {
    if (e?.code === "EPERM") return true;
    return false;
  }
}

// 직접 실행 판정. 문자열로 붙인 file:// 은 공백, 한글 경로에서 어긋나므로 양쪽 실제 경로로 비교한다.
export function isMainModule(moduleUrl) {
  const entry = process.argv[1];
  if (!entry) return false;
  return realPathOf(entry) === realPathOf(fileURLToPath(moduleUrl));
}

function realPathOf(path) {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
}

function hasLiveAncestorChain(pid, procMap, protectedPids) {
  const visited = new Set();
  let current = pid;

  while (current > 0 && !visited.has(current)) {
    visited.add(current);

    if (protectedPids.has(current)) return true;

    const info = procMap.get(current);
    if (!info) {
      return isPidAlive(current);
    }
    if (LIVE_CLI_SESSION_ROOT_NAMES.has(normalizeName(info.name))) {
      return true;
    }

    const ppid = info.ppid;
    if (!Number.isFinite(ppid) || ppid <= 0) {
      // ppid=0 시스템 프로세스는 보호한다.
      return true;
    }

    if (!procMap.has(ppid) && !isPidAlive(ppid)) return false;

    current = ppid;
  }

  return false;
}

function hasLiveCliDescendant(pid, procMap) {
  const children = new Map();
  for (const proc of procMap.values()) {
    if (!Number.isFinite(proc.ppid) || proc.ppid <= 0) continue;
    const list = children.get(proc.ppid) || [];
    list.push(proc);
    children.set(proc.ppid, list);
  }

  const visited = new Set();
  const stack = [...(children.get(pid) || [])];
  while (stack.length > 0) {
    const proc = stack.pop();
    if (!proc || visited.has(proc.pid)) continue;
    visited.add(proc.pid);
    if (LIVE_CLI_SESSION_ROOT_NAMES.has(normalizeName(proc.name))) {
      return true;
    }
    stack.push(...(children.get(proc.pid) || []));
  }
  return false;
}

// `tfx doctor --fix` 호환 별칭
export function cleanupOrphanNodeProcesses(opts = {}) {
  return cleanupOrphanRuntimeProcesses(opts);
}

function normalizePowerShellJson(output) {
  const trimmed = String(output || "").trim();
  if (!trimmed || trimmed === "null") return [];
  const parsed = JSON.parse(trimmed);
  return Array.isArray(parsed) ? parsed : [parsed];
}

function parseCreationDateMs(value) {
  if (!value) return NaN;
  if (value instanceof Date) return value.getTime();

  const text = String(value);
  const dotNetMatch = /\/Date\((-?\d+)\)\//.exec(text);
  if (dotNetMatch) return Number.parseInt(dotNetMatch[1], 10);

  const ms = Date.parse(text);
  return Number.isFinite(ms) ? ms : NaN;
}

function normalizePid(value) {
  const pid = Number(value);
  return Number.isInteger(pid) && pid > 0 ? pid : null;
}

function normalizeName(name) {
  return String(name || "").toLowerCase();
}

function processRecordFromCim(record) {
  const pid = normalizePid(record?.ProcessId ?? record?.pid);
  if (!pid) return null;
  const ppid = Number(record?.ParentProcessId ?? record?.ppid ?? 0);
  return {
    pid,
    ppid: Number.isFinite(ppid) ? ppid : 0,
    name: String(record?.Name ?? record?.name ?? ""),
    commandLine: String(record?.CommandLine ?? record?.commandLine ?? ""),
  };
}

function runSpawn(spawnSyncFn, command, args, options = {}) {
  return spawnSyncFn(command, args, {
    encoding: "utf8",
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    ...options,
  });
}

function runPowerShellJson(spawnSyncFn, command) {
  const result = runSpawn(spawnSyncFn, "powershell", [
    "-NoProfile",
    "-WindowStyle",
    "Hidden",
    "-ExecutionPolicy",
    "Bypass",
    "-Command",
    command,
  ]);
  if (result.status !== 0) {
    throw new Error(
      String(result.stderr || result.error || "PowerShell failed"),
    );
  }
  return normalizePowerShellJson(result.stdout);
}

function getWindowsProcessSnapshot(spawnSyncFn) {
  try {
    const records = runPowerShellJson(
      spawnSyncFn,
      "$ErrorActionPreference='SilentlyContinue'; Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine,CreationDate | ConvertTo-Json -Depth 3 -Compress",
    );
    return records.map(processRecordFromCim).filter(Boolean);
  } catch {
    return [];
  }
}

function getProtectedPids(protectedPids, snapshot) {
  const result = new Set(protectedPids || []);
  result.add(process.pid);
  if (Number.isInteger(process.ppid) && process.ppid > 0) {
    result.add(process.ppid);
  }

  const byPid = new Map(snapshot.map((proc) => [proc.pid, proc]));
  let current = process.pid;
  const seen = new Set();
  while (current > 0 && !seen.has(current)) {
    seen.add(current);
    result.add(current);
    const parent = byPid.get(current)?.ppid;
    if (!Number.isInteger(parent) || parent <= 0) break;
    current = parent;
  }

  return result;
}

// 조상 체인이 살아 있거나 Claude/Codex/Gemini 자손이 있으면 건드리지 않는다.
// 운영 호출자가 Windows `tfx doctor --fix` 하나라 다른 OS 에서는 아무것도 하지 않는다.
export function cleanupOrphanRuntimeProcesses({
  isWindows = IS_WINDOWS,
  spawnSyncFn = spawnSync,
  killFn = process.kill,
  protectedPids,
} = {}) {
  if (!isWindows) return { killed: 0, remaining: 0, killedProcesses: [] };

  const processes = getWindowsProcessSnapshot(spawnSyncFn);
  const protectedSet = getProtectedPids(protectedPids, processes);
  const procMap = new Map(processes.map((proc) => [proc.pid, proc]));
  let killed = 0;
  const killedProcesses = [];

  for (const proc of processes) {
    if (
      protectedSet.has(proc.pid) ||
      !LEGACY_ORPHAN_KILLABLE_NAMES.has(normalizeName(proc.name)) ||
      hasLiveAncestorChain(proc.pid, procMap, protectedSet) ||
      hasLiveCliDescendant(proc.pid, procMap)
    )
      continue;
    try {
      killFn(proc.pid, "SIGKILL");
      killed++;
      killedProcesses.push({
        pid: proc.pid,
        ppid: proc.ppid,
        name: proc.name,
        commandLine: String(proc.commandLine || "").slice(0, 200),
        killReason: "legacy_orphan_ancestor_chain_dead",
      });
    } catch {}
  }

  const remaining = processes.length - killed;
  return { killed, remaining, killedProcesses };
}

// Windows 전용. 포그라운드 git 명령을 건드리지 않게 marker를 좁게 제한한다.
export function findFsmonitorDaemons({
  minAgeMs = DEFAULT_FSMONITOR_MIN_AGE_MS,
  execSyncFn = execSync,
  nowMs = Date.now(),
  isWindows = IS_WINDOWS,
} = {}) {
  if (!isWindows) return [];

  let records;
  try {
    const output = execSyncFn(
      `powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue'; Get-CimInstance Win32_Process -Filter \\"Name='git.exe'\\" | Where-Object { $_.CommandLine -match '(^|\\s)fsmonitor--daemon run --detach(\\s|$)' } | Select-Object ProcessId,ParentProcessId,CreationDate,CommandLine | ConvertTo-Json -Compress"`,
      {
        encoding: "utf8",
        timeout: 10000,
        stdio: ["ignore", "pipe", "ignore"],
        windowsHide: true,
      },
    );
    records = normalizePowerShellJson(output);
  } catch {
    return [];
  }

  const stale = [];
  for (const record of records) {
    const pid = Number(record?.ProcessId);
    const parentPid = Number(record?.ParentProcessId);
    const commandLine = String(record?.CommandLine || "");
    if (!Number.isInteger(pid) || pid <= 0) continue;
    if (!commandLine.includes(FSMONITOR_DAEMON_MARKER)) continue;
    if (!FSMONITOR_DAEMON_PATTERN.test(commandLine)) continue;

    const creationMs = parseCreationDateMs(record?.CreationDate);
    const ageMs = Number.isFinite(creationMs) ? nowMs - creationMs : NaN;
    if (!Number.isFinite(ageMs) || ageMs < minAgeMs) continue;

    stale.push({
      pid,
      parentPid: Number.isFinite(parentPid) ? parentPid : 0,
      creationDate: String(record?.CreationDate || ""),
      ageMs,
      commandLine,
    });
  }

  return stale;
}

export function cleanupStaleFsmonitorDaemons({
  killFn = process.kill,
  ...findOpts
} = {}) {
  const stale = findFsmonitorDaemons(findOpts);
  let killed = 0;

  for (const proc of stale) {
    try {
      killFn(proc.pid, "SIGKILL");
      killed++;
    } catch {}
  }

  return { killed, stale };
}
