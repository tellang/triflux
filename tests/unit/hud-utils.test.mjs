import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import {
  acquireSpawnLock,
  formatResetRemaining,
  formatResetRemainingDayHour,
  parseRetryAfterMs,
} from "../../hud/utils.mjs";

const TEMP_DIRS = [];

function withMockedNow(nowMs, fn) {
  const originalNow = Date.now;
  Date.now = () => nowMs;
  try {
    return fn();
  } finally {
    Date.now = originalNow;
  }
}

afterEach(() => {
  while (TEMP_DIRS.length > 0) {
    const dir = TEMP_DIRS.pop();
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
});

describe("hud/utils.mjs", () => {
  it("advanceToNextCycle returns next reset (not now) at exact cycle boundary", () => {
    const FIVE_H = 5 * 60 * 60 * 1000;
    const SEVEN_D = 7 * 24 * 60 * 60 * 1000;
    const nowMs = Date.parse("2026-04-22T00:00:00.000Z");

    withMockedNow(nowMs, () => {
      const epoch5h = new Date(nowMs - FIVE_H).toISOString();
      const epoch7d = new Date(nowMs - SEVEN_D).toISOString();

      // exact boundary: elapsed == cycleMs → 다음 reset = now + cycle
      assert.equal(
        formatResetRemaining(epoch5h, FIVE_H),
        "5h00m",
        "exact 5h boundary should display 5h00m, not n/a",
      );
      assert.equal(
        formatResetRemainingDayHour(epoch7d, SEVEN_D),
        "07d00h",
        "exact 7d boundary should display 07d00h, not n/a",
      );

      // double boundary: elapsed == 2 * cycleMs → +1 cycle from now
      const epoch10h = new Date(nowMs - 2 * FIVE_H).toISOString();
      assert.equal(formatResetRemaining(epoch10h, FIVE_H), "5h00m");

      // 1ms past boundary still works
      const epoch5hPlus = new Date(nowMs - FIVE_H - 1).toISOString();
      assert.equal(formatResetRemaining(epoch5hPlus, FIVE_H), "4h59m");
    });
  });
});

describe("갱신 락과 Retry-After", () => {
  it("락은 ttl 안에서만 막고, 시계가 뒤로 간 락은 깨진 것으로 본다", () => {
    const lock = join(tmpdir(), `tfx-hud-lock-${process.pid}`);
    const now = 1_000_000;
    try {
      assert.equal(acquireSpawnLock(lock, 30_000, now), true);
      assert.equal(acquireSpawnLock(lock, 30_000, now + 10_000), false);
      assert.equal(acquireSpawnLock(lock, 30_000, now + 31_000), true);
      writeFileSync(lock, JSON.stringify({ t: now + 3_600_000 }));
      assert.equal(acquireSpawnLock(lock, 30_000, now), true);
    } finally {
      rmSync(lock, { force: true });
    }
  });

  it("Retry-After 는 초와 HTTP 날짜를 받는다", () => {
    const now = Date.parse("2026-10-10T00:00:00Z");
    assert.equal(parseRetryAfterMs("120", now), 120_000);
    assert.equal(
      parseRetryAfterMs("Sat, 10 Oct 2026 00:05:00 GMT", now),
      300_000,
    );
    assert.equal(parseRetryAfterMs("0", now), null);
    assert.equal(parseRetryAfterMs(undefined, now), null);
  });
});
