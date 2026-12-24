import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { computeClaudeUsagePollState } from "../../hud/providers/claude.mjs";

describe("hud usage backoff", () => {
  it("다른 Claude 계정 캐시는 숨기고, 갱신에 실패한 뒤 남은 값은 stale 로 표시한다", () => {
    const home = mkdtempSync(join(tmpdir(), "triflux-claude-account-"));
    try {
      const snapshots = JSON.parse(
        execFileSync(
          process.execPath,
          [
            "--input-type=module",
            "-e",
            `
          import { mkdirSync, writeFileSync } from "node:fs";
          import { join } from "node:path";
          import { CLAUDE_USAGE_CACHE_PATH, OMC_PLUGIN_USAGE_CACHE_PATH } from ${JSON.stringify(new URL("../../hud/constants.mjs", import.meta.url).href)};
          import { readClaudeUsageSnapshot, writeClaudeUsageCache } from ${JSON.stringify(new URL("../../hud/providers/claude.mjs", import.meta.url).href)};
          import { readJson, writeJsonSafe } from ${JSON.stringify(new URL("../../hud/utils.mjs", import.meta.url).href)};
          mkdirSync(process.env.CLAUDE_CONFIG_DIR, { recursive: true });
          writeFileSync(join(process.env.CLAUDE_CONFIG_DIR, ".claude.json"), JSON.stringify({ oauthAccount: { accountUuid: "current", emailAddress: "same@example.test" } }));
          const data = { fiveHourPercent: 40, weeklyPercent: 60 };
          writeJsonSafe(OMC_PLUGIN_USAGE_CACHE_PATH, { timestamp: Date.now(), data });
          const snapshots = [];
          for (const errorType of [null, "auth", "network", "rate_limit"]) {
            writeJsonSafe(CLAUDE_USAGE_CACHE_PATH, { timestamp: Date.now(), account: "old", data, error: !!errorType, errorType, nextRefreshAt: Date.now() + 60000 });
            snapshots.push(readClaudeUsageSnapshot());
          }
          writeClaudeUsageCache(null, { type: "auth" });
          snapshots.push(readClaudeUsageSnapshot());
          snapshots.push({ account: readJson(CLAUDE_USAGE_CACHE_PATH).account });
          for (const type of ["auth", "network", "rate_limit"]) {
            writeJsonSafe(CLAUDE_USAGE_CACHE_PATH, { timestamp: Date.now(), account: "current", data });
            writeClaudeUsageCache(null, { type });
            snapshots.push(readClaudeUsageSnapshot());
          }
          process.stdout.write(JSON.stringify(snapshots));
        `,
          ],
          {
            encoding: "utf8",
            env: {
              ...process.env,
              HOME: home,
              USERPROFILE: home,
              CLAUDE_CONFIG_DIR: join(home, "config"),
            },
          },
        ),
      );
      for (const snapshot of snapshots.slice(0, 3)) {
        assert.equal(snapshot.data, null);
        assert.equal(snapshot.shouldRefresh, true);
      }
      assert.equal(snapshots[3].data, null);
      assert.equal(snapshots[3].shouldRefresh, false);
      assert.equal(snapshots[4].data, null);
      assert.equal(snapshots[4].shouldRefresh, true);
      assert.equal(snapshots[5].account, "old");
      for (const snapshot of snapshots.slice(6)) {
        assert.equal(snapshot.data.fiveHourPercent, 40);
        assert.equal(snapshot.isStale, true);
      }
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it("escalates 429 backoff through 10s, 30s, 60s, then caps at 120s", () => {
    assert.equal(
      computeClaudeUsagePollState({
        consecutive429s: 0,
        outcome: "rate_limit",
        random: () => 0.5,
      }).baseDelayMs,
      10_000,
    );
    assert.equal(
      computeClaudeUsagePollState({
        consecutive429s: 1,
        outcome: "rate_limit",
        random: () => 0.5,
      }).baseDelayMs,
      30_000,
    );
    assert.equal(
      computeClaudeUsagePollState({
        consecutive429s: 2,
        outcome: "rate_limit",
        random: () => 0.5,
      }).baseDelayMs,
      60_000,
    );
    assert.equal(
      computeClaudeUsagePollState({
        consecutive429s: 3,
        outcome: "rate_limit",
        random: () => 0.5,
      }).baseDelayMs,
      120_000,
    );
    assert.equal(
      computeClaudeUsagePollState({
        consecutive429s: 99,
        outcome: "rate_limit",
        random: () => 0.5,
      }).baseDelayMs,
      120_000,
    );
  });
});
