#!/usr/bin/env node

import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { resolveHudCliVisibility } from "./cli-policy.mjs";
import {
  bold,
  claudeOrange,
  codexWhite,
  DIM,
  dim,
  geminiBlue,
  RESET,
  yellow,
} from "./colors.mjs";
import {
  ANTIGRAVITY_REFRESH_FLAG,
  BAND_ALL_TTL_MS,
  BAND_FLAG,
  BAND_HEADER,
  CLAUDE_BAND_MARKER_DIR,
  CLAUDE_BAND_MARKER_TTL_MS,
  CLAUDE_REFRESH_FLAG,
  CODEX_REFRESH_FLAG,
  getCodexAuthPath,
  getCodexHome,
  STATUSLINE_RESERVE_COLS,
} from "./constants.mjs";
import { buildContextUsageView } from "./context-monitor.mjs";
import {
  getAntigravityAccountLabel,
  getAntigravityAuthKind,
  readAntigravityQuotaSnapshot,
  refreshAntigravityQuotaCache,
  scheduleAntigravityQuotaRefresh,
} from "./providers/antigravity.mjs";
import {
  fetchClaudeUsage,
  getClaudeEmail,
  readClaudeUsageSnapshot,
  scheduleClaudeUsageRefresh,
} from "./providers/claude.mjs";
import {
  getCodexEmail,
  readCodexRateLimitSnapshot,
  refreshCodexRateLimitsCache,
  scheduleCodexRateLimitRefresh,
} from "./providers/codex.mjs";
import {
  getClaudeRows,
  getMicroLine,
  getProviderRow,
  renderAlignedRows,
} from "./renderers.mjs";
import { recordAgyContext, sessionStatus } from "./session-status.mjs";
import { selectTier } from "./terminal.mjs";
import {
  formatTimeCell,
  formatTimeCellDH,
  readStdinJson,
  stripAnsi,
} from "./utils.mjs";

async function main() {
  if (process.argv.includes(CLAUDE_REFRESH_FLAG)) {
    await fetchClaudeUsage(true);
    return;
  }
  if (process.argv.includes(CODEX_REFRESH_FLAG)) {
    await refreshCodexRateLimitsCache();
    return;
  }
  if (process.argv.includes(ANTIGRAVITY_REFRESH_FLAG)) {
    await refreshAntigravityQuotaCache();
    return;
  }

  // --band: triflux mods 가 입력창 위에 그릴 줄을 만든다. statusLine 은 band 가 다 그리는 세션에서 비운다.
  const bandMode = process.argv.includes(BAND_FLAG);
  const stdin = await readStdinJson();
  // agy statusLine 은 같은 HUD 를 호출하되 product 로 자신을 밝히고 터미널 폭을 직접 넘긴다.
  const agySession = stdin?.product === "antigravity";
  const codexSession = stdin?.product === "codex";
  const cacheOnly = process.argv.includes("--cache-only");
  const status = await sessionStatus(stdin);
  recordAgyContext(stdin);
  const currentMarker = agySession ? "a" : codexSession ? "x" : "c";
  const jevMarker = codexSession ? "c" : "x";
  if (agySession || codexSession) {
    if (stdin.terminal_width > 0)
      process.env.COLUMNS = String(stdin.terminal_width);
  } else {
    // Claude statusLine 기본 양옆 여백만 남긴다. 알림 폭은 엔진이 관리한다.
    // 여백을 빼고 40칸이 안 남는 화면은 기존 축소 단계를 따른다.
    const reserved = Number(process.env.COLUMNS) - STATUSLINE_RESERVE_COLS;
    if (!bandMode && Number.isFinite(reserved) && reserved >= 40)
      process.env.COLUMNS = String(reserved);
  }
  const bandState = bandMode ? "none" : readBandState(stdin?.session_id);
  if (bandState === "all") return;
  // Claude Code 가 넘긴 세션 사용량이 있으면 Claude API 를 따로 조회하지 않는다.
  const stdinClaudeUsage = claudeUsageFromStdin(stdin);

  const { showCodex, antigravityAllowed } = resolveHudCliVisibility();
  const claudeUsageSnapshot = readClaudeUsageSnapshot();
  const codexSnapshot = readCodexRateLimitSnapshot();
  const antigravitySnapshot = antigravityAllowed
    ? readAntigravityQuotaSnapshot()
    : null;
  if (!cacheOnly && antigravitySnapshot?.shouldRefresh)
    scheduleAntigravityQuotaRefresh();
  // 설정이 없는 홈에서는 갱신 프로세스를 시작하지 않는다.
  if (
    !cacheOnly &&
    !stdinClaudeUsage &&
    claudeUsageSnapshot.shouldRefresh &&
    existsSync(join(homedir(), ".claude"))
  ) {
    scheduleClaudeUsageRefresh();
  }
  if (
    !cacheOnly &&
    showCodex &&
    codexSnapshot.shouldRefresh &&
    existsSync(getCodexHome())
  ) {
    scheduleCodexRateLimitRefresh();
  }

  const contextView = buildContextUsageView(stdin);
  const claudeUsage =
    stdinClaudeUsage ??
    (claudeUsageSnapshot.data
      ? { ...claudeUsageSnapshot.data, stale: claudeUsageSnapshot.isStale }
      : null);
  const codexBuckets = codexSnapshot.buckets;
  const antigravityQuota = antigravityAllowed
    ? { ...antigravitySnapshot?.data, auth: getAntigravityAuthKind() }
    : null;
  const currentTier = selectTier();
  // 회색은 로그인 안 된 경우에만 쓴다. 로그인 상태의 조회 공백은 --% 로만 보인다.
  const codexLoggedOut =
    showCodex && !codexBuckets && !existsSync(getCodexAuthPath());
  if (currentTier === "nano") {
    const microLine = getMicroLine(contextView, claudeUsage, codexBuckets, {
      showCodex,
      codexLoggedOut,
      showAntigravity: antigravityAllowed,
      antigravityQuota,
      sessionStatus: status,
      currentMarker,
      jevMarker,
    });
    const header = bandMode ? `${BAND_HEADER}\n` : "";
    process.stdout.write(`${header}\x1b[0m${microLine}\n`);
    return;
  }

  const rows =
    bandState === "claude"
      ? []
      : getClaudeRows(currentTier, null, claudeUsage, {
          accountName: getClaudeEmail(),
          promptCache: stdin?.prompt_cache,
        });
  let codexRowIndex = -1;
  if (showCodex) {
    codexRowIndex = rows.length;
    rows.push(
      getProviderRow(
        currentTier,
        "codex",
        "x",
        codexWhite,
        codexBuckets ? { type: "codex", buckets: codexBuckets } : null,
        getCodexEmail(),
        { promptCache: codexSnapshot.promptCache, loggedOut: codexLoggedOut },
      ),
    );
  }
  if (antigravityAllowed) {
    rows.push(
      getProviderRow(
        currentTier,
        "antigravity",
        "a",
        geminiBlue,
        antigravityQuota,
        getAntigravityAccountLabel(),
      ),
    );
  }

  for (const row of rows) {
    const marker = stripAnsi(row.prefix);
    const isCurrent = marker === `${currentMarker}:`;
    const extra = isCurrent
      ? status.context
      : marker === `${jevMarker}:`
        ? status.jev
        : "";
    // 오른쪽 칸은 끝부터 잘리므로 승인 대기를 맨 앞에 둔다.
    const approval =
      isCurrent && status.approvalPending ? yellow("approval") : "";
    if (approval || extra)
      row.right = [approval, row.right, extra].filter(Boolean).join(" ");
  }
  const outputLines = renderAlignedRows(rows);
  if (outputLines[codexRowIndex] != null && codexLoggedOut) {
    outputLines[codexRowIndex] = `${DIM}${outputLines[codexRowIndex]}${RESET}`;
  }
  // 알림 배너와 TUI 스타일이 HUD 내용에 겹치지 않도록 한다. band 는 자기 자리에 그리니 띄우지 않는다.
  // agy 는 statusLine.padding 이 같은 역할을 한다.
  const leadingBreaks =
    bandMode || agySession || codexSession
      ? ""
      : contextView.percent >= 85
        ? "\n\n"
        : "\n";
  const resetLines = outputLines.map((line) => `\x1b[0m${line}`);
  // band 는 첫 줄 표지로 이 HUD 가 --band 를 아는지 확인한다.
  const header = bandMode ? `${BAND_HEADER}\n` : "";
  process.stdout.write(`${header}${leadingBreaks}${resetLines.join("\n")}\n`);
}

