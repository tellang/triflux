// tests/integration/workers.test.mjs — subprocess worker 통합 테스트

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { ClaudeWorker } from "../../hub/workers/claude-worker.mjs";

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(TEST_DIR, "..", "..");
const FIXTURE_DIR = resolve(PROJECT_ROOT, "tests", "fixtures");
// 저장소 안에 스크래치를 만들지 않는다(#530).
const SCRATCH = mkdtempSync(join(tmpdir(), "tfx-workers-test-"));
after(() => rmSync(SCRATCH, { recursive: true, force: true }));
const CLAUDE_FIXTURE = resolve(FIXTURE_DIR, "fake-claude-cli.mjs");
describe("ClaudeWorker", { timeout: 15000 }, () => {
  const argvOutFiles = new Set();

  after(() => {
    for (const file of argvOutFiles) {
      rmSync(file, { force: true });
    }
  });

  it("여러 turn을 같은 세션으로 처리하고 history를 유지해야 한다", async () => {
    const worker = new ClaudeWorker({
      command: process.execPath,
      commandArgs: [CLAUDE_FIXTURE],
      timeoutMs: 5000,
      allowDangerouslySkipPermissions: true,
    });

    const first = await worker.run("first turn");
    const second = await worker.run("second turn");

    assert.equal(first.sessionId, "11111111-1111-1111-1111-111111111111");
    assert.equal(second.sessionId, first.sessionId);
    assert.match(second.response, /claude:second turn/);
    assert.equal(worker.history.length, 4);
    await worker.stop();
  });

  it("control_request를 자동 응답하고 turn을 완료해야 한다", async () => {
    const worker = new ClaudeWorker({
      command: process.execPath,
      commandArgs: [CLAUDE_FIXTURE],
      env: { FAKE_CLAUDE_REQUIRE_CONTROL: "1" },
      timeoutMs: 5000,
      allowDangerouslySkipPermissions: true,
    });

    const result = await worker.run("needs control");
    assert.match(result.response, /claude:needs control/);
    await worker.stop();
  });

  it("권한 우회를 명시하지 않으면 --dangerously-skip-permissions 를 붙이지 않는다", async () => {
    const argvOut = join(SCRATCH, "claude-argv-readonly.json");
    const worker = new ClaudeWorker({
      command: process.execPath,
      commandArgs: [CLAUDE_FIXTURE],
      permissionMode: "plan",
      env: { FAKE_CLAUDE_ARGV_OUT: argvOut },
      timeoutMs: 5000,
    });

    const result = await worker.run("read only");
    await worker.stop();

    const argv = JSON.parse(readFileSync(argvOut, "utf8"));
    assert.equal(argv.includes("--dangerously-skip-permissions"), false);
    assert.equal(argv[argv.indexOf("--permission-mode") + 1], "plan");
    assert.equal(result.response, "claude:read only");
  });

  it("omits --effort when no claude effort is provided", async () => {
    const argvOut = join(SCRATCH, `claude-argv-${Date.now()}.json`);
    argvOutFiles.add(argvOut);
    const worker = new ClaudeWorker({
      command: process.execPath,
      commandArgs: [CLAUDE_FIXTURE],
      model: "opus",
      env: { FAKE_CLAUDE_ARGV_OUT: argvOut },
      timeoutMs: 5000,
      allowDangerouslySkipPermissions: true,
    });

    const result = await worker.run("argv omit effort check");
    assert.match(result.response, /claude:argv omit effort check/);

    const argv = JSON.parse(readFileSync(argvOut, "utf8"));
    assert.equal(argv.includes("--effort"), false);
    await worker.stop();
    rmSync(argvOut, { force: true });
    argvOutFiles.delete(argvOut);
  });
});
