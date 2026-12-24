import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildClaudeSessionProjection,
  removeClaudeSessionProjection,
  writeClaudeSessionProjection,
} from "../../hub/team/claude-session-projection.mjs";

test("writeClaudeSessionProjection writes pid-named JSON and remove deletes only that file", async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "claude-session-proj-"));
  const sessionsDir = path.join(tmp, "sessions");
  const projection = buildClaudeSessionProjection({
    pid: 4567,
    procStart: "Wed May 20 08:02:53 2026",
    sessionId: "feedface-1111-2222-3333-444444444444",
    short: "feedface",
    cwd: "/tmp/project",
    name: "Triflux gemini reviewer",
    agent: "gemini",
    startedAt: 100,
    updatedAt: 200,
  });

  const sessionPath = await writeClaudeSessionProjection(
    sessionsDir,
    projection,
  );
  const parsed = JSON.parse(await fs.readFile(sessionPath, "utf8"));

  assert.equal(sessionPath, path.join(sessionsDir, "4567.json"));
  assert.deepEqual(parsed, projection);

  await removeClaudeSessionProjection(sessionPath);
  await assert.rejects(() => fs.access(sessionPath), /ENOENT/);
  await fs.rm(tmp, { recursive: true, force: true });
});
