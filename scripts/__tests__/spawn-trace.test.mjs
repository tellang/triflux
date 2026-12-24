import assert from "node:assert/strict";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";

const TEST_LOG_DIR = join(tmpdir(), `spawn-trace-test-${Date.now()}`);
let importSequence = 0;

async function loadSpawnTraceModule() {
  importSequence += 1;
  return import(`../../hub/lib/spawn-trace.mjs?test=${importSequence}`);
}

describe("spawn-trace", () => {
  before(() => {
    mkdirSync(TEST_LOG_DIR, { recursive: true });
  });

  after(() => {
    try {
      rmSync(TEST_LOG_DIR, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  it("removes trace logs older than the retention window", async () => {
    const mod = await loadSpawnTraceModule();
    const dir = join(TEST_LOG_DIR, "retention");
    mkdirSync(dir, { recursive: true });
    for (const day of ["2026-09-30", "2026-10-01"]) {
      writeFileSync(join(dir, `spawn-trace-${day}.jsonl`), "{}\n");
    }
    writeFileSync(join(dir, "other.jsonl"), "{}\n");

    mod.pruneOldTraceLogs(dir, "2026-10-08");

    assert.equal(existsSync(join(dir, "spawn-trace-2026-09-30.jsonl")), false);
    assert.equal(existsSync(join(dir, "spawn-trace-2026-10-01.jsonl")), true);
    assert.equal(existsSync(join(dir, "other.jsonl")), true);
  });

  it("redacts prompts and key input but keeps control tokens", async () => {
    const mod = await loadSpawnTraceModule();
    const prompt = "리뷰해라 $(id) ".repeat(10);
    const entry = mod.redactTraceEntry({
      command: "tmux",
      args: ["send-keys", "-t", "s:0.1", "-l", "sk-short", "Enter"],
      error: `Command failed: claude --print ${prompt}`,
    });
    assert.deepEqual(entry.args.slice(0, 4), [
      "send-keys",
      "-t",
      "s:0.1",
      "-l",
    ]);
    assert.match(entry.args[4], /^<redacted len=8 sha256=[0-9a-f]{12}>$/);
    // -l 이면 Enter 도 글자 그대로 입력된다
    assert.match(entry.args[5], /^<redacted/);
    const named = mod.redactTraceEntry({
      args: ["send-keys", "-t", "s", "Enter", "--", "-tok"],
    }).args;
    assert.equal(named[3], "Enter");
    const dashed = mod.redactTraceEntry({
      args: ["send-keys", "-lt", "s", "--", "-tok"],
    }).args;
    assert.deepEqual(dashed.slice(0, 3), ["send-keys", "-lt", "s"]);
    assert.match(dashed[4], /^<redacted/);
    const print = mod.redactTraceEntry({ args: ["--print", "hi", "--seed=x"] });
    assert.deepEqual(
      print.args.map((a) => a.startsWith("--") || a.startsWith("<")),
      [true, true, true],
    );
    assert.ok(
      !JSON.stringify([entry, print]).match(/sk-short|\$\(id\)|"hi"|=x"/),
    );
  });

  it("reload restores the default rate after an override is removed", async () => {
    const original = process.env.TRIFLUX_MAX_SPAWN_RATE;
    delete process.env.TRIFLUX_MAX_SPAWN_RATE;
    const mod = await loadSpawnTraceModule();
    const defaultRate = mod.getMaxSpawnPerSec();
    try {
      process.env.TRIFLUX_MAX_SPAWN_RATE = "7";
      assert.equal(mod.reload(), 7);
      delete process.env.TRIFLUX_MAX_SPAWN_RATE;
      assert.equal(mod.reload(), defaultRate);
    } finally {
      if (original == null) delete process.env.TRIFLUX_MAX_SPAWN_RATE;
      else process.env.TRIFLUX_MAX_SPAWN_RATE = original;
    }
  });

  it("strips trace-specific options before passing to child_process", async () => {
    const mod = await loadSpawnTraceModule();
    // reason and dedupe should not cause child_process to error
    const result = mod.execFileSync(
      "node",
      ["-e", 'process.stdout.write("ok")'],
      {
        encoding: "utf8",
        windowsHide: true,
        reason: "test:strip-options",
        dedupe: "test-key",
      },
    );
    assert.equal(result.trim(), "ok");
  });
});
