// tests/unit/ssh-retry.test.mjs

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isTransientSshError } from "../../hub/lib/ssh-retry.mjs";

describe("ssh-retry", () => {
  describe("isTransientSshError", () => {
    it("connection reset 감지", () => {
      const err = new Error(
        "ssh: connect to host 192.0.2.64: Connection reset by peer",
      );
      assert.ok(isTransientSshError(err));
    });

    it("stderr 필드에서도 감지", () => {
      const err = new Error("command failed");
      err.stderr = "ssh: connect to host ultra4: Connection reset by peer";
      assert.ok(isTransientSshError(err));
    });

    it("비-transient 에러는 false", () => {
      const err = new Error("Permission denied (publickey)");
      assert.ok(!isTransientSshError(err));
    });
  });
});