main().catch(() => {
  process.stdout.write(
    `\x1b[0m${bold(claudeOrange("c"))}: ${dim(`5h:--% ${formatTimeCell("")} 1w:--% ${formatTimeCellDH("")} | ctx:--`)}\n`,
  );
});

// 입력창 위 band 가 무엇을 그리는지: "all" 은 모든 행, "claude" 는 c 행만(10.56.0 mods), "none" 은 없음.
// band 위치를 statusline 으로 고른 세션은 표식에 "off" 를 쓴다.
function readBandState(sessionId) {
  if (!sessionId) return "none";
  try {
    const marker = join(CLAUDE_BAND_MARKER_DIR, sessionId);
    const content = readFileSync(marker, "utf8").trim();
    if (content === "off") return "none";
    const age = Date.now() - statSync(marker).mtimeMs;
    // all 표식은 band 가 1분마다 다시 쓴다. band 가 멈추면 짧게 끊어 statusLine 이 다시 그린다.
    if (content.startsWith("all:"))
      return age < BAND_ALL_TTL_MS ? "all" : "none";
    return age < CLAUDE_BAND_MARKER_TTL_MS ? "claude" : "none";
  } catch {
    return "none";
  }
}

// statusLine 입력의 rate_limits(Claude Code 2.1.251+, Pro/Max 와 gateway)를 HUD 의 Claude 사용량 형식으로 바꾼다.
// 10.57.0 mods 가 넘기던 claude_rate_limits 배열도 받는다.
function claudeUsageFromStdin(stdin) {
  const windows = {};
  const limits = stdin?.rate_limits;
  if (limits && typeof limits === "object" && !Array.isArray(limits)) {
    for (const kind of ["five_hour", "seven_day", "spend_limit"]) {
      const w = limits[kind];
      if (w)
        windows[kind] = { percent: w.used_percentage, resetsAt: w.resets_at };
    }
  } else if (Array.isArray(stdin?.claude_rate_limits)) {
    for (const w of stdin.claude_rate_limits)
      if (w?.kind)
        windows[w.kind] = { percent: w.percentUsed, resetsAt: w.resetsAt };
  }
  const {
    five_hour: fiveHour,
    seven_day: weekly,
    spend_limit: spendLimit,
  } = windows;
  if (!fiveHour && !weekly && !spendLimit) return null;
  const percent = (w) =>
    Number.isFinite(w?.percent) ? Math.round(w.percent) : null;
  return {
    fiveHourPercent: percent(fiveHour),
    weeklyPercent: percent(weekly),
    fiveHourResetsAt: fiveHour?.resetsAt || null,
    weeklyResetsAt: weekly?.resetsAt || null,
    spendLimitPercent: percent(spendLimit),
  };
}
