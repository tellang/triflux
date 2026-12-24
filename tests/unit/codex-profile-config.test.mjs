import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";

import { resolveNestedCodexAgentProfile } from "../../scripts/lib/agent-route-policy.mjs";
import {
  managedCodexProfileContents,
  resolveCodexProfileConfigValues,
  sanitizeCodexProfileConfig,
  sanitizeCodexProfileConfigFile,
} from "../../scripts/lib/codex-profile-config.mjs";

const tmpRoots = [];

function makeHome() {
  const dir = mkdtempSync(join(tmpdir(), "tfx-codex-profile-config-"));
  tmpRoots.push(dir);
  return dir;
}

afterEach(() => {
  for (const root of tmpRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("codex legacy profile config sanitizer", () => {
  it("removes top-level profile selector and inline profile tables after MCP sections", () => {
    const codexHome = makeHome();
    writeFileSync(join(codexHome, "gpt55_low.config.toml"), 'model = "keep"\n');

    const source = [
      'profile = "gpt55_low"',
      'model = "gpt-5.5"',
      "",
      "[mcp_servers.tfx-hub]",
      'url = "http://127.0.0.1:27888/mcp"',
      "",
      "[profiles.gpt55_xhigh]",
      'model = "gpt-5.5"',
      'model_reasoning_effort = "xhigh"',
      "",
      "[profiles.gpt55_low]",
      'model = "gpt-5.5"',
      'model_reasoning_effort = "low"',
      "",
      "[mcp_servers.brave-search]",
      'url = "http://127.0.0.1:8101/sse"',
      "",
    ].join("\n");

    const result = sanitizeCodexProfileConfig(source, { codexHome });

    assert.equal(result.changed, true);
    assert.equal(result.removedTopLevelProfileSelector, true);
    assert.deepEqual(result.removedProfiles, ["gpt55_xhigh", "gpt55_low"]);
    assert.deepEqual(result.migratedProfiles, ["gpt55_xhigh"]);
    assert.ok(result.skippedProfileFiles.includes("gpt55_low"));
    assert.doesNotMatch(result.toml, /^profile\s*=/m);
    assert.doesNotMatch(result.toml, /^\[profiles\./m);
    assert.match(result.toml, /^\[mcp_servers\.tfx-hub\]/m);
    assert.match(result.toml, /^\[mcp_servers\.brave-search\]/m);
    assert.equal(
      readFileSync(join(codexHome, "gpt55_xhigh.config.toml"), "utf8"),
      'model = "gpt-5.5"\nmodel_reasoning_effort = "xhigh"\n',
    );
    assert.equal(
      readFileSync(join(codexHome, "gpt55_low.config.toml"), "utf8"),
      'model = "keep"\n',
    );
  });

  it("file sanitizer writes a backup once and is idempotent", () => {
    const codexHome = makeHome();
    const configPath = join(codexHome, "config.toml");
    writeFileSync(
      configPath,
      [
        'model = "gpt-5.5"',
        "[profiles.gpt55_med]",
        'model_reasoning_effort = "medium"',
        "",
      ].join("\n"),
      { mode: 0o600 },
    );

    const first = sanitizeCodexProfileConfigFile(configPath, {
      now: () => new Date("2026-06-17T00:00:00Z"),
    });
    const second = sanitizeCodexProfileConfigFile(configPath, {
      now: () => new Date("2026-06-17T00:01:00Z"),
    });

    assert.equal(first.changed, true);
    assert.equal(second.changed, false);
    assert.equal(
      existsSync(`${configPath}.bak-codex-profile-sanitize-20260617-000000`),
      true,
    );
    assert.equal(
      existsSync(`${configPath}.bak-codex-profile-sanitize-20260617-000100`),
      false,
    );
    assert.doesNotMatch(readFileSync(configPath, "utf8"), /^\[profiles\./m);
    // config.toml 에 비밀이 있을 수 있어 0600 이 다시 쓰기와 백업에서 유지돼야 한다.
    const mode = (path) => statSync(path).mode & 0o777;
    assert.equal(mode(configPath), 0o600);
    assert.equal(
      mode(`${configPath}.bak-codex-profile-sanitize-20260617-000000`),
      0o600,
    );
    // Atomic write must not leave behind a `.tmp-*` staging file; rename
    // consumes it. A leftover temp would mean a torn/aborted write.
    assert.equal(
      readdirSync(codexHome).some((name) => name.includes(".tmp-")),
      false,
      "atomic sanitize should leave no .tmp- staging file",
    );
  });
});

describe("codexProfileConfigOverrides", () => {
  it("managedCodexProfileContents는 가족 프로필 파일만 생성 대상으로 담고 결합 프로필 조회 시 가족 파일로 폴백한다", () => {
    const codexHome = makeHome();
    const { contents } = managedCodexProfileContents({
      codexHome,
      allowCommand: false,
      persist: false,
    });
    assert.ok(Object.hasOwn(contents, "sol"));
    assert.ok(Object.hasOwn(contents, "astra"));
    assert.equal(Object.hasOwn(contents, "sol_high"), false);
    assert.equal(Object.hasOwn(contents, "astra_max"), false);

    writeFileSync(
      join(codexHome, "sol.config.toml"),
      'model = "gpt-6.2-sol"\n',
    );
    writeFileSync(
      join(codexHome, "sol_high.config.toml"),
      'model = "gpt-6.0-stale"\n',
    );
    assert.deepEqual(
      resolveCodexProfileConfigValues("sol_high", { codexHome }),
      {
        model: "gpt-6.2-sol",
        effort: "high",
      },
    );
  });

  it("중첩 역할의 관리 프로필은 effort 없는 파일에서도 선택을 유지한다", () => {
    const codexHome = makeHome();
    writeFileSync(
      join(codexHome, "sol_high.config.toml"),
      'model = "gpt-6.1-sol"\n',
    );
    assert.equal(
      resolveNestedCodexAgentProfile("architect", {
        profileOverride: "sol_high",
        codexHome,
      }),
      "sol_high",
    );
  });

  it("중첩 역할의 custom 프로필은 effort를 알 수 없어도 선택을 유지한다", () => {
    assert.equal(
      resolveNestedCodexAgentProfile("architect", {
        profileOverride: "private_high",
        codexHome: makeHome(),
      }),
      "private_high",
    );
  });
});
