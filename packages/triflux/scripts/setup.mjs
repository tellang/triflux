#!/usr/bin/env node

import { createHash } from "node:crypto";
import { execFile, execFileSync, spawn } from "child_process";
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "fs";
import { homedir } from "os";
import { basename, delimiter, dirname, join, relative, resolve } from "path";
import { fileURLToPath } from "url";
import { promisify } from "util";
import { offerLeadLaunchers } from "../hub/team/lead-launch.mjs";
import { ensureCodexHooks } from "./ensure-codex-hooks.mjs";
import { ensureAgyProfiles } from "./lib/agy-profiles.mjs";
import { writeRotatedBackup } from "./lib/backup-rotation.mjs";
import {
  addNotice,
  addStep,
  addWarning,
  createCliResult,
  outputOptions,
  postinstallMessage,
  recordFile,
  renderCliResult,
} from "./lib/cli-output.mjs";
import {
  ensureManagedCodexProfiles,
  normalizeCodexProfileName,
} from "./lib/codex-profile-config.mjs";
import {
  MACHINE_PROFILE_KEYS,
  parseMachineProfileContent,
  resolveMachineProfilePath,
  resolveTrifluxHome,
} from "./lib/machine-profile.mjs";
import { pinRegistryMcpPackages } from "./lib/mcp-package-pin.mjs";
import { CODEX_FAMILY_PROFILES } from "./lib/model-family-resolver.mjs";
import { offerPeerPermission } from "./lib/native-peer-permissions.mjs";
import { parseFrontmatter } from "./lib/skill-template.mjs";
import { resolveStableNodeBin } from "./lib/stable-node.mjs";
import { isTestRun, writesRealHomeInTest } from "./lib/test-env.mjs";
import { offerTmrInstall } from "./lib/tmr-install.mjs";
import { cleanupTmpFiles } from "./tmp-cleanup.mjs";

const PLUGIN_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
// home 해석은 scripts/lib/machine-profile.mjs 가 정본이다. Windows 의 os.homedir()
// 가 process.env.HOME swap 을 무시해 fixture 격리한 자식 프로세스가 실제 홈을
// 건드리던 문제(#193 회귀)까지 그 모듈이 담고 있다.
const _TFX_HOME = resolveTrifluxHome();
const CLAUDE_DIR = join(_TFX_HOME, ".claude");
const CODEX_DIR = join(_TFX_HOME, ".codex");
const CODEX_CONFIG_PATH = join(CODEX_DIR, "config.toml");
// Codex 설정에는 MCP env 키가 들어갈 수 있다. mode 는 새로 만들 때만 적용되고 기존 파일 권한은 그대로 둔다.
const CODEX_FILE_WRITE = { encoding: "utf8", mode: 0o600 };
const SETUP_MARKER_PATH = join(CLAUDE_DIR, "cache", "tfx-setup-marker.json");

// machine profile 판독은 공용 리더로 이관했다. 기존 import 표면을 유지하려고
// 같은 이름으로 다시 내보낸다.
export { parseMachineProfileContent, resolveMachineProfilePath };

function commandAvailableOnPath(command, { env = process.env, platform } = {}) {
  const selectedPlatform = platform || process.platform;
  if (command.includes("/") || command.includes("\\")) {
    return existsSync(command);
  }
  const pathSeparator = selectedPlatform === "win32" ? ";" : delimiter;
  const extensions =
    selectedPlatform === "win32"
      ? String(env.PATHEXT || ".COM;.EXE;.BAT;.CMD")
          .split(";")
          .filter(Boolean)
      : [""];
  for (const directory of String(env.PATH || "").split(pathSeparator)) {
    if (!directory) continue;
    for (const extension of extensions) {
      if (existsSync(join(directory, `${command}${extension}`))) return true;
      if (
        selectedPlatform === "win32" &&
        existsSync(join(directory, `${command}${extension.toLowerCase()}`))
      ) {
        return true;
      }
    }
  }
  return false;
}

function parseSetupBoolean(env, key, fallback) {
  const raw = env[key];
  if (raw === undefined || raw === "") return fallback;
  if (raw === "1") return true;
  if (raw === "0") return false;
  throw new Error(`${key} 값은 0 또는 1이어야 합니다. (현재: ${raw})`);
}

function parseSetupNonNegativeInteger(env, key, fallback) {
  const raw = env[key];
  if (raw === undefined || raw === "") return fallback;
  if (!/^(0|[1-9][0-9]*)$/u.test(raw)) {
    throw new Error(`${key} 값은 0 이상의 정수여야 합니다. (현재: ${raw})`);
  }
  return Number(raw);
}

function parseSetupPositiveInteger(env, key, fallback) {
  const value = parseSetupNonNegativeInteger(env, key, fallback);
  if (value < 1) {
    throw new Error(`${key} 값은 1 이상의 정수여야 합니다. (현재: ${value})`);
  }
  return value;
}

function parseSetupStallKill(env, fallback) {
  const raw = env.TFX_SETUP_STALL_KILL;
  if (raw === undefined || raw === "") return fallback;
  if (["kill", "classify", "intervene"].includes(raw)) return raw;
  throw new Error(
    `TFX_SETUP_STALL_KILL 값은 kill, classify, intervene 중 하나여야 합니다. (현재: ${raw})`,
  );
}

function timeoutBackendAvailable({
  platform,
  env,
  commandAvailable,
  timeoutCommandAvailable,
}) {
  if (typeof timeoutCommandAvailable === "function") {
    return Boolean(timeoutCommandAvailable());
  }
  if (existsSync("/usr/bin/timeout")) return true;
  if (commandAvailable("gtimeout", { platform, env })) return true;
  if (platform !== "win32" && commandAvailable("timeout", { platform, env })) {
    return true;
  }
  return false;
}

function deriveTimeoutPolicy(hardCeilingSec, stallKill) {
  if (hardCeilingSec === 0 && stallKill === "classify") return "visible";
  if (hardCeilingSec === 21600 && stallKill === "kill") return "unattended";
  return "custom";
}

export function buildMachineProfileDefaults({
  platform,
  env = process.env,
  interactive,
  commandAvailable,
}) {
  if (!["darwin", "linux", "win32"].includes(platform)) {
    throw new Error(`지원하지 않는 machine profile OS: ${platform}`);
  }
  const visibleDefaults = interactive && Boolean(env.TMUX);
  const detectedCodex = commandAvailable("codex", { platform, env });
  const detectedAntigravity =
    commandAvailable("agy", { platform, env }) ||
    commandAvailable("antigravity", { platform, env });
  const useCodex = parseSetupBoolean(env, "TFX_SETUP_USE_CODEX", detectedCodex);
  const useAntigravity = parseSetupBoolean(
    env,
    "TFX_SETUP_USE_ANTIGRAVITY",
    detectedAntigravity,
  );
  const useClaude = parseSetupBoolean(env, "TFX_SETUP_USE_CLAUDE", true);
  const hardCeilingSec = parseSetupNonNegativeInteger(
    env,
    "TFX_SETUP_HARD_CEILING_SEC",
    visibleDefaults ? 0 : 21600,
  );
  const stallThreshold = parseSetupPositiveInteger(
    env,
    "TFX_SETUP_STALL_THRESHOLD",
    1200,
  );
  const stallKill = parseSetupStallKill(
    env,
    visibleDefaults ? "classify" : "kill",
  );

  return {
    TFX_MACHINE_PROFILE_VERSION: "1",
    TFX_MACHINE_OS: platform,
    TFX_MULTIPLEXER_POLICY: platform === "win32" ? "psmux" : "tmux",
    TFX_DISABLE_CODEX: useCodex ? "0" : "1",
    TFX_DISABLE_ANTIGRAVITY: useAntigravity ? "0" : "1",
    TFX_DISABLE_CLAUDE: useClaude ? "0" : "1",
    TFX_TIMEOUT_POLICY: deriveTimeoutPolicy(hardCeilingSec, stallKill),
    TFX_HARD_CEILING_SEC: String(hardCeilingSec),
    TFX_STALL_THRESHOLD: String(stallThreshold),
    TFX_STALL_KILL: stallKill,
  };
}

async function promptMachineProfile(defaults, { input, output }) {
  const { createInterface } = await import("node:readline/promises");
  const rl = createInterface({ input, output });

  const askBoolean = async (question, defaultValue) => {
    while (true) {
      const suffix = defaultValue ? "Y/n" : "y/N";
      const answer = (await rl.question(`${question} [${suffix}] `))
        .trim()
        .toLowerCase();
      if (!answer) return defaultValue;
      if (["y", "yes", "1"].includes(answer)) return true;
      if (["n", "no", "0"].includes(answer)) return false;
      output.write("  y 또는 n으로 입력하세요.\n");
    }
  };

  const askInteger = async (question, defaultValue, { allowZero }) => {
    while (true) {
      const answer = (
        await rl.question(`${question} [${defaultValue}] `)
      ).trim();
      if (!answer) return defaultValue;
      if (/^(0|[1-9][0-9]*)$/u.test(answer)) {
        const value = Number(answer);
        if (allowZero || value > 0) return value;
      }
      output.write(
        allowZero
          ? "  0 이상의 정수를 입력하세요.\n"
          : "  1 이상의 정수를 입력하세요.\n",
      );
    }
  };

  const useCodex = await askBoolean(
    "Codex를 이 머신에서 사용합니까?",
    defaults.TFX_DISABLE_CODEX === "0",
  );
  const useAntigravity = await askBoolean(
    "Antigravity를 이 머신에서 사용합니까?",
    defaults.TFX_DISABLE_ANTIGRAVITY === "0",
  );
  const hardCeilingSec = await askInteger(
    "Hard ceiling 초 (0=비활성)",
    Number(defaults.TFX_HARD_CEILING_SEC),
    { allowZero: true },
  );
  const stallThreshold = await askInteger(
    "무출력 stall 판단 초",
    Number(defaults.TFX_STALL_THRESHOLD),
    { allowZero: false },
  );
  let stallKill;
  while (true) {
    const answer = (
      await rl.question(
        `Stall 동작 (kill/classify/intervene) [${defaults.TFX_STALL_KILL}] `,
      )
    )
      .trim()
      .toLowerCase();
    stallKill = answer || defaults.TFX_STALL_KILL;
    if (["kill", "classify", "intervene"].includes(stallKill)) break;
    output.write("  kill, classify, intervene 중 하나를 입력하세요.\n");
  }
  rl.close();

  return {
    ...defaults,
    TFX_DISABLE_CODEX: useCodex ? "0" : "1",
    TFX_DISABLE_ANTIGRAVITY: useAntigravity ? "0" : "1",
    TFX_TIMEOUT_POLICY: deriveTimeoutPolicy(hardCeilingSec, stallKill),
    TFX_HARD_CEILING_SEC: String(hardCeilingSec),
    TFX_STALL_THRESHOLD: String(stallThreshold),
    TFX_STALL_KILL: stallKill,
  };
}

function serializeMachineProfile(profile) {
  return `${[
    "# Triflux machine profile v1 — generated by scripts/setup.mjs",
    "# Parsed as allowlisted literals; never sourced as shell code.",
    ...MACHINE_PROFILE_KEYS.map((key) => `${key}=${profile[key]}`),
  ].join("\n")}\n`;
}

export function writeMachineProfileAtomic(
  profilePath,
  profile,
  {
    platform = process.platform,
    pid = process.pid,
    now = Date.now,
    mkdir = mkdirSync,
    write = writeFileSync,
    chmod = chmodSync,
    rename = renameSync,
    remove = unlinkSync,
  } = {},
) {
  mkdir(dirname(profilePath), { recursive: true });
  const tempPath = `${profilePath}.${pid}.${now()}.tmp`;
  write(tempPath, serializeMachineProfile(profile), {
    encoding: "utf8",
    mode: 0o600,
  });
  try {
    if (platform !== "win32") chmod(tempPath, 0o600);
    rename(tempPath, profilePath);
  } catch (error) {
    try {
      remove(tempPath);
    } catch {}
    throw error;
  }
}

