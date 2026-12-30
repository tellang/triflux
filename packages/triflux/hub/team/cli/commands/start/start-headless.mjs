import {
  normalizeHeadlessRole,
  resolveCliType,
  resolveHeadlessDisplayName,
  runHeadlessInteractive,
} from "../../../headless.mjs";
import { AMBER, DIM, GREEN, RESET } from "../../../shared.mjs";
import { ok } from "../../render.mjs";
import { clearTeamState, saveTeamState } from "../../services/state-store.mjs";
import { buildTasks } from "../../services/task-model.mjs";

export function buildHeadlessAssignments({
  agents = [],
  subtasks = [],
  assigns = [],
  mcpProfile,
  model,
  effort,
  cwd,
} = {}) {
  // --assign이 있으면 그것을 사용, 없으면 agents+subtasks 조합
  return assigns && assigns.length > 0
    ? assigns.map((a, i) => {
        const paneName = `worker-${i + 1}`;
        return {
          cli: resolveCliType(a.cli),
          prompt: a.prompt,
          displayName: resolveHeadlessDisplayName(a, paneName),
          role: normalizeHeadlessRole(a.role),
          mcp: mcpProfile,
          model: a.model ?? model,
          effort: a.effort ?? effort,
          profile: a.profile,
          readOnly: a.readOnly,
          allowedFiles: a.allowedFiles,
          cwd,
        };
      })
    : subtasks.map((subtask, i) => {
        const paneName = `worker-${i + 1}`;
        return {
          cli: resolveCliType(agents[i] || agents[0]),
          prompt: subtask,
          displayName: paneName,
          role: "",
          mcp: mcpProfile,
          model,
          effort,
          cwd,
        };
      });
}

