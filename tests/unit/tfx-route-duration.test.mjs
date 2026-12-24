// tests/unit/tfx-route-duration.test.mjs
// #163: estimate_expected_duration_sec 한글 + 영어 키워드 regex 회귀 방지 unit test.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveAgentRoute } from "../../scripts/lib/agent-route-policy.mjs";
import { BASH_EXE } from "../helpers/bash-path.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(SCRIPT_DIR, "..", "..");
const ROUTE_SCRIPT = resolve(PROJECT_ROOT, "scripts", "tfx-route.sh");

function extractFunction(scriptPath, funcName) {
  const content = fs.readFileSync(scriptPath, "utf8");
  const regex = new RegExp(`^${funcName}\\(\\)\\s*\\{[\\s\\S]*?\\n\\}`, "m");
  const match = content.match(regex);
  if (!match) throw new Error(`Function ${funcName} not found`);
  return match[0];
}

const FUNC = extractFunction(ROUTE_SCRIPT, "estimate_expected_duration_sec");

function durationScript(agent, profile, prompt) {
  const expected = resolveAgentRoute(agent, { [agent]: "codex" })[8];
  return `ROLE_EXPECTED_DURATION=${expected}\n${FUNC}\nestimate_expected_duration_sec "${profile}" "${prompt}"`;
}

function estimate(agent, profile, prompt) {
  const result = spawnSync(
    BASH_EXE,
    ["-c", durationScript(agent, profile, prompt)],
    {
      encoding: "utf8",
      env: { ...process.env, LANG: "en_US.UTF-8", LC_ALL: "en_US.UTF-8" },
    },
  );
  return parseInt(result.stdout.trim(), 10);
}

function estimateWithShell(shell, agent, profile, prompt) {
  const result = spawnSync(
    shell,
    ["-c", durationScript(agent, profile, prompt)],
    {
      encoding: "utf8",
      env: { ...process.env, LANG: "en_US.UTF-8", LC_ALL: "en_US.UTF-8" },
    },
  );
  assert.equal(
    result.status,
    0,
    `${shell} failed: ${result.stderr || result.stdout}`,
  );
  return parseInt(result.stdout.trim(), 10);
}

describe("estimate_expected_duration_sec — profile bump", () => {
  it("scientist + implement → 900 (no downgrade)", () => {
    assert.equal(estimate("scientist", "implement", ""), 900);
  });
});

describe("estimate_expected_duration_sec — 영어 키워드 bump", () => {
  it("/bin/bash에서도 uppercase keyword lowercasing이 동작한다 (#232)", {
    skip: fs.existsSync("/bin/bash") ? false : "/bin/bash is not available",
  }, () => {
    assert.equal(
      estimateWithShell("/bin/bash", "explore", "", "ANALYZE output"),
      600,
    );
  });
});

describe("estimate_expected_duration_sec — 키워드 조합 (최대값 우선)", () => {
  it('"분석 + 리팩터" → 900 (더 큰 값)', () => {
    assert.equal(estimate("explore", "", "분석과 리팩터"), 900);
  });
});

describe("estimate_expected_duration_sec — 한국어 대소문자/경계", () => {
  it("프롬프트에 단어 일부 포함 시에도 매칭 (비경계)", () => {
    // ",리서치," "리서치는" 같은 조사 붙은 경우도 매칭 — substring 매칭이므로 OK
    assert.equal(estimate("explore", "", "리서치는 끝났다"), 600);
    assert.equal(estimate("explore", "", "리팩터링 완료"), 900);
  });
});
