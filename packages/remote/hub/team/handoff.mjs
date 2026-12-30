import { judgeHandoffQuality } from "@triflux/core/hub/lib/jev-addon.mjs";

const STATUS_VALUES = ["ok", "partial", "failed"];
const LEAD_ACTION_VALUES = ["accept", "needs_read", "retry", "reassign"];
const CONFIDENCE_VALUES = ["high", "medium", "low"];
const RISK_VALUES = ["low", "med", "high"];
const ERROR_STAGE_VALUES = ["dispatch", "execution", "timeout"];
const YES_NO = ["yes", "no"];

const TOKEN_HARD_CAP = 150;
const HANDOFF_MARKER = "--- HANDOFF ---";

export const HANDOFF_INSTRUCTION_SHORT = `After completing, output this block at the end; this block must be the last thing you output:
--- HANDOFF ---
status: ok | partial | failed
lead_action: accept | needs_read | retry | reassign
verdict: <one sentence>
files_changed: <comma-separated repo-root relative paths or "none">
confidence: high | medium | low
Use ok only for a completed task supported by evidence. Cite the evidence or remaining gap in the verdict. A completed review can report defects.`;

function parseHandoff(rawText) {
  if (!rawText || typeof rawText !== "string") return null;

  // P1 fix: 마지막 HANDOFF 블록을 파싱 (프롬프트 에코로 인한 중복 마커 대응)
  const markerIdx = rawText.lastIndexOf(HANDOFF_MARKER);
  if (markerIdx === -1) return null;

  const blockStart = markerIdx + HANDOFF_MARKER.length;
  const rest = rawText.slice(blockStart);
  const endIdx = rest.indexOf("\n---");
  const block = endIdx === -1 ? rest : rest.slice(0, endIdx);

  const lines = block
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const parsed = {};

  for (const line of lines) {
    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;
    const key = line
      .slice(0, colonIdx)
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_");
    const value = line.slice(colonIdx + 1).trim();
    if (Object.hasOwn(parsed, key)) return null;
    if (key && value) parsed[key] = value;
  }

  if (parsed.files_changed) {
    if (/^(?:none|"none"|'none')$/i.test(parsed.files_changed)) {
      parsed.files_changed = [];
    } else {
      parsed.files_changed = parsed.files_changed
        .split(",")
        .map((f) => f.trim())
        .filter(Boolean);
      if (!parsed.files_changed.length) return null;
    }
  }

  return Object.keys(parsed).length > 0 ? parsed : null;
}

function estimateTokens(obj) {
  return Math.ceil(JSON.stringify(obj).length / 4);
}

function validateEnum(value, allowed) {
  if (!value) return null;
  const normalized = value.toLowerCase().trim();
  return allowed.includes(normalized) ? normalized : null;
}

