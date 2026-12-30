import { injectPrompt as defaultInjectPrompt, isReviewRole } from "./pane.mjs";

export function buildLeadPrompt(taskDescription, config) {
  const { agentId, teammateMode = "tmux", workers = [] } = config;

  const roster =
    workers
      .map((w, i) => `${i + 1}. ${w.agentId} (${w.cli}): ${w.subtask}`)
      .join("\n") || "- (워커 없음)";

  const workerIds = workers.map((w) => w.agentId).join(", ");

  return `리드 에이전트: ${agentId}

목표: ${taskDescription}
모드: ${teammateMode}

워커:
${roster}

규칙:
- 가능한 짧고 핵심만 지시/요약(토큰 절약)
- 모든 워커의 결과와 출력 파일을 확인하고 통합한다. 무응답 워커는 상태를 보고하고 중단한다.
- 워커 완료 보고는 2KB 이하 압축 요약으로 받고, 대용량 원본 출력 파일은 목차나 필요한 줄 범위만 골라 읽는다.
- 증거(커밋/테스트/파일) 없는 완료 주장은 통합하지 말고 해당 워커에 redo 를 지시하라.

워커 ID: ${workerIds || "(없음)"}
지금 즉시 워커를 배정하고 병렬 진행을 관리하라.`;
}

export function buildPrompt(subtask, config) {
  const { cli, agentId, role } = config;

  return `워커: ${agentId} (${cli})${role ? `\n역할: ${role}` : ""}
작업: ${subtask}

필수 규칙:
1) 간결하게 작업(불필요한 장문 설명 금지)
2) 완료 시 변경 파일, 검증 결과와 출력 파일 경로를 2KB 이하 핵심 요약으로 보고한다

지금 작업을 시작하라.`;
}

export async function orchestrate(sessionName, assignments, opts = {}) {
  const {
    lead = null,
    teammateMode = "tmux",
    injectPrompt = defaultInjectPrompt,
    onInjectionFailure,
  } = opts;
  const failures = [];

  function recordInjectionFailure(target, cli, role, error) {
    const failure = {
      target,
      cli: cli || "unknown",
      role,
      message: String(error?.message || error || "prompt submission failed"),
    };
    failures.push(failure);
    try {
      onInjectionFailure?.(failure);
    } catch {
      // 실패 보고가 나머지 pane 주입을 멈추면 안 된다.
    }
  }

  const workers = assignments.map((assignment) => ({
    ...assignment,
    agentId: `${assignment.cli}-${assignment.target.split(".").pop()}`,
  }));

  if (lead?.target) {
    const leadAgentId = `${lead.cli || "claude"}-${lead.target.split(".").pop()}`;
    const leadPrompt = buildLeadPrompt(lead.task || "팀 작업 조율", {
      agentId: leadAgentId,
      teammateMode,
      workers: workers.map((w) => ({
        agentId: w.agentId,
        cli: w.cli,
        subtask: w.subtask,
      })),
    });
    try {
      injectPrompt(lead.target, leadPrompt, {
        useFileRef: true,
        cli: lead.cli,
      });
    } catch (error) {
      recordInjectionFailure(lead.target, lead.cli, "lead", error);
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  for (const worker of workers) {
    const prompt = buildPrompt(worker.subtask, {
      cli: worker.cli,
      agentId: worker.agentId,
      role: worker.role,
      sessionName,
    });
    try {
      injectPrompt(worker.target, prompt, {
        useFileRef: true,
        // 리뷰 역할은 작성 벤더를 피해 고르도록 CLI 대신 라우터로 실행한다.
        cli: isReviewRole(worker.role) ? worker.role : worker.cli,
        ...(worker.reviewSlot === undefined
          ? {}
          : { reviewSlot: worker.reviewSlot }),
      });
    } catch (error) {
      recordInjectionFailure(worker.target, worker.cli, "worker", error);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return failures;
}
