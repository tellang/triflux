import assert from "node:assert/strict";
import { test } from "node:test";
import { processHandoff, reportedChecks } from "../../hub/team/handoff.mjs";

const block = `--- HANDOFF ---
status: ok
lead_action: accept
task: implementation
files_changed: hub/a.mjs, tests/a.test.mjs
verdict: 검증 완료
confidence: high
risk: low
detail: result.txt`;

test("the last HANDOFF overrides an echoed prompt and preserves changed files", () => {
  const result = processHandoff(
    `${block}\n${block.replace("검증 완료", "최종 결과")}`,
    { exitCode: 0, gitDiffFiles: ["hub/a.mjs", "tests/a.test.mjs"] },
  );
  assert.equal(result.valid, true);
  assert.equal(result.handoff.verdict, "최종 결과");
  assert.deepEqual(result.handoff.files_changed, [
    "hub/a.mjs",
    "tests/a.test.mjs",
  ]);
  assert.match(result.formatted, /action=accept/);
});

test("empty changed files cannot authorize acceptance", () => {
  const result = processHandoff(
    block.replace("hub/a.mjs, tests/a.test.mjs", "none"),
  );
  assert.equal(result.handoff.lead_action, "needs_read");
  assert.deepEqual(result.handoff.files_changed, []);
});

test("missing core fields invalidate the handoff and context fills result details", () => {
  const result = processHandoff(
    "--- HANDOFF ---\nlead_action: retry\nverdict: incomplete",
    { exitCode: 1, resultFile: "error.txt", gitDiffFiles: ["a.mjs"] },
  );
  assert.equal(result.valid, false);
  assert.equal(result.handoff.status, "failed");
  assert.equal(result.handoff.detail, "error.txt");
  assert.deepEqual(result.handoff.files_changed, ["a.mjs"]);
});

test("oversized handoffs require reading the result and trim the summary", () => {
  const result = processHandoff(
    block
      .replace("검증 완료", "x".repeat(1000))
      .replace("hub/a.mjs, tests/a.test.mjs", "a.mjs,b.mjs,c.mjs,d.mjs"),
  );
  assert.equal(result.handoff.lead_action, "needs_read");
  assert.ok(result.handoff.verdict.length <= 80);
  assert.deepEqual(result.handoff.files_changed, [
    "a.mjs",
    "b.mjs",
    "c.mjs",
    "+1 more",
  ]);
});

test("missing blocks preserve failure, timeout and no-change outcomes", () => {
  for (const [exitCode, files, action, stage, retryable] of [
    [0, [], "needs_read"],
    [0, ["a.mjs"], "needs_read"],
    [1, [], "needs_read", "execution", "yes"],
    [124, [], "needs_read", "timeout", "no"],
  ]) {
    const result = processHandoff("unstructured output", {
      exitCode,
      gitDiffFiles: files,
    });
    assert.equal(result.fallback, true);
    assert.equal(result.valid, false);
    assert.equal(result.handoff.lead_action, action);
    assert.equal(result.handoff.error_stage, stage);
    assert.equal(result.handoff.retryable, retryable);
  }
});

test("invalid enum values normalize and failure metadata survives formatting", () => {
  const result = processHandoff(
    block
      .replace("status: ok", "status: failed")
      .replace("lead_action: accept", "lead_action: invalid") +
      "\nerror_stage: timeout\nretryable: no\npartial_output: yes",
  );
  assert.equal(result.handoff.lead_action, "needs_read");
  assert.match(result.formatted, /stage=timeout retryable=no/);
  assert.equal(result.handoff.partial_output, "yes");
});

const short = `--- HANDOFF ---
status: ok
lead_action: accept
verdict: checked src/a.js
files_changed: src/a.js
confidence: high`;
const context = { exitCode: 0, gitDiffFiles: ["src/a.js"] };