export async function startHeadlessTeam({
  sessionId,
  task,
  lead,
  agents,
  subtasks,
  layout,
  assigns,
  autoAttach,
  progressive,
  timeoutSec,
  verbose,
  mcpProfile,
  model,
  effort,
  cwd,
  nativeBridge,
  nativeBridgeMode,
  _deps = {},
}) {
  const assignments = buildHeadlessAssignments({
    agents,
    subtasks,
    assigns,
    mcpProfile,
    model,
    effort,
    cwd,
  });

  const state = {
    sessionId,
    sessionName: sessionId,
    task,
    lead,
    agents: assignments.map((assignment) => assignment.cli),
    layout,
    teammateMode: "headless",
    ownerPid: process.pid,
    startedAt: Date.now(),
    members: assignments.map((assignment, index) => ({
      role: "worker",
      name: `worker-${index + 1}`,
      cli: assignment.cli,
      pane: "",
      subtask: assignment.prompt,
    })),
  };
  state.tasks = buildTasks(
    assignments.map((assignment) => assignment.prompt),
    state.members,
  );
  saveTeamState(state, sessionId);
  ok(`headless ${assignments.length}워커 시작`);
  if (nativeBridge) {
    process.stderr.write(
      `[headless] Claude native bridge mode: ${nativeBridgeMode || "agents"}\n`,
    );
  }

  // macOS/Linux 는 claude agents 행이 관전 창이라 호출자 tmux 창을 나누지 않는다.
  // Windows 는 그 행이 없어 WT 탭 attach 를 켠다 (ADR-0040).
  const platform = _deps.platform || process.platform;
  const effectiveAutoAttach = autoAttach ?? platform === "win32";
  if (effectiveAutoAttach && platform !== "win32" && process.env.TMUX_PANE) {
    ok(
      "--auto-attach: 호출자 tmux 창을 아래로 30% 나눠 워커 방에 attach 함 (끄기: --no-auto-attach)",
    );
  }

  let handle;
  try {
    const run = _deps.runHeadlessInteractive || runHeadlessInteractive;
    handle = await run(sessionId, assignments, {
      timeoutSec: timeoutSec || 900,
      layout,
      autoAttach: effectiveAutoAttach,
      leadPane: process.env.TMUX_PANE,
      leadTmux: process.env.TMUX,
      progressive: progressive !== false,
      nativeBridge,
      nativeBridgeMode,
      progressIntervalSec: verbose ? 10 : 0,
      onProgress(event) {
        if (event.type === "session_created") {
          state.sessionName = event.sessionName;
          saveTeamState(state, sessionId);
        }
        if (verbose) {
          if (event.type === "session_created") {
            console.log(`  ${DIM}세션: ${event.sessionName}${RESET}`);
          } else if (event.type === "worker_added") {
            console.log(`  ${DIM}[+] ${event.paneTitle}${RESET}`);
          } else if (event.type === "dispatched") {
            console.log(
              `  ${DIM}[${event.paneName}] ${event.cli} dispatch${RESET}`,
            );
          } else if (event.type === "progress") {
            const last =
              (event.snapshot || "")
                .split("\n")
                .filter((l) => l.trim())
                .pop() || "";
            if (last)
              console.log(
                `  ${DIM}[${event.paneName}] ${last.slice(0, 60)}${RESET}`,
              );
          } else if (event.type === "completed") {
            const icon =
              event.matched && event.exitCode === 0
                ? `${GREEN}✓${RESET}`
                : `${AMBER}✗${RESET}`;
            console.log(
              `  ${icon} [${event.paneName}] ${event.cli} exit=${event.exitCode}${event.sessionDead ? " (dead)" : ""}`,
            );
          }
        }
      },
    });

    const results = handle.results;
    const succeeded = results.filter((r) => r.matched && r.exitCode === 0);
    const failed = results.filter((r) => !r.matched || r.exitCode !== 0);

    ok(
      `헤드리스 프로세스 종료: ${succeeded.length}성공 / ${failed.length}실패 / ${results.length}전체`,
    );
    // background task가 이 완료 마커로 결과 회수 시점을 판단한다.
    console.log(
      `=== HEADLESS_COMPLETE succeeded=${succeeded.length} failed=${failed.length} total=${results.length} ===`,
    );
    const accepted = results.filter(
      (r) => r.handoffValid && r.handoff?.lead_action === "accept",
    ).length;
    const reviewed = results.filter(
      (r) => r.handoffValid && r.handoff?.lead_action === "reviewed",
    ).length;
    console.log(
      `  변경 채택 권고 ${accepted}건, 읽기 전용 결과 수신 ${reviewed}건, 확인 필요 ${results.length - accepted - reviewed}건`,
    );
    if (handle.review) {
      const { author, vendors, independentVendors, unconfirmed } =
        handle.review;
      console.log(
        `  리뷰 완료 벤더: ${vendors.join(", ") || "없음"}, 작성 벤더(${author ?? "미지정"}) 제외 ${independentVendors ?? "미확인"}${unconfirmed.length ? `, 확인 못한 리뷰어: ${unconfirmed.join(", ")}` : ""}`,
      );
    }
    if (handle.resultsIndexPath)
      console.log(`  ${DIM}결과 색인: ${handle.resultsIndexPath}${RESET}`);

    if (failed.length > 0) {
      for (const r of failed)
        console.log(
          `  ${AMBER}✗${RESET} ${r.paneName} (${r.cli}) exit=${r.exitCode}`,
        );
    }

    for (const r of results) {
      const icon =
        r.matched && r.exitCode === 0
          ? `${GREEN}✓${RESET}`
          : `${AMBER}✗${RESET}`;
      if (r.handoffFormatted) {
        const tag = r.handoffFallback ? `${DIM}(fallback)${RESET}` : "";
        console.log(`  ${icon} ${r.paneName} ${tag}`);
        for (const line of r.handoffFormatted.split("\n")) {
          console.log(`    ${DIM}${line}${RESET}`);
        }
      } else {
        if (r.resultFile)
          console.log(`  ${icon} ${r.paneName}: ${r.resultFile}`);
      }
    }

    if (verbose) {
      for (const r of results) {
        if (r.output) {
          const preview =
            r.output.length > 200 ? `${r.output.slice(0, 200)}…` : r.output;
          console.log(
            `\n  ${DIM}── ${r.paneName} (${r.cli}${r.role ? `, ${r.role}` : ""}) ──${RESET}`,
          );
          console.log(`  ${preview}`);
        }
      }
    }
  } finally {
    try {
      handle?.kill();
    } finally {
      clearTeamState(sessionId);
      console.log(`\n  ${DIM}세션 정리 완료.${RESET}\n`);
    }
  }
}
