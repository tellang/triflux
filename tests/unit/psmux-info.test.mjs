import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { probePsmuxSupport } from "../../scripts/lib/psmux-info.mjs";

describe("psmux-info", () => {
  it("probePsmuxSupport detects required commands from help output", () => {
    const calls = [];
    const result = probePsmuxSupport({
      execFileSyncFn(command, args) {
        calls.push([command, ...args]);
        if (args[0] === "-V") return "psmux 3.3.1";
        if (args[0] === "--help")
          return "new-session\nattach-session\nkill-session\ncapture-pane\ndetach-client\n";
        throw new Error("unexpected");
      },
    });

    assert.equal(result.installed, true);
    assert.equal(result.ok, true);
    assert.equal(result.recommended, true);
    assert.deepEqual(result.missingCommands, []);
    assert.deepEqual(calls, [
      ["psmux", "-V"],
      ["psmux", "--help"],
    ]);
  });

  it("probePsmuxSupport marks missing commands as incompatible", () => {
    const result = probePsmuxSupport({
      execFileSyncFn(_command, args) {
        if (args[0] === "-V") return "psmux 3.2.0";
        if (args[0] === "--help")
          return "new-session\nattach-session\nkill-session\n";
        throw new Error("unexpected");
      },
    });

    assert.equal(result.installed, true);
    assert.equal(result.ok, false);
    assert.equal(result.recommended, false);
    assert.deepEqual(result.missingCommands, ["capture-pane"]);
    assert.deepEqual(result.missingOptionalCommands, ["detach-client"]);
  });
});