export async function ensureMachineProfile({
  platform = process.platform,
  env = process.env,
  home = _TFX_HOME,
  force = false,
  interactive,
  nonInteractive = false,
  input = process.stdin,
  output = process.stdout,
  commandAvailable = commandAvailableOnPath,
  timeoutCommandAvailable,
} = {}) {
  const profilePath = resolveMachineProfilePath({ platform, env, home });
  const implicitTestRun =
    !env.TFX_MACHINE_PROFILE_PATH && writesRealHomeInTest(env);
  if (implicitTestRun) {
    return {
      changed: false,
      skipped: true,
      path: profilePath,
      profile: {},
      warnings: [],
      interactive: false,
    };
  }
  if (existsSync(profilePath) && !force) {
    const parsed = parseMachineProfileContent(
      readFileSync(profilePath, "utf8"),
    );
    return {
      changed: false,
      path: profilePath,
      profile: parsed.values,
      warnings: parsed.warnings,
      interactive: false,
    };
  }

  const canPrompt =
    interactive ?? (!nonInteractive && canAskUser({ env, input, output }));
  const defaults = buildMachineProfileDefaults({
    platform,
    env,
    interactive: canPrompt,
    commandAvailable,
  });
  const profile = canPrompt
    ? await promptMachineProfile(defaults, { input, output })
    : defaults;
  const warnings = [];
  // Windows 의 timeout 은 tfx-route.sh 를 돌리는 Git Bash 의 /usr/bin/timeout 이라
  // node 에서는 보이지 않는다. 그쪽 확인은 tfx-route.sh 가 실행 때 한다.
  if (
    platform !== "win32" &&
    Number(profile.TFX_HARD_CEILING_SEC) > 0 &&
    !timeoutBackendAvailable({
      platform,
      env,
      commandAvailable,
      timeoutCommandAvailable,
    })
  ) {
    warnings.push(
      `hard ceiling이 요청됐지만 timeout/gtimeout이 없어 비활성 상태입니다. ${platform === "darwin" ? "macOS: brew install coreutils" : "coreutils 패키지를 설치하세요"}`,
    );
  }
  if (
    profile.TFX_HARD_CEILING_SEC === "0" &&
    profile.TFX_STALL_KILL === "classify"
  ) {
    warnings.push(
      "hard ceiling과 stall kill이 모두 꺼져 headless/CI 경로도 무제한 실행될 수 있습니다.",
    );
  }
  writeMachineProfileAtomic(profilePath, profile);
  return {
    changed: true,
    path: profilePath,
    profile,
    warnings,
    interactive: canPrompt,
  };
}

// 사람이 보는 터미널에서만 묻는다. npm postinstall, CI, 파이프 입력에서는 묻지 않는다.
export function canAskUser({
  env = process.env,
  input = process.stdin,
  output = process.stdout,
} = {}) {
  return !outputOptions([], { env, input, output }).nonInteractive;
}

async function askLine(question, { input, output }) {
  const { createInterface } = await import("node:readline/promises");
  const rl = createInterface({ input, output });
  try {
    return await rl.question(`  ${question} `);
  } finally {
    rl.close();
  }
}

async function askYesNo(question, { input, output }) {
  const { createInterface } = await import("node:readline/promises");
  const rl = createInterface({ input, output });
  try {
    const answer = (await rl.question(`  ${question} [y/N] `))
      .trim()
      .toLowerCase();
    return answer === "y" || answer === "yes";
  } finally {
    rl.close();
  }
}

// --exact 가 없으면 winget 이 이름이 비슷한 다른 패키지(psmux.TerminalMap)와 섞는다.
const PSMUX_WINGET_ARGS = [
  "install",
  "--exact",
  "--id",
  "marlocarlo.psmux",
  "--accept-package-agreements",
  "--accept-source-agreements",
];
const PSMUX_MANUAL_INSTALL = "winget install --exact --id marlocarlo.psmux";

// psmux, tmr, mods 설치와 Codex 훅 승인은 사용자 동의 뒤에만 한다. 물을 수 없으면 하지 않고 안내만 남긴다.
export async function runConsentSteps({
  platform = process.platform,
  env = process.env,
  input = process.stdin,
  output = process.stdout,
  interactive = canAskUser({ env, input, output }),
  ask = (question) => askYesNo(question, { input, output }),
  hasCommand = (command) => commandAvailableOnPath(command, { env, platform }),
  run = execFileSync,
  ensureHooks = ensureCodexHooks,
  offerTmr = offerTmrInstall,
  modsInstall = false,
  offerMods = ensureTrifluxMods,
  ensureAgy = ensureAgyPlugin,
  home = _TFX_HOME,
  packageRoot = PLUGIN_ROOT,
  fromUpdate = false,
  verbose = false,
  offerPeer = offerPeerPermission,
  offerLead = offerLeadLaunchers,
  askText = (question) => askLine(question, { input, output }),
  report,
  log = report ? (message) => addStep(report, message) : console.log,
  warn = report
    ? (message) => addWarning(report, "consent", message)
    : console.warn,
  notice = report ? (message) => addNotice(report, message) : console.log,
} = {}) {
  const result = {
    psmux: "not-needed",
    tmr: "not-needed",
    mods: "not-needed",
    agyPlugin: "not-needed",
    codexHooks: "skipped",
    changed: false,
  };

  if (platform === "win32") {
    if (hasCommand("psmux")) result.psmux = "present";
    else if (!interactive) {
      result.psmux = "deferred";
      notice(
        `psmux 가 없다. tfx setup 을 실행하거나 직접 설치한다: ${PSMUX_MANUAL_INSTALL}`,
      );
    } else if (await ask("psmux 를 설치할까요? (winget)")) {
      try {
        run("winget", PSMUX_WINGET_ARGS, {
          stdio: "inherit",
          timeout: 300_000,
        });
        result.psmux = "installed";
        log("psmux 설치 완료");
      } catch {
        result.psmux = "failed";
        warn(`psmux 설치 실패. 직접 설치: ${PSMUX_MANUAL_INSTALL}`);
      }
    } else {
      result.psmux = "declined";
      notice(`psmux 설치를 건너뜀. 나중에 설치: ${PSMUX_MANUAL_INSTALL}`);
    }
  }

  result.tmr = await offerTmr({
    interactive,
    ask,
    home,
    env,
    platform,
    log,
    warn,
    notice,
  });

  result.mods = await offerMods({
    install: modsInstall,
    interactive,
    ask,
    env,
    execFileSyncFn: run,
    log,
    warn,
    notice,
  });

  result.agyPlugin = await ensureAgy({
    install: modsInstall,
    interactive,
    ask,
    env,
    execFileSyncFn: run,
    log,
    warn,
    notice,
  });

  try {
    await offerLead({
      interactive,
      askText,
      hasCommand,
      // 질문보다 먼저 보여야 해서 보고서를 거치지 않고 바로 쓴다.
      notice: (message) => output.write(`  ${message}\n`),
    });
  } catch (error) {
    warn(`리드 실행 명령 설정 실패: ${error.message}`);
  }

  try {
    const peer = await offerPeer({
      home,
      packageRoot,
      platform,
      interactive: interactive && canAskUser({ env, input, output }),
      fromUpdate,
      verbose,
      ask,
      notice,
      warn,
    });
    result.changed ||= Boolean(peer.changed);
  } catch (error) {
    warn(`Peer adapter 동의 확인 실패: ${error.message}`);
  }

  try {
    result.changed ||= [
      result.psmux,
      result.tmr,
      result.mods,
      result.agyPlugin,
    ].some((status) => status === "installed" || status === "updated");
    const hooks = ensureHooks({ trust: false });
    result.changed ||= Boolean(hooks?.changedHooks || hooks?.changedConfig);
    if (hooks?.skipped) return result;
    if (hooks.trusted) result.codexHooks = "trusted";
    else if (!interactive) {
      result.codexHooks = "deferred";
      notice(
        "Codex 훅 승인 전(신규 설치 또는 훅 구문 갱신). 대화형 tfx setup 에서 승인한다",
      );
    } else if (
      await ask(
        "Codex 훅을 승인해 둘까요? (세션 시작, 프롬프트 입력, 턴 종료 승계 안내 때 triflux 훅이 돈다)",
      )
    ) {
      ensureHooks({ trust: true });
      result.codexHooks = "approved";
      result.changed = true;
      log("Codex hooks: 승인 기록");
    } else {
      result.codexHooks = "declined";
      notice(
        "Codex 훅 승인 전(신규 설치 또는 훅 구문 갱신). 대화형 tfx setup 에서 승인한다",
      );
    }
  } catch (error) {
    result.codexHooks = "failed";
    warn(`Codex hooks 등록 실패: ${error?.message || error}`);
  }
  return result;
}

function detectDevMode(root = PLUGIN_ROOT) {
  return existsSync(join(root, ".git"));
}

const BREADCRUMB_PATH = join(CLAUDE_DIR, "scripts", ".tfx-pkg-root");
const SETTINGS_PATH = join(CLAUDE_DIR, "settings.json");
const HUD_PATH = join(CLAUDE_DIR, "hud", "hud-qos-status.mjs");

const REQUIRED_CODEX_PROFILES = [
  ...new Map(
    Object.values(CODEX_FAMILY_PROFILES).map(({ family, model }) => [
      family,
      { name: family, lines: [`model = "${model}"`] },
    ]),
  ).values(),
];

// Codex 0.134 마이그레이션: triflux 가 과거에 inline [profiles.*] 로 썼던 구형 프로필.
// config.toml 에서 제거 대상 (retired 모델이라 별도 파일로 만들지 않는다).
const LEGACY_CODEX_PROFILE_NAMES = [
  "gpt55_xhigh",
  "gpt55_high",
  "gpt55_med",
  "gpt55_low",
  "codex53_high",
  "codex53_xhigh",
  "codex53_med",
  "spark53_low",
  "spark53_med",
  "gpt54_xhigh",
  "gpt54_high",
  "gpt54_low",
  "mini54_low",
  "mini54_med",
  "mini54_high",
];

const HUD_SYNC_EXCLUDES = new Set(["omc-hud.mjs", "omc-hud.mjs.bak"]);
const SETUP_USER_STATE_FILES = new Set(["hosts.json"]);
const WORKER_PACKAGE_SPECS = [
  {
    packageName: "@triflux/core",
    workspacePath: ["packages", "core"],
    workspaceSibling: "core",
    modulePath: ["@triflux", "core"],
  },
  {
    packageName: "@triflux/remote",
    workspacePath: ["packages", "remote"],
    workspaceSibling: "remote",
    modulePath: ["@triflux", "remote"],
  },
];

function isSetupUserStateFile(fileName) {
  return SETUP_USER_STATE_FILES.has(fileName);
}

// 설치본은 ~/.claude 를 패키지 루트처럼 쓴다(scripts/ 와 hub/ 가 형제).
// 설치본에서 실행되는 진입 파일과, 그 파일이 상대 import 로 끌어오는 파일만 같은 상대 경로로 복사한다.
// Dirent.parentPath 는 Node 20.12 부터라 재귀는 직접 한다.
function listFiles(pluginRoot, dir, extensions) {
  const root = join(pluginRoot, dir);
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .flatMap((entry) => {
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) return listFiles(pluginRoot, rel, extensions);
      return entry.isFile() &&
        extensions.some((ext) => entry.name.endsWith(ext)) &&
        !HUD_SYNC_EXCLUDES.has(entry.name)
        ? [rel]
        : [];
    })
    .sort();
}

function installEntries(pluginRoot) {
  return [
    "scripts/tfx-route.sh",
    // 셸이 경로로 실행하므로 정적 import 탐색만으로는 포함되지 않는다.
    "hub/bridge.mjs",
    "scripts/tfx-route-post.mjs",
    "scripts/tfx-route-worker.mjs",
    // tfx-route-worker.mjs 가 런타임에 사용하는 Claude 워커와 공통 유틸.
    "hub/workers/claude-worker.mjs",
    // tfx-route.sh 가 $sd/../hub/team 에서 읽는다.
    "hub/team/agent-map.json",
    // iTerm bridge는 Node가 경로로 실행하므로 정적 import 탐색에 잡히지 않는다.
    "hub/team/iterm-layout.py",
    "hub/team/iterm-layout.mjs",
    // tfx-remote 스킬이 ~/.claude/scripts/remote-spawn.mjs 를 실행한다.
    "scripts/remote-spawn.mjs",
    // tfx-route.sh 가 자기 옆에서 찾는다.
    "scripts/codex-profile-sanitize.mjs",
    // tfx-route.sh 가 $sd/lib 에서 찾는다.
    ...listFiles(pluginRoot, "scripts/lib", [".mjs", ".sh"]),
    ...listFiles(pluginRoot, "hud", [".mjs", ".sh"]),
  ];
}

