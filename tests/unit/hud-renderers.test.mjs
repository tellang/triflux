import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { claudeOrange, codexWhite, geminiBlue } from "../../hud/colors.mjs";
import {
  getClaudeRows,
  getMicroLine,
  getProviderRow,
} from "../../hud/renderers.mjs";
import { stripAnsi } from "../../hud/utils.mjs";

process.env.COLUMNS = "200";
const context = { percent: 25, display: "25%" };
const usage = { fiveHourPercent: 17, weeklyPercent: 42 };
const options = {
  accountName: "developer@example.test",
  promptCache: {
    warm: true,
    caching_observed: true,
    expires_at: 180,
    ttl: "5m",
  },
};

function claude(tier, overrides = {}) {
  return getClaudeRows(tier, context, usage, { ...options, ...overrides })[0];
}

describe("HUD 표시", () => {
  it("살아 있는 캐시는 full 5h 게이지 뒤 공백을 + 로 바꾸고 폭은 그대로다", (t) => {
    t.mock.method(Date, "now", () => 0);
    const warm = claude("full");
    const cold = claude("full", { promptCache: undefined });
    assert.ok(warm.left.includes(claudeOrange("+")));
    assert.match(stripAnsi(warm.left), /^5h:\S{5}\+/);
    assert.equal(stripAnsi(warm.left).length, stripAnsi(cold.left).length);
    assert.equal(warm.prefix, cold.prefix);
    const x = getProviderRow("full", "codex", "x", codexWhite, null, "dev", {
      promptCache: { expiresAt: 1_800_000, ttlMs: 1_800_000 },
    });
    assert.ok(x.left.includes(codexWhite("+")));
    for (const tier of ["compact", "minimal", "micro", "nano"])
      assert.doesNotMatch(stripAnsi(claude(tier).left), /\+/);
  });

  it("식거나 정보 없는 캐시는 원래 공백을 쓴다", (t) => {
    t.mock.method(Date, "now", () => 0);
    for (const promptCache of [
      undefined,
      { ...options.promptCache, caching_observed: false },
      { ...options.promptCache, warm: false },
      { ...options.promptCache, expires_at: null },
      { ...options.promptCache, expires_at: 0 },
    ]) {
      assert.match(
        stripAnsi(claude("full", { promptCache }).left),
        /^5h:\S{5} /,
      );
    }
  });

  it("프로젝트 쿼터를 읽으면 GCP 대신 사용률과 리셋 시간을 보인다", () => {
    const quota = {
      auth: "project",
      usedPercent: 74,
      resetTime: new Date(Date.now() + 3 * 86400000).toISOString(),
    };
    const row = getProviderRow(
      "full",
      "antigravity",
      "a",
      geminiBlue,
      quota,
      "project",
    );
    assert.ok(!stripAnsi(row.left).includes("GCP"));
    assert.match(stripAnsi(row.left), /74%/);
    assert.match(stripAnsi(row.left), /\dd/);
    const micro = getMicroLine(context, usage, null, {
      antigravityQuota: quota,
    });
    assert.match(stripAnsi(micro), /a:\s*74%/);
  });
});
