import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { whichCommandAsync } from "@triflux/core/hub/platform.mjs";

const CLI_PROBE_CACHE = new Map();
const CLI_PROBE_PROMISES = new Map();

function normalizeCliName(name) {
  return String(name ?? "").trim() || null;
}

function toCliResult(path) {
  return path ? { ok: true, path } : { ok: false };
}

function cloneCliResult(result) {
  return result?.ok ? { ...result } : { ok: false };
}

function readCachedCliResult(name) {
  const cached = CLI_PROBE_CACHE.get(name);
  return cached ? cloneCliResult(cached) : null;
}

function storeCliResult(name, result) {
  const snapshot = cloneCliResult(result);
  CLI_PROBE_CACHE.set(name, snapshot);
  return cloneCliResult(snapshot);
}

function buildCliProbeOptions(options = {}) {
  return {
    timeout: options.timeout ?? 2000,
    env: options.env,
    cwd: options.cwd,
    platform: options.platform,
  };
}

function normalizeCliNames(names) {
  return [...new Set((names || []).map(normalizeCliName).filter(Boolean))];
}

function mapCliResults(names, results) {
  return names.reduce(
    (acc, name, index) => ({
      ...acc,
      [name]: results[index],
    }),
    {},
  );
}

async function resolveCliProbe(name, options = {}) {
  const path = await (options.whichCommandAsyncFn || whichCommandAsync)(name, {
    ...buildCliProbeOptions(options),
    execFileFn: options.execFileFn,
  });
  return toCliResult(path);
}

async function checkCli(name, options = {}) {
  const cliName = normalizeCliName(name);
  if (!cliName) return { ok: false };

  const cached = readCachedCliResult(cliName);
  if (cached) return cached;

  const pending = CLI_PROBE_PROMISES.get(cliName);
  if (pending) return pending.then(cloneCliResult);

  const nextProbe = resolveCliProbe(cliName, options)
    .then((result) => storeCliResult(cliName, result))
    .catch(() => storeCliResult(cliName, { ok: false }))
    .finally(() => {
      CLI_PROBE_PROMISES.delete(cliName);
    });

  CLI_PROBE_PROMISES.set(cliName, nextProbe);
  return nextProbe.then(cloneCliResult);
}

export async function probeClis(names, options = {}) {
  const cliNames = normalizeCliNames(names);
  const results = await Promise.all(
    cliNames.map((name) => checkCli(name, options)),
  );
  return mapCliResults(cliNames, results);
}

export function detectCodexAuthState({
  homeDir = homedir(),
  existsSyncFn = existsSync,
  readFileSyncFn = readFileSync,
} = {}) {
  try {
    const authPath = join(homeDir, ".codex", "auth.json");
    if (!existsSyncFn(authPath)) return { plan: "unknown", source: "no_auth" };

    const auth = JSON.parse(readFileSyncFn(authPath, "utf8"));
    if (auth.auth_mode !== "chatgpt") {
      return { plan: "api", source: "api_key" };
    }

    const token = auth.tokens?.id_token || auth.tokens?.access_token;
    if (!token) {
      return { plan: "unknown", source: "no_token" };
    }

    const payload = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString(),
    );
    const plan =
      payload?.["https://api.openai.com/auth"]?.chatgpt_plan_type || "unknown";
    return { plan, source: "jwt" };
  } catch {
    return { plan: "unknown", source: "error" };
  }
}

export function detectCodexPlan(options = {}) {
  const { plan, source } = detectCodexAuthState(options);
  return { plan, source };
}