const RELATIVE_IMPORT =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["'](\.\.?\/[^"']+)["']/g;

/** 진입 파일에서 상대 import 를 따라가 복사할 파일을 의존성이 먼저 오는 순서로 돌려준다. */
export function collectInstallFiles(
  pluginRoot = PLUGIN_ROOT,
  entries = installEntries(pluginRoot),
) {
  const ordered = [];
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const source = join(pluginRoot, file);
    if (!existsSync(source)) return;
    if (file.endsWith(".mjs")) {
      for (const [, spec] of readFileSync(source, "utf8").matchAll(
        RELATIVE_IMPORT,
      )) {
        visit(
          relative(pluginRoot, resolve(dirname(source), spec)).replace(
            /\\/g,
            "/",
          ),
        );
      }
    }
    ordered.push(file);
  };
  for (const entry of entries) visit(entry);
  return ordered;
}

// 의존성이 먼저 복사되므로 동기화가 중간에 끊겨도 소비자만 있고 대상이 없는 설치본이 남지 않는다.
const SYNC_MAP = collectInstallFiles().map((file) => ({
  src: join(PLUGIN_ROOT, file),
  dst: join(CLAUDE_DIR, file),
  label: file,
}));

function getVersion(filePath) {
  try {
    const content = readFileSync(filePath, "utf8");
    const match = content.match(/VERSION\s*=\s*"([^"]+)"/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function shouldSyncTextFile(src, dst) {
  if (!existsSync(dst)) return true;
  try {
    return readFileSync(src, "utf8") !== readFileSync(dst, "utf8");
  } catch {
    return true;
  }
}

