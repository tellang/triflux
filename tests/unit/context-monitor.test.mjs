import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildContextUsageView } from "../../hud/context-monitor.mjs";

describe("hud/context-monitor.mjs", () => {
  it("stdin context의 토큰 수로 사용률을 계산한다", () => {
    const view = buildContextUsageView({
      context_window: {
        context_window_size: 200_000,
        current_usage: {
          input_tokens: 30_000,
          cache_read_input_tokens: 15_000,
        },
      },
    });
    assert.deepEqual(view, {
      usedTokens: 45_000,
      percent: 23,
      source: "stdin.tokens",
    });
  });

  it("stdin 사용량이 없으면 0%로 두고 출처를 none으로 표시한다", () => {
    const view = buildContextUsageView({ model: { id: "claude-opus-4-7" } });
    assert.deepEqual(view, { usedTokens: 0, percent: 0, source: "none" });
  });
});