test("짧은 양식도 실제 변경과 일치하면 채택할 수 있다", () => {
  const result = processHandoff(short, context);
  assert.equal(result.valid, true);
  assert.equal(result.handoff.lead_action, "accept");
  assert.equal(result.handoff.risk, undefined);
});

test("잘못된 응답, 이전 실행, 불일치한 변경은 채택하지 않는다", () => {
  for (const [text, override] of [
    ["", {}],
    [short.replace("status: ok", "status: unknown"), {}],
    [short.replace("status: ok", "status: partial"), {}],
    [short.replace("status: ok", ""), {}],
    [short.replace("verdict: checked src/a.js", ""), {}],
    [short + "\npartial_output: yes", {}],
    [short + "\nstatus: ok", {}],
    [short, { matched: false }],
    [short, { exitCode: null }],
    [short, { exitCode: 2 }],
    [short, { gitDiffFiles: ["src/b.js"] }],
    [short, { gitDiffFiles: ["src/a.js", "other.js"] }],
    [short, { allowedFiles: ["src/b.js"] }],
    [short, { readOnly: true }],
    [short, { resultAvailable: false }],
    [short, { gitDiffFiles: null }],
  ]) {
    const result = processHandoff(text, { ...context, ...override });
    assert.equal(
      result.handoff.lead_action,
      "needs_read",
      JSON.stringify({ text, override }),
    );
    if (override.exitCode === 2) assert.equal(result.handoff.status, "failed");
  }
});

test("읽기 전용 리뷰는 결함을 보고한 경우도 변경 없이 전달한다", () => {
  const review = short
    .replace("files_changed: src/a.js", "files_changed: none")
    .replace("checked src/a.js", "P1 in src/a.js:23");
  const clean = { exitCode: 0, gitDiffFiles: [] };
  assert.equal(processHandoff(review, clean).handoff.lead_action, "needs_read");
  const result = processHandoff(review, { ...clean, role: "code-reviewer" });
  assert.equal(result.handoff.lead_action, "reviewed");
  assert.match(result.formatted, /P1/);
  assert.equal(
    processHandoff(review.replace("none", '"none"'), {
      ...clean,
      readOnly: true,
    }).handoff.lead_action,
    "reviewed",
  );
  assert.equal(
    processHandoff(review.replace("files_changed: none", ""), {
      ...clean,
      readOnly: true,
    }).handoff.lead_action,
    "needs_read",
  );
  assert.equal(
    processHandoff(review, { ...context, role: "code-reviewer" }).handoff
      .lead_action,
    "needs_read",
  );
});

test("표시 길이를 줄인 경우에도 원래 경로가 일치한 판정을 유지한다", () => {
  const files = Array.from(
    { length: 50 },
    (_, i) => `folder/component-${i}.js`,
  );
  const result = processHandoff(
    short.replace(
      "files_changed: src/a.js",
      "files_changed: " + files.join(", "),
    ),
    { ...context, gitDiffFiles: files },
  );
  assert.equal(result.valid, true);
  assert.equal(result.handoff.lead_action, "accept");
  assert.match(result.formatted, /more/);
});