function findFirstExistingDir(candidates) {
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function isWorkerPackageCopyCandidate(source) {
  const name = source.replace(/\\/g, "/").split("/").pop();
  return name !== "node_modules" && name !== ".git" && name !== ".DS_Store";
}

function getWorkerPackageSyncEntries({
  pluginRoot = PLUGIN_ROOT,
  workerNodeModules = join(CLAUDE_DIR, "scripts", "node_modules"),
} = {}) {
  const entries = [];

  for (const spec of WORKER_PACKAGE_SPECS) {
    const src = findFirstExistingDir([
      join(pluginRoot, ...spec.workspacePath),
      join(pluginRoot, "..", spec.workspaceSibling),
      join(pluginRoot, "node_modules", ...spec.modulePath),
      join(pluginRoot, "..", ...spec.modulePath),
      join(pluginRoot, "..", "..", ...spec.modulePath),
    ]);

    if (!src) continue;

    const dst = join(workerNodeModules, ...spec.modulePath);
    if (resolve(src) === resolve(dst)) continue;

    entries.push({
      src,
      dst,
      label: `${spec.packageName} worker package`,
    });
  }

  return entries;
}

function syncWorkerPackages(options = {}) {
  let count = 0;

  for (const { src, dst } of getWorkerPackageSyncEntries(options)) {
    mkdirSync(dirname(dst), { recursive: true });
    rmSync(dst, { recursive: true, force: true });
    cpSync(src, dst, {
      recursive: true,
      filter: isWorkerPackageCopyCandidate,
    });
    count++;
  }

  return count;
}

function getPackageVersion() {
  try {
    return JSON.parse(readFileSync(join(PLUGIN_ROOT, "package.json"), "utf8"))
      .version;
  } catch {
    return null;
  }
}

function readMarker() {
  if (!existsSync(SETUP_MARKER_PATH)) return null;

  try {
    return JSON.parse(readFileSync(SETUP_MARKER_PATH, "utf8"));
  } catch {
    return null;
  }
}

function writeMarker(marker) {
  const markerDir = dirname(SETUP_MARKER_PATH);
  if (!existsSync(markerDir)) mkdirSync(markerDir, { recursive: true });
  writeFileSync(
    SETUP_MARKER_PATH,
    JSON.stringify(marker, null, 2) + "\n",
    "utf8",
  );
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function _normalizeErrorMessage(error, fallback = "unknown error") {
  const isMeaningful = (value) => {
    if (typeof value !== "string") return false;
    const normalized = value.trim().toLowerCase();
    if (!normalized) return false;
    return normalized !== "undefined" && normalized !== "null";
  };

  if (error instanceof Error && isMeaningful(error.message)) {
    return error.message.trim();
  }
  if (isMeaningful(error)) return error.trim();
  if (error && typeof error === "object") {
    const candidate = /** @type {{ message?: unknown }} */ (error).message;
    if (isMeaningful(candidate)) return candidate.trim();
  }
  return fallback;
}

function hasProfileSection(tomlContent, profileName) {
  const section = `^\\[profiles\\.${escapeRegExp(profileName)}\\]\\s*$`;
  return new RegExp(section, "m").test(tomlContent);
}

// Codex 0.134+ 마이그레이션: config.toml 의 inline [profiles.NAME] 테이블을 제거한다.
// (프로필은 별도 파일 ~/.codex/NAME.config.toml 로 이동했고, inline 테이블은 0.134 에서
//  `--profile NAME` 사용 시 거부되므로 잔존 inline 을 정리해야 한다.)
function removeProfileSection(tomlContent, profileName) {
  const sectionRe = new RegExp(
    `^\\[profiles\\.${escapeRegExp(profileName)}\\]\\s*\\n?(?:(?!\\[)[^\\n]*\\n?)*`,
    "m",
  );
  return tomlContent.replace(sectionRe, "");
}

// config.toml 에 inline 으로 정의된 모든 [profiles.NAME] 의 NAME 목록을 반환한다.
function listInlineProfileNames(tomlContent) {
  const names = [];
  const re = /^\[profiles\.([\w-]+)\]\s*$/gm;
  let match;
  while ((match = re.exec(tomlContent)) !== null) {
    names.push(match[1]);
  }
  return names;
}

// inline [profiles.NAME] 테이블의 본문(key = value 라인들)을 추출한다.
// 커스텀 프로필을 별도 파일로 이관할 때 내용을 보존하기 위해 사용한다.
function extractProfileLines(tomlContent, profileName) {
  const re = new RegExp(
    `^\\[profiles\\.${escapeRegExp(profileName)}\\]\\s*\\n((?:(?!\\[)[^\\n]*\\n?)*)`,
    "m",
  );
  const match = tomlContent.match(re);
  if (!match) return [];
  return match[1]
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
}

// 패키지에서 빠진 옛 별칭 스킬. v10 전환 기간에는 기존 설치본을 cleanup 에서 보호한다.
const LEGACY_ALIAS_TOMBSTONES = new Set([
  "tfx-autopilot",
  "tfx-persist",
  "tfx-fullcycle",
]);
// 위 tombstone 은 설치본을 cleanup 에서 *보호*한다. 기능째 지운 스킬(tfx-ralph, tfx-qa 등)은 여기에 넣지 않는다. 넣으면 낡은 설치본이 영구히 남는다.

const DEPRECATED_SKILLS = ["tfx-codex-route", "tfx-gemini-route"];
const LOCAL_DEV_SKILL_MARKER = ".triflux-local-skill";
const MANAGED_CODEX_SKILL_MARKER = ".triflux-managed-skill";
// ADR-0020 제거 직전(612b1e91^)과 이번 제거 직전 원본의 SKILL.md 단독/전체 트리 지문.
const REMOVED_SKILL_HASHES = {
  "tfx-ralph": [
    "4a4145a6242a76c05104dfbaa154607deee220944d4d26f4612f07973762d7ac",
    "982126ae9b3dc39ef28f06fa39e08352c82ed478527ae01eaf9786abe1e98829",
  ],
  "tfx-forge": [
    "b966faf22a89f59f6f59f629b0088b01373e2b3fdfd5b47b6c6773f7d129304a",
    "b9b10dd358848f7201b2526f452e8d0d939356578ca93611c581e0fee6f59f8a",
  ],
  "tfx-find": [
    "8e4837fa1ec5d51c1297c98c76bae0fdb7f4d52196a7c38f17463ad7b235ec34",
    "f5174a7330eefe0255356f4e5b5519120e4d8a69eeb3f9cca3a5b7c46b99d31c",
  ],
  "tfx-index": [
    "2531f5a016169e3f87091c8b2032a8a1efa843df54f230603fd0a242682d857e",
    "26b9b94802961d982e695b22af93264ed87d7a39b57e80957c97811ed13779de",
  ],
  "tfx-goal-clarify": [
    "1932752fee5a1d2b4934960b95135ac02550d114eaf2421e3d943315d3943183",
    "926f16e40213dc97bb4bea34923854df72d9259bec34eb8373fd8aed01ee4b98",
  ],
  "tfx-hooks": [
    "9a24a86b246b53a121f548e44c858e56f3ba4de49d1f7572e64bf95d1318a02d",
    "b3bb55a9be027498e25f9e1f317d228c0fb08007e0827cd97682acc9c661b7a2",
  ],
  "tfx-hub": [
    "eb71c0767620c342ebf5add9a6fabf271a03456237ae77a959fedb30080ae47a",
    "46401764a1cda1e20a21b39678e31b2416aca7ce72e9dda0933673881d007ee0",
  ],
  "tfx-analysis": [
    "24cd2746d0cfa2382a643900401874c083bcf1c1b67aa0420681233c634daa13",
    "8c345dce0ea557635a5163c7d1810bc20ae3ca69074d4107bc2726335799589e",
  ],
  "tfx-prune": [
    "04f20d1206fc038c72f2e79f890eaff94c988f6c129db7b0e53ae249731e6138",
    "0a9e8fa5f6469f756ff7cc97fa4ee8ba29509a7fa2472bb2f6e522ea62e22de6",
  ],
  "tfx-qa": [
    "2bec88749d08849650830055c4cec9622bad91f93246b04e5d4fb58f3ad1a036",
    "f5f9c6e036d5a965931ab9a6c6b23c41886cd370edf90e46f19d119516e05d1a",
  ],
  "tfx-plan": [
    "af4427146af67849cc89d36787115d9bfc3b643a38208def9014234b05875e00",
    "bf854e64db158d3fc4faa5995921e357304ef559fad43a3b60b8258e3f685f27",
  ],
  "tfx-interview": [
    "c98438dc65cc6902934804e51e739c6e356053c1d3e823e5a4cbfdf677474ca9",
    "5281bfac1ab926215cef40f6ac28305fb3525a9f5266b7d3e00b6fe12f41cac2",
  ],
  "tfx-profile": [
    "294b440c8d71290263054c5143f1ceddd995da7271e39e14bc96f7a73002dd25",
    "82c6397a124d39f637e103f0f02d0ac4a6cbe171a45ad62671463e35507368eb",
  ],
  "merge-worktree": [
    "306bd5b6288505ff69fa9ed7037354891b75919d8ef1c8cbec0b4ebe55c17870",
    "b3ca6e3f7caa290bcbaf83cb4a30e1db2269d32726c56e32431905b2e25c9b6d",
  ],
  "star-prompt": [
    "b8c845284d33fae16ea8f3dc5f3d6e8c2e656c7ceb49bb464a9252ff745c900c",
    "b5ff7ca412dab7152d1661bcafa9735d12fa64f0e10c674eb9e6f0ecb535a1b7",
  ],
};

const LEGACY_CODEX_MODELS = ["o4-mini", "o3", "codex-mini-latest"];

// frontmatter platform 필드가 비어 있으면 모든 플랫폼에 설치한다.
function readSkillPlatforms(skillDir) {
  const skillMd = join(skillDir, "SKILL.md");
  if (!existsSync(skillMd)) return [];
  const raw = parseFrontmatter(readFileSync(skillMd, "utf8")).data.platform;
  // 블록 목록(`- win32`)은 배열로, 인라인(`[win32]`)은 문자열로 들어온다.
  const values = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.replace(/^\[|\]$/g, "").split(",")
      : [];
  return values
    .map((value) =>
      String(value)
        .trim()
        .replace(/^["']|["']$/g, ""),
    )
    .filter(Boolean);
}

function isSkillSupportedOnPlatform(skillDir, platform = process.platform) {
  const platforms = readSkillPlatforms(skillDir);
  return platforms.length === 0 || platforms.includes(platform);
}

function skillTreeHash(skillDir, skillOnly = false) {
  if (!existsSync(join(skillDir, "SKILL.md"))) return null;
  const hash = createHash("sha256");
  function visit(dir, prefix = "") {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort(
      (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
    )) {
      if (skillOnly && entry.name !== "SKILL.md") continue;
      const name = prefix + entry.name;
      if (entry.isDirectory()) {
        if (!visit(join(dir, entry.name), `${name}/`)) return false;
      } else if (entry.isFile()) {
        hash.update(name);
        hash.update("\0");
        hash.update(readFileSync(join(dir, entry.name)));
        hash.update("\0");
      } else {
        return false;
      }
    }
    return true;
  }
  return visit(skillDir) ? hash.digest("hex") : null;
}

// dryRun 은 doctor 가 setup 과 같은 기준으로 지울 사본과 보존할 사본을 나눌 때 쓴다.
function cleanupStaleSkills(
  installedDir,
  pkgDir,
  { platform = process.platform, dryRun = false } = {},
) {
  const removed = [];
  const preserved = [];
  if (!existsSync(installedDir)) return { count: 0, removed, preserved };

  const pkgNames = new Set();
  if (existsSync(pkgDir)) {
    for (const n of readdirSync(pkgDir)) {
      if (isSkillSupportedOnPlatform(join(pkgDir, n), platform))
        pkgNames.add(n);
    }
  }
  for (const alias of LEGACY_ALIAS_TOMBSTONES) pkgNames.add(alias);
  for (const dep of DEPRECATED_SKILLS) pkgNames.add(dep);

  for (const name of readdirSync(installedDir)) {
    if (
      !Object.hasOwn(REMOVED_SKILL_HASHES, name) &&
      !existsSync(join(pkgDir, name))
    )
      continue;
    if (pkgNames.has(name)) continue;

    const skillPath = join(installedDir, name);
    if (isLocalDevSkillDir(skillPath)) {
      preserved.push(name);
      continue;
    }
    const managed = existsSync(join(skillPath, MANAGED_CODEX_SKILL_MARKER));
    const sourcePath = join(pkgDir, name);
    const hash = managed ? null : skillTreeHash(skillPath);
    const originals = [...(REMOVED_SKILL_HASHES[name] ?? [])];
    if (existsSync(sourcePath)) {
      originals.push(
        skillTreeHash(sourcePath),
        skillTreeHash(sourcePath, true),
      );
    }
    if (!managed && (!hash || !originals.includes(hash))) {
      preserved.push(name);
      continue;
    }
    try {
      if (!dryRun) rmSync(skillPath, { recursive: true, force: true });
      removed.push(name);
    } catch {
      preserved.push(name);
    }
  }
  return { count: removed.length, removed, preserved };
}

function isLocalDevSkillDir(skillPath) {
  return existsSync(join(skillPath, LOCAL_DEV_SKILL_MARKER));
}

function skillTreeMatches(srcDir, dstDir) {
  if (!existsSync(srcDir) || !existsSync(dstDir)) return false;
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = join(srcDir, entry.name);
    const dstPath = join(dstDir, entry.name);
    if (entry.isDirectory()) {
      if (!skillTreeMatches(srcPath, dstPath)) return false;
      continue;
    }
    if (!existsSync(dstPath)) return false;
    if (!readFileSync(srcPath).equals(readFileSync(dstPath))) return false;
  }
  return true;
}

// Codex 탐색 경로에 백업을 두면 별도 스킬로 등록된다.
function syncCodexHarnessAdapter({
  sourceDir = join(PLUGIN_ROOT, "adapters", "codex", "skills", "tfx-harness"),
  destinationDir = join(CODEX_DIR, "skills", "tfx-harness"),
  stagingRoot = null,
  platform = process.platform,
} = {}) {
  const sourceSkill = join(sourceDir, "SKILL.md");
  if (!existsSync(sourceSkill)) {
    return {
      ok: false,
      action: "blocked",
      reason: "codex_harness_adapter_source_missing",
      sourceDir,
      destinationDir,
    };
  }

  const managed = existsSync(join(destinationDir, MANAGED_CODEX_SKILL_MARKER));
  // Claude 스킬 동기화와 같은 frontmatter `platform:` 규칙. 비대상 플랫폼에는
  // 설치하지 않고, 우리가 깔아 둔(managed) 사본만 지운다.
  if (!isSkillSupportedOnPlatform(sourceDir, platform)) {
    if (managed) {
      rmSync(destinationDir, { recursive: true, force: true });
      return { ok: true, action: "removed", sourceDir, destinationDir };
    }
    return {
      ok: true,
      action: "unsupported",
      reason: "unsupported_platform",
      sourceDir,
      destinationDir,
    };
  }
  const current = skillTreeMatches(sourceDir, destinationDir);
  if (current && managed) {
    return { ok: true, action: "noop", sourceDir, destinationDir };
  }

  if (existsSync(destinationDir) && !managed) {
    return {
      ok: true,
      action: "skipped",
      reason: "user_owned_codex_skill",
      sourceDir,
      destinationDir,
    };
  }

  const destinationParent = dirname(destinationDir);
  const destinationName = basename(destinationDir);
  const replacementRoot =
    stagingRoot ||
    join(dirname(destinationParent), "backups", "triflux", "codex-skills");
  const tempDir = join(
    replacementRoot,
    `${destinationName}.triflux-tmp-${process.pid}-${Date.now()}`,
  );
  mkdirSync(destinationParent, { recursive: true });
  mkdirSync(replacementRoot, { recursive: true });

  let previousDir = null;
  try {
    cpSync(sourceDir, tempDir, { recursive: true });
    writeFileSync(
      join(tempDir, MANAGED_CODEX_SKILL_MARKER),
      "managed by triflux\n",
    );
    if (existsSync(destinationDir)) {
      previousDir = join(
        replacementRoot,
        `${destinationName}.triflux-previous-${Date.now()}`,
      );
      renameSync(destinationDir, previousDir);
    }
    try {
      renameSync(tempDir, destinationDir);
    } catch (error) {
      if (
        previousDir &&
        existsSync(previousDir) &&
        !existsSync(destinationDir)
      ) {
        renameSync(previousDir, destinationDir);
      }
      throw error;
    }
    if (previousDir) {
      try {
        rmSync(previousDir, { recursive: true, force: true });
      } catch {
        // 복구본은 Codex 탐색 경로 밖에 둔다.
      }
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
  return { ok: true, action: "synced", sourceDir, destinationDir };
}

function syncCodexManagedSkills({
  pluginRoot = PLUGIN_ROOT,
  codexDir = CODEX_DIR,
  platform = process.platform,
} = {}) {
  const liveAdapter = join(
    pluginRoot,
    "adapters",
    "codex",
    "skills",
    "tfx-live",
  );
  const leadSkill = join(pluginRoot, "skills", "tfx-lead");
  const commSkill = join(pluginRoot, "skills", "tfx-comm");
  return [
    [
      "tfx-harness",
      join(pluginRoot, "adapters", "codex", "skills", "tfx-harness"),
    ],
    [
      "tfx-live",
      existsSync(liveAdapter)
        ? liveAdapter
        : join(pluginRoot, "skills", "tfx-live"),
    ],
    ...(existsSync(leadSkill) ? [["tfx-lead", leadSkill]] : []),
    ...(existsSync(commSkill) ? [["tfx-comm", commSkill]] : []),
  ].map(([name, sourceDir]) => ({
    name,
    ...syncCodexHarnessAdapter({
      sourceDir,
      destinationDir: join(codexDir, "skills", name),
      platform,
    }),
  }));
}

function syncAgyManagedSkills({
  pluginRoot = PLUGIN_ROOT,
  agyDir = join(_TFX_HOME, ".gemini", "antigravity-cli"),
  platform = process.platform,
  env = process.env,
} = {}) {
  if (!commandAvailableOnPath("agy", { platform, env })) return [];
  return [
    ["tfx-live", join(pluginRoot, "adapters", "agy", "skills", "tfx-live")],
    ["tfx-lead", join(pluginRoot, "skills", "tfx-lead")],
    ["tfx-comm", join(pluginRoot, "skills", "tfx-comm")],
  ].map(([name, sourceDir]) => ({
    name,
    ...syncCodexHarnessAdapter({
      sourceDir,
      destinationDir: join(agyDir, "skills", name),
      platform,
    }),
  }));
}

// 스킬은 triflux clone 밖에서도 호출된다. clone 이 없는 기기에서도 rules 문서를 읽도록
// 패키지에 든 사본을 설치된 스킬 옆에 둔다. ~/.claude/rules 는 모든 세션이 자동 로드하므로
// 쓰지 않는다. 배포 대상은 scripts/lint-skills.mjs 의 DISTRIBUTED_RULES 와 맞춘다.
function installRuleDoc(pluginRoot, skillDir, ruleFile) {
  const src = join(pluginRoot, ".claude", "rules", ruleFile);
  const dst = join(skillDir, "references", ruleFile);
  if (!existsSync(src) || !existsSync(join(skillDir, "SKILL.md"))) return false;
  if (!shouldSyncTextFile(src, dst)) return false;
  mkdirSync(dirname(dst), { recursive: true });
  copyFileSync(src, dst);
  return true;
}

export function syncSkills({
  pluginRoot = PLUGIN_ROOT,
  claudeDir = CLAUDE_DIR,
  codexDir = CODEX_DIR,
  agyDir = join(dirname(claudeDir), ".gemini", "antigravity-cli"),
  platform = process.platform,
  env = process.env,
} = {}) {
  const source = join(pluginRoot, "skills");
  const destination = join(claudeDir, "skills");
  const result = { ok: true, changed: 0, removed: 0, total: 0, warnings: [] };
  function syncDirectory(src, dst) {
    mkdirSync(dst, { recursive: true });
    for (const entry of readdirSync(src, { withFileTypes: true })) {
      if (isSetupUserStateFile(entry.name)) continue;
      const from = join(src, entry.name);
      const to = join(dst, entry.name);
      if (entry.isDirectory()) syncDirectory(from, to);
      else if (
        entry.isFile() &&
        entry.name.endsWith(".md") &&
        shouldSyncTextFile(from, to)
      ) {
        copyFileSync(from, to);
        result.changed++;
      }
    }
  }
  if (existsSync(source)) {
    for (const name of readdirSync(source)) {
      const skill = join(source, name);
      if (
        !existsSync(join(skill, "SKILL.md")) ||
        !isSkillSupportedOnPlatform(skill, platform)
      )
        continue;
      syncDirectory(skill, join(destination, name));
      result.total++;
    }
  }
  for (const installed of [destination, join(codexDir, "skills")]) {
    const stale = cleanupStaleSkills(installed, source, { platform });
    result.changed += stale.count;
    result.removed += stale.count;
    for (const name of stale.preserved)
      result.warnings.push(`구형 스킬 ${name}: 사용자 사본 보존`);
  }
  result.managedSkills = {
    codex: syncCodexManagedSkills({ pluginRoot, codexDir, platform }),
    agy: syncAgyManagedSkills({ pluginRoot, agyDir, platform, env }),
  };
  for (const [host, skills] of Object.entries(result.managedSkills)) {
    const label = host === "codex" ? "Codex" : host;
    for (const skill of skills) {
      if (skill.action === "synced" || skill.action === "removed")
        result.changed++;
      if (!skill.ok) {
        result.ok = false;
        result.warnings.push(`${label} ${skill.name}: ${skill.reason}`);
      } else if (skill.action === "skipped")
        result.warnings.push(`${label} ${skill.name}: 사용자 스킬 보존`);
    }
  }
  const harnessDirs = [join(destination, "tfx-harness")];
  const codexHarness = join(codexDir, "skills", "tfx-harness");
  if (existsSync(join(codexHarness, MANAGED_CODEX_SKILL_MARKER)))
    harnessDirs.push(codexHarness);
  for (const dir of harnessDirs)
    if (installRuleDoc(pluginRoot, dir, "tfx-routing.md")) result.changed++;
  // 플랫폼 제외로 보존된 사용자 사본은 건드리지 않는다.
  if (
    isSkillSupportedOnPlatform(join(source, "tfx-wt"), platform) &&
    installRuleDoc(pluginRoot, join(destination, "tfx-wt"), "tfx-psmux.md")
  )
    result.changed++;
  return result;
}

function isProtectedCodexConfigMutationEnv(env = process.env) {
  return (
    env.NODE_ENV === "test" ||
    env.CI === "true" ||
    env.TFX_TEST === "1" ||
    Boolean(env.TRIFLUX_TEST_HOME)
  );
}

function isProtectedSetupEnv(env = process.env) {
  return env.CI === "true" || Boolean(env.TRIFLUX_TEST_HOME) || isTestRun(env);
}

const MODS_PLUGIN_ID = "triflux-mods@triflux";
export const MODS_UPDATE_COMMAND =
  "claude plugin marketplace update triflux && claude plugin update triflux-mods@triflux --scope user";

const claudeCliOptions = (env) => ({
  env,
  encoding: "utf8",
  stdio: ["ignore", "pipe", "pipe"],
  timeout: 60_000,
  windowsHide: true,
  shell: process.platform === "win32",
});

function claudeCli(env, execFileSyncFn) {
  return (args) => execFileSyncFn("claude", args, claudeCliOptions(env));
}

function claudeCliAsync(env) {
  return async (args) => {
    const call = promisify(execFile)("claude", args, claudeCliOptions(env));
    call.child.stdin?.end();
    return (await call).stdout;
  };
}

/** mods 설치 상태를 읽기만 한다. setup 과 doctor 가 같은 판정을 쓴다. */
export async function inspectTrifluxMods({
  env = process.env,
  pkgVersion = getPackageVersion(),
  run = claudeCliAsync(env),
} = {}) {
  if (isProtectedSetupEnv(env) || env.npm_lifecycle_event === "postinstall")
    return { status: "skipped", reason: "protected-env" };
  let version;
  try {
    version = String(await run(["--version"]))
      .trim()
      .match(/^(\d+)\.(\d+)\.(\d+)(?:\s|$)/u);
  } catch {
    return { status: "skipped", reason: "claude-unavailable" };
  }
  const [major, minor, patch] = (version?.slice(1) || []).map(Number);
  if (
    !(
      major > 2 ||
      (major === 2 && (minor > 1 || (minor === 1 && patch >= 287)))
    )
  )
    return { status: "skipped", reason: "unsupported-version" };
  try {
    const readJson = async (args) => JSON.parse(await run(args));
    const [marketplaces, plugins] = await Promise.all([
      readJson(["plugin", "marketplace", "list", "--json"]),
      readJson(["plugin", "list", "--json"]),
    ]);
    // setup 은 user scope 에만 설치한다. project/local 설치는 다른 프로젝트 것일 수 있어 보지 않는다.
    const plugin = plugins.find(
      (entry) =>
        entry.id === MODS_PLUGIN_ID && (entry.scope ?? "user") === "user",
    );
    const hasMarketplace = marketplaces.some(
      (marketplace) => marketplace.name === "triflux",
    );
    // 버전을 모르면 차이로 보지 않는다.
    const outdated =
      Boolean(plugin?.version && pkgVersion) && plugin.version !== pkgVersion;
    return {
      status: !plugin ? "missing" : outdated ? "outdated" : "current",
      installedVersion: plugin?.version,
      pkgVersion,
      hasMarketplace,
    };
  } catch (error) {
    return { status: "failed", error: _normalizeErrorMessage(error) };
  }
}

// 설치와 업데이트는 --mods 나 대화형 동의가 있을 때만 한다. 물을 수 없으면 안내만 남긴다.
export async function ensureTrifluxMods({
  install = false,
  interactive = false,
  ask = async () => false,
  env = process.env,
  pkgVersion = getPackageVersion(),
  execFileSyncFn = execFileSync,
  log = console.log,
  warn = console.warn,
  notice = console.log,
} = {}) {
  const run = claudeCli(env, execFileSyncFn);
  const mods = await inspectTrifluxMods({ env, pkgVersion, run });
  if (mods.status === "skipped") return "not-needed";
  if (mods.status === "current") return "present";
  try {
    if (mods.status === "failed") throw new Error(mods.error);
    if (!mods.hasMarketplace)
      run(["plugin", "marketplace", "add", "tellang/triflux"]);
    if (mods.status === "missing") {
      if (!install && !interactive) {
        notice("mods 설치: tfx setup --mods");
        return "deferred";
      }
      if (
        !install &&
        !(await ask(
          "triflux mods 플러그인(HUD band, 서브에이전트 effort, 피어 메시지 중계, 리드 도구)을 설치할까요?",
        ))
      ) {
        notice("mods 설치를 건너뜀. 나중에 설치: tfx setup --mods");
        return "declined";
      }
      run(["plugin", "install", MODS_PLUGIN_ID]);
      log(`mods 설치 완료: ${MODS_PLUGIN_ID}`);
      return "installed";
    }
    const gap = `${mods.installedVersion}, 패키지 ${mods.pkgVersion}`;
    if (!install && !interactive) {
      warn(`mods 버전이 다르다(설치 ${gap}). 업데이트: ${MODS_UPDATE_COMMAND}`);
      return "outdated";
    }
    if (
      !install &&
      !(await ask(`triflux mods 를 업데이트할까요? (설치 ${gap})`))
    ) {
      warn(`mods 버전이 다르다(설치 ${gap}). 업데이트: ${MODS_UPDATE_COMMAND}`);
      notice(`mods 업데이트를 건너뜀. 나중에: ${MODS_UPDATE_COMMAND}`);
      return "update-declined";
    }
    run(["plugin", "marketplace", "update", "triflux"]);
    // scope 를 빼면 CLI 가 다른 scope 설치를 고를 수 있다.
    run(["plugin", "update", MODS_PLUGIN_ID, "--scope", "user"]);
    log("mods 업데이트 완료. Claude Code 를 다시 시작하면 적용된다.");
    return "updated";
  } catch (error) {
    warn(`[setup] mods 설정 실패: ${_normalizeErrorMessage(error)}`);
    return "failed";
  }
}

const AGY_PLUGIN_NAME = "triflux";
export const AGY_PLUGIN_SRC_DIR = join(
  PLUGIN_ROOT,
  "adapters",
  "agy",
  "plugins",
  AGY_PLUGIN_NAME,
);

export function agyCli(env = process.env, execFileSyncFn = execFileSync) {
  const localAgy = env?.HOME ? join(env.HOME, ".local", "bin", "agy") : "";
  const command = localAgy && existsSync(localAgy) ? localAgy : "agy";
  const isWin = process.platform === "win32";
  return (args) => {
    const safeArgs = isWin
      ? args.map((arg) => {
          const text = String(arg);
          return /\s/.test(text) && !/^".*"$/.test(text) ? `"${text}"` : text;
        })
      : args;
    return execFileSyncFn(command, safeArgs, {
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 60_000,
      windowsHide: true,
      shell: isWin,
    });
  };
}

export function inspectAgyPlugin({
  env = process.env,
  pkgVersion = getPackageVersion(),
  pluginSrcDir = AGY_PLUGIN_SRC_DIR,
  run = agyCli(env, execFileSync),
} = {}) {
  if (isProtectedSetupEnv(env) || env.npm_lifecycle_event === "postinstall")
    return { status: "skipped", reason: "protected-env" };
  let raw;
  try {
    raw = run(["plugin", "list", "--json"]);
  } catch {
    return { status: "skipped", reason: "agy-unavailable" };
  }
  try {
    const parsed = JSON.parse(String(raw || "[]"));
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.plugins)
        ? parsed.plugins
        : [];
    const entry = list.find((item) => item?.name === AGY_PLUGIN_NAME);
    if (!entry) {
      return {
        status: "missing",
        installedVersion: undefined,
        pkgVersion,
        pluginSrcDir,
      };
    }
    if (!entry.enabled) {
      return {
        status: "disabled",
        installedVersion: entry.version,
        pkgVersion,
        pluginSrcDir,
      };
    }
    const outdated =
      Boolean(entry.version && pkgVersion) && entry.version !== pkgVersion;
    return {
      status: outdated ? "outdated" : "current",
      installedVersion: entry.version,
      pkgVersion,
      pluginSrcDir,
    };
  } catch (error) {
    return { status: "failed", error: _normalizeErrorMessage(error) };
  }
}

export async function ensureAgyPlugin({
  install = false,
  interactive = false,
  ask = async () => false,
  env = process.env,
  pkgVersion = getPackageVersion(),
  pluginSrcDir = AGY_PLUGIN_SRC_DIR,
  execFileSyncFn = execFileSync,
  run = agyCli(env, execFileSyncFn),
  log = console.log,
  warn = console.warn,
  notice = console.log,
} = {}) {
  const plugin = inspectAgyPlugin({ env, pkgVersion, pluginSrcDir, run });
  if (plugin.status === "skipped") return "not-needed";
  if (plugin.status === "current") return "present";
  try {
    if (plugin.status === "failed") throw new Error(plugin.error);
    if (plugin.status === "missing" || plugin.status === "disabled") {
      if (!install && !interactive) {
        notice("agy plugin 설치: tfx setup --mods");
        return "deferred";
      }
      if (
        !install &&
        !(await ask(
          "Antigravity triflux 플러그인(리드 승계와 메모리 압박 감시 훅)을 설치할까요?",
        ))
      ) {
        notice("agy plugin 설치를 건너뜀. 나중에 설치: tfx setup --mods");
        return "declined";
      }
    } else {
      const gap = `${plugin.installedVersion}, 패키지 ${plugin.pkgVersion}`;
      if (!install && !interactive) {
        warn(
          `agy plugin 버전이 다르다(설치 ${gap}). 업데이트: tfx setup --mods`,
        );
        return "outdated";
      }
      if (
        !install &&
        !(await ask(
          `Antigravity triflux 플러그인을 업데이트할까요? (설치 ${gap})`,
        ))
      ) {
        warn(
          `agy plugin 버전이 다르다(설치 ${gap}). 업데이트: tfx setup --mods`,
        );
        notice("agy plugin 업데이트를 건너뜀. 나중에: tfx setup --mods");
        return "update-declined";
      }
    }
    run(["plugin", "validate", pluginSrcDir, "--json"]);
    run(["plugin", "install", pluginSrcDir]);
    if (plugin.status === "disabled") {
      run(["plugin", "enable", AGY_PLUGIN_NAME]);
    }
    if (plugin.status === "missing") {
      log(`agy plugin 설치 완료: ${AGY_PLUGIN_NAME}`);
      return "installed";
    }
    log(`agy plugin 업데이트 완료: ${AGY_PLUGIN_NAME}`);
    return "updated";
  } catch (error) {
    warn(`[setup] agy plugin 설정 실패: ${_normalizeErrorMessage(error)}`);
    return "failed";
  }
}

// 예전에 배포했다가 그만둔 설치 파일. 내용에 배포 표식이 있을 때만 지운다.
const RETIRED_INSTALL_FILES = [
  [
    join(CLAUDE_DIR, "scripts", "tfx-batch-stats.mjs"),
    "tfx-batch-stats.mjs v1.0",
  ],
  [join(CLAUDE_DIR, "agents", "slim-wrapper.md"), "name: slim-wrapper"],
  [join(CLAUDE_DIR, "scripts", "notion-read.mjs"), "notion-read.mjs v"],
  [
    join(
      CLAUDE_DIR,
      "scripts",
      "hub",
      "workers",
      "codex-app-server-worker.mjs",
    ),
    "hub/workers/codex-app-server-worker.mjs",
  ],
  [
    join(CLAUDE_DIR, "scripts", "hub", "workers", "delegator-mcp.mjs"),
    "hub/workers/delegator-mcp.mjs",
  ],
  [
    join(CLAUDE_DIR, "scripts", "hub", "workers", "lib", "jsonrpc-stdio.mjs"),
    "hub/workers/lib/jsonrpc-stdio.mjs",
  ],
  [
    join(CLAUDE_DIR, "scripts", "hub", "account-broker.mjs"),
    "// hub/account-broker.mjs",
  ],
  [join(CLAUDE_DIR, "scripts", "hub-ensure.mjs"), "[hub-ensure]"],
  [join(CLAUDE_DIR, "scripts", "hub-watchdog.mjs"), "[hub-watchdog]"],
  [
    join(CLAUDE_DIR, "hub", "team", "nativeProxy.mjs"),
    "// hub/team/nativeProxy.mjs",
  ],
  [
    join(CLAUDE_DIR, "hub", "workers", "factory.mjs"),
    "// hub/workers/factory.mjs",
  ],
  [
    join(CLAUDE_DIR, "hub", "workers", "interface.mjs"),
    "// hub/workers/interface.mjs",
  ],
  [
    join(CLAUDE_DIR, "scripts", "lib", "gemini-profiles.mjs"),
    "normalizeGeminiProfileName",
  ],
  [
    join(CLAUDE_DIR, "scripts", "lib", "install-retire.mjs"),
    "retireInstallLeftovers",
  ],
  [
    join(CLAUDE_DIR, "scripts", "lib", "legacy-hook-cleanup.mjs"),
    "isLegacyTrifluxHook",
  ],
  [
    join(CLAUDE_DIR, "scripts", "lib", "legacy-mcp-cleanup.mjs"),
    "MCP_PACKAGE_PINS",
  ],
  [
    join(CLAUDE_DIR, "scripts", "lib", "mcp-guard-engine.mjs"),
    "buildDesiredServerRecord",
  ],
  [
    join(CLAUDE_DIR, "scripts", "lib", "process-utils.mjs"),
    "// scripts/lib/process-utils.mjs",
  ],
  [
    join(CLAUDE_DIR, "hud", "providers", "gemini.mjs"),
    "getAntigravityAccountLabel",
  ],
];

function removeRetiredInstallFiles(files = RETIRED_INSTALL_FILES) {
  const removed = [];
  for (const [file, marker] of files) {
    try {
      if (readFileSync(file, "utf8").includes(marker)) {
        unlinkSync(file);
        removed.push(file);
      }
    } catch {
      // 없거나 읽을 수 없으면 건드리지 않는다.
    }
  }
  return removed;
}

// 키가 아예 없을 때만 기본값을 주입하며, 사용자가 이미 설정한 값은 덮어쓰지 않는다.
const REQUIRED_TOP_LEVEL_SETTINGS = [
  { key: "model_reasoning_effort", value: '"high"' },
  { key: "service_tier", value: '"fast"' },
];

function ensureCodexProfiles({ notice = () => {} } = {}) {
  try {
    if (
      process.env.TFX_CODEX_CONFIG_SYNC !== "1" &&
      isProtectedCodexConfigMutationEnv()
    ) {
      return { ok: true, changed: 0, reason: "protected-env" };
    }

    if (!existsSync(CODEX_DIR)) mkdirSync(CODEX_DIR, { recursive: true });

    const original = existsSync(CODEX_CONFIG_PATH)
      ? readFileSync(CODEX_CONFIG_PATH, "utf8")
      : "";

    // 100바이트 미만이면 손상 상태로 보고 쓰기를 건너뛴다.
    if (original.length > 0 && original.length < 100) {
      return {
        ok: false,
        changed: 0,
        message: `config too small, skipped (${original.length} bytes): ${CODEX_CONFIG_PATH}`,
      };
    }

    let updated = original;
    let changed = 0;

    // 파일 상단 [profiles.*] / [mcp_servers.*] 이전 영역만 검사해 기존 값을 보존한다.
    for (const { key, value } of REQUIRED_TOP_LEVEL_SETTINGS) {
      const firstSectionIdx = updated.search(/^\[(?:profiles|mcp_servers)\./m);
      const topLevelRegion =
        firstSectionIdx === -1 ? updated : updated.slice(0, firstSectionIdx);
      const topLevelKeyRe = new RegExp(`^${key}\\s*=`, "m");
      if (!topLevelKeyRe.test(topLevelRegion)) {
        const line = `${key} = ${value}\n`;
        if (firstSectionIdx === -1) {
          updated = line + updated;
        } else {
          updated =
            updated.slice(0, firstSectionIdx) +
            line +
            updated.slice(firstSectionIdx);
        }
        changed++;
      }
    }

    // Codex 0.134+ 는 inline [profiles.X] 를 거부하므로 별도 파일로 두고 inline 테이블을 제거한다.
    changed += ensureManagedCodexProfiles({
      home: _TFX_HOME,
      codexHome: CODEX_DIR,
      notice,
    }).changed;
    // 사용자 커스텀 프로필은 별도 파일이 이미 있으면 덮어쓰지 않고 본문만 이관한다.
    const managedProfileNames = new Set([
      ...REQUIRED_CODEX_PROFILES.map((p) => p.name),
      ...Object.keys(CODEX_FAMILY_PROFILES),
    ]);
    const retiredProfileNames = new Set(LEGACY_CODEX_PROFILE_NAMES);
    const inlineProfileNames = listInlineProfileNames(updated);
    const families = new Set(
      Object.values(CODEX_FAMILY_PROFILES).map(({ family }) => family),
    );
    if (inlineProfileNames.some((name) => families.has(name))) {
      const backup = writeRotatedBackup(CODEX_CONFIG_PATH, original, {
        label: "bak-model-family-inline",
        suffix: String(Date.now()),
        mode: 0o600,
      });
      notice(`Codex inline 가족 프로필 백업: ${backup}`);
    }
    for (const name of inlineProfileNames) {
      if (
        !managedProfileNames.has(normalizeCodexProfileName(name)) &&
        !retiredProfileNames.has(name)
      ) {
        const customPath = join(CODEX_DIR, `${name}.config.toml`);
        if (!existsSync(customPath)) {
          const lines = extractProfileLines(updated, name);
          if (lines.length > 0) {
            writeFileSync(
              customPath,
              `${lines.join("\n")}\n`,
              CODEX_FILE_WRITE,
            );
          }
        }
      }
      updated = removeProfileSection(updated, name);
      changed++;
    }

    // headless 모드에서 승인 없이 실행하려면 sandbox 설정 필수
    // Codex 0.117.0+: config.toml 설정과 CLI 플래그 중복 시 에러
    if (process.platform === "win32" && !updated.includes("[windows]")) {
      if (updated.length > 0 && !updated.endsWith("\n")) updated += "\n";
      updated += '\n[windows]\nsandbox = "elevated"\n';
      changed++;
    }

    if (updated !== original) {
      writeFileSync(CODEX_CONFIG_PATH, updated, CODEX_FILE_WRITE);
    }

    return { ok: true, changed };
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? error.message.trim()
        : "unknown error";
    return { ok: false, changed: 0, message };
  }
}

function createCommandIo(stdinData) {
  const options = outputOptions(getSetupArgv(stdinData));
  const report = createCliResult("setup", getPackageVersion());
  return {
    report,
    options,
    warn(code, message) {
      addWarning(report, code, message);
    },
    step(message) {
      addStep(report, message);
    },
    result(code = 0) {
      report.message ||= code ? "설정 단계 실패" : "설정 완료";
      if (code) {
        report.outcome = "failed";
        report.alreadyInGoalState = false;
      }
      return {
        code,
        stdout:
          process.env.npm_lifecycle_event === "postinstall" && !options.json
            ? postinstallMessage(report.to, report)
            : renderCliResult(report, options),
        stderr: "",
      };
    },
  };
}

export function setupTargets(
  report,
  {
    skills = 0,
    files = 0,
    codex,
    gemini,
    managedSkills,
    hooks = "skipped",
  } = {},
) {
  const agyInstalled = commandAvailableOnPath("agy");
  const codexInstalled = commandAvailableOnPath("codex");
  report.targets = [
    {
      name: "claude",
      status: "ok",
      detail: `스킬 ${skills}개, 파일 ${files}개${existsSync(HUD_PATH) ? ", HUD statusLine" : ""}`,
    },
    {
      name: "codex",
      status:
        codex?.ok === false || hooks === "failed"
          ? "failed"
          : !codexInstalled || codex?.reason
            ? "skipped"
            : "ok",
      detail:
        codex?.ok === false
          ? codex.message
          : !codexInstalled
            ? "미설치 (npm i -g @openai/codex)"
            : codex?.reason
              ? "설정 건너뜀"
              : `프로필 ${REQUIRED_CODEX_PROFILES.length}개${hooks !== "skipped" ? ", 훅 등록" : ""}`,
    },
    {
      name: "agy",
      status:
        gemini?.ok === false
          ? "failed"
          : agyInstalled && (gemini || managedSkills?.agy.length)
            ? "ok"
            : "skipped",
      detail:
        gemini?.ok === false
          ? gemini.message
          : agyInstalled
            ? gemini
              ? `프로필 ${gemini.count}개`
              : managedSkills?.agy.length
                ? ""
                : "설정 건너뜀"
            : "설치 안 됨, 건너뜀",
    },
  ];
  for (const target of report.targets) {
    const results = managedSkills?.[target.name];
    if (!results?.length) continue;
    const count = results.filter(
      ({ action }) => action === "synced" || action === "noop",
    ).length;
    const failed = results.some(({ ok }) => !ok);
    if (failed) target.status = "failed";
    target.detail = [
      target.detail,
      failed ? "스킬 동기화 실패" : "",
      `스킬 ${count}개`,
    ]
      .filter(Boolean)
      .join(", ");
  }
  if (report.targets.some(({ status }) => status === "failed"))
    report.alreadyInGoalState = false;
}

function getSetupArgv(stdinData) {
  return Array.isArray(stdinData?.argv) ? stdinData.argv : [];
}

function quoteShellCommandArg(value) {
  const normalized = String(value).replace(/\\/g, "/");
  if (/^[A-Za-z0-9_./:@%+=,-]+$/u.test(normalized)) return normalized;
  return `"${normalized.replace(/(["\\$`])/gu, "\\$1")}"`;
}

function buildNodeScriptCommand(scriptPath) {
  return `${quoteShellCommandArg(resolveStableNodeBin(process.execPath, { fallback: "node" }))} ${quoteShellCommandArg(scriptPath)}`;
}

function loadSettings(settingsPath = SETTINGS_PATH) {
  if (!existsSync(settingsPath)) return {};
  const settings = JSON.parse(readFileSync(settingsPath, "utf8"));
  if (!settings || typeof settings !== "object" || Array.isArray(settings))
    throw new Error("settings.json은 객체여야 합니다.");
  return settings;
}

export function persistSettings(settings, settingsPath = SETTINGS_PATH) {
  const target = existsSync(settingsPath)
    ? realpathSync(settingsPath)
    : settingsPath;
  mkdirSync(dirname(target), { recursive: true });
  const temporary = `${target}.tfx-${process.pid}-${Date.now()}.tmp`;
  try {
    writeFileSync(temporary, `${JSON.stringify(settings, null, 2)}\n`, {
      encoding: "utf8",
      flag: "wx",
      mode: existsSync(target) ? statSync(target).mode : 0o600,
    });
    renameSync(temporary, target);
  } finally {
    if (existsSync(temporary)) unlinkSync(temporary);
  }
}

const HUD_STATUSLINE_SCRIPT = "hud-statusline.sh";

function commandTokens(command) {
  return [
    ...String(command || "").matchAll(/"([^"\n]+)"|'([^'\n]+)'|(\S+)/gu),
  ].map((m) => m[1] ?? m[2] ?? m[3]);
}

