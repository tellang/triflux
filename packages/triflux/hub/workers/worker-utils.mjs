export const DEFAULT_TIMEOUT_MS = 15 * 60 * 1000;
export const DEFAULT_KILL_GRACE_MS = 1000;

export function toStringList(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item ?? "").trim()).filter(Boolean);
}

export function safeJsonParse(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

export function createWorkerError(message, details = {}) {
  const error = new Error(message);
  Object.assign(error, details);
  return error;
}

export function appendTextFragments(value, parts) {
  if (value == null) return;

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed) parts.push(trimmed);
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) appendTextFragments(item, parts);
    return;
  }

  if (typeof value !== "object") return;

  if (typeof value.text === "string") appendTextFragments(value.text, parts);
  if (typeof value.response === "string")
    appendTextFragments(value.response, parts);
  if (typeof value.result === "string")
    appendTextFragments(value.result, parts);
  if (value.content != null) appendTextFragments(value.content, parts);
  if (value.message != null) appendTextFragments(value.message, parts);
}

export function extractText(value) {
  const parts = [];
  appendTextFragments(value, parts);
  return parts.join("\n").trim();
}

export function terminateChild(child, killGraceMs) {
  if (!child || child.exitCode !== null || child.killed) return;

  try {
    child.stdin.end();
  } catch {}
  try {
    child.kill();
  } catch {}

  const timer = setTimeout(() => {
    if (child.exitCode === null) {
      try {
        child.kill("SIGKILL");
      } catch {}
    }
  }, killGraceMs);
  timer.unref?.();
}
