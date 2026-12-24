// ensure-codex-hooks 직렬화/멱등 회귀 테스트 (issue #394 배경)
//
// 핵심 계약:
// 1. 기록은 codex CLI 0.137+ canonical 인 table-header 형식만 사용한다.
// 2. strip/수렴 판정은 inline dotted-key / table-header 양 형식을 모두 인식한다.
// 3. 이미 수렴 상태면 config 를 재기록하지 않는다 (SessionStart 마다 호출되므로).
// 4. 어떤 입력 조합에서도 같은 키가 2회 직렬화되지 않는다 (TOML duplicate key
//    = codex 전 호출 즉사).
//
// 전부 mkdtemp 격리해 실 ~/.codex 를 건드리지 않는다.

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import {
  computeTrustedHookHash,
  ensureCodexHooks,
} from "../ensure-codex-hooks.mjs";

const TEMP_DIRS = [];

function makeCodexHome() {
  const dir = mkdtempSync(join(tmpdir(), "tfx-ensure-codex-hooks-"));
  TEMP_DIRS.push(dir);
  return dir;
}

afterEach(() => {
  while (TEMP_DIRS.length > 0) {
    rmSync(TEMP_DIRS.pop(), { recursive: true, force: true });
  }
});

describe("관리 Codex 훅 표시 문구", () => {
  it("두 handler의 표시 문구만 추가하고 타사 훅과 설정을 보존하며 멱등이다", () => {
    const codexHome = makeCodexHome();
    const configPath = join(codexHome, "config.toml");
    const config =
      'model = "gpt-6.1-sol"\n[hooks.state."foreign:stop:0:0"]\ntrusted_hash = "sha256:foreign"\n';
    writeFileSync(configPath, config);
    const foreign = {
      matcher: "startup",
      hooks: [
        {
          type: "command",
          command: "foreign-hook",
          timeout: 7,
          statusMessage: "기존 표시",
        },
      ],
    };
    const metadata = {
      description: "사용자 훅 설명",
      custom: { enabled: true },
    };
    writeFileSync(
      join(codexHome, "hooks.json"),
      JSON.stringify({
        ...metadata,
        hooks: {
          SessionStart: [foreign],
          UserPromptSubmit: [foreign],
          Stop: [foreign],
        },
      }),
    );
    const opts = {
      codexHome,
      nodeBin: "/test/node",
      hookScriptPath: "/test/hooks/codex-session-hook.mjs",
      platform: "darwin",
      trust: false,
    };
    const first = ensureCodexHooks(opts);
    const hooksText = readFileSync(first.hooksPath, "utf8");
    const result = JSON.parse(hooksText);
    assert.equal(result.description, metadata.description);
    assert.deepEqual(result.custom, metadata.custom);
    assert.deepEqual(result.hooks.SessionStart[0], foreign);
    assert.deepEqual(result.hooks.UserPromptSubmit[0], foreign);
    assert.deepEqual(result.hooks.Stop[0], foreign);
    assert.deepEqual(result.hooks.SessionStart[1], {
      matcher: "startup|resume|clear|compact",
      hooks: [
        {
          type: "command",
          command: '"/test/node" "/test/hooks/codex-session-hook.mjs" register',
          timeout: 15,
          statusMessage: "Triflux 세션 등록",
        },
      ],
    });
    assert.deepEqual(result.hooks.UserPromptSubmit[1], {
      hooks: [
        {
          type: "command",
          command:
            '"/test/node" "/test/hooks/codex-session-hook.mjs" heartbeat',
          timeout: 10,
          statusMessage: "Triflux 세션 활동 갱신",
        },
      ],
    });
    assert.deepEqual(result.hooks.Stop[1], {
      hooks: [
        {
          type: "command",
          command: '"/test/node" "/test/hooks/codex-session-hook.mjs" stop',
          timeout: 10,
          statusMessage: "Triflux 리드 승계 점검",
        },
      ],
    });
    assert.equal(first.changedConfig, false);
    assert.equal(readFileSync(configPath, "utf8"), config);
    const second = ensureCodexHooks(opts);
    assert.equal(second.changedHooks, false);
    assert.equal(second.changedConfig, false);
    assert.equal(readFileSync(first.hooksPath, "utf8"), hooksText);
    assert.equal(readFileSync(configPath, "utf8"), config);
  });
  it("표시 문구 추가는 기존 승인 기록을 바꾸거나 새 정의를 승인한 것으로 보지 않는다", () => {
    const codexHome = makeCodexHome();
    const opts = {
      codexHome,
      nodeBin: "/test/node",
      hookScriptPath: "/test/hooks/codex-session-hook.mjs",
      trust: false,
    };
    const first = ensureCodexHooks(opts);
    const hooks = JSON.parse(readFileSync(first.hooksPath, "utf8")).hooks;
    const config = [
      ["SessionStart", "session_start"],
      ["UserPromptSubmit", "user_prompt_submit"],
      ["Stop", "stop"],
    ]
      .map(([event, label]) => {
        const group = hooks[event][0];
        const hash = computeTrustedHookHash({
          eventName: label,
          matcher: group.matcher,
          command: group.hooks[0].command,
          timeout: group.hooks[0].timeout,
        });
        return `[hooks.state."${first.hooksPath}:${label}:0:0"]\ntrusted_hash = "${hash}"\n`;
      })
      .join("\n");
    writeFileSync(first.configPath, config);
    const result = ensureCodexHooks(opts);
    assert.equal(result.changedConfig, false);
    assert.equal(result.trusted, false);
    assert.equal(readFileSync(first.configPath, "utf8"), config);
  });
});