// macOS/Linux 는 sh 래퍼로 돌려 mods band 가 그리는 세션에서 node 를 띄우지 않는다(hud/hud-statusline.sh).
// willSyncWrapper: 미리보기처럼 래퍼를 아직 복사하기 전이지만 setup 이 곧 복사할 때.
function buildStatusLineCommand(hudPath, { willSyncWrapper = false } = {}) {
  const wrapper = join(dirname(hudPath), HUD_STATUSLINE_SCRIPT);
  if (process.platform === "win32" || !(willSyncWrapper || existsSync(wrapper)))
    return buildNodeScriptCommand(hudPath);
  const node = resolveStableNodeBin(process.execPath, { fallback: "node" });
  return `sh ${quoteShellCommandArg(wrapper)} ${quoteShellCommandArg(node)}`;
}

// triflux 가 등록한 statusLine 인지: node <hud> 또는 sh <래퍼> <node>.
function isTrifluxStatusLine(command, hudPath) {
  const isNode = (bin) => /(?:^|[/\\])node(?:\.exe)?$/u.test(bin ?? "");
  const tokens = commandTokens(command);
  const hud = hudPath.replace(/\\/g, "/");
  const wrapper = join(dirname(hudPath), HUD_STATUSLINE_SCRIPT).replace(
    /\\/g,
    "/",
  );
  if (tokens.length === 2) return isNode(tokens[0]) && tokens[1] === hud;
  if (tokens.length === 3)
    return tokens[0] === "sh" && tokens[1] === wrapper && isNode(tokens[2]);
  return false;
}

