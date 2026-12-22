// hub/team/lead-launch.mjs: `tfx lead <역할>` 로 리드 세션을 띄운다.
// 리드는 사람이 직접 쓰는 세션이라 CLI 별 실행 명령을 사용자가 정한다(기본은 CLI 이름).
// 워커는 tfx-live 가 기본 명령으로 띄우므로 이 설정과 무관하다.

import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  modelEffortFromProfile,
  resolveAgyModelEffort,
  resolveCodexModelEffort,
} from "../../scripts/lib/model-effort.mjs";
import {
  modelFamilyPaths,
  resolveModelFamilies,
} from "../../scripts/lib/model-family-resolver.mjs";
import {
  ROLE_PRIORITY_TABLE,
  resolveRoleCandidates,
} from "../../scripts/lib/vendor-priority-policy.mjs";
import {
  isJevEnabled,
  judgeTaskRouting,
  recordJevStat,
} from "@triflux/core/hub/lib/jev-addon.mjs";
import { writeLeadMarker } from "@triflux/core/hub/lib/lead-marker.mjs";
import {
  formatMcpRecommendation,
  recommendMcp,
} from "@triflux/core/hub/lib/mcp-recommendations.mjs";

const execFileAsync = promisify(execFile);
const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TFX_LIVE = join(PKG_ROOT, "bin", "tfx-live.mjs");
const LEAD_SKILL = join(PKG_ROOT, "skills", "tfx-lead", "SKILL.md");
const COMM_SKILL = join(PKG_ROOT, "skills", "tfx-comm", "SKILL.md");
export const LEAD_CLIS = ["claude", "codex", "agy"];

export function leadConfigPath() {
  return join(modelFamilyPaths().stateDir, "lead.json");
}

/** lead.json 을 읽는다. 없으면 null. 10.85.0 의 `launcher` 한 칸은 Claude 실행 명령으로 읽는다. */
export function readLeadConfig(path = leadConfigPath()) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  const config = JSON.parse(text);
  const isObject = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  if (
    !isObject(config) ||
    (config.launchers !== undefined && !isObject(config.launchers))
  )
    throw new Error(`${path} 는 {"launchers": {...}} 형식이어야 한다`);
  const launchers = { ...config.launchers };
  if (config.launcher !== undefined && launchers.claude === undefined)
    launchers.claude = config.launcher;
  for (const [cli, launcher] of Object.entries(launchers)) {
    if (
      typeof launcher !== "string" ||
      !launcher.trim() ||
      /[\r\n]/u.test(launcher)
    )
      throw new Error(`${path} 의 launchers.${cli} 는 한 줄 문자열이어야 한다`);
    launchers[cli] = launcher.trim();
  }
  return { launchers };
}

