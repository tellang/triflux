import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseClaudeUsageResponse } from "../../hud/providers/claude.mjs";

describe("parseClaudeUsageResponse", () => {
  it("ignores model-specific weekly buckets and keeps unified weekly usage", () => {
    const result = parseClaudeUsageResponse({
      five_hour: { utilization: 42, resets_at: "2026-04-22T10:00:00Z" },
      seven_day: { utilization: 13, resets_at: "2026-04-29T10:00:00Z" },
      seven_day_sonnet: {
        utilization: 67,
        resets_at: "2026-04-30T10:00:00Z",
      },
      seven_day_opus: {
        utilization: 89,
        resets_at: "2026-05-01T10:00:00Z",
      },
    });

    assert.equal(result.weeklyPercent, 13);
    assert.equal(result.weeklyResetsAt, "2026-04-29T10:00:00Z");
    assert.equal(result.sonnetWeeklyPercent, undefined);
    assert.equal(result.sonnetWeeklyResetsAt, undefined);
    assert.equal(result.opusWeeklyPercent, undefined);
    assert.equal(result.opusWeeklyResetsAt, undefined);
  });

  it("treats utilization=null as 0% (no usage in window)", () => {
    const result = parseClaudeUsageResponse({
      five_hour: { utilization: null, resets_at: "2026-04-22T10:00:00Z" },
      seven_day: { utilization: 5, resets_at: "2026-04-29T10:00:00Z" },
    });
    assert.equal(result.fiveHourPercent, 0);
    assert.equal(result.weeklyPercent, 5);
  });

  it("returns null percent when five_hour key is absent (API anomaly, not 0%)", () => {
    const result = parseClaudeUsageResponse({
      seven_day: { utilization: 13, resets_at: "2026-04-29T10:00:00Z" },
    });
    assert.equal(
      result.fiveHourPercent,
      null,
      "missing key must surface as null (--% placeholder), not 0%",
    );
    assert.equal(result.weeklyPercent, 13);
    assert.equal(result.fiveHourResetsAt, null);
  });
});