// 미리보기와 실제 적용이 같은 판정을 쓴다. 사용자가 직접 넣은 statusLine 은 skip 이다.
export function planStatusLine(
  settings,
  { hudPath = HUD_PATH, willSyncWrapper = false } = {},
) {
  const current = settings.statusLine;
  // agy 는 명령이 빈 statusLine 객체를 기본으로 둔다. 명령이 없으면 사용자 설정도 없다.
  if (!current?.command) return "create";
  if (current.command === buildStatusLineCommand(hudPath, { willSyncWrapper }))
    return "noop";
  return current.type === "command" &&
    isTrifluxStatusLine(current.command, hudPath)
    ? "update"
    : "skip";
}

export function applyStatusLine(
  settings,
  { hudPath = HUD_PATH, warn = console.warn } = {},
) {
  if (!existsSync(hudPath)) return false;
  const change = planStatusLine(settings, { hudPath });
  if (change === "noop") return false;
  if (change === "skip") {
    warn(
      "기존 statusLine 유지: Triflux HUD를 쓰려면 settings.json에서 직접 선택하세요.",
    );
    return false;
  }
  settings.statusLine = {
    ...settings.statusLine,
    type: "command",
    command: buildStatusLineCommand(hudPath),
  };
  return true;
}

export const AGY_SETTINGS_PATH = join(
  _TFX_HOME,
  ".gemini",
  "antigravity-cli",
  "settings.json",
);