// 문장을 다 이해할 수 없으므로 분명한 0건과 이미 고쳤다는 표현만 뺀다.
const RESOLVED_OUTCOMES = [
  /(?<![\d/])\b(?:no|0|zero|without(?: any)?)\s+(?:(?:tests?|checks?|lint|build)\s+)?(?:skip\w*|omit\w*|fail\w*|errors?)\b(?!\s*[:=]?\s*[^\s\p{L},.;()[]?\d)/giu,
  /\b(?:fail\w*|skip\w*|omit\w*|errors?)\s*[:=]\s*0\b(?![.,]\d|\s?[~-]\s?\d|\s+(?:pass|fail|skip)\w*\b(?!\s*[:=]))/giu,
  /(?<![\d/])0\s*(?:건|개)\s*(?:실패|생략|누락|건너뜀|스킵)(?!\s*[:=]?\s*[^\s\p{L},.;()[]?\d)/gu,
  /(?<!\d\s*(?:건|개)?\s*)(?:실패|생략|누락|건너뜀|스킵)\s*[:=]?\s*0\s*(?:건|개)/gu,
  /(?:실패|생략|누락|건너뛴|스킵)(?:한|된)?\s*(?:테스트|검사|항목)?\s*(?:은|는|이|가|도)?\s*없(?:음|이|다|었|습)/gu,
  /(?<!(?:\bnot|n['’]t|\bnever)\s+(?:\w+\s+)?)\bfixed\s+(?:(?:the|all|both|\d+)\s+)*(?:failing|failed)\s+(?:tests?|checks?|builds?)\b/giu,
  /실패(?:하던|했던|한)\s*(?:테스트|검사|빌드)\s*(?:\d+\s*(?:건|개))?(?:를|을)?\s*(?:고쳤|수정했|해결했)/gu,
  /실패\s*(?:경로|케이스|사례)\s*(?:테스트|검사)(?:를)?\s*추가/gu,
];
const OUTCOME =
  "(?:(?<![a-z])(?:pass(?:es|ed|ing)?|fail(?:s|ed|ing|ures?)?|skip(?:s|ped)?|errors?|cancell?ed|ignored|todo)(?![a-z])|통과|실패|생략|스킵|오류|에러|취소|무시)";
// "1,000", "0.5", "0 / 10", "0 of 10"의 일부를 건수로 읽지 않도록 뒤에 결과명이나 문장 부호가 올 때만 센다.
const RESULT_TOKENS = new RegExp(
  `${OUTCOME}|(?<![\\d/.~-] ?|\\d,)\\d{1,9}(?!\\d)(?: ?(?:건|개))?(?= ?(?:$|[,;).](?!\\d)|\\||(?:in |[([])\\d[\\d.]* ?(?:ms|s|sec|m|min)(?:$|[)\\],;|.])|${OUTCOME}))`,
  "giu",
);

// "통과 12건 실패 0건"과 "12 passed 0 failed"는 이름과 건수의 순서가 달라 쌍을 지은 뒤 0건을 뺀다.
// 쌍을 정규식 하나로 찾으면 반복되는 입력에서 멈추므로 토큰을 앞에서부터 한 번만 읽는다.
function dropZeroCounts(text) {
  const runs = [];
  let previous;
  for (const match of text.matchAll(RESULT_TOKENS)) {
    const token = {
      start: match.index,
      end: match.index + match[0].length,
      count: /^\d/u.test(match[0]) ? Number.parseInt(match[0], 10) : null,
    };
    const gap = previous && text.slice(previous.end, token.start);
    if (!previous || !/^ ?[:=,;|]? ?$/u.test(gap)) runs.push([[token]]);
    else if (
      /[,;|]/u.test(gap) ||
      (previous.count === null) === (token.count === null)
    )
      runs.at(-1).push([token]);
    else runs.at(-1).at(-1).push(token);
    previous = token;
  }

  let rest = "";
  let kept = 0;
  const unnamed = ([first, ...others]) =>
    first.count !== null && !others.length;
  for (const run of runs) {
    // "suites 0, pass 1"의 0처럼 결과명보다 먼저 나온 숫자는 다른 항목의 것이다.
    const segments = run.slice(run.findIndex((segment) => !unnamed(segment)));
    // "failed 0 of 10"처럼 요약이 아닌 숫자는 건드리지 않는다.
    const tokens = segments.flat();
    if (tokens.length < 3) continue;
    // 읽지 못한 숫자가 붙어 있거나 이름 없는 건수가 이어지면 앞뒤 쌍도 믿을 수 없다.
    const [start, end] = [tokens[0].start, tokens.at(-1).end];
    if (
      /\d[^\s,;|]? ?$/u.test(text.slice(Math.max(0, start - 3), start)) ||
      /^ ?[:=]? ?[^\s\p{L},.;([]?\d/u.test(text.slice(end, end + 5)) ||
      /^(?: ?(?:\([^()]{0,80}\)|\[[^[\]]{0,80}\]|in \d[\d.]* ?\p{L}+))?(?! ?in \d) ?(?:[,;|] ?)?(?:\p{L}+ ){0,2}\d/u.test(
        text.slice(end, end + 120),
      ) ||
      segments.some(unnamed)
    )
      continue;
    for (const segment of segments) {
      const odd = segment.length % 2;
      // 숫자로 시작해 숫자로 끝나거나 "이름=건수" 뒤에 이름이 남으면 짝을 정할 수 없다.
      if (
        odd &&
        (segment[0].count !== null ||
          /[:=]/u.test(text.slice(segment[0].start, segment.at(-1).end)))
      )
        continue;
      // 이름으로 시작해 이름으로 끝나면 첫 이름은 건수 없이 쓴 것이다.
      for (let i = odd; i < segment.length; i += 2) {
        const [first, second] = [segment[i], segment[i + 1]];
        if ((first.count ?? second.count) !== 0) continue;
        rest += `${text.slice(kept, first.start)} `;
        kept = second.end;
      }
    }
  }
  return rest + text.slice(kept);
}
const CHECK_NAME =
  /\b(?:\w*tests?|checks?|verification|\w*lint|build|typecheck|ci|jest|mocha|tsc|mypy|ruff|biome|pass(?:es|ed|ing)?|\d+\s+(?:failed|skipped))\b|테스트|검사|검증|빌드|린트|통과|\d\s*(?:건|개)\s*(?:실패|생략|스킵)/iu;
// "error handling"처럼 검사 결과가 아닌 말과 섞이므로 이 이름들은 1건 이상일 때만 결과로 본다.
const COUNTED_ERRORS =
  /(?<!\d|\bfix(?:ed|es)? (?:the )?)[1-9][\d,]* errors?\b(?! (?:handl|case|path|message|code))|\berrors? ?[:=]? ?[1-9]|(?:(?<!\d)[1-9][\d,]* ?(?:건|개)? ?(?:오류|에러)|(?:오류|에러) ?[:=]? ?[1-9]\d*(?!\d))(?! ?(?:건|개)?(?:를|을)? ?(?:수정|해결|고[쳤침]))/iu;
const COUNTED_UNFINISHED =
  /(?<!\d)[1-9][\d,]* (?:ignored|cancell?ed|todo)\b|\b(?:ignored|cancell?ed|todo) ?[:=]? ?[1-9]|(?<!\d)[1-9][\d,]* ?(?:건|개)? ?(?:취소|무시)|(?:취소|무시) ?[:=]? ?[1-9]/iu;
const CHECK_FAILED =
  /\bfail(?:s|ed|ing|ures?)?\b|(?:\bnot|n['’]t|\bnever)\s+(?:\w+\s+){0,3}pass|실패|미통과|통과(?:하|되)?지\s*(?:못|않)|통과\s*못|깨졌|깨짐/iu;
const CHECK_SKIPPED =
  /\b(?:skip(?:s|ped)?|omitted)\b|(?:\bnot|n['’]t|\bnever)\s+(?:been\s+)?(?:run|ran|executed?)\b|\bunable\s+to\s+(?:run|execute)\b|\b(?:untested|not\s+tested)\b|생략|스킵|건너(?:뛰|뛴|뜀|뛸)|미(?:실행|검증|확인)|(?:실행|돌리|검증|확인|테스트)(?:하)?지\s*(?:않|못)|(?:실행|검증|확인|테스트|검사|빌드)(?:은|는|을|를)?\s*(?:못|안)\s*(?:하|했|함|돌|됐|됨)|(?:못|안)\s*(?:돌|실행)/iu;
const CHECK_PASSED = /\bpass(?:es|ed|ing)?\b|통과/iu;

// 결론이 스스로 밝힌 검사 결과다. 잘못 채택하는 것보다 한 번 더 읽는 쪽이 싸서 실패나 생략이 하나라도
// 남으면 통과로 보지 않는다. 생략은 남은 일이라 실패보다 먼저 알린다.
export function reportedChecks(verdict) {
  // 지운 곳에 공백이 길게 남으면 \s*가 이어진 패턴이 느려진다.
  const oneSpace = (rest) => rest.replace(/\s+/gu, " ");
  const text = RESOLVED_OUTCOMES.reduce(
    (rest, pattern) => oneSpace(rest.replace(pattern, " ")),
    oneSpace(
      dropZeroCounts(
        // node:test가 항목마다 붙이는 표시는 구분자다.
        oneSpace(String(verdict ?? "")).replace(/(?:^| )[ℹ#] /gu, ", "),
      ),
    ),
  );
  if (!CHECK_NAME.test(verdict ?? "")) return "unreported";
  if (CHECK_SKIPPED.test(text) || COUNTED_UNFINISHED.test(text))
    return "skipped";
  if (CHECK_FAILED.test(text) || COUNTED_ERRORS.test(text)) return "failed";
  return CHECK_PASSED.test(text) ? "passed" : "unreported";
}

function validateHandoff(parsed, context = {}) {
  const warnings = [];
  const h = { ...parsed };

  const required = ["status", "lead_action", "verdict", "files_changed"];
  for (const key of required) {
    if (!h[key]) warnings.push(`missing required: ${key}`);
  }
  for (const [key, allowed] of [
    ["status", STATUS_VALUES],
    ["lead_action", LEAD_ACTION_VALUES],
    ["confidence", CONFIDENCE_VALUES],
    ["risk", RISK_VALUES],
    ["error_stage", ERROR_STAGE_VALUES],
    ["retryable", YES_NO],
    ["partial_output", YES_NO],
  ]) {
    if (!h[key]) continue;
    const value = validateEnum(h[key], allowed);
    if (value) h[key] = value;
    else {
      warnings.push(`${key}: invalid`);
      delete h[key];
    }
  }
  h.status ??= "partial";
  if (context.resultFile) h.detail = context.resultFile;
  if (context.role) h.task = context.role;
  if (context.headChanged) warnings.push("revision changed");
  if (context.exitCode !== 0 || context.matched === false) {
    if (h.status === "ok") warnings.push("execution not confirmed");
    if (context.exitCode != null && context.exitCode !== 0) h.status = "failed";
    else if (h.status === "ok") h.status = "partial";
    if (context.exitCode === 124) h.error_stage = "timeout";
  }
  if (
    context.resultAvailable === false ||
    h.partial_output === "yes" ||
    h.error_stage
  ) {
    if (h.status === "ok") h.status = "partial";
    warnings.push("incomplete result");
  }
  const actual = context.gitDiffFiles;
  const readOnly =
    context.readOnly ??
    [
      "code-reviewer",
      "quality-reviewer",
      "security-reviewer",
      "explore",
      "verifier",
      "qa-tester",
    ].includes(context.role);
  const checks = reportedChecks(h.verdict);
  if (h.lead_action === "accept") {
    if (h.status !== "ok") warnings.push("task incomplete");
    if (!Array.isArray(actual)) warnings.push("diff unavailable");
    else if (readOnly) {
      if (actual.length || h.files_changed?.length)
        warnings.push("read-only task changed files");
      // 실패를 찾아낸 검증은 끝난 일이지만, 검사를 건너뛴 검증은 끝나지 않았다.
      if (
        checks === "skipped" &&
        ["verifier", "test-engineer", "qa-tester"].includes(context.role)
      )
        warnings.push("verdict reports skipped checks");
    } else {
      const declared = new Set(h.files_changed);
      if (
        !actual.length ||
        declared.size !== actual.length ||
        actual.some((path) => !declared.has(path))
      ) {
        warnings.push("changed files missing or inconsistent");
      }
      if (checks === "failed" || checks === "skipped")
        warnings.push(`verdict reports ${checks} checks`);
      if (
        context.allowedFiles &&
        actual.some((path) => !context.allowedFiles.includes(path))
      ) {
        warnings.push("change outside assigned files");
      }
    }
  }
  h.files_changed ??= actual ?? [];

  const valid = warnings.length === 0;
  if (!valid) h.lead_action = "needs_read";
  else if (readOnly && h.lead_action === "accept") h.lead_action = "reviewed";
  const tokens = estimateTokens(h);
  if (tokens > TOKEN_HARD_CAP) {
    if (h.verdict && h.verdict.length > 80) {
      if (h.lead_action === "accept") h.lead_action = "needs_read";
      h.verdict = h.verdict.slice(0, 77) + "...";
    }
    if (Array.isArray(h.files_changed) && h.files_changed.length > 3) {
      const rest = h.files_changed.length - 3;
      h.files_changed = [...h.files_changed.slice(0, 3), `+${rest} more`];
    }
    warnings.push(
      `token cap exceeded (${tokens} > ${TOKEN_HARD_CAP}), trimmed`,
    );
  }

  return { handoff: h, valid, warnings };
}

function buildFallbackHandoff(exitCode, resultFile, cli, context = {}) {
  const ok = exitCode === 0;
  const filesChanged = Array.isArray(context.filesChanged)
    ? context.filesChanged.filter(Boolean)
    : [];
  return {
    status: ok ? "partial" : "failed",
    lead_action: "needs_read",
    task: "unknown",
    files_changed: filesChanged,
    verdict: `${cli || "worker"} missing HANDOFF (exit ${exitCode})`,
    confidence: "low",
    detail: resultFile || "none",
    ...(ok
      ? {}
      : {
          error_stage: exitCode === 124 ? "timeout" : "execution",
          retryable: exitCode === 124 ? "no" : "yes",
        }),
    _fallback: true,
  };
}

export function formatHandoffForLead(handoff) {
  const h = handoff;
  const files = Array.isArray(h.files_changed)
    ? h.files_changed.length > 0
      ? h.files_changed.join(", ")
      : "none"
    : h.files_changed || "none";

  const lines = [
    `[HANDOFF] status=${h.status || "?"} action=${h.lead_action || "?"} confidence=${h.confidence || "?"}`,
    `verdict: ${h.verdict || "(no verdict)"}`,
    `files: ${files}`,
    `detail: ${h.detail || "none"}`,
  ];

  if (h.status === "failed" || h.status === "partial") {
    const parts = [];
    if (h.error_stage) parts.push(`stage=${h.error_stage}`);
    if (h.retryable) parts.push(`retryable=${h.retryable}`);
    if (parts.length) lines.push(`error: ${parts.join(" ")}`);
  }

  return lines.join("\n");
}

export function processHandoff(rawText, context = {}) {
  const parsed = parseHandoff(rawText);

  if (!parsed) {
    const fb = buildFallbackHandoff(
      context.exitCode ?? 1,
      context.resultFile || "none",
      context.cli,
      { filesChanged: context.gitDiffFiles },
    );
    return {
      handoff: fb,
      formatted: formatHandoffForLead(fb),
      valid: false,
      warnings: ["HANDOFF block not found, using fallback"],
      fallback: true,
    };
  }

  const { handoff, valid, warnings } = validateHandoff(parsed, context);
  return {
    handoff,
    formatted: formatHandoffForLead(handoff),
    valid,
    warnings,
    fallback: false,
  };
}

/**
 * Jev 애드온이 활성화된 경우 인계 파일의 lead_action과 가짜 성공 여부를 보정한다.
 * 비활성 상태이거나 신뢰도 임계값 미만이면 processHandoff 결과를 그대로 반환한다.
 */
export async function processHandoffWithJev(
  rawText,
  context = {},
  jevOptions = {},
) {
  const base = processHandoff(rawText, context);
  // Jev는 채택 권고를 낮추기만 하므로 이미 낮은 결과는 다시 묻지 않는다.
  if (!base.valid || base.handoff.lead_action !== "accept") return base;
  const verdict = await judgeHandoffQuality(
    {
      rawText,
      handoff: base.handoff,
      exitCode: context.exitCode ?? 0,
      gitDiffFiles: context.gitDiffFiles,
      role: context.role,
      checks: reportedChecks(base.handoff.verdict),
    },
    jevOptions,
  );
  if (!verdict) return base;

  // 종료 코드와 변경 파일 대조를 통과한 결과를 메타데이터 판정만으로 다시 실행하지 않는다.
  const effectiveAction =
    verdict.leadAction === "accept" ? "accept" : "needs_read";

  const updatedHandoff = {
    ...base.handoff,
    lead_action: effectiveAction,
    _jev: {
      lead_action: verdict.leadAction,
      effective_lead_action: effectiveAction,
      confidence: verdict.confidence,
    },
  };
  const warnings = [...base.warnings];
  if (effectiveAction !== base.handoff.lead_action) {
    warnings.push(
      `jev overridden lead_action: ${base.handoff.lead_action} -> ${effectiveAction}`,
    );
  }
  return {
    ...base,
    handoff: updatedHandoff,
    formatted: formatHandoffForLead(updatedHandoff),
    warnings,
  };
}