test("검사 실패나 생략을 스스로 밝힌 완료 보고는 바로 채택하지 않는다", () => {
  for (const [verdict, expected] of [
    ["구현 완료, 테스트 2개 실패", "failed"],
    ["수정 후 테스트 실패", "failed"],
    ["테스트 실패 해결 중", "failed"],
    ["테스트 실패를 해결하지 못했다", "failed"],
    ["테스트 10개 실패", "failed"],
    ["Implemented parser but tests failed", "failed"],
    ["tests failed after adding a case", "failed"],
    ["could not fix failing tests", "failed"],
    ["tests did not pass", "failed"],
    ["tests passed; 1 failed", "failed"],
    ["tests passed, but some failed", "failed"],
    ["tests: 0 passed 2 failed", "failed"],
    ["tests: 10 passed, 2 failed, 0 skipped", "failed"],
    ["tests passed 0 failed 1 skipped", "skipped"],
    ["구현했고 테스트는 실행하지 않았다", "skipped"],
    ["테스트 통과, 나머지 생략", "skipped"],
    ["테스트 결과: 통과 0건 실패 2건", "failed"],
    ["Tests: passed=0 failed=2", "failed"],
    ["테스트 실패 0건 생략 1건", "skipped"],
    ["단위 테스트 통과, 통합 테스트는 실행 못 했습니다", "skipped"],
    ["npm run lint 통과, 테스트는 시간 부족으로 스킵", "skipped"],
    ["빌드 통과, 테스트는 안 돌렸다", "skipped"],
    ["pytest: 2 failed", "failed"],
    ["2 failed, 10 ok", "failed"],
    ["테스트 결과: 통과 12건 실패 0건 생략 0건", "passed"],
    ["tests: 12 passed 0 failed 0 skipped", "passed"],
    ["tests: 12 passed 0 failed 3 skipped", "skipped"],
    ["tests pass 12 fail 0", "passed"],
    ["tests passed 0 failed 0 skipped", "passed"],
    ["테스트 통과 0건 실패 0건 생략", "passed"],
    ["테스트 통과 12건 실패 없음", "passed"],
    ["tests failed, 0 skipped, 0 errors", "failed"],
    ["tests failed 0 of 10 passed", "failed"],
    ["tests: 12 passed, failed 0 of 10", "failed"],
    ["tests: 12 passed, 1,000 failed", "failed"],
    ["테스트: 12건 통과, 1,000건 생략", "skipped"],
    ["tests: 12 passed, failed 0.5%", "failed"],
    ["tests: 12 passed, failed 0/10 passed", "failed"],
    ["tests: 12 passed, failed 0 / 10 passed", "failed"],
    ["tests: 12 passed, 1 000 failed", "failed"],
    ["tests: passed 0 failed 1 / 10", "failed"],
    ["tests: passed=12, failed=0.5%", "failed"],
    ["tests: passed=0 failed=0 skipped=7 passed", "skipped"],
    ["테스트: 통과 0건 실패 1,000건", "failed"],
    ["tests: 12 passed, failed 0 percent short of goal", "failed"],
    ["tests: passed=12,failed=0,skipped=0", "passed"],
    ["tests: passed 12, failed 0, skipped 0 (1.2s)", "passed"],
    ["tests: 12 passed 0 failed (1.2s)", "passed"],
    ["tests: passed 12, failed 0, skipped 0 in 1.2s", "passed"],
    ["tests: passed 12, failed 2, skipped 0 (1.2s)", "failed"],
    ["tests: passed 1,234, failed 0, skipped 0 (1.2s)", "passed"],
    ["tests: passed 12, failed 0 | lint passed", "passed"],
    ["tests: passed 12 | failed 0 | skipped 0", "passed"],
    ["1 passed, 1 error in 0.04s", "failed"],
    ["테스트 1개 통과, 1개 오류", "failed"],
    ["테스트 12개 통과, 오류 0건", "passed"],
    ["테스트: 1 통과, 1 오류", "failed"],
    ["테스트: 1 통과, 1 취소", "skipped"],
    ["테스트 통과 1, 에러 1", "failed"],
    ["1 passed, 1,000 errors in 0.45s", "failed"],
    ["pytest: passed 1, errors 1", "failed"],
    ["Tests: 1,000 todo, 1 passed, 1,001 total", "skipped"],
    ["Tests 1 passed | 1 todo (2)", "skipped"],
    [
      "ℹ tests 1 ℹ suites 0 ℹ pass 1 ℹ fail 0 ℹ cancelled 0 ℹ skipped 0 ℹ todo 0",
      "passed",
    ],
    ["ℹ tests 3 ℹ pass 1 ℹ fail 2 ℹ cancelled 0 ℹ skipped 0", "failed"],
    ["테스트 통과, 오류 2건 수정", "passed"],
    ["Fixed 2 errors; all tests pass", "passed"],
    ["tests: 1 passed, 1 cancelled", "skipped"],
    [
      "test result: ok. 1 passed; 0 failed; 1 ignored; 0 measured; 0 filtered out; finished in 0.00s",
      "skipped",
    ],
    [
      "test result: ok. 9 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s",
      "passed",
    ],
    ["tests: pass 12 fail 0 cancelled 0 skipped 0 todo 0", "passed"],
    ["tests: pass 12, fail 0, cancelled 2, skipped 0, todo 0", "skipped"],
    ["Tests: 1 failed, 1 skipped, 2 todo, 3 passed, 7 total", "skipped"],
    ["Tests 11 passed | 1 skipped (12)", "skipped"],
    ["Tests 12 passed (12)", "passed"],
    ["Tests failed: 0 passed, 0 skipped, 1 collection error", "failed"],
    ["12 passed; failed 0 in unit tests, 2 in integration tests", "failed"],
    ["12 passed; failed 0 (unit), 2 (integration)", "failed"],
    ["12 passed; failed 0 (5s timeout), 2 (1s timeout)", "failed"],
    ["12 passed; failed 0 in 5s, 2 in 10s", "failed"],
    ["12 passed; failed 0 in 5s, but 2 in 10s", "failed"],
    ["12 passed; skipped 0, then 2 on retry", "skipped"],
    ["12 passed; failed 0, 2 (unit, integration respectively)", "failed"],
    ["테스트: 통과 12건, 실패 0건, 생략 0건", "passed"],
    ["tests: passed=12, failed=0, skipped=0", "passed"],
    ["테스트 1개 실패, 1개 생략", "skipped"],
    ["Done; tests not run", "skipped"],
    ["tests passed (failed: 0, skipped=0)", "passed"],
    ["테스트 통과, 0건 실패", "passed"],
    ["테스트 12개 통과, 실패 0건", "passed"],
    ["테스트 통과, 실패 없음", "passed"],
    ["All tests pass with no failures", "passed"],
    ["실패하던 테스트를 고쳤다. 테스트 통과", "passed"],
    ["Fixed 2 failing tests; all tests pass", "passed"],
    ["실패 경로 테스트를 추가했다", "unreported"],
    ["구현 완료", "unreported"],
  ])
    assert.equal(reportedChecks(verdict), expected, verdict);

  const started = performance.now();
  for (const filler of [
    " ",
    "0 ",
    "실패 0건 ",
    "passed 1 ",
    "fail ",
    "not a ",
    "1",
  ])
    for (const end of ["x", "passed"])
      reportedChecks(`테스트 실패${filler.repeat(20_000)}${end}`);
  assert.ok(performance.now() - started < 2_000, "긴 결론에서 정규식이 느리다");

  const report = (verdict) =>
    processHandoff(block.replace("검증 완료", verdict), {
      exitCode: 0,
      gitDiffFiles: ["hub/a.mjs", "tests/a.test.mjs"],
    }).handoff.lead_action;
  assert.equal(report("테스트 통과"), "accept");
  assert.equal(report("테스트 2개 실패"), "needs_read");
  assert.equal(report("테스트는 실행하지 않았다"), "needs_read");

  // 읽기 전용 검증은 실패를 찾아내면 끝난 일이고, 건너뛰면 끝나지 않은 일이다.
  const verify = (role, verdict) =>
    processHandoff(
      block
        .replace("hub/a.mjs, tests/a.test.mjs", "none")
        .replace("검증 완료", verdict),
      { exitCode: 0, gitDiffFiles: [], role },
    ).handoff.lead_action;
  assert.equal(verify("verifier", "테스트 생략"), "needs_read");
  assert.equal(verify("verifier", "테스트 1개 실패, 1개 생략"), "needs_read");
  assert.equal(verify("verifier", "테스트 2개 실패"), "reviewed");
  assert.equal(verify("qa-tester", "테스트 2개 실패"), "reviewed");
  assert.equal(verify("code-reviewer", "P1 1건, 테스트 생략"), "reviewed");
});