// agy 가 없거나 설정 파일이 없으면 null 이고, 이때 statusLine 은 건너뛴다.
function loadAgySettings() {
  if (!commandAvailableOnPath("agy") || !existsSync(AGY_SETTINGS_PATH))
    return null;
  return loadSettings(AGY_SETTINGS_PATH);
}

export function planAgyStatusLine({ willSyncWrapper = false } = {}) {
  const settings = loadAgySettings();
  if (!settings) return null;
  return {
    path: AGY_SETTINGS_PATH,
    change: planStatusLine(settings, { willSyncWrapper }),
    current: settings.statusLine?.command || null,
  };
}

// agy 도 Claude 와 같은 HUD 명령과 판정을 쓴다. stack_with_default 는 agy 내장 줄(모델, 상태)을 지우지 않고 그 아래에 HUD 를 붙인다.
export function applyAgyStatusLine({
  hudPath = HUD_PATH,
  warn = console.warn,
} = {}) {
  const settings = loadAgySettings();
  if (!settings) return false;
  const changed = applyStatusLine(settings, {
    hudPath,
    warn: () =>
      warn(
        "기존 agy statusLine 유지: Triflux HUD를 쓰려면 agy settings.json에서 직접 선택하세요.",
      ),
  });
  if (!changed) return false;
  settings.statusLine = {
    enabled: true,
    stack_with_default: true,
    ...settings.statusLine,
  };
  persistSettings(settings, AGY_SETTINGS_PATH);
  return true;
}

function applyAgentTeams(settings) {
  if (!settings.env) settings.env = {};
  let changed = false;

  if (settings.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS !== "1") {
    settings.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS = "1";
    changed = true;
  }
  if (!settings.teammateMode) {
    settings.teammateMode = "auto";
    changed = true;
  }
  return changed;
}

function applyRemoteControl(settings) {
  if (settings.remoteControlAtStartup === true) return false;
  if (process.env.TFX_REMOTE_CONTROL !== "1" && !detectDevMode()) return false;
  settings.remoteControlAtStartup = true;
  return true;
}

// 제거된 CTO 트레이 잔여 프로세스 정리 (ADR-0022). 파일을 지워도 이미 뜬 detached 프로세스는 남는다.
const LEGACY_TRAY_PS_FIELDS = "uid=,pid=,lstart=,command=";
const LEGACY_TRAY_PS_OPTIONS = {
  encoding: "utf8",
  timeout: 2000,
  maxBuffer: 4 * 1024 * 1024,
  // lstart 표기를 로캘과 무관하게 고정한다(재조회 비교용).
  env: { ...process.env, LC_ALL: "C" },
};
// `uid pid <lstart: 요일 월 일 시:분:초 연도> command`
const LEGACY_TRAY_PS_LINE_RE =
  /^\s*(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+\d+:\d+:\d+\s+\d+)\s+(.+)$/u;
// node 에서 다음 인자를 값으로 받는 옵션이므로 그 값은 실행 대상이 아니다.
const NODE_VALUE_OPTIONS = new Set([
  "-r",
  "--require",
  "--import",
  "--loader",
  "--experimental-loader",
  "--env-file",
  "--input-type",
  "--conditions",
  "-C",
  "--title",
]);
// 스크립트 대신 코드를 실행하는 옵션이므로 트레이 실행이 아니다.
const NODE_EVAL_OPTIONS = new Set(["-e", "--eval", "-p", "--print"]);

function parseLegacyTrayPsLine(line) {
  const match = String(line).match(LEGACY_TRAY_PS_LINE_RE);
  if (!match) return null;
  return {
    pid: Number.parseInt(match[2], 10),
    uid: Number.parseInt(match[1], 10),
    startedAt: match[3],
    command: match[4].trim(),
  };
}

// 실제 실행 대상(entrypoint). 경로를 인자로만 받은 프로세스는 대상이 아니다.
function legacyTrayEntrypoint(argv) {
  const runtime = basename(argv[0] || "");
  if (runtime === "node") {
    for (let i = 1; i < argv.length; i += 1) {
      const arg = argv[i];
      if (NODE_EVAL_OPTIONS.has(arg)) return null;
      if (NODE_VALUE_OPTIONS.has(arg)) {
        i += 1;
        continue;
      }
      if (arg === "--") return argv[i + 1] ?? null;
      if (arg.startsWith("-")) continue;
      return arg;
    }
    return null;
  }
  if (runtime === "swift" || runtime === "swift-frontend") {
    const interpret = argv.indexOf("-interpret");
    if (interpret !== -1) return argv[interpret + 1] ?? null;
    // swift-frontend 는 -interpret 일 때만 스크립트를 실행한다.
    if (runtime === "swift-frontend") return null;
    return argv.slice(1).find((arg) => !arg.startsWith("-")) ?? null;
  }
  return null;
}

// `.../triflux/.../hub/tray.mjs` 또는 `.../hub/mac-tray.swift` 처럼 triflux 설치 위치로 보이는 경로다.
function isLegacyTrayScriptPath(path, runtime) {
  if (typeof path !== "string" || !path) return false;
  const segments = path.split(/[/\\]+/u);
  const file = segments.at(-1);
  const expected = runtime === "node" ? "tray.mjs" : "mac-tray.swift";
  if (file !== expected || segments.at(-2) !== "hub") return false;
  return segments.slice(0, -2).includes("triflux");
}

function collectLegacyTrayProcesses(
  psOutput = "",
  { currentPid = process.pid, currentUid = process.getuid?.() } = {},
) {
  // 현재 사용자를 알 수 없으면 아무것도 고르지 않는다.
  if (!Number.isInteger(currentUid)) return [];
  return String(psOutput)
    .split(/\r?\n/u)
    .flatMap((line) => {
      const proc = parseLegacyTrayPsLine(line);
      if (!proc || !Number.isFinite(proc.pid)) return [];
      if (proc.pid === Number(currentPid) || proc.uid !== currentUid) return [];
      const argv = proc.command.split(/\s+/u);
      const runtime = basename(argv[0] || "");
      const entry = legacyTrayEntrypoint(argv);
      if (!isLegacyTrayScriptPath(entry, runtime)) return [];
      return [proc];
    });
}

// PID 재사용 방지: 보내기 직전에 다시 조회해 uid, 시작 시각, command 가 같을 때만 같은 프로세스로 본다.
function isSameLegacyTrayProcess(proc, execFileSyncFn) {
  try {
    const output = execFileSyncFn(
      "ps",
      ["-o", LEGACY_TRAY_PS_FIELDS, "-p", String(proc.pid)],
      LEGACY_TRAY_PS_OPTIONS,
    );
    const current = String(output)
      .split(/\r?\n/u)
      .map(parseLegacyTrayPsLine)
      .find((entry) => entry?.pid === proc.pid);
    return (
      !!current &&
      current.uid === proc.uid &&
      current.startedAt === proc.startedAt &&
      current.command === proc.command
    );
  } catch {
    return false;
  }
}

function reapLegacyTrayProcesses({
  platform = process.platform,
  currentPid = process.pid,
  currentUid = process.getuid?.(),
  execFileSyncFn = execFileSync,
  killFn = process.kill,
} = {}) {
  // Windows 트레이는 수동 `tfx tray` 로만 떴고 ps 가 없으므로 건너뛴다.
  if (platform === "win32") return [];
  let output = "";
  try {
    output = execFileSyncFn(
      "ps",
      ["-axo", LEGACY_TRAY_PS_FIELDS],
      LEGACY_TRAY_PS_OPTIONS,
    );
  } catch {
    return [];
  }
  const reaped = [];
  for (const proc of collectLegacyTrayProcesses(output, {
    currentPid,
    currentUid,
  })) {
    if (!isSameLegacyTrayProcess(proc, execFileSyncFn)) continue;
    try {
      killFn(proc.pid, "SIGTERM");
      reaped.push(proc);
    } catch {}
  }
  return reaped;
}

function ensureCriticalSetup(io) {
  const settings = loadSettings();
  let settingsChanged = false;
  for (const apply of [
    () =>
      applyStatusLine(settings, {
        warn: (message) => io.warn("statusline", message),
      }),
    () => applyAgentTeams(settings),
    () => applyRemoteControl(settings),
  ]) {
    try {
      if (apply()) settingsChanged = true;
    } catch (error) {
      io.warn("settings", error.message);
    }
  }
  if (settingsChanged) {
    try {
      persistSettings(settings);
      io.report.alreadyInGoalState = false;
    } catch (error) {
      io.warn("settings", error.message);
    }
  }
  try {
    const pkgRootForward = PLUGIN_ROOT.replace(/\\/g, "/");
    const currentBreadcrumb = existsSync(BREADCRUMB_PATH)
      ? readFileSync(BREADCRUMB_PATH, "utf8").trim()
      : "";
    if (currentBreadcrumb !== pkgRootForward) {
      mkdirSync(dirname(BREADCRUMB_PATH), { recursive: true });
      writeFileSync(BREADCRUMB_PATH, pkgRootForward + "\n", "utf8");
      io.report.alreadyInGoalState = false;
    }
  } catch (error) {
    io.warn("breadcrumb", error.message);
  }
  const codex = ensureCodexProfiles({
    notice: (message) => addNotice(io.report, message),
  });
  if (!codex.ok)
    io.warn("codex-profiles", `Codex profiles 설정 실패: ${codex.message}`);
  if (codex.changed) io.report.alreadyInGoalState = false;
  let hooks;
  try {
    hooks = ensureCodexHooks();
    if (hooks.changedHooks || hooks.changedConfig)
      io.report.alreadyInGoalState = false;
    if (!hooks.skipped && !hooks.trusted)
      addNotice(io.report, "Codex 훅 승인 전. tfx setup 에서 승인한다");
  } catch (error) {
    io.warn("codex-hooks", `Codex hooks 등록 실패: ${error.message}`);
  }
  setupTargets(io.report, {
    codex,
    skills: readdirSync(join(PLUGIN_ROOT, "skills")).filter((name) =>
      existsSync(join(CLAUDE_DIR, "skills", name, "SKILL.md")),
    ).length,
    hooks: hooks?.skipped ? "skipped" : hooks ? "registered" : "failed",
    files: SYNC_MAP.filter(({ dst }) => existsSync(dst)).length,
  });
}

export {
  BREADCRUMB_PATH,
  CLAUDE_DIR,
  cleanupStaleSkills,
  collectLegacyTrayProcesses,
  DEPRECATED_SKILLS,
  detectDevMode,
  ensureCodexHooks,
  ensureCodexProfiles,
  extractProfileLines,
  getVersion,
  getWorkerPackageSyncEntries,
  hasProfileSection,
  isSetupUserStateFile,
  isSkillSupportedOnPlatform,
  LEGACY_CODEX_MODELS,
  LEGACY_CODEX_PROFILE_NAMES,
  LOCAL_DEV_SKILL_MARKER,
  listInlineProfileNames,
  PLUGIN_ROOT,
  REQUIRED_CODEX_PROFILES,
  REQUIRED_TOP_LEVEL_SETTINGS,
  readMarker,
  reapLegacyTrayProcesses,
  removeProfileSection,
  SETUP_MARKER_PATH,
  SETUP_USER_STATE_FILES,
  SYNC_MAP,
  syncCodexHarnessAdapter,
  syncCodexManagedSkills,
  syncWorkerPackages,
  writeMarker,
};

