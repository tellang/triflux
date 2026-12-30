import { AMBER, BOLD, DIM, RESET, WHITE } from "../../../shared.mjs";
import { fail } from "../../render.mjs";
import {
  ensureTmuxOrExit,
  normalizeTeammateMode,
} from "../../services/runtime-mode.mjs";
import { saveTeamState } from "../../services/state-store.mjs";
import { parseTeamArgs } from "./parse-args.mjs";
import { startHeadlessTeam } from "./start-headless.mjs";
import { startMuxTeam } from "./start-mux.mjs";

function printStartUsage() {
  console.log(`\n  ${AMBER}${BOLD}⬡ tfx multi${RESET}\n`);
  console.log(`  사용법: ${WHITE}tfx multi "작업 설명"${RESET}`);
  console.log(
    `          ${WHITE}tfx multi --agents codex --lead claude "작업"${RESET}`,
  );
  console.log(
    `          ${WHITE}tfx multi --teammate-mode headless "작업"${RESET} ${DIM}(headless workers)${RESET}`,
  );
}

function printWorkerPreview(agents, subtasks, assigns) {
  for (let index = 0; index < subtasks.length; index += 1) {
    const preview =
      subtasks[index].length > 44
        ? `${subtasks[index].slice(0, 44)}…`
        : subtasks[index];
    const role = assigns[index]?.role ? ` ${assigns[index].role}` : "";
    console.log(
      `    ${DIM}[${agents[index]}-${index + 1}${role}] ${preview}${RESET}`,
    );
  }
  console.log("");
}

export function resolveTeamWorkers({ agents, task, assigns = [] }) {
  if (assigns.length > 0) {
    return {
      agents: assigns.map((assign) => assign.cli),
      subtasks: assigns.map((assign) => assign.prompt),
    };
  }
  // 원문을 문장 부호로 나누거나 남는 워커에게 다시 주면 같은 작업이 여러 번 실행된다.
  if (agents.length > 1)
    throw new Error(
      `작업 하나에 워커 ${agents.length}명을 지정했습니다. 워커마다 --assign 'cli:작업:역할'로 맡길 일을 적으세요. 같은 작업을 각자 시키려면 같은 내용을 반복해서 적습니다.`,
    );
  return { agents, subtasks: [task] };
}

export async function teamStart(args = []) {
  const {
    agents: requestedAgents,
    lead,
    layout,
    teammateMode,
    task: rawTask,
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
    nativeBridgeUiOptOut,
  } = parseTeamArgs(args);
  // --assign 사용 시 task를 자동 생성
  const task =
    rawTask ||
    (assigns.length > 0 ? assigns.map((a) => a.prompt).join(" + ") : "");
  if (!task) return printStartUsage();
  const { agents, subtasks } = resolveTeamWorkers({
    agents: requestedAgents,
    task,
    assigns,
  });

  const effectiveMode = normalizeTeammateMode(teammateMode);
  // headless 워커도 tmux 방에서 돈다. 방이 없으면 claude agents 행도 열 수 없다.
  ensureTmuxOrExit();
  const effectiveNativeBridge =
    effectiveMode === "headless" && !nativeBridgeUiOptOut ? true : nativeBridge;

  console.log(`\n  ${AMBER}${BOLD}⬡ tfx multi${RESET}\n`);

  const sessionId = `tfx-multi-${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 6)}`;

  console.log(`  세션:  ${WHITE}${sessionId}${RESET}`);
  console.log(`  모드:  ${effectiveMode}`);
  console.log(`  리드:  ${AMBER}${lead}${RESET}`);
  console.log(
    `  워커:  ${agents.map((agent) => `${AMBER}${agent}${RESET}`).join(", ")}`,
  );
  printWorkerPreview(agents, subtasks, assigns);

  if (effectiveMode === "headless") {
    return startHeadlessTeam({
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
      nativeBridge: effectiveNativeBridge,
      nativeBridgeMode,
    });
  }

  const state = await startMuxTeam({
    sessionId,
    task,
    lead,
    agents,
    subtasks,
    assigns,
    model,
    effort,
    layout,
    teammateMode: effectiveMode,
  });

  if (!state) return fail("팀 세션 시작 실패");
  state.sessionId = sessionId;
  saveTeamState(state, sessionId);
  if (typeof state.postSave === "function") state.postSave();
}
