// tfx-route 결과검증 (#result-verification)
// 근본 결함: Codex MCP transport 채널이 실행 중 죽으면 codex exec가 exit 0 + 빈
// stdout 으로 끝나고, recover_codex_stdout 이 stderr 크래시 노이즈를 STDOUT_LOG 에
// backfill 해 no-op 가드의 `! -s STDOUT_LOG` 를 무력화 → 빈손 실행이 success 로 오보고.
// 원칙: "복구된 stderr 는 진짜 산출물이 아니다" — 복구 진입을 플래그로 노출하고,
// transport 크래시 서명을 검출해 가드가 실패로 승격한다. 진짜 출력 있는 성공은 무영향.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

const LIB = "scripts/lib/codex-recovery.sh";
const POST = "scripts/tfx-route-post.mjs";

describe("tfx-route-post.mjs — Codex JSON 출력", () => {
  it("빈 effort를 통계에 high로 바꾸지 않는다", () => {
    const home = mkdtempSync(join(tmpdir(), "tfx-empty-effort-"));
    try {
      for (const cli of ["antigravity", "claude-native", "codex"]) {
        const result = spawnSync(
          process.execPath,
          [POST, "--cli", cli, "--effort", ""],
          {
            encoding: "utf8",
            env: { ...process.env, HOME: home },
          },
        );
        assert.equal(result.status, 0, result.stderr);
      }
      const entries = readFileSync(
        join(home, ".claude", "logs", "tfx-route-stats.jsonl"),
        "utf8",
      )
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line));
      assert.deepEqual(
        entries.map(({ effort }) => effort),
        ["n/a", "n/a", "n/a"],
      );
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  function runPost(content, lastMessage = content) {
    const home = mkdtempSync(join(tmpdir(), "tfx-rv-json-"));
    const stdoutLog = join(home, "stdout.log");
    const stderrLog = join(home, "stderr.log");
    const lastMessageLog = join(home, "last-message.log");
    try {
      writeFileSync(stdoutLog, content);
      writeFileSync(lastMessageLog, lastMessage);
      writeFileSync(stderrLog, "");
      const res = spawnSync(
        process.execPath,
        [
          POST,
          "--cli",
          "codex",
          "--exit-code",
          "0",
          "--stderr-log",
          stderrLog,
          "--stdout-log",
          stdoutLog,
          "--last-message-log",
          lastMessageLog,
          "--clean-tui",
          "true",
        ],
        { encoding: "utf-8", env: { ...process.env, HOME: home } },
      );
      assert.equal(res.status, 0, `post 실행 실패: ${res.stderr}`);
      return res.stdout.split("=== OUTPUT ===\n")[1];
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }

  it("한 줄 JSON 배열과 객체 답을 OUTPUT에 그대로 출력한다", () => {
    assert.deepEqual(
      ['[{"q":1,"file":"a.mjs"}]', '{"q":1,"file":"a.mjs"}'].map((content) =>
        runPost(content),
      ),
      ['[{"q":1,"file":"a.mjs"}]\n', '{"q":1,"file":"a.mjs"}\n'],
    );
  });

  it("최종 답 파일의 type 이 있는 JSON 줄, 빈 줄, 상자 그림을 그대로 출력한다", () => {
    const answer =
      '스키마는 다음과 같다.\n\n{"type":"object","properties":{}}\n\n│ 표 │\n\n끝.';
    assert.equal(runPost("추적 로그", answer), `${answer}\n`);
  });

  it("최종 답 파일이 비면 stdout 의 reasoning 이벤트는 걸러내고 output_text 만 출력한다", () => {
    const content =
      '{"type":"reasoning","text":"hidden"}\n{"type":"output_text","text":"visible"}';
    assert.equal(runPost(content, ""), "visible\n");
  });
});

// recover_codex_stdout 실행 후 CODEX_STDOUT_WAS_RECOVERED 플래그를 회수한다.
function runRecoveryFlag(stdoutContent, stderrContent) {
  const tmp = mkdtempSync(join(tmpdir(), "tfx-rv-flag-"));
  const stdoutLog = join(tmp, "stdout.log");
  const stderrLog = join(tmp, "stderr.log");
  writeFileSync(stdoutLog, stdoutContent);
  writeFileSync(stderrLog, stderrContent);
  const res = spawnSync(
    "bash",
    [
      "-c",
      `source "${LIB}"; STDOUT_LOG="${stdoutLog}"; STDERR_LOG="${stderrLog}"; recover_codex_stdout; echo "FLAG=\${CODEX_STDOUT_WAS_RECOVERED}"`,
    ],
    { encoding: "utf-8" },
  );
  const m = (res.stdout || "").match(/FLAG=(\S*)/);
  rmSync(tmp, { recursive: true, force: true });
  return { flag: m ? m[1] : null, stderr: res.stderr || "" };
}

// codex_stdout_transport_crashed 판정을 회수한다 (CRASHED / CLEAN).
function runTransportCheck(stderrContent) {
  const tmp = mkdtempSync(join(tmpdir(), "tfx-rv-tc-"));
  const stderrLog = join(tmp, "stderr.log");
  writeFileSync(stderrLog, stderrContent);
  const res = spawnSync(
    "bash",
    [
      "-c",
      `source "${LIB}"; if codex_stdout_transport_crashed "${stderrLog}"; then echo CRASHED; else echo CLEAN; fi`,
    ],
    { encoding: "utf-8" },
  );
  rmSync(tmp, { recursive: true, force: true });
  return (res.stdout || "").trim();
}

const MCP_CRASH_STDERR = [
  "OpenAI Codex",
  "mcp: connecting http://127.0.0.1:8101/mcp",
  "rmcp::transport worker quit with fatal: Transport channel closed",
  "workdir: /Users/x/proj",
  "tokens used",
  "1,234",
].join("\n");

describe("recover_codex_stdout — CODEX_STDOUT_WAS_RECOVERED 플래그", () => {
  it("진짜 stdout 이 있으면 복구 미진입 → FLAG=0", () => {
    const { flag } = runRecoveryFlag(
      "진짜 워커 최종 응답입니다\n",
      "some stderr noise\n",
    );
    assert.equal(flag, "0", "genuine output 은 복구되지 않아야 한다");
  });

  it("빈 stdout + 비어있지 않은 stderr → 복구 진입 → FLAG=1", () => {
    const { flag } = runRecoveryFlag("", MCP_CRASH_STDERR);
    assert.equal(flag, "1", "빈 stdout 은 복구 진입으로 플래그가 서야 한다");
  });

  it("빈 stdout + 빈 stderr → 복구할 것 없음 → FLAG=0", () => {
    const { flag } = runRecoveryFlag("", "");
    assert.equal(flag, "0");
  });
});

describe("codex_stdout_transport_crashed — MCP transport 사망 서명", () => {
  it("Transport channel closed 서명 → CRASHED", () => {
    assert.equal(runTransportCheck(MCP_CRASH_STDERR), "CRASHED");
  });

  it("정상 stderr → CLEAN (false-positive 없음)", () => {
    assert.equal(
      runTransportCheck("tokens used\n99,999\nAll good.\n"),
      "CLEAN",
    );
  });
});

describe("tfx-route-post.mjs — mcp_transport 이슈 추적(관측성)", () => {
  it("Codex 배너 뒤 프롬프트 에코의 단어는 무시하고 실제 오류 줄은 분류한다", () => {
    const home = mkdtempSync(join(tmpdir(), "tfx-rv-banner-"));
    const logdir = mkdtempSync(join(tmpdir(), "tfx-rv-banner-logs-"));
    const stderrLog = join(logdir, "stderr.log");
    const stdoutLog = join(logdir, "stdout.log");
    const issues = join(home, ".claude", "cache", "cli-issues.jsonl");
    const echo =
      "OpenAI Codex v0.156.1\n--------\nuser\nrate limit 429 를 고쳐라\nerror: unexpected status 401 Unauthorized\n";
    const run = (stderr, exitCode) => {
      writeFileSync(stderrLog, stderr);
      writeFileSync(stdoutLog, "완료\n");
      return spawnSync(
        process.execPath,
        [
          POST,
          "--agent",
          "tester",
          "--cli",
          "codex",
          "--exit-code",
          exitCode,
          "--stderr-log",
          stderrLog,
          "--stdout-log",
          stdoutLog,
        ],
        { encoding: "utf-8", env: { ...process.env, HOME: home } },
      );
    };
    const patterns = () => {
      try {
        return readFileSync(issues, "utf-8")
          .trim()
          .split("\n")
          .map((l) => JSON.parse(l).pattern);
      } catch {
        return [];
      }
    };
    try {
      assert.equal(run(echo, "0").status, 0);
      const readLog = "reading src/network.ts, heap.ts and deprecated.ts\n";
      run(readLog, "0");
      assert.deepEqual(patterns(), []);
      run(readLog, "1");
      assert.deepEqual(patterns(), ["unknown_error"]);
      run(`${echo}ERROR: unexpected status 429 Too Many Requests\n`, "1");
      assert.deepEqual(patterns(), ["unknown_error", "rate_limit"]);
    } finally {
      rmSync(home, { recursive: true, force: true });
      rmSync(logdir, { recursive: true, force: true });
    }
  });

  it("stderr 에 transport 크래시 서명이 있으면 cli-issues.jsonl 에 mcp_transport 기록", () => {
    const home = mkdtempSync(join(tmpdir(), "tfx-rv-home-"));
    const logdir = mkdtempSync(join(tmpdir(), "tfx-rv-logs-"));
    const stderrLog = join(logdir, "stderr.log");
    const stdoutLog = join(logdir, "stdout.log");
    writeFileSync(stderrLog, MCP_CRASH_STDERR);
    writeFileSync(stdoutLog, "");
    const res = spawnSync(
      process.execPath,
      [
        POST,
        "--agent",
        "tester",
        "--cli",
        "codex",
        "--exit-code",
        "68",
        "--stderr-log",
        stderrLog,
        "--stdout-log",
        stdoutLog,
      ],
      { encoding: "utf-8", env: { ...process.env, HOME: home } },
    );
    assert.equal(res.status, 0, `post 실행 실패: ${res.stderr}`);
    const issues = join(home, ".claude", "cache", "cli-issues.jsonl");
    const content = readFileSync(issues, "utf-8");
    const patterns = content
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l).pattern);
    rmSync(home, { recursive: true, force: true });
    rmSync(logdir, { recursive: true, force: true });
    assert.ok(
      patterns.includes("mcp_transport"),
      `mcp_transport 이슈가 기록돼야 한다; got=${patterns.join(",")}`,
    );
  });

  it("exit 0(정상 성공)에서 transport teardown 로그는 mcp_transport 로 기록하지 않는다(P3-3)", () => {
    const home = mkdtempSync(join(tmpdir(), "tfx-rv-home0-"));
    const logdir = mkdtempSync(join(tmpdir(), "tfx-rv-logs0-"));
    const stderrLog = join(logdir, "stderr.log");
    const stdoutLog = join(logdir, "stdout.log");
    // 채널 teardown 로그가 stderr 에 있으나 exit 0 + 진짜 stdout 존재(정상 성공).
    writeFileSync(
      stderrLog,
      "rmcp::transport worker quit with fatal: Transport channel closed\n",
    );
    writeFileSync(stdoutLog, "진짜 최종 응답\n");
    const res = spawnSync(
      process.execPath,
      [
        POST,
        "--agent",
        "tester",
        "--cli",
        "codex",
        "--exit-code",
        "0",
        "--stderr-log",
        stderrLog,
        "--stdout-log",
        stdoutLog,
      ],
      { encoding: "utf-8", env: { ...process.env, HOME: home } },
    );
    assert.equal(res.status, 0, `post 실행 실패: ${res.stderr}`);
    const issues = join(home, ".claude", "cache", "cli-issues.jsonl");
    let patterns = [];
    try {
      patterns = readFileSync(issues, "utf-8")
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l).pattern);
    } catch {
      // 파일 미생성 = 이슈 기록 없음 = 기대 동작
    }
    rmSync(home, { recursive: true, force: true });
    rmSync(logdir, { recursive: true, force: true });
    assert.ok(
      !patterns.includes("mcp_transport"),
      `정상 성공의 teardown 로그를 이슈로 기록하면 안 된다; got=${patterns.join(",")}`,
    );
  });
});
