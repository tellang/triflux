import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { getClaudeMcp, parseCodexMcpList } from "../../scripts/mcp-check.mjs";

test("getClaudeMcp discovers project .claude/mcp.json", () => {
  const root = mkdtempSync(join(tmpdir(), "tfx-mcp-check-"));
  try {
    const projectMcpPath = join(root, ".claude", "mcp.json");
    const cwd = join(root, "nested", "workspace");
    mkdirSync(join(root, ".claude"), { recursive: true });
    mkdirSync(cwd, { recursive: true });
    writeFileSync(
      projectMcpPath,
      JSON.stringify({
        mcpServers: {
          "project-hub": { type: "http", url: "http://127.0.0.1:27888/mcp" },
        },
      }),
      "utf8",
    );

    const servers = getClaudeMcp(cwd);
    assert.ok(servers.some((server) => server.name === "project-hub"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("getClaudeMcp 는 ~/.claude.json 의 사용자와 프로젝트 서버를 읽고 설정에 없는 서버는 적지 않는다", () => {
  const home = mkdtempSync(join(tmpdir(), "tfx-mcp-check-home-"));
  const original = {
    HOME: process.env.HOME,
    USERPROFILE: process.env.USERPROFILE,
  };
  try {
    const cwd = join(home, "project");
    mkdirSync(cwd);
    writeFileSync(
      join(home, ".claude.json"),
      JSON.stringify({
        mcpServers: { "user-server": { command: "node" } },
        projects: {
          [cwd]: { mcpServers: { "project-server": { command: "node" } } },
          "/other": { mcpServers: { "other-server": { command: "node" } } },
        },
      }),
    );
    process.env.HOME = home;
    process.env.USERPROFILE = home;
    const names = getClaudeMcp(cwd).map((server) => server.name);
    assert.ok(names.includes("user-server"));
    assert.ok(names.includes("project-server"));
    assert.ok(!names.includes("other-server"));
    assert.ok(!names.includes("exa"));
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(home, { recursive: true, force: true });
  }
});

test("parseCodexMcpList skips the second table header but keeps a server named Name", () => {
  const output = [
    "Name          Command  Args  Env  Cwd  Status   Auth",
    "brave-search  npx      -y    -    -    enabled  Unsupported",
    "Name          node     x.js  -    -    enabled  Unsupported",
    "",
    "Name      Url                           Bearer Token Env Var  Status   Auth",
    "context7  https://mcp.context7.com/mcp  -                     enabled  Not logged in",
  ].join("\n");
  assert.deepEqual(
    parseCodexMcpList(output).map(({ name, status }) => [name, status]),
    [
      ["brave-search", "enabled"],
      ["Name", "enabled"],
      ["context7", "enabled"],
    ],
  );
});
