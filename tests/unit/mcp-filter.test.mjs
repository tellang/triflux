import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildMcpPolicy,
  getCodexConfigOverrides,
} from "../../scripts/lib/mcp-filter.mjs";

const fixtureDir = mkdtempSync(join(tmpdir(), "tfx-mcp-policy-"));
const codexConfig = join(fixtureDir, "config.toml");
writeFileSync(
  codexConfig,
  [
    "context7",
    "brave-search",
    "exa",
    "tavily",
    "playwright",
    "sequential-thinking",
  ]
    .map(
      (name) => `[mcp_servers.${name}]\nurl = "http://fixture.invalid/mcp"\n`,
    )
    .join("\n"),
);
after(() => rmSync(fixtureDir, { recursive: true, force: true }));

describe("mcp-filter", () => {
  it("delimited 출력은 라우터가 읽는 6필드를 레코드 구분자로 잇는다", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "tfx-mcp-filter-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const inventoryFile = join(dir, "inventory.json");
    const config = join(dir, "config.toml");
    writeFileSync(
      config,
      '[mcp_servers.context7]\nurl="https://c7.invalid/mcp"\n[mcp_servers.playwright]\nurl="https://pw.invalid/mcp"\n',
    );
    writeFileSync(
      inventoryFile,
      JSON.stringify({
        codex: {
          servers: [{ name: "context7", tool_count: 2, domain_tags: ["docs"] }],
        },
      }),
    );
    const output = execFileSync(
      process.execPath,
      [
        fileURLToPath(
          new URL("../../scripts/lib/mcp-filter.mjs", import.meta.url),
        ),
        "delimited",
        "--agent",
        "code-reviewer",
        "--profile",
        "auto",
        "--available",
        "context7,playwright",
        "--inventory-file",
        inventoryFile,
        "--codex-config",
        config,
      ],
      { encoding: "utf8" },
    );
    assert.deepEqual(output.split("\x1e"), [
      "auto",
      "reviewer",
      "context7으로 관련 문서를 조회하세요.",
      "context7",
      [
        "-c",
        "mcp_servers.context7.enabled=true",
        "-c",
        'mcp_servers.context7.enabled_tools=["resolve-library-id","query-docs"]',
        "-c",
        "mcp_servers.playwright.enabled=false",
      ].join("\x1f"),
      JSON.stringify({
        mcp_servers: {
          context7: {
            enabled: true,
            enabled_tools: ["resolve-library-id", "query-docs"],
          },
          playwright: { enabled: false },
        },
      }),
    ]);
  });

  it("executor 프로필은 코드 구현 문맥에서 context7만 허용한다 (검색/브라우징 stall 방지)", () => {
    const policy = buildMcpPolicy({
      codexConfig,
      agentType: "executor",
      requestedProfile: "auto",
      availableServers: [
        "context7",
        "brave-search",
        "exa",
        "tavily",
        "playwright",
      ],
      taskText:
        "Implement CLI parser, fix failing unit test, and check the package API docs.",
    });

    assert.deepEqual(policy.allowedServers, ["context7"]);
    assert.deepStrictEqual(policy.codexConfig.mcp_servers.playwright, {
      enabled: false,
    });
    assert.deepStrictEqual(policy.codexConfig.mcp_servers.tavily, {
      enabled: false,
    });
  });

  it("codex override 플래그는 비허용 서버를 disabled=false가 아닌 enabled=false로 차단한다", () => {
    const overrides = getCodexConfigOverrides({
      agentType: "writer",
      requestedProfile: "writer",
      availableServers: ["context7", "brave-search", "exa", "tavily"],
    });

    assert.ok(overrides.includes("mcp_servers.context7.enabled=true"));
    assert.ok(
      overrides.includes('mcp_servers.exa.enabled_tools=["web_search_exa"]'),
    );
    assert.ok(overrides.includes("mcp_servers.tavily.enabled=false"));
  });

  it("inventory domain_tags가 과도해도 executor 허용 서버를 불필요하게 넓히지 않아야 한다", () => {
    const policy = buildMcpPolicy({
      codexConfig,
      agentType: "executor",
      requestedProfile: "auto",
      availableServers: [
        "context7",
        "brave-search",
        "exa",
        "tavily",
        "playwright",
      ],
      taskText:
        "Implement CLI parser, fix failing unit test, and check the package API docs.",
      inventory: {
        codex: {
          servers: [
            {
              name: "playwright",
              tool_count: 5,
              domain_tags: ["code", "docs", "library"],
            },
            { name: "tavily", tool_count: 2, domain_tags: ["code", "docs"] },
          ],
        },
      },
    });

    assert.deepEqual(policy.allowedServers, ["context7"]);
    assert.deepStrictEqual(policy.codexConfig.mcp_servers.playwright, {
      enabled: false,
    });
    assert.deepStrictEqual(policy.codexConfig.mcp_servers.tavily, {
      enabled: false,
    });
  });

  it("inventory는 허용 정책에 쓰고 Codex override는 config 서버만 대상으로 한다", () => {
    const config = join(fixtureDir, "inventory-config.toml");
    writeFileSync(
      config,
      '[mcp_servers.context7]\nurl="https://c7.invalid/mcp"\n[mcp_servers.exa]\nurl="https://exa.invalid/mcp"\n',
    );
    const options = {
      codexConfig: config,
      agentType: "executor",
      cliType: "codex",
      inventory: {
        codex: {
          servers: [
            { name: "context7", status: "enabled" },
            { name: "exa", status: "configured" },
            { name: "tavily", status: "disabled" },
          ],
        },
      },
    };
    assert.deepEqual(
      Object.keys(buildMcpPolicy(options).codexConfig.mcp_servers),
      ["context7", "exa"],
    );
    assert.deepEqual(
      Object.keys(
        buildMcpPolicy({
          ...options,
          availableServers: ["tavily"],
        }).codexConfig.mcp_servers,
      ),
      ["context7", "exa"],
    );
  });

  it("Codex inventory가 비면 config의 단순 MCP 섹션으로 fallback한다", () => {
    const dir = mkdtempSync(join(tmpdir(), "tfx-mcp-filter-"));
    const config = join(dir, "config.toml");
    try {
      writeFileSync(
        config,
        '[mcp_servers.context7]\nurl="https://mcp.context7.com/mcp"\n[mcp_servers.foo.bar]\n',
      );
      const policy = buildMcpPolicy({
        agentType: "executor",
        cliType: "codex",
        codexConfig: config,
        inventory: { codex: { servers: [] } },
      });
      assert.deepEqual(Object.keys(policy.codexConfig.mcp_servers), [
        "context7",
      ]);
      for (const configPath of ["", join(dir, "missing.toml")]) {
        assert.deepEqual(
          buildMcpPolicy({
            agentType: "executor",
            cliType: "codex",
            codexConfig: configPath,
            availableServers: ["context7", "cua_repl"],
          }).codexConfigOverrides,
          [],
        );
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("리서치 프롬프트의 explore 워커는 문서 신호가 있어도 웹 검색 서버를 받는다", () => {
    const policy = buildMcpPolicy({
      agentType: "explore",
      requestedProfile: "auto",
      availableServers: ["context7", "brave-search", "exa"],
      taskText: "이 API 스펙 리서치해줘",
    });

    assert.ok(
      policy.allowedServers.some((name) =>
        ["brave-search", "exa"].includes(name),
      ),
      policy.allowedServers.join(","),
    );
  });
});

describe("mcp-filter 프로필 폴백", () => {
  it("잘못된 MCP 프로필은 auto로 graceful fallback한다", () => {
    // --flag 형태는 auto로 폴백 (hard crash 방지)
    const policy = buildMcpPolicy({
      agentType: "executor",
      requestedProfile: "--cli",
    });
    assert.ok(policy, "auto 폴백으로 policy 반환");
  });
});
