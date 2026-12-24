import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createWtManager } from "../../hub/team/wt-manager.mjs";

describe("wt-manager non-Windows stub", () => {
  it("createWtManager는 darwin에서 throw 하지 않고 stub manager 를 반환한다", () => {
    const wt = createWtManager({ deps: { platform: () => "darwin" } });
    assert.ok(wt, "stub manager 반환되어야 함");
    assert.equal(typeof wt.createTab, "function");
    assert.equal(typeof wt.ensureWtProfile, "function");
    assert.equal(typeof wt.getEnvironmentInfo, "function");
  });

  it("stub createTab 은 false 를 비동기 반환한다", async () => {
    const wt = createWtManager({ deps: { platform: () => "darwin" } });
    const result = await wt.createTab({ title: "x", command: "echo" });
    assert.equal(result, false);
  });
});
