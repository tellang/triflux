// tests/integration/tfx-route-quota.test.mjs — tfx-route.sh v2.4 쿼타 초과 및 자동 전환 테스트

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import { dirname, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { routeCliPolicyEnv } from "../fixtures/route-cli-policy-env.mjs";
import { BASH_EXE, toBashPath } from "../helpers/bash-path.mjs";
import { makeIsolatedCodexConfig } from "../helpers/codex-config-fixture.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(SCRIPT_DIR, "..", "..");
const ROUTE_SCRIPT_WIN = resolve(PROJECT_ROOT, "scripts", "tfx-route.sh");
const ROUTE_SCRIPT = toBashPath(ROUTE_SCRIPT_WIN);
const FIXTURE_BIN = toBashPath(
  resolve(PROJECT_ROOT, "tests", "fixtures", "bin"),
);

// Isolate tfx-route's codex config-swap so the full-route invocations below
// never mutate the real ~/.codex/config.toml under concurrency.
const isolatedCodex = makeIsolatedCodexConfig();
after(() => isolatedCodex.cleanup());
const isolatedHome = fs.mkdtempSync(resolve(os.tmpdir(), "tfx-quota-home-"));
after(() => fs.rmSync(isolatedHome, { recursive: true, force: true }));
const isolatedTmp = resolve(isolatedHome, "tmp");
fs.mkdirSync(isolatedTmp);

// 헬퍼: bash 스크립트에서 특정 함수 내용만 추출
function extractFunction(scriptPath, funcName) {
  const content = fs.readFileSync(scriptPath, "utf8");
  const regex = new RegExp(`^${funcName}\\(\\)\\s*\\{[\\s\\S]*?\\n\\}`, "m");
  const match = content.match(regex);
  if (!match)
    throw new Error(`Function ${funcName} not found in ${scriptPath}`);
  return match[0];
}

// 헬퍼: 추출한 함수와 추가 스크립트를 bash -c로 실행
function runBash(command, extraEnv = {}) {
  return spawnSync(BASH_EXE, ["-c", command], {
    cwd: PROJECT_ROOT,
    encoding: "utf8",
    env: {
      ...routeCliPolicyEnv(),
      TFX_TMP: isolatedTmp,
      PATH: `${FIXTURE_BIN}:${process.env.PATH || ""}`,
      // #148: 테스트 환경 MCP probe 결과는 모두 dead → preflight early-fail.
      // 라우팅/quota 검증이 목적이므로 preflight 스킵.
      TFX_MCP_HEALTH_CHECK: "0",
      ...extraEnv,
    },
  });
}

function out(result) {
  return `${result.stdout || ""}\n${result.stderr || ""}`;
}

describe("tfx-route.sh — Quota Functions", () => {
  let tmpStdout, tmpStderr, dummyBashSource, fakeCodex;
  const detectFunc = extractFunction(ROUTE_SCRIPT_WIN, "detect_quota_exceeded");
  const agyHeadlessFunc = extractFunction(
    ROUTE_SCRIPT_WIN,
    "agy_supports_headless",
  );
  const codexAvailableFunc = extractFunction(
    ROUTE_SCRIPT_WIN,
    "codex_is_available",
  );
  const isCliDisabledFunc = extractFunction(
    ROUTE_SCRIPT_WIN,
    "is_cli_disabled",
  );
  const rerouteFunc = extractFunction(ROUTE_SCRIPT_WIN, "auto_reroute");
  const availableFunc = extractFunction(ROUTE_SCRIPT_WIN, "is_cli_available");
  const cooldownFunc = extractFunction(
    ROUTE_SCRIPT_WIN,
    "agy_quota_cooldown_active",
  );
  const quotaLogFunc = extractFunction(
    ROUTE_SCRIPT_WIN,
    "log_agy_quota_fallback",
  );
  const rerouteFixture = `
TFX_DISABLE_CODEX="\${TFX_DISABLE_CODEX:-0}"
TFX_DISABLE_ANTIGRAVITY="\${TFX_DISABLE_ANTIGRAVITY:-0}"
${agyHeadlessFunc}
${codexAvailableFunc}
${isCliDisabledFunc}
${cooldownFunc}
${quotaLogFunc}
${availableFunc}
${rerouteFunc}`;

  before(() => {
    tmpStdout = resolve(os.tmpdir(), `tfx-quota-stdout-${Date.now()}.log`);
    tmpStderr = resolve(os.tmpdir(), `tfx-quota-stderr-${Date.now()}.log`);
    dummyBashSource = resolve(os.tmpdir(), `tfx-dummy-route-${Date.now()}.sh`);
    fakeCodex = resolve(os.tmpdir(), `fake-codex-quota-${Date.now()}.sh`);

    // auto_reroute에서 exec bash "${BASH_SOURCE[0]}" 호출을 가로채기 위한 더미 스크립트
    fs.writeFileSync(
      dummyBashSource,
      'echo "REROUTED: MODE=$TFX_CLI_MODE FROM=$TFX_REROUTED_FROM"',
    );
    fs.writeFileSync(
      fakeCodex,
      '#!/usr/bin/env bash\necho "Error: quota exceeded"\nexit 1\n',
    );
    fs.chmodSync(fakeCodex, 0o755);
  });

  after(() => {
    if (fs.existsSync(tmpStdout)) fs.unlinkSync(tmpStdout);
    if (fs.existsSync(tmpStderr)) fs.unlinkSync(tmpStderr);
    if (fs.existsSync(dummyBashSource)) fs.unlinkSync(dummyBashSource);
    if (fs.existsSync(fakeCodex)) fs.unlinkSync(fakeCodex);
  });

  function runFullRoute(extraEnv) {
    fs.rmSync(isolatedTmp, { recursive: true, force: true });
    fs.mkdirSync(isolatedTmp, { recursive: true });
    return spawnSync(BASH_EXE, [ROUTE_SCRIPT, "executor", "test"], {
      cwd: PROJECT_ROOT,
      encoding: "utf8",
      env: {
        ...routeCliPolicyEnv(),
        HOME: isolatedHome,
        USERPROFILE: isolatedHome,
        XDG_CONFIG_HOME: resolve(isolatedHome, ".config"),
        CODEX_HOME: resolve(isolatedHome, ".codex"),
        TFX_MACHINE_PROFILE_PATH: resolve(isolatedHome, "machine-profile.env"),
        TMPDIR: isolatedTmp,
        TEMP: isolatedTmp,
        TRIFLUX_TEST_HOME: isolatedHome,
        TFX_CODEX_CONFIG: isolatedCodex.path,
        TFX_HEARTBEAT: "0",
        TFX_MCP_HEALTH_CHECK: "0",
        TFX_CLI_MODE: "auto",
        TFX_PREFLIGHT_LOADED: "1",
        TFX_CODEX_OK: "1",
        TFX_ANTIGRAVITY_OK: "0",
        CODEX_BIN: fakeCodex,
        CLAUDE_BIN: "missing-claude",
        TFX_TMP: isolatedTmp,
        ...extraEnv,
      },
    });
  }

  describe("detect_quota_exceeded 테스트", () => {
    it('1. stdout에 "quota exceeded" 포함 시 감지 (exit 0)', () => {
      fs.writeFileSync(tmpStdout, "Error: quota exceeded for your account.\n");
      fs.writeFileSync(tmpStderr, "");
      const script = `${detectFunc}\nCLI_TYPE=test detect_quota_exceeded "${tmpStdout}" "${tmpStderr}"`;
      const result = runBash(script);
      assert.equal(result.status, 0);
      assert.match(out(result), /감지: 'quota exceeded'/);
    });

    it('2. stderr에 "rate limit exceeded" 포함 시 감지 (exit 0)', () => {
      fs.writeFileSync(tmpStdout, "");
      fs.writeFileSync(tmpStderr, "Failed due to rate limit exceeded\n");
      const script = `${detectFunc}\nCLI_TYPE=test detect_quota_exceeded "${tmpStdout}" "${tmpStderr}"`;
      const result = runBash(script);
      assert.equal(result.status, 0);
      assert.match(out(result), /감지: 'rate limit exceeded'/i);
    });

    it('3. stdout에 "RESOURCE_EXHAUSTED" 포함 시 감지 (exit 0)', () => {
      fs.writeFileSync(tmpStdout, '{"error": "RESOURCE_EXHAUSTED"}');
      fs.writeFileSync(tmpStderr, "");
      const script = `${detectFunc}\nCLI_TYPE=test detect_quota_exceeded "${tmpStdout}" "${tmpStderr}"`;
      const result = runBash(script);
      assert.equal(result.status, 0);
      assert.match(out(result), /감지: 'RESOURCE_EXHAUSTED'/);
    });

    it('4. stdout에 "implement rate limit middleware" (일반 코드) 포함 시 미감지 (exit 1) - 오탐 가능성 확인용', () => {
      fs.writeFileSync(
        tmpStdout,
        "Please implement rate limit middleware for the API.\n",
      );
      fs.writeFileSync(tmpStderr, "");
      const script = `${detectFunc}\nCLI_TYPE=test detect_quota_exceeded "${tmpStdout}" "${tmpStderr}"`;
      const result = runBash(script);

      // 현재 grep -qi "rate limit" 패턴에 의해 일반 코드도 감지될 수 있음.
      // 명세에 따라 미감지(exit 1)를 기대값으로 설정하여 오탐을 포착함.
      assert.equal(
        result.status,
        1,
        "오탐 발생: 일반 코드 내용에서 쿼타 초과 패턴이 감지되었습니다.",
      );
    });

    it("5. 빈 파일 시 미감지 (exit 1)", () => {
      fs.writeFileSync(tmpStdout, "");
      fs.writeFileSync(tmpStderr, "");
      const script = `${detectFunc}\nCLI_TYPE=test detect_quota_exceeded "${tmpStdout}" "${tmpStderr}"`;
      const result = runBash(script);
      assert.equal(result.status, 1);
    });
  });

  describe("auto_reroute 테스트", () => {
    it("1. codex → antigravity 전환 시 TFX_CLI_MODE=antigravity 설정 확인", () => {
      // auto_reroute는 exec bash "${BASH_SOURCE[0]}"로 프로세스 교체하므로
      // BASH_SOURCE[0]을 더미 스크립트로 가리켜 exec 결과를 캡처한다
      const wrapperScript = resolve(
        os.tmpdir(),
        `tfx-reroute-wrapper-1-${Date.now()}.sh`,
      );
      fs.writeFileSync(
        wrapperScript,
        `#!/usr/bin/env bash
set -uo pipefail
if [[ "\${1:-}" == "__rerouted_probe" ]]; then
  echo "REROUTED: MODE=\${TFX_CLI_MODE:-unset} FROM=\${TFX_REROUTED_FROM:-unset} PERMISSION=\${TFX_EXECUTION_MODE:-unset}"
  exit 0
fi
CODEX_BIN="echo"
AGY_BIN="agy"
AGENT_TYPE="__rerouted_probe"
PROMPT="test"
MCP_PROFILE="auto"
CLI_TYPE="codex"
TFX_EXECUTION_MODE="read_only"
TFX_ANTIGRAVITY_OK="1"
TFX_TMP="${isolatedTmp}"
${rerouteFixture}
auto_reroute codex
`,
      );
      fs.chmodSync(wrapperScript, 0o755);

      // BASH_SOURCE[0]이 dummyBashSource를 가리키도록 source 대신 직접 실행
      // exec가 dummyBashSource를 실행하면 REROUTED 메시지 출력
      const result = spawnSync(BASH_EXE, [wrapperScript], {
        cwd: PROJECT_ROOT,
        encoding: "utf8",
        env: {
          ...routeCliPolicyEnv(),
          PATH: `${FIXTURE_BIN}:${process.env.PATH || ""}`,
        },
      });
      fs.unlinkSync(wrapperScript);

      // exec로 프로세스가 교체되므로 전환 메시지만 확인
      assert.match(out(result), /Codex → Antigravity 자동 전환/);
      // Jev가 좁힌 권한은 다른 CLI로 넘어가도 유지한다.
      assert.match(
        out(result),
        /REROUTED: MODE=antigravity FROM=codex PERMISSION=read_only/,
      );
    });

    it("2. Antigravity readiness 미설정 시 codex 대체 CLI 미설치", () => {
      const wrapperScript = resolve(
        os.tmpdir(),
        `tfx-reroute-wrapper-3-${Date.now()}.sh`,
      );
      fs.writeFileSync(
        wrapperScript,
        `#!/usr/bin/env bash
set -uo pipefail
if [[ "\${1:-}" == "__rerouted_probe" ]]; then
  echo "REROUTED: MODE=\${TFX_CLI_MODE:-unset} FROM=\${TFX_REROUTED_FROM:-unset}"
  exit 0
fi
CODEX_BIN="echo"
AGY_BIN="agy"
AGENT_TYPE="__rerouted_probe"
PROMPT="test"
MCP_PROFILE="auto"
CLI_TYPE="codex"
unset TFX_ANTIGRAVITY_OK
TFX_TMP="${isolatedTmp}"
${rerouteFixture}
auto_reroute codex
`,
      );
      fs.chmodSync(wrapperScript, 0o755);

      const result = spawnSync(BASH_EXE, [wrapperScript], {
        cwd: PROJECT_ROOT,
        encoding: "utf8",
        env: {
          ...routeCliPolicyEnv(),
          PATH: `${FIXTURE_BIN}:${process.env.PATH || ""}`,
        },
      });
      fs.unlinkSync(wrapperScript);

      assert.match(out(result), /codex 대체 CLI 미설치 — 자동 전환 불가/);
    });

    it("3. antigravity → codex 전환 시 TFX_CLI_MODE=codex 설정 확인", () => {
      const wrapperScript = resolve(
        os.tmpdir(),
        `tfx-reroute-wrapper-4-${Date.now()}.sh`,
      );
      fs.writeFileSync(
        wrapperScript,
        `#!/usr/bin/env bash
set -uo pipefail
if [[ "\${1:-}" == "__rerouted_probe" ]]; then
  echo "REROUTED: MODE=\${TFX_CLI_MODE:-unset} FROM=\${TFX_REROUTED_FROM:-unset}"
  exit 0
fi
CODEX_BIN="codex"
AGY_BIN="agy"
TFX_CODEX_OK="1"
AGENT_TYPE="__rerouted_probe"
PROMPT="test"
MCP_PROFILE="auto"
CLI_TYPE="antigravity"
TFX_TMP="${isolatedTmp}"
${rerouteFixture}
auto_reroute antigravity
`,
      );
      fs.chmodSync(wrapperScript, 0o755);

      const result = spawnSync(BASH_EXE, [wrapperScript], {
        cwd: PROJECT_ROOT,
        encoding: "utf8",
        env: {
          ...routeCliPolicyEnv(),
          PATH: `${FIXTURE_BIN}:${process.env.PATH || ""}`,
        },
      });
      fs.unlinkSync(wrapperScript);

      assert.match(out(result), /Antigravity → Codex 자동 전환/);
      assert.match(out(result), /REROUTED: MODE=codex FROM=antigravity/);
    });

    it("4. 허용되고 가용한 대체 CLI가 없으면 fail-loud 78", () => {
      const script = `
${rerouteFixture}
export CODEX_BIN="nonexistent_codex_bin_123"
export AGY_BIN="nonexistent_agy_bin_123"
export TFX_CODEX_OK="0"
auto_reroute codex
`;
      const result = runBash(script);
      assert.equal(result.status, 78);
      assert.match(out(result), /codex 대체 CLI 미설치 — 자동 전환 불가/);
    });
  });

  describe("전체 스크립트 연동 테스트 (TFX_QUOTA_REROUTE 및 재귀 방지)", () => {
    it("6. TFX_QUOTA_REROUTE=0 시 detect는 동작하되 auto_reroute 미호출", () => {
      const result = runFullRoute({ TFX_QUOTA_REROUTE: "0" });

      assert.notEqual(result.status, 0); // 에러로 인해 종료되어야 함
      // TFX_QUOTA_REROUTE=0 조건에 의해 auto_reroute로 넘어가지 않아야 함
      // `[tfx-quota]` prefix 로 auto_reroute 메시지만 매칭 — `[tfx-route]` graceful degradation 은 제외
      assert.doesNotMatch(out(result), /\[tfx-quota\].*자동 전환/);
    });

    it("3. TFX_REROUTED_FROM 설정 시 중복 재귀 전환 방지", () => {
      const result = runFullRoute({ TFX_REROUTED_FROM: "codex" });

      assert.notEqual(result.status, 0);
      assert.doesNotMatch(out(result), /\[tfx-quota\].*자동 전환/);
    });

    it("7. 인증 오류(401)와 컨텍스트 초과 시 auto_reroute 미발동 검증", () => {
      const fakeAuthFail = resolve(
        os.tmpdir(),
        `fake-codex-auth-${Date.now()}.sh`,
      );
      const fakeCtxFail = resolve(
        os.tmpdir(),
        `fake-codex-ctx-${Date.now()}.sh`,
      );
      fs.writeFileSync(
        fakeAuthFail,
        '#!/usr/bin/env bash\necho "401 Unauthorized: quota exceeded"\nexit 1\n',
        { mode: 0o755 },
      );
      fs.writeFileSync(
        fakeCtxFail,
        '#!/usr/bin/env bash\necho "Error: context_length_exceeded (rate limit)"\nexit 1\n',
        { mode: 0o755 },
      );
      try {
        const authRes = runFullRoute({
          CODEX_BIN: fakeAuthFail,
          TFX_ANTIGRAVITY_OK: "1",
          AGY_BIN: toBashPath(resolve(PROJECT_ROOT, "tests/fixtures/bin/agy")),
        });
        assert.notEqual(authRes.status, 0);
        assert.doesNotMatch(out(authRes), /\[tfx-quota\].*자동 전환/);

        const ctxRes = runFullRoute({
          CODEX_BIN: fakeCtxFail,
          TFX_ANTIGRAVITY_OK: "1",
          AGY_BIN: toBashPath(resolve(PROJECT_ROOT, "tests/fixtures/bin/agy")),
        });
        assert.notEqual(ctxRes.status, 0);
        assert.doesNotMatch(out(ctxRes), /\[tfx-quota\].*자동 전환/);
      } finally {
        if (fs.existsSync(fakeAuthFail)) fs.unlinkSync(fakeAuthFail);
        if (fs.existsSync(fakeCtxFail)) fs.unlinkSync(fakeCtxFail);
      }
    });

    it("8. 1순위(codex)에서 2순위(antigravity), 3순위(claude)까지 순차 쿼터 재라우팅 검증", () => {
      const fakeAgyQuota = resolve(
        os.tmpdir(),
        `fake-agy-quota-chain-${Date.now()}.sh`,
      );
      const callsLog = resolve(
        os.tmpdir(),
        `fake-chain-calls-${Date.now()}.log`,
      );
      fs.writeFileSync(
        fakeAgyQuota,
        `#!/usr/bin/env bash
if [[ "\${1:-}" == "--help" ]]; then echo "--print --dangerously-skip-permissions"; exit 0; fi
if [[ "\${1:-}" == "models" ]]; then exit 0; fi
echo "antigravity" >> "${callsLog}"
echo "Quota pool exhausted. Resets in 1h00m00s." >&2
exit 1
`,
        { mode: 0o755 },
      );
      try {
        const res = runFullRoute({
          TFX_ANTIGRAVITY_OK: "1",
          AGY_BIN: toBashPath(fakeAgyQuota),
          CLAUDE_BIN: toBashPath(
            resolve(PROJECT_ROOT, "tests/fixtures/bin/claude"),
          ),
        });
        assert.equal(res.status, 0, out(res));
        assert.match(out(res), /Codex → Antigravity 자동 전환/);
        assert.match(out(res), /Antigravity → Claude 자동 전환/);
        assert.match(out(res), /rerouted_from=codex,antigravity|type=claude/);
      } finally {
        if (fs.existsSync(fakeAgyQuota)) fs.unlinkSync(fakeAgyQuota);
        if (fs.existsSync(callsLog)) fs.unlinkSync(callsLog);
      }
    });
  });
});
