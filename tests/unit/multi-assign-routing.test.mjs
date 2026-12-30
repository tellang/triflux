import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveTeamWorkers } from "../../hub/team/cli/commands/start/index.mjs";
import { parseTeamArgs } from "../../hub/team/cli/commands/start/parse-args.mjs";
import {
  planMuxWorkers,
  startMuxTeam,
} from "../../hub/team/cli/commands/start/start-mux.mjs";
import { assertConversational } from "../../hub/team/cli/services/member-selector.mjs";

describe("multi --assign worker routing", () => {
  const prompt = "Claude Code(Anthropic CLI, 2026-10 기준) 조사";

  it("parses document-specialist separately from prompt-internal colons", () => {
    const parsed = parseTeamArgs([
      "--teammate-mode",
      "tmux",
      "--assign",
      `codex:범위: ${prompt}:document-specialist`,
    ]);

    assert.deepEqual(parsed.assigns, [
      { cli: "codex", prompt: `범위: ${prompt}`, role: "document-specialist" },
    ]);
  });

  it("uses assign order and duplicate CLIs instead of agents or task", () => {
    const parsed = parseTeamArgs([
      "--teammate-mode",
      "tmux",
      "--agents",
      "antigravity,claude",
      "--assign",
      `codex:${prompt}:document-specialist`,
      "--assign",
      "codex:구현 + 검증, 문서\n정리:executor",
      "다른 작업, 분할 대상",
    ]);

    assert.deepEqual(resolveTeamWorkers(parsed), {
      agents: ["codex", "codex"],
      subtasks: [prompt, "구현 + 검증, 문서\n정리"],
    });
  });

  it("작업 하나는 문장 부호가 있어도 나누지 않고 워커 하나에 준다", () => {
    const task = "구현, 검증 + 문서\n그리고 정리";
    assert.deepEqual(resolveTeamWorkers(parseTeamArgs([task])), {
      agents: ["codex"],
      subtasks: [task],
    });
  });

  it("작업 하나에 워커를 여럿 지정하면 같은 작업을 나눠 주지 않고 거부한다", () => {
    assert.throws(
      () =>
        resolveTeamWorkers(
          parseTeamArgs(["--agents", "codex,antigravity", "구현, 검증"]),
        ),
      /--assign/,
    );
  });

  it("본문 끝의 역할 이름은 빈 역할을 적으면 본문으로 남는다", () => {
    const { assigns } = parseTeamArgs([
      "--assign",
      "codex:담당: executor:",
      "--assign",
      "codex:끝에 콜론이 있는 문장:",
      "--assign",
      "codex:조사:researcher",
      "--assign",
      "codex:확인 https://github.com/o/r/issues?q=is:open+label:triage",
      "--assign",
      "codex:확인 https://github.com/o/r/pull/1:code-reviewer",
      "--assign",
      "codex:Check the login button aria-label:security-reviewer",
    ]);
    assert.deepEqual(assigns, [
      { cli: "codex", prompt: "담당: executor", role: "" },
      { cli: "codex", prompt: "끝에 콜론이 있는 문장:", role: "" },
      { cli: "codex", prompt: "조사", role: "researcher" },
      {
        cli: "codex",
        prompt: "확인 https://github.com/o/r/issues?q=is:open+label:triage",
        role: "",
      },
      {
        cli: "codex",
        prompt: "확인 https://github.com/o/r/pull/1",
        role: "code-reviewer",
      },
      {
        cli: "codex",
        prompt: "Check the login button aria-label",
        role: "security-reviewer",
      },
    ]);
  });

  it("tmux 워커도 역할의 모델로 시작하고 리뷰어는 순번을 받아 라우터로 간다", async () => {
    const workers = await planMuxWorkers(
      {
        agents: ["codex", "claude", "antigravity", "codex"],
        subtasks: ["a", "b", "c", "d"],
        assigns: [
          { role: "executor" },
          { role: "code-reviewer" },
          { role: "quality-reviewer" },
          { role: "" },
        ],
      },
      async ({ agent, cli }) => ({ model: `${agent}-${cli}`, effort: "high" }),
    );
    assert.match(workers[0].command, /--model 'executor-codex'/);
    assert.match(workers[0].command, /model_reasoning_effort="high"/);
    assert.deepEqual(
      workers.map(({ reviewSlot }) => reviewSlot),
      [undefined, 0, 1, undefined],
    );
    assert.deepEqual([workers[1].command, workers[2].command], ["", ""]);
    assert.doesNotMatch(workers[3].command, /--model/);
    assert.deepEqual(
      workers.map(({ oneShot }) => oneShot),
      [false, true, true, false],
    );
    await assert.rejects(
      startMuxTeam({ lead: "security-reviewer", agents: [], subtasks: [] }),
      /리드로 쓸 수 없습니다/,
    );
    // 끝난 리뷰 pane에는 셸만 남으므로 메시지를 보내면 명령으로 실행된다.
    assert.throws(
      () => assertConversational({ name: "claude-2", ...workers[1] }),
      /interrupt/,
    );
    assert.doesNotThrow(() => assertConversational(workers[0]));
  });
});
