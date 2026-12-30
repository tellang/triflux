import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

function check(t, ...args) {
  const dir = mkdtempSync(join(tmpdir(), "tfx-check-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const result = spawnSync(
    process.execPath,
    ["bin/triflux.mjs", "check", ...args],
    {
      encoding: "utf8",
      env: { ...process.env, TMPDIR: dir, TEMP: dir, TMP: dir },
    },
  );
  return { ...result, dir };
}

test("실패한 검사만 원래 출력과 종료 코드를 로컬 파일에 보존한다", (t) => {
  const result = check(
    t,
    "--",
    process.execPath,
    "-e",
    'console.log("FAIL first"); console.error("FAIL last"); process.exitCode=7',
    "private-arg",
  );
  assert.equal(result.status, 7);
  assert.match(result.stdout, /FAIL first/);
  const log = result.stderr.match(/exit=7 log=(.+)/)[1];
  const body = readFileSync(log, "utf8");
  assert.match(body, /FAIL first/);
  assert.match(body, /FAIL last/);
  assert.match(body, /exit=7/);
  assert.doesNotMatch(body, /private-arg/);
  if (process.platform !== "win32")
    assert.equal(statSync(log).mode & 0o777, 0o600);
});

test("성공하면 로그를 남기지 않고 검사 인자를 보존한다", (t) => {
  const result = check(
    t,
    "--",
    process.execPath,
    "-e",
    "console.log(process.argv[1])",
    "--",
    "--json",
  );
  assert.equal(result.status, 0);
  assert.equal(result.stdout.trim(), "--json");
  assert.ok(
    !readdirSync(result.dir, { recursive: true }).some((f) =>
      f.endsWith(".log"),
    ),
  );
});

test("명령을 시작할 수 없는 경우를 구분한다", (t) => {
  const result = check(t, "--", "nonexistent-tfx-test-12345");
  assert.equal(result.status, 127);
  assert.match(result.stderr, /not-started=ENOENT/);
});

test("quiet 모드에서 외부 필터 없이 실패 목록과 원래 종료 상태를 찾을 수 있다", (t) => {
  const result = check(
    t,
    "--quiet",
    "--",
    process.execPath,
    "-e",
    'console.log("FAIL one"); console.error("FAIL two"); process.exitCode=3',
  );
  assert.equal(result.status, 3);
  assert.equal(result.stdout, "");
  assert.doesNotMatch(result.stderr, /FAIL/);
  const log = result.stderr.match(/exit=3 log=(.+)/)[1];
  assert.match(
    readFileSync(log, "utf8"),
    /FAIL one[\s\S]+FAIL two[\s\S]+exit=3/,
  );
});