export function writeLeadConfig(launchers, path = leadConfigPath()) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify({ launchers }, null, 2)}\n`);
}

const CLI_LABELS = {
  claude: "Claude",
  codex: "Codex",
  agy: "Antigravity(agy)",
};

/**
 * setup 과 update 때 아직 정하지 않은 CLI 의 리드 실행 명령을 한 번 묻는다.
 * 설치되지 않은 CLI 는 묻지 않고, 물을 수 없으면(비대화형) 다음 대화형 실행으로 미룬다.
 */
export async function offerLeadLaunchers({
  interactive,
  askText,
  hasCommand,
  notice = () => {},
  configPath = leadConfigPath(),
}) {
  const launchers = { ...readLeadConfig(configPath)?.launchers };
  const missing = LEAD_CLIS.filter(
    (cli) => launchers[cli] === undefined && hasCommand(cli),
  );
  if (missing.length === 0) return "present";
  if (!interactive) return "deferred";
  notice(
    "tfx lead 로 리드 세션을 띄울 때 쓸 실행 명령을 정한다. 래퍼, 별칭, 셸 함수로 켜면 그 명령을 적고, 그대로 쓰면 Enter. 워커에는 쓰지 않는다.",
  );
  for (const cli of missing) {
    const answer = await askText(
      `${CLI_LABELS[cli]} 를 켤 때 쓰는 명령 [${cli}]`,
    );
    launchers[cli] = answer.trim().split(/\r?\n/u)[0] || cli;
  }
  writeLeadConfig(launchers, configPath);
  return "saved";
}

/** 실행 명령은 --launcher, lead.json 의 launchers.<cli>, CLI 이름 순으로 고른다. */
export function resolveLauncher({ cli = "claude", flag, configPath } = {}) {
  if (flag) return flag;
  return readLeadConfig(configPath)?.launchers[cli] ?? cli;
}

/** tmux 대상 문법과 겹치는 문자(. :)와 공백만 바꿔 `<폴더>-lead`(소통은 `-comm`)로 만든다. */
export function leadSessionName(cwd, sessionRole = "lead") {
  const suffix = sessionRole === "communication" ? "comm" : "lead";
  return `${basename(resolve(cwd)).replace(/[.:\s]/gu, "-")}-${suffix}`;
}

/** /tfx-lead 와 같은 규칙으로 이름을 정한다. 날짜로 시작하면 그대로 쓴다. */
export function leadDisplayName(role, now = new Date()) {
  if (/^\d{1,2}\.\d{1,2} \S/u.test(role)) return role;
  return `${now.getMonth() + 1}.${now.getDate()} ${role}`;
}

/**
 * 리드: Claude 는 mod 가 /tfx-lead 를 처리하고, Codex 와 agy 는 mod 가 없어 스킬 파일을 읽게 한다.
 * 소통: /tfx-lead 는 리드 전용이라 모든 CLI 가 tfx-comm 스킬 파일을 읽는다.
 */
export function leadEntryPrompt(cli, role, sessionRole = "lead") {
  if (sessionRole === "communication")
    return `${COMM_SKILL} 를 읽고 이 세션이 ${role} 소통 세션을 맡는다. 그 스킬의 절차를 따른다.`;
  if (cli === "claude") return `/tfx-lead ${role}`;
  return `${LEAD_SKILL} 를 읽고 이 세션이 ${role} 리드를 맡는다. 처음 활성화할 때 "보유 자산과 선택" 절로 tfx-harness, tfx-auto, tfx-live 등 설치 자산을 인지하고 요청에 맞는 경로를 선택한다. 그 스킬의 절차를 따른다.`;
}

async function runLive(args, run) {
  let stdout;
  try {
    ({ stdout } = await run(process.execPath, [TFX_LIVE, ...args], {
      encoding: "utf8",
      maxBuffer: 1024 * 1024,
    }));
  } catch (error) {
    // tfx-live 는 실패해도 원인을 담은 JSON 을 stdout 에 쓰고 exit 1 로 끝난다.
    if (!error.stdout) throw error;
    stdout = error.stdout;
  }
  return JSON.parse(stdout);
}

function probePathAvailability(env) {
  const rawPath = env?.PATH || env?.Path;
  if (!rawPath) return undefined;
  const dirs = String(rawPath).split(delimiter).filter(Boolean);
  const exts =
    process.platform === "win32"
      ? (env?.PATHEXT || ".EXE;.CMD;.BAT;.PS1").split(";").filter(Boolean)
      : [""];
  const hasBin = (name) =>
    dirs.some((dir) =>
      exts.some((ext) => existsSync(join(dir, `${name}${ext}`))),
    );
  return {
    claude: env?.TFX_CLAUDE_OK === "0" ? false : hasBin("claude"),
    codex: env?.TFX_CODEX_OK === "0" ? false : hasBin("codex"),
    antigravity: env?.TFX_ANTIGRAVITY_OK === "0" ? false : hasBin("agy"),
  };
}

export function resolveLeadCli({
  cli = "auto",
  env = process.env,
  quotaSnapshot,
  available,
  sessionRole = "lead",
} = {}) {
  const normalized = String(cli || "auto")
    .trim()
    .toLowerCase();
  if (normalized !== "auto") {
    const mapped = normalized === "antigravity" ? "agy" : normalized;
    if (!LEAD_CLIS.includes(mapped)) {
      throw new Error(`--cli 는 ${LEAD_CLIS.join(", ")} 중 하나여야 한다`);
    }
    return mapped;
  }
  const effectiveAvailable = available ?? probePathAvailability(env);
  const result = resolveRoleCandidates({
    agent: sessionRole,
    env,
    quotaSnapshot,
    available: effectiveAvailable,
    cliMode: "auto",
  });
  const first = result.candidates[0]?.cli;
  if (!first) {
    throw new Error(
      `사용 가능한 리드 CLI 후보가 없다 (${result.excluded.map((e) => `${e.cli}:${e.reason}`).join(", ") || "all blocked"})`,
    );
  }
  return first === "antigravity" ? "agy" : first;
}

function logAgyFallback({ fallbackFrom, family, model, effort }) {
  if (fallbackFrom)
    console.error(
      `[tfx-lead] agy 가족 폴백: ${fallbackFrom}에서 ${family}로 전환 (모델 목록에 없음) model=${model} effort=${effort}`,
    );
}

function resolveCommunicationModel(cli, modelOptions) {
  const { familyOrModel, effort } =
    ROLE_PRIORITY_TABLE.communication.candidates.find(
      (candidate) => candidate.cli === (cli === "agy" ? "antigravity" : cli),
    );
  if (cli === "claude") return { model: familyOrModel, effort };
  const spec = { family: familyOrModel, effort };
  return cli === "agy"
    ? resolveAgyModelEffort(spec, modelOptions)
    : resolveCodexModelEffort(spec, modelOptions);
}

export async function launchLead(
  {
    cli = "claude",
    cliAuto = false,
    role,
    sessionRole = "lead",
    cwd = process.cwd(),
    session,
    model,
    effort,
    launcher,
    launcherFlag,
    noBypassHookTrust = false,
    task,
    layout,
    focus = false,
  },
  {
    run = execFileAsync,
    jevOptions = {},
    modelOptions = {},
    env,
    judgeRouting = judgeTaskRouting,
    recommend = recommendMcp,
    recommendationOptions = {},
    quotaSnapshot,
    available,
    configPath,
  } = {},
) {
  const isAutoCli = cli === "auto" || cliAuto === true;
  if (!isAutoCli && !LEAD_CLIS.includes(cli))
    throw new Error(`--cli 는 ${LEAD_CLIS.join(", ")} 중 하나여야 한다`);
  if (!role?.trim()) throw new Error("역할이 필요하다: tfx lead <역할>");

  const resolvedCli = isAutoCli
    ? resolveLeadCli({
        cli: "auto",
        env: jevOptions?.env || process.env,
        quotaSnapshot,
        available,
        sessionRole,
      })
    : cli;
  if (launcher === undefined) {
    launcher =
      launcherFlag !== undefined || configPath !== undefined
        ? resolveLauncher({
            cli: resolvedCli,
            flag: launcherFlag,
            configPath,
          })
        : resolvedCli;
  } else if (isAutoCli && resolvedCli !== cli) {
    launcher = resolveLauncher({
      cli: resolvedCli,
      flag: launcherFlag,
      configPath,
    });
  }
  cli = resolvedCli;

  // Jev 는 리드 등급을 고르므로 소통 세션에는 쓰지 않는다.
  const routing = {
    enabled: sessionRole === "lead" && isJevEnabled(jevOptions),
    attempted: false,
    complexity: null,
    recommendedProfile: null,
    recommendedModel: null,
    recommendedEffort: null,
    effectiveModel: model ?? null,
    effectiveEffort: effort ?? null,
    confidence: null,
    source: "default",
    reason: "jev_disabled",
    appliedTo: null,
  };
  if (
    sessionRole === "communication" &&
    launcher === cli &&
    !model &&
    !effort
  ) {
    const selected = resolveCommunicationModel(cli, modelOptions);
    model = selected.model;
    effort = selected.effort;
    routing.source = "role_default";
    routing.reason = "communication_role_default";
    routing.appliedTo = "start_args";
    logAgyFallback(selected);
  }
  if (routing.enabled) {
    routing.attempted = true;
    routing.reason = "no_accepted_recommendation";
    try {
      const recommendation = await judgeRouting(
        {
          prompt: [
            `Role: ${role.trim().slice(0, 200)}. This lead continuously coordinates multiple workers and evaluates their results.`,
            task?.trim() ? `Task: ${task.trim().slice(0, 1000)}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
          agentType: "lead",
          cliType: cli,
        },
        { ...jevOptions, includeDiagnostics: true },
      );
      routing.complexity = recommendation?.complexity ?? null;
      routing.confidence = recommendation?.confidence ?? null;
      if (recommendation?.diagnostics) {
        routing.diagnostics = recommendation.diagnostics;
        if (!recommendation.complexity)
          routing.reason = `complexity_${recommendation.diagnostics.reason}`;
      }
      if (recommendation?.complexity) {
        const cappedClaudeModel =
          recommendation.claudeModel === "fable"
            ? "opus"
            : recommendation.claudeModel;
        routing.recommendedProfile =
          cli === "codex"
            ? recommendation.codexProfile
            : cli === "agy"
              ? recommendation.agyProfile
              : cappedClaudeModel;
        const readOnly = {
          ...modelOptions,
          allowCommand: false,
          persist: false,
        };
        // agy는 표시 이름 대신 가족 ID와 effort로 실행하고 가족 폴백을 적용한다(ADR-0049, ADR-0055).
        const agySpec =
          cli === "agy" &&
          modelEffortFromProfile("agy", routing.recommendedProfile);
        const selected =
          cli === "claude"
            ? {
                model: cappedClaudeModel,
                effort: recommendation.claudeEffort,
              }
            : agySpec
              ? // 로그인이 바뀐 뒤 없는 모델로 시작하지 않게 오래된 목록은 다시 조회한다.
                resolveAgyModelEffort(agySpec, modelOptions)
              : resolveModelFamilies(cli, readOnly).profiles[
                  routing.recommendedProfile
                ];
        if (selected?.model && selected?.effort) {
          routing.recommendedModel = selected.model;
          routing.recommendedEffort = selected.effort;
          model = selected.model;
          effort = selected.effort;
          routing.source = "jev";
          routing.reason = "jev_applied";
          routing.appliedTo = "start_args";
          if (selected.fallbackFrom)
            routing.fallbackFrom = selected.fallbackFrom;
          logAgyFallback(selected);
        } else routing.reason = "unsupported_profile";
      }
    } catch (error) {
      // 지원하는 effort가 없으면 기본값으로 시작하지 않고 실패한다(ADR-0049).
      if (error?.code === "unsupported-effort") throw error;
      routing.reason = "jev_or_resolver_failed";
    }
  }
  // 한쪽만 명시해도 쌍을 보존한다. 임의의 래퍼와 셸 명령은 안전하게 해석할 수 없다.
  if (
    routing.effectiveModel !== null ||
    routing.effectiveEffort !== null ||
    launcher !== cli
  ) {
    model = routing.effectiveModel ?? undefined;
    effort = routing.effectiveEffort ?? undefined;
    routing.source = "explicit";
    routing.reason =
      routing.effectiveModel !== null || routing.effectiveEffort !== null
        ? "explicit_model_effort_preserved"
        : "launcher_preserved";
    routing.appliedTo = null;
  }
  routing.effectiveModel = model ?? null;
  routing.effectiveEffort = effort ?? null;
  const target = session || leadSessionName(cwd, sessionRole);
  const name = leadDisplayName(role.trim());
  let mcpRecommendation;
  try {
    mcpRecommendation = await recommend(
      { cliType: cli, cwd, task },
      { refresh: true, timeoutMs: 500, jevOptions, ...recommendationOptions },
    );
  } catch {
    mcpRecommendation = {
      cli,
      status: "unavailable",
      recommendations: [],
      diagnostics: ["recommendation_failed"],
      applied: false,
    };
  }
  const summary = {
    cli,
    session: target,
    name,
    launcher,
    routing,
    mcpRecommendation,
  };
  let start;
  let startReturned = false;
  try {
    start = await runLive(
      [
        "start",
        "--cli",
        cli,
        "--session",
        target,
        "--name",
        name,
        "--launcher",
        launcher,
        "--cwd",
        resolve(cwd),
        "--role",
        sessionRole,
        "--human",
        "high",
        ...(task ? ["--task", task] : []),
        ...(layout ? ["--layout", layout] : []),
        ...(focus ? ["--focus"] : []),
        ...(model ? ["--model", model] : []),
        ...(effort ? ["--effort", effort] : []),
        ...(cli === "codex" && noBypassHookTrust
          ? ["--no-bypass-hook-trust"]
          : []),
      ],
      run,
    );
    startReturned = true;
  } finally {
    if (routing.enabled) {
      recordJevStat(
        {
          hook: "lead_model_selection",
          kind: "model_selection",
          source: routing.source,
          reason: startReturned ? routing.reason : "start_failed",
          selectionReason: routing.reason,
          recommendedProfile: routing.recommendedProfile,
          recommendedModel: routing.recommendedModel,
          recommendedEffort: routing.recommendedEffort,
          effectiveModel: routing.effectiveModel,
          effectiveEffort: routing.effectiveEffort,
          confidence: routing.confidence,
          appliedTo: startReturned ? routing.appliedTo : null,
          intervened: startReturned && routing.appliedTo === "start_args",
          startReady: Boolean(start?.ready),
          startStatus: startReturned ? "returned" : "threw",
        },
        jevOptions,
      );
    }
  }
  if (!start.ready) return { ok: false, ...summary, start };
  const markerEnv = {
    ...process.env,
    ...(modelOptions?.home ? { HOME: modelOptions.home } : {}),
    ...modelOptions?.env,
    ...jevOptions?.env,
    ...env,
  };
  writeLeadMarker(
    {
      role: role.trim(),
      name,
      session: target,
      paneId: start?.paneId ?? null,
      cli,
      sessionRole,
      cwd: resolve(cwd),
    },
    { env: markerEnv },
  );
  const recommendationContext = formatMcpRecommendation(mcpRecommendation, {
    audience: "lead",
  });
  const isSlashEntry = cli === "claude" && sessionRole === "lead";
  // Claude 슬래시 명령은 tmux 입력으로만 실행되고, Claude 안에서 호출해도 SendMessage 로 바뀌지 않게 한다.
  const ask = await runLive(
    [
      "ask",
      "--cli",
      cli,
      "--session",
      target,
      "--prompt",
      `${leadEntryPrompt(cli, role.trim(), sessionRole)}${isSlashEntry ? "" : recommendationContext}`,
      "--no-wait",
      ...(cli === "claude" ? ["--via-tmux"] : []),
    ],
    run,
  );
  // slash 인자는 역할만 받는다. 추천은 기존 busy 대기 계약을 쓰는 별도 입력으로 전달한다.
  if (isSlashEntry && ask.ok && recommendationContext) {
    const recommendationAsk = await runLive(
      [
        "ask",
        "--cli",
        cli,
        "--session",
        target,
        "--prompt",
        recommendationContext,
        "--no-wait",
        "--via-tmux",
      ],
      run,
    );
    return {
      ok: Boolean(recommendationAsk.ok),
      ...summary,
      start,
      ask,
      recommendationAsk,
    };
  }
  return { ok: Boolean(ask.ok), ...summary, start, ask };
}