export async function runCritical(stdinData) {
  const io = createCommandIo(stdinData);
  if (writesRealHomeInTest()) {
    io.report.outcome = "skipped";
    io.report.message = "테스트가 홈을 격리하지 않아 건너뜀";
    return io.result(0);
  }
  readMarker();
  try {
    ensureCriticalSetup(io);
  } catch (error) {
    io.report.message = `settings.json 읽기 실패: ${error.message}`;
    return io.result(1);
  }
  return io.result(0);
}

export async function runDeferred(stdinData) {
  const io = createCommandIo(stdinData);
  if (io.options.check) {
    io.report.message =
      "setup 은 --check 를 지원하지 않습니다. tfx setup --dry-run 을 쓰세요.";
    return io.result(2);
  }
  try {
    return await runDeferredWithIo(stdinData, io);
  } catch (error) {
    io.report.message = error.message;
    return io.result(1);
  }
}

async function runDeferredWithIo(stdinData, io) {
  if (writesRealHomeInTest()) {
    io.report.outcome = "skipped";
    io.report.message = "테스트가 홈을 격리하지 않아 건너뜀";
    return io.result(0);
  }
  const argv = getSetupArgv(stdinData);
  const isSync = argv.includes("--sync");
  const isForce = argv.includes("--force");
  const machineProfileOnly = argv.includes("--machine-profile-only");
  const reconfigureMachineProfile =
    machineProfileOnly || argv.includes("--machine-profile");
  const nonInteractiveProfile = argv.includes("--non-interactive");
  const isDev = detectDevMode();

  let machineProfileResult;
  try {
    machineProfileResult = await ensureMachineProfile({
      force: reconfigureMachineProfile,
      nonInteractive: nonInteractiveProfile || io.options.nonInteractive,
    });
  } catch (error) {
    io.report.message = `machine profile 실패: ${error?.message || error}`;
    return io.result(1);
  }
  if (machineProfileResult.changed) io.report.alreadyInGoalState = false;
  for (const warning of machineProfileResult.warnings)
    io.warn("machine-profile", warning);
  if (machineProfileOnly) return io.result(0);

  const mcpPins = pinRegistryMcpPackages({
    home: _TFX_HOME,
  });
  for (const warning of mcpPins.warnings) io.warn("mcp-pins", warning);
  if (mcpPins.pinned)
    io.step(`MCP 패키지 고정 버전 반영: ${mcpPins.pinned}개 항목`);

  const pkgVersion = getPackageVersion();
  const marker = readMarker();
  const skillSync = syncSkills();
  for (const warning of skillSync.warnings) io.warn("skills", warning);
  if (skillSync.changed) io.report.alreadyInGoalState = false;
  if (skillSync.removed) io.step(`구형 스킬 ${skillSync.removed}개 정리`);
  if (!skillSync.ok) {
    setupTargets(io.report, {
      skills: skillSync.total,
      managedSkills: skillSync.managedSkills,
    });
    return io.result(1);
  }
  // --mods 는 동의 단계에서 처리하므로 이미 동기화된 버전이어도 건너뛰지 않는다.
  const modsInstall = argv.includes("--mods");
  if (
    pkgVersion &&
    marker?.version === pkgVersion &&
    !isForce &&
    !modsInstall
  ) {
    setupTargets(io.report, {
      skills: skillSync.total,
      managedSkills: skillSync.managedSkills,
      files: SYNC_MAP.filter(({ dst }) => existsSync(dst)).length,
      codex: { reason: "version-cache" },
    });
    return io.result(0);
  }

  let synced = skillSync.changed;

  for (const { src, dst, label } of SYNC_MAP) {
    if (!existsSync(src)) continue;

    const change = !existsSync(dst)
      ? "create"
      : shouldSyncTextFile(src, dst)
        ? "update"
        : "noop";
    const dstDir = dirname(dst);
    if (!existsSync(dstDir)) {
      mkdirSync(dstDir, { recursive: true });
    }

    if (change === "create") {
      copyFileSync(src, dst);
      try {
        chmodSync(dst, 0o755);
      } catch {}
      synced++;
    } else {
      if (change === "update") {
        copyFileSync(src, dst);
        try {
          chmodSync(dst, 0o755);
        } catch {}
        synced++;
      }
    }
    recordFile(io.report, label, change);
  }

  try {
    synced += syncWorkerPackages();
  } catch (error) {
    io.warn(
      "worker-packages",
      `worker package sync 실패: ${_normalizeErrorMessage(error)}`,
    );
  }

  // tfx-route.sh 가 hub/bridge.mjs 를 찾도록 패키지 루트 경로를 기록한다.
  {
    const pkgRootForward = PLUGIN_ROOT.replace(/\\/g, "/");
    const currentBreadcrumb = existsSync(BREADCRUMB_PATH)
      ? readFileSync(BREADCRUMB_PATH, "utf8").trim()
      : "";
    if (currentBreadcrumb !== pkgRootForward || isSync) {
      const breadcrumbDir = dirname(BREADCRUMB_PATH);
      if (!existsSync(breadcrumbDir))
        mkdirSync(breadcrumbDir, { recursive: true });
      writeFileSync(BREADCRUMB_PATH, pkgRootForward + "\n", "utf8");
      synced++;
    }
  }

  const removedFiles = removeRetiredInstallFiles();
  if (removedFiles.length)
    io.step(`더 쓰지 않는 설치 파일 ${removedFiles.length}개 제거`);

  const settings = loadSettings();
  let settingsChanged = false;
  for (const apply of [applyStatusLine, applyAgentTeams, applyRemoteControl]) {
    if (
      apply(settings, { warn: (message) => io.warn("statusline", message) })
    ) {
      settingsChanged = true;
      synced++;
    }
  }
  if (settingsChanged) persistSettings(settings);
  try {
    if (
      applyAgyStatusLine({
        warn: (message) => io.warn("statusline", message),
      })
    )
      synced++;
  } catch (error) {
    io.warn("statusline", `agy settings.json: ${error.message}`);
  }

  const preWarmHudPath = join(CLAUDE_DIR, "hud", "hud-qos-status.mjs");
  if (!isTestRun() && existsSync(preWarmHudPath)) {
    const refreshFlags = [
      ["--refresh-claude-usage"],
      ["--refresh-codex-rate-limits"],
      ["--refresh-gemini-session"],
    ];
    for (const args of refreshFlags) {
      try {
        const child = spawn(process.execPath, [preWarmHudPath, ...args], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        });
        child.unref();
      } catch {}
    }
  }

  const reapedTrays = reapLegacyTrayProcesses();
  if (reapedTrays.length > 0) {
    io.step(`제거된 CTO 트레이 프로세스 ${reapedTrays.length}개 종료`);
    synced++;
  }

  const cacheDir = join(CLAUDE_DIR, "cache");
  const staleFiles = [
    "claude-usage-cache.json",
    ".claude-refresh-lock",
    "codex-rate-limits-cache.json",
  ];

  let clearedCaches = 0;
  for (const name of staleFiles) {
    const fp = join(cacheDir, name);
    if (!existsSync(fp)) continue;
    try {
      const content = readFileSync(fp, "utf8");
      const parsed = JSON.parse(content);
      if (parsed.error || name.startsWith(".")) {
        unlinkSync(fp);
        clearedCaches++;
        synced++;
      }
    } catch {
      try {
        unlinkSync(fp);
        clearedCaches++;
      } catch {}
    }
  }

  if (clearedCaches) io.step(`HUD 오류 캐시 ${clearedCaches}개 정리`);

  // Codex/Antigravity가 cmd에는 있지만 bash에서 못 찾는 문제 해결
  if (process.platform === "win32") {
    const npmBin = join(process.env.APPDATA || "", "npm");
    if (existsSync(npmBin)) {
      const bashrcPath = join(homedir(), ".bashrc");
      const pathExport = 'export PATH="$PATH:$APPDATA/npm"';
      let needsUpdate = true;

      if (existsSync(bashrcPath)) {
        const content = readFileSync(bashrcPath, "utf8");
        if (
          content.includes("APPDATA/npm") ||
          content.includes("APPDATA\\npm")
        ) {
          needsUpdate = false;
        }
      }

      if (needsUpdate) {
        const line = `\n# triflux: Codex/Antigravity CLI를 bash에서 사용하기 위한 PATH 설정\n${pathExport}\n`;
        try {
          writeFileSync(
            bashrcPath,
            (existsSync(bashrcPath) ? readFileSync(bashrcPath, "utf8") : "") +
              line,
            "utf8",
          );
          synced++;
        } catch {}
      }
    }
  }

  const codexProfilesResult = ensureCodexProfiles({
    notice: (message) => addNotice(io.report, message),
  });
  if (codexProfilesResult.ok && codexProfilesResult.changed > 0) {
    synced++;
  }

  // tfx setup 과 같은 결과가 되게 postinstall 에서도 agy 프로필을 채운다.
  // agy 가 없는 기기에는 ~/.gemini 를 새로 만들지 않는다.
  let geminiProfilesResult;
  const geminiDir = join(_TFX_HOME, ".gemini");
  if (!isProtectedSetupEnv() && existsSync(geminiDir)) {
    geminiProfilesResult = ensureAgyProfiles({ geminiDir });
    if (geminiProfilesResult.ok && geminiProfilesResult.changed) synced++;
    else if (!geminiProfilesResult.ok)
      io.warn(
        "agy-profiles",
        `Antigravity/Gemini profiles 설정 실패: ${geminiProfilesResult.message}`,
      );
  }

  const consent = await runConsentSteps({
    interactive: !io.options.nonInteractive,
    modsInstall,
    report: io.report,
  });

  const mcpCheck = join(PLUGIN_ROOT, "scripts", "mcp-check.mjs");
  if (!isTestRun() && existsSync(mcpCheck)) {
    const child = spawn(process.execPath, [mcpCheck], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.unref();
  }

  cleanupTmpFiles().catch(() => {});

  // dev mode에서는 git 기반이므로 글로벌 패키지 버전 확인을 건너뛴다.
  if (pkgVersion && !isDev) {
    try {
      const globalVer = execFileSync(
        "npm",
        ["list", "-g", "triflux", "--json", "--depth=0"],
        {
          encoding: "utf8",
          timeout: 10000,
          stdio: ["pipe", "pipe", "pipe"],
        },
      );
      const parsed = JSON.parse(globalVer);
      const installedVer = parsed?.dependencies?.triflux?.version;
      if (installedVer && installedVer !== pkgVersion) {
        const tag = pkgVersion.includes("alpha") ? "alpha" : "latest";
        io.warn(
          "npm-version",
          `npm: triflux global ${installedVer} -> ${pkgVersion} (npm i -g triflux@${tag})`,
        );
      }
    } catch {
      // npm list 실패 = 글로벌 미설치. 안내만 출력.
      if (pkgVersion.includes("alpha")) {
        io.warn(
          "npm-version",
          "npm: triflux global 미설치 (npm i -g triflux@alpha 로 설치 가능)",
        );
      }
    }
  }

  if (pkgVersion) {
    writeMarker({ version: pkgVersion, timestamp: Date.now() });
  }

  if (!codexProfilesResult.ok)
    io.warn(
      "codex-profiles",
      `Codex profiles 설정 실패: ${codexProfilesResult.message}`,
    );
  if (synced || consent.changed) io.report.alreadyInGoalState = false;
  setupTargets(io.report, {
    skills: skillSync.total,
    managedSkills: skillSync.managedSkills,
    files: SYNC_MAP.length,
    codex: codexProfilesResult,
    gemini: geminiProfilesResult,
    hooks: consent.codexHooks,
  });

  return io.result(0);
}

const isMain =
  process.argv[1] &&
  import.meta.url.endsWith(
    process.argv[1].replace(/\\/g, "/").split("/").pop(),
  );

// 저장소 체크아웃의 npm ci/install 이 실제 HOME 을 바꾸지 않게, postinstall 은
// node_modules 아래 설치본에서만 setup 한다.
const isCheckoutPostinstall =
  process.env.npm_lifecycle_event === "postinstall" &&
  !PLUGIN_ROOT.split(/[\\/]/).includes("node_modules");

if (
  isMain &&
  process.env.npm_lifecycle_event === "postinstall" &&
  isCheckoutPostinstall
) {
  process.stdout.write(postinstallMessage(getPackageVersion()));
} else if (isMain) {
  let result;
  try {
    result = await runDeferred({ argv: process.argv.slice(2) });
  } catch (error) {
    const io = createCommandIo({ argv: process.argv.slice(2) });
    io.report.message = error.message;
    result = io.result(1);
  }
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.code);
}
