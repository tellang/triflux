import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildContextUsageView,
  classifyContextThreshold,
} from "../../hud/context-monitor.mjs";

describe("hud/context-monitor.mjs", () => {
  it("stdin context에서 표시값을 생성한다", () => {
    const view = buildContextUsageView({
      context_window: {
        context_window_size: 200_000,
        current_usage: {
          input_tokens: 30_000,
          cache_read_input_tokens: 15_000,
        },
      },
    });
    assert.equal(view.display, "45K/200K (23%)");
    assert.equal(view.warningLevel, "ok");
  });

  it("stdin 사용량이 없으면 stale monitor 스냅샷을 CTX로 표시하지 않는다", () => {
    const view = buildContextUsageView({ model: { id: "claude-opus-4-7" } });
    assert.equal(view.limitTokens, 0);
    assert.equal(view.display, "--");
    assert.equal(view.warningLevel, "ok");
  });

  it("임계값 경계값(소수 포함)을 정확히 분류한다", () => {
    assert.equal(classifyContextThreshold(59.9).level, "ok");
    assert.equal(classifyContextThreshold(60.0).level, "info");
    assert.equal(classifyContextThreshold(79.9).level, "info");
    assert.equal(classifyContextThreshold(80.0).level, "warn");
    assert.equal(classifyContextThreshold(89.9).level, "warn");
    assert.equal(classifyContextThreshold(90.0).level, "critical");
  });
});
