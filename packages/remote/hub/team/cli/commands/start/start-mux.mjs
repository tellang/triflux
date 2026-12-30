import { join } from "node:path";
import { resolveWorkerModel } from "../../../../../scripts/lib/agent-route-policy.mjs";
import { assignReviewSlots } from "../../../../../scripts/lib/vendor-priority-policy.mjs";
import { orchestrate } from "../../../orchestrator.mjs";
import {
  buildCliCommand,
  isReviewRole,
  resolveCli,
  startCliInPane,
} from "../../../pane.mjs";
import {
  attachSession,
  configureTeammateKeybindings,
  createSession,
  splitAttachToClient,
} from "../../../session.mjs";
import { BOLD, DIM, GREEN, RESET } from "../../../shared.mjs";
import { ok, warn } from "../../render.mjs";
import { toAgentId } from "../../services/member-selector.mjs";
import { PKG_ROOT } from "../../services/state-store.mjs";
import { buildTasks } from "../../services/task-model.mjs";

// 역할이나 모델을 지정한 워커만 모델을 정하고, 나머지는 CLI 설정을 그대로 쓴다.
export async function planMuxWorkers(
  { agents, subtasks, assigns = [], model, effort },
  // tmux 직접 실행은 권한 판정을 쓰지 않으므로 작업 본문을 외부로 보내지 않고 역할 기본값만 읽는다.
  resolveModel = (input) => resolveWorkerModel(input, { routing: null }),
) {
  const roles = agents.map((cli, index) => assigns[index]?.role || cli);
  const slots = assignReviewSlots(roles);
  return await Promise.all(
    agents.map(async (cli, index) => {
      const role = assigns[index]?.role || "";
      const workerModel = assigns[index]?.model ?? model;
      const workerEffort = assigns[index]?.effort ?? effort;
      // 리뷰 역할의 벤더와 모델은 라우터가 정한다.
      const selected =
        !isReviewRole(roles[index]) && (role || workerModel || workerEffort)
          ? await resolveModel({
              task: subtasks[index],
              agent: role || cli,
              cli: resolveCli(cli),
              model: workerModel || undefined,
              effort: workerEffort || undefined,
            })
          : null;
      return {
        cli,
        role,
        subtask: subtasks[index],
        reviewSlot: slots[index],
        oneShot: isReviewRole(roles[index]),
        command: buildCliCommand(
          isReviewRole(role) ? role : cli,
          undefined,
          selected ?? {},
        ),
      };
    }),
  );
}

export async function startMuxTeam({
  sessionId,
  task,
  lead,
  agents,
  subtasks,
  assigns,
  model,
  effort,
  layout,
  teammateMode,
}) {
  if (isReviewRole(lead))
    throw new Error(
      `${lead}는 한 번 실행하고 끝나는 역할이라 리드로 쓸 수 없습니다.`,
    );
  const workers = await planMuxWorkers({
    agents,
    subtasks,
    assigns,
    model,
    effort,
  });
  const paneCount = agents.length + 1;
  const effectiveLayout =
    paneCount <= 4 ? layout : layout === "Nx1" ? "Nx1" : "1xN";
  console.log(`  레이아웃: ${effectiveLayout} (${paneCount} panes)`);

  const session = createSession(sessionId, {
    layout: effectiveLayout,
    paneCount,
  });
  const leadTarget = session.panes[0];
  startCliInPane(leadTarget, buildCliCommand(lead));

  const members = [
    {
      role: "lead",
      name: "lead",
      cli: lead,
      pane: leadTarget,
      agentId: toAgentId(lead, leadTarget),
    },
  ];
  const assignments = [];
  for (let index = 0; index < workers.length; index += 1) {
    const { cli, role, subtask, reviewSlot, oneShot, command } = workers[index];
    const pane = session.panes[index + 1];
    startCliInPane(pane, command);
    const worker = {
      role: "worker",
      name: `${cli}-${index + 1}`,
      cli,
      pane,
      subtask,
      oneShot,
      agentId: toAgentId(cli, pane),
    };
    members.push(worker);
    assignments.push({ target: pane, cli, role, subtask, reviewSlot });
  }

  ok("CLI 초기화 대기 (3초)...");
  await new Promise((resolve) => setTimeout(resolve, 3000));
  const promptInjectionFailures = await orchestrate(sessionId, assignments, {
    teammateMode,
    lead: { target: leadTarget, cli: lead, task },
    onInjectionFailure(failure) {
      warn(
        `${failure.cli} ${failure.role} prompt 제출 실패 (${failure.target}): ${failure.message}`,
      );
    },
  });
  if (promptInjectionFailures.length === 0) {
    ok("리드/워커 프롬프트 주입 완료");
  } else {
    warn(
      `prompt 제출 실패 ${promptInjectionFailures.length}건 — 세션 상태에 기록함`,
    );
  }

  return {
    sessionName: sessionId,
    task,
    lead,
    agents,
    layout: effectiveLayout,
    teammateMode,
    startedAt: Date.now(),
    promptInjectionFailures,
    members,
    panes: Object.fromEntries(
      members.map((member) => [
        member.pane,
        {
          role: member.role,
          name: member.name,
          cli: member.cli,
          agentId: member.agentId,
          subtask: member.subtask || null,
        },
      ]),
    ),
    tasks: buildTasks(
      subtasks,
      members.filter((member) => member.role === "worker"),
    ),
    postSave() {
      const taskListCommand = `${process.execPath} ${join(PKG_ROOT, "bin", "triflux.mjs")} multi tasks`;
      configureTeammateKeybindings(sessionId, {
        taskListCommand,
      });
      console.log(`\n  ${GREEN}${BOLD}팀 세션 준비 완료${RESET}`);
      console.log(`  ${DIM}Shift+Down: 다음 팀메이트 전환${RESET}`);
      console.log(`  ${DIM}Shift+Tab / Shift+Left: 이전 팀메이트 전환${RESET}`);
      console.log(`  ${DIM}Escape: 현재 팀메이트 인터럽트${RESET}`);
      console.log(`  ${DIM}Ctrl+T: 태스크 목록${RESET}`);
      console.log(
        `  ${DIM}참고: Shift+Up은 Claude Code 미지원 (scroll-up 충돌). Shift+Tab 사용${RESET}`,
      );
      console.log(`  ${DIM}Ctrl+B → D: 세션 분리 (백그라운드)${RESET}\n`);
      if (process.stdout.isTTY && process.stdin.isTTY) attachSession(sessionId);
      else if (
        splitAttachToClient(sessionId, {
          targetPane: process.env.TMUX_PANE,
          tmuxEnv: process.env.TMUX,
        })
      ) {
        ok("non-TTY 환경: 바깥 tmux 클라이언트 창을 분할해 attach함");
        console.log(`  ${DIM}분할 pane에서 나가기: Ctrl+B → D${RESET}\n`);
      } else {
        warn("TTY 미지원 환경이라 자동 attach를 생략함");
        console.log(`  ${DIM}수동 연결: tfx multi attach${RESET}\n`);
      }
    },
  };
}
