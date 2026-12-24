import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { resolveGitBashExecutable } from "../../hub/lib/bash-path.mjs";

describe("resolveGitBashExecutable", () => {
  it("prefers Git Bash on Windows when available", () => {
    const result = resolveGitBashExecutable({
      platform: "win32",
      exists(path) {
        return path === "C:/Program Files/Git/bin/bash.exe";
      },
    });

    assert.equal(result, "C:/Program Files/Git/bin/bash.exe");
  });

  it("returns null when Git Bash is unavailable", () => {
    const result = resolveGitBashExecutable({
      platform: "win32",
      exists() {
        return false;
      },
    });

    assert.equal(result, null);
  });

  it("returns null on non-Windows platforms", () => {
    const result = resolveGitBashExecutable({
      platform: "linux",
      exists() {
        return true;
      },
    });

    assert.equal(result, null);
  });
});
