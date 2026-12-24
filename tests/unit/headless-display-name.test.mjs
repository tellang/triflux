import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildHeadlessAssignments } from "../../hub/team/cli/commands/start/start-headless.mjs";

describe("headless displayName / role separation", () => {
  it("keeps generated worker labels out of assignment role", () => {
    const assignments = buildHeadlessAssignments({
      agents: ["codex"],
      subtasks: ["implement the fix"],
      assigns: [],
      mcpProfile: "auto",
      model: "test-model",
      cwd: "/tmp",
    });

    assert.equal(assignments[0].role, "");
    assert.equal(assignments[0].displayName, "worker-1");
  });
});
