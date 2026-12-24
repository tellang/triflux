import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { buildHeadlessCommand } from "../../hub/team/headless.mjs";

function readGeneratedPrompt(cmd) {
  const fullPath = cmd.match(/(\/[^\s'"]*prompt-[a-f0-9-]+\.txt)/i)?.[1];
  assert.ok(fullPath, `프롬프트 파일 경로를 추출할 수 있어야 함: ${cmd}`);
  return readFileSync(fullPath, "utf8");
}

describe("headless prompt grounding anchors", () => {
  it("cwd가 있으면 handoff 직전에 workspace grounding 블록을 삽입한다", () => {
    const cmd = buildHeadlessCommand("codex", "do work", "/tmp/r.txt", {
      cwd: "/repo/triflux",
    });
    const content = readGeneratedPrompt(cmd);
    const workspace =
      "[workspace] root(절대경로): /repo/triflux. 모든 상대경로는 이 루트 기준. 파일 쓰기/커밋 전 `git rev-parse --show-toplevel` 이 이 root 와 일치하는지 확인하고 불일치 시 중단·보고.";

    assert.ok(
      content.includes(workspace),
      `workspace grounding 누락: ${content}`,
    );
    assert.ok(
      content.indexOf(workspace) < content.indexOf("--- HANDOFF ---"),
      `workspace grounding은 handoff 전에 있어야 함: ${content}`,
    );
  });
});
