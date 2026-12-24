import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { resolveHudCliVisibility } from "../../hud/cli-policy.mjs";

// getMicroLine 은 터미널 폭으로 잘라낸다. 좁은 터미널에서 세그먼트가 잘려
// 판정이 흔들리지 않도록 폭을 고정한다. getTerminalColumns 는 첫 호출에서
// 캐시하므로 아래 어떤 렌더 호출보다 먼저 정해지면 된다.
process.env.COLUMNS = "200";

// 실제 홈이나 머신 프로파일을 읽지 않도록 존재하지 않는 경로를 고정한다.
const MISSING_PROFILE = join(
  tmpdir(),
  "tfx-hud-cli-policy-absent",
  "machine-profile.env",
);

function envWith(overrides = {}) {
  return { TFX_MACHINE_PROFILE_PATH: MISSING_PROFILE, ...overrides };
}

describe("hud/cli-policy: resolveHudCliVisibility", () => {
  it("정책 판독이 예외를 던지면 fail-open 으로 전부 표시한다", () => {
    const visibility = resolveHudCliVisibility(envWith(), {
      resolve: () => {
        throw new Error("machine profile 판독 실패");
      },
    });
    assert.deepEqual(visibility, {
      showCodex: true,
      antigravityAllowed: true,
      policy: null,
    });
  });
});
