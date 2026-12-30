import "../helpers/without-jev-key.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildHeadlessCommand } from "../../hub/team/headless.mjs";
import { buildCliCommand } from "../../hub/team/pane.mjs";
import { BASH_EXE, toBashPath } from "../helpers/bash-path.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const route = toBashPath(join(root, "scripts/tfx-route.sh"));
const baseEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) =>
      !/^(TFX_|CODEX_|CLAUDE_|CLAUDECODE|GEMINI_|XDG_CONFIG_HOME|NODE_BIN|AGY_BIN)/.test(
        key,
      ),
  ),
);

function runRoute({
  role = "code-reviewer",
  author,
  weekly,
  weeklyResetsAt,
  cli,
  env = {},
  launch = "route",
  workerCli,
  prompt = "review fixture",
  profile,
  agyModels = "",
} = {}) {
  const home = mkdtempSync(join(tmpdir(), "tfx-review-author-"));
  const cache = join(home, ".claude/cache");
  const argvPath = join(home, "argv.json");
  mkdirSync(cache, { recursive: true });
  mkdirSync(join(home, ".codex"));
  mkdirSync(join(home, "tmp"));
  writeFileSync(join(home, ".codex/config.toml"), 'model = "gpt-6-sol"\n');
  if (profile !== undefined) {
    writeFileSync(join(home, "machine-profile.env"), profile);
  }
  if (weekly !== undefined) {
    writeFileSync(
      join(cache, "claude-usage-cache.json"),
      weekly === "invalid-json"
        ? "{"
        : JSON.stringify({ data: { weeklyPercent: weekly, weeklyResetsAt } }),
    );
  }
  const fakeCli = join(home, "fake-cli");
  writeFileSync(
    fakeCli,
    `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args.includes('--help')) { console.log('--print --dangerously-skip-permissions'); }
else if (args.includes('models')) { console.log(process.env.ROUTE_AGY_MODELS); }
else { require('node:fs').writeFileSync(process.env.ROUTE_ARGV, JSON.stringify(args)); console.log('review fixture result'); }
`,
    { mode: 0o755 },
  );
  try {
    let args = [route, role, prompt, "review"];
    if (launch !== "route") {
      const callerEnv = {
        TFX_CLI_MODE: cli,
        TFX_REVIEW_AUTHOR: author,
        TFX_ROUTE_SCRIPT: route,
      };
      const saved = Object.fromEntries(
        Object.keys(callerEnv).map((key) => [key, process.env[key]]),
      );
      for (const [key, value] of Object.entries(callerEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      try {
        const command =
          launch === "headless"
            ? buildHeadlessCommand(
                workerCli || role,
                prompt,
                join(home, "result.txt"),
                {
                  handoff: false,
                  routeScript: route,
                  ...(workerCli ? { role } : {}),
                },
              )
            : buildCliCommand(role, prompt);
        assert.match(command, /tfx-route\.sh/, "실제 CLI 직접 실행을 차단한다");
        args = ["-lc", command];
      } finally {
        for (const [key, value] of Object.entries(saved)) {
          if (value === undefined) delete process.env[key];
          else process.env[key] = value;
        }
      }
    }
    const executionEnv = {
      ...baseEnv,
      HOME: home,
      USERPROFILE: home,
      CODEX_HOME: join(home, ".codex"),
      XDG_CONFIG_HOME: join(home, ".config"),
      TFX_MACHINE_PROFILE_PATH: join(home, "machine-profile.env"),
      TMPDIR: join(home, "tmp"),
      NODE_BIN: process.execPath,
      CODEX_BIN: toBashPath(fakeCli),
      AGY_BIN: toBashPath(fakeCli),
      CLAUDE_BIN: process.execPath,
      CLAUDE_BIN_ARGS_JSON: JSON.stringify([
        join(root, "tests/fixtures/fake-claude-cli.mjs"),
      ]),
      FAKE_CLAUDE_ARGV_OUT: argvPath,
      ROUTE_ARGV: argvPath,
      ROUTE_AGY_MODELS: agyModels,
      TFX_ROUTE_SCRIPT: route,
      GH_TOKEN: "fixture-token",
      TFX_PREFLIGHT_LOADED: "1",
      TFX_CODEX_OK: "1",
      TFX_ANTIGRAVITY_OK: "1",
      TFX_DISABLE_CODEX: "0",
      TFX_DISABLE_ANTIGRAVITY: "0",
      ...(cli === undefined ? {} : { TFX_CLI_MODE: cli }),
      TFX_HEARTBEAT: "0",
      TFX_HARD_CEILING_SEC: "0",
      TFX_MCP_HEALTH_CHECK: "0",
      TFX_QUOTA_REROUTE: "0",
      ...(author === undefined ? {} : { TFX_REVIEW_AUTHOR: author }),
      ...env,
    };
    if (launch !== "route") {
      delete executionEnv.TFX_REVIEW_AUTHOR;
      delete executionEnv.TFX_CLI_MODE;
    }
    const result = spawnSync(BASH_EXE, args, {
      cwd: home,
      encoding: "utf8",
      timeout: 20_000,
      env: executionEnv,
    });
    if (launch === "headless") {
      for (const [key, suffix] of [
        ["stdout", ""],
        ["stderr", ".err"],
      ]) {
        try {
          result[key] += readFileSync(
            join(home, `result.txt${suffix}`),
            "utf8",
          );
        } catch {}
      }
    }
    let argv = [];
    try {
      argv = JSON.parse(readFileSync(argvPath, "utf8"));
    } catch {
      /* 거부된 요청은 실행하지 않는다. */
    }
    return { ...result, output: `${result.stdout}\n${result.stderr}`, argv };
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

for (const cli of ["codex", "claude", "antigravity"]) {
  for (const bypass of ["", "0"]) {
    test(`hook-trust bypass review argv는 Codex에만 적용한다: ${cli}/${bypass || "default"}`, () => {
      const r = runRoute({ cli, env: { TFX_CODEX_BYPASS_HOOK_TRUST: bypass } });
      assert.equal(r.status, 0, r.output);
      assert.equal(
        r.argv.filter((arg) => arg === "--dangerously-bypass-hook-trust")
          .length,
        cli === "codex" && bypass !== "0" ? 1 : 0,
      );
      if (cli === "codex") {
        assert.equal(r.argv[0], "exec");
        assert.ok(r.argv.includes("review"));
      }
    });
  }
}

for (const [profile, effort] of [
  ["sol_med", "medium"],
  ["astra_xhigh", "xhigh"],
  ["ultra", "max"],
]) {
  test(`Claude reviewer honors explicit ${profile} effort`, () => {
    const r = runRoute({ env: { TFX_CODEX_PROFILE: profile } });
    assert.equal(r.status, 0, r.output);
    assert.equal(r.argv[r.argv.indexOf("--effort") + 1], effort);
  });
}

test("Claude native explore keeps an empty effort", () => {
  const r = runRoute({ role: "explore" });
  assert.equal(r.status, 0, r.output);
  assert.match(r.stdout, /^EFFORT=$/m);
});

for (const [profile, effort] of [
  ["argon_low", "low"],
  ["argon", "medium"],
  ["argon_high", "high"],
  ["flash38_high", "low"],
  ["gemini-4-argon-xhigh", "high"],
  ["gemini-4-argon-max", "high"],
]) {
  test(`agy ${profile} passes a family ID and separate effort`, () => {
    const r = runRoute({
      role: "antigravity",
      env: { TFX_GEMINI_PROFILE: profile },
      agyModels: ["low", "medium", "high"]
        .map(
          (level) => `gemini-4.10-argon-${level}\tGemini 4.10 Argon (${level})`,
        )
        .join("\n"),
    });
    assert.equal(r.status, 0, r.output);
    assert.equal(r.argv[r.argv.indexOf("--model") + 1], "gemini-4.10-argon");
    assert.equal(r.argv[r.argv.indexOf("--effort") + 1], effort);
    assert.equal(r.argv.at(-2), "--print");
    assert.match(r.argv.at(-1), /review fixture/);
  });
}

test("agy lowers effort on the newest family instead of choosing an older model", () => {
  const r = runRoute({
    role: "designer",
    env: { TFX_DISABLE_CLAUDE: "1" },
    agyModels:
      "gemini-4.9-hydrogen-high\tGemini 4.9 Hydrogen (High)\n" +
      "gemini-4.10-hydrogen-medium\tGemini 4.10 Hydrogen (Medium)\n",
  });
  assert.equal(r.status, 0, r.output);
  assert.equal(r.argv[r.argv.indexOf("--model") + 1], "gemini-4.10-hydrogen");
  assert.equal(r.argv[r.argv.indexOf("--effort") + 1], "medium");
  assert.match(r.stderr, /requested=high applied=medium/);
});

test("agy keeps requested effort when the model list is unavailable", () => {
  const r = runRoute({
    role: "designer",
    env: { TFX_DISABLE_CLAUDE: "1" },
  });
  assert.equal(r.status, 0, r.output);
  assert.equal(r.argv[r.argv.indexOf("--model") + 1], "gemini-helium");
  assert.equal(r.argv[r.argv.indexOf("--effort") + 1], "high");
  assert.doesNotMatch(r.stderr, /requested=.*applied=/);
});

test("agy rejects a request with no supported lower effort before invocation", () => {
  const r = runRoute({
    role: "antigravity",
    env: { TFX_GEMINI_PROFILE: "argon_low" },
    agyModels: "gemini-4.10-argon-high\tGemini 4.10 Argon (High)\n",
  });
  assert.equal(r.status, 78, r.output);
  assert.deepEqual(r.argv, []);
  assert.match(r.output, /지원.*effort/);
});

for (const role of ["code-reviewer", "quality-reviewer"]) {
  for (const [author, weekly, expected, expectedUsageSwitch] of [
    [undefined, undefined, "claude", false],
    ["codex", 95, "claude", false],
    ["codex", 96, "antigravity", true],
    ["claude", 100, "codex", false],
    ["antigravity", 95, "codex", false],
    ["antigravity", 96, "codex", false],
  ]) {
    test(`${role}: author=${author ?? "default"}, weekly=${weekly} selects ${expected}`, () => {
      const r = runRoute({ role, author, weekly });
      assert.equal(r.status, 0, r.output);
      assert.match(r.output, new RegExp(`type=${expected} agent=${role}`));
      assert.match(
        r.output,
        new RegExp(
          `\\[tfx-route\\].*review_author=${author ?? "codex"}.*usage_switch=${expectedUsageSwitch}`,
        ),
      );
      if (expected === "claude") {
        assert.equal(r.argv[r.argv.indexOf("--model") + 1], "opus");
        assert.equal(r.argv[r.argv.indexOf("--effort") + 1], "high");
        assert.ok(r.argv.includes("--verbose"), r.output);
      } else if (expected === "codex") {
        assert.equal(r.argv[r.argv.indexOf("--profile") + 1], "sol");
        assert.ok(r.argv.includes("review"), r.output);
      } else {
        assert.equal(r.argv[r.argv.indexOf("--model") + 1], "gemini-helium");
        assert.equal(r.argv[r.argv.indexOf("--effort") + 1], "high");
      }
    });
  }
}

for (const weekly of ["invalid-json", "96", null]) {
  test(`unusable usage cache (${weekly}) keeps Opus`, () => {
    const r = runRoute({ weekly });
    assert.equal(r.status, 0, r.output);
    assert.equal(r.argv[r.argv.indexOf("--model") + 1], "opus");
  });
}

for (const author of ["unknown", "", "Codex"]) {
  test(`rejects invalid author ${JSON.stringify(author)} before dispatch`, () => {
    const r = runRoute({ author });
    assert.notEqual(r.status, 0, r.output);
    assert.match(r.output, /TFX_REVIEW_AUTHOR/);
    assert.deepEqual(r.argv, []);
  });
}

for (const cli of ["codex", "antigravity"]) {
  test(`explicit CLI ${cli} overrides the default Opus reviewer`, () => {
    const r = runRoute({ cli });
    assert.equal(r.status, 0, r.output);
    assert.match(r.output, new RegExp(`type=${cli} agent=code-reviewer`));
  });
}

test("security-reviewer uses Claude Fable High by default and Carbon High on agy fallback", () => {
  const primary = runRoute({ role: "security-reviewer" });
  assert.equal(primary.status, 0, primary.output);
  assert.match(primary.output, /type=claude agent=security-reviewer/);
  assert.equal(primary.argv[primary.argv.indexOf("--model") + 1], "fable");
  assert.equal(primary.argv[primary.argv.indexOf("--effort") + 1], "high");

  const fallback = runRoute({
    role: "security-reviewer",
    env: { TFX_DISABLE_CLAUDE: "1", TFX_DISABLE_CODEX: "1" },
  });
  assert.equal(fallback.status, 0, fallback.output);
  assert.match(fallback.output, /type=antigravity agent=security-reviewer/);
  assert.equal(
    fallback.argv[fallback.argv.indexOf("--model") + 1],
    "gemini-4-carbon",
  );
  assert.equal(fallback.argv[fallback.argv.indexOf("--effort") + 1], "high");
});

for (const launch of ["headless", "pane"]) {
  for (const role of ["code-reviewer", "quality-reviewer"]) {
    for (const [author, reviewer] of [
      ["codex", "claude"],
      ["claude", "codex"],
      ["antigravity", "codex"],
    ]) {
      test(`${launch} ${role} passes ${author} author through the command alone`, () => {
        const r = runRoute({ launch, role, author });
        assert.equal(r.status, 0, r.output);
        assert.match(
          r.output,
          new RegExp(`reviewer=${reviewer} review_author=${author}`),
        );
        if (reviewer === "claude") {
          assert.equal(r.argv[r.argv.indexOf("--model") + 1], "opus");
          assert.equal(r.argv[r.argv.indexOf("--effort") + 1], "high");
          assert.ok(r.argv.includes("--verbose"), r.output);
        } else {
          assert.equal(r.argv[r.argv.indexOf("--profile") + 1], "sol");
          assert.ok(r.argv.includes("review"), r.output);
        }
      });
    }
  }
  for (const cli of ["codex", "antigravity"]) {
    test(`${launch} preserves explicit CLI ${cli} through the command alone`, () => {
      const r = runRoute({ launch, cli, author: "codex" });
      assert.equal(r.status, 0, r.output);
      assert.match(r.output, new RegExp(`reviewer=${cli} review_author=codex`));
    });
  }
  for (const key of ["author", "cli"]) {
    test(`${launch} quotes ${key} shell metacharacters without executing them`, () => {
      const value = "literal 'quote' $(exit 19) `exit 20`";
      const r = runRoute({ launch, [key]: value });
      assert.ok(r.output.includes(value), r.output);
      if (key === "author") {
        assert.notEqual(r.status, 0, r.output);
        assert.deepEqual(r.argv, []);
      } else {
        assert.equal(r.status, 0, r.output);
        assert.ok(r.argv.length > 0, r.output);
      }
    });
  }
}

for (const workerCli of ["codex", "claude"]) {
  test(`headless ${workerCli} assignment preserves reviewer role policy`, () => {
    const r = runRoute({ launch: "headless", workerCli, author: "claude" });
    assert.equal(r.status, 0, r.output);
    assert.match(r.output, /reviewer=codex review_author=claude/);
  });
}

test("pane passes quoted multiline prompts without shell execution", () => {
  const prompt = "literal 'quote'\n$(exit 19) `exit 20`";
  const r = runRoute({ launch: "pane", prompt });
  assert.equal(r.status, 0, r.output);
  assert.ok(r.output.includes(prompt), r.output);
});

test("Claude review worker failure remains a failure", () => {
  const r = runRoute({
    env: {
      CLAUDE_BIN_ARGS_JSON: JSON.stringify([
        "-e",
        "process.stderr.write('fixture failure'); process.exit(9)",
      ]),
    },
  });
  assert.notEqual(r.status, 0, r.output);
  assert.match(r.output, /Claude 리뷰 워커 실패/);
  assert.doesNotMatch(r.output, /status: success|TFX_NEEDS_FALLBACK/);
});

for (const env of [
  { TFX_DISABLE_ANTIGRAVITY: "1" },
  { TFX_ANTIGRAVITY_OK: "0", AGY_BIN: "/missing/tfx-agy" },
]) {
  test(`Codex author never gets self-review on Argon fallback: ${JSON.stringify(env)}`, () => {
    const r = runRoute({ author: "codex", weekly: 85, env });
    assert.equal(r.status, 0, r.output);
    assert.match(r.output, /\[tfx-route\] reviewer=claude review_author=codex/);
    assert.equal(r.argv[r.argv.indexOf("--model") + 1], "opus");
  });
}

for (const author of ["claude", "antigravity"]) {
  test(`${author} author is excluded when Codex is unavailable`, () => {
    const r = runRoute({ author, weekly: 85, env: { TFX_CODEX_OK: "0" } });
    assert.equal(r.status, 0, r.output);
    assert.match(
      r.output,
      new RegExp(`reviewer=${author === "claude" ? "antigravity" : "claude"}`),
    );
  });
}

test("missing Claude reviewer falls back to another vendor", () => {
  const r = runRoute({ env: { CLAUDE_BIN: "/missing/tfx-claude" } });
  assert.equal(r.status, 0, r.output);
  assert.match(r.output, /reviewer=antigravity review_author=codex/);
});

test("when both non-author reviewers are unavailable, uses same-vendor fresh session; when all 3 are unavailable, exits 78", () => {
  const sameVendor = runRoute({
    author: "codex",
    weekly: 96,
    env: {
      TFX_DISABLE_ANTIGRAVITY: "1",
      CLAUDE_BIN: "/missing/tfx-claude",
    },
  });
  assert.equal(sameVendor.status, 0, sameVendor.output);
  assert.match(sameVendor.output, /reviewer=codex review_author=codex/);
  assert.match(sameVendor.stderr, /동일 벤더 새 세션/);

  const allBlocked = runRoute({
    author: "codex",
    weekly: 96,
    env: {
      TFX_DISABLE_CODEX: "1",
      TFX_DISABLE_ANTIGRAVITY: "1",
      CLAUDE_BIN: "/missing/tfx-claude",
    },
  });
  assert.equal(allBlocked.status, 78, allBlocked.output);
  assert.deepEqual(allBlocked.argv, []);
});

for (const [weeklyResetsAt, expected] of [
  ["2000-01-01T00:00:00Z", "claude"],
  ["2999-01-01T00:00:00Z", "antigravity"],
]) {
  test(`weekly reset ${weeklyResetsAt} selects ${expected}`, () => {
    const r = runRoute({ weekly: 96, weeklyResetsAt });
    assert.equal(r.status, 0, r.output);
    assert.match(r.output, new RegExp(`reviewer=${expected}`));
  });
}

test("writer falls back to 2nd priority Claude Opus by default and Codex when TFX_ANTIGRAVITY_FALLBACK=codex", () => {
  const defaultFb = runRoute({
    role: "writer",
    env: { TFX_DISABLE_ANTIGRAVITY: "1" },
  });
  assert.equal(defaultFb.status, 0, defaultFb.output);
  assert.match(defaultFb.output, /type=claude agent=writer/);

  const codexFb = runRoute({
    role: "writer",
    env: { TFX_DISABLE_ANTIGRAVITY: "1", TFX_ANTIGRAVITY_FALLBACK: "codex" },
  });
  assert.equal(codexFb.status, 0, codexFb.output);
  assert.match(codexFb.output, /type=codex agent=writer/);
  assert.equal(codexFb.argv[0], "exec");
});

for (const [role, model, effort] of [
  ["security-reviewer", "fable", "high"],
  ["designer", "opus", "high"],
  ["document-specialist", "opus", "high"],
  ["writer", "opus", "medium"],
  ["antigravity", "sonnet", "medium"],
  ["agy", "sonnet", "medium"],
]) {
  for (const unavailable of [
    { TFX_DISABLE_ANTIGRAVITY: "1" },
    { TFX_ANTIGRAVITY_OK: "0", AGY_BIN: "/missing/tfx-agy" },
  ]) {
    test(`${role}: explicit Claude fallback executes ${model} (${JSON.stringify(unavailable)})`, () => {
      const r = runRoute({
        role,
        env: { TFX_ANTIGRAVITY_FALLBACK: "claude", ...unavailable },
      });
      assert.equal(r.status, 0, r.output);
      assert.match(r.output, new RegExp(`type=claude agent=${role}`));
      assert.match(r.output, /claude:review fixture/);
      assert.doesNotMatch(
        r.output,
        /ROUTE_TYPE=claude-native|TFX_NEEDS_FALLBACK/,
      );
      assert.equal(r.argv[r.argv.indexOf("--model") + 1], model);
      if (effort) assert.equal(r.argv[r.argv.indexOf("--effort") + 1], effort);
      else assert.ok(!r.argv.includes("--effort"));
    });
  }
}

test("Claude fallback skips missing Claude binary to 3rd vendor and exits 78 if all 3 are unavailable", () => {
  const thirdVendor = runRoute({
    role: "writer",
    env: {
      TFX_DISABLE_ANTIGRAVITY: "1",
      TFX_ANTIGRAVITY_FALLBACK: "claude",
      CLAUDE_BIN: "/missing/tfx-claude",
    },
  });
  assert.equal(thirdVendor.status, 0, thirdVendor.output);
  assert.match(thirdVendor.output, /type=codex agent=writer/);

  const noneLeft = runRoute({
    role: "writer",
    env: {
      TFX_DISABLE_ANTIGRAVITY: "1",
      TFX_DISABLE_CODEX: "1",
      TFX_ANTIGRAVITY_FALLBACK: "claude",
      CLAUDE_BIN: "/missing/tfx-claude",
    },
  });
  assert.equal(noneLeft.status, 78, noneLeft.output);
  assert.deepEqual(noneLeft.argv, []);
});

test("Antigravity Claude fallback worker failure remains a failure", () => {
  const r = runRoute({
    role: "writer",
    env: {
      TFX_DISABLE_ANTIGRAVITY: "1",
      TFX_ANTIGRAVITY_FALLBACK: "claude",
      CLAUDE_BIN_ARGS_JSON: JSON.stringify([
        "-e",
        "process.stderr.write('fixture failure'); process.exit(9)",
      ]),
    },
  });
  assert.notEqual(r.status, 0, r.output);
  assert.doesNotMatch(r.output, /status: success|ROUTE_TYPE=claude-native/);
});

for (const value of ["gemini", "", "$(exit 19)"]) {
  for (const source of ["env", "profile"]) {
    test(`rejects invalid Antigravity fallback ${JSON.stringify(value)} from ${source}`, () => {
      const r = runRoute({
        role: "writer",
        env: source === "env" ? { TFX_ANTIGRAVITY_FALLBACK: value } : {},
        profile:
          source === "profile"
            ? `TFX_ANTIGRAVITY_FALLBACK=${value}\n`
            : undefined,
      });
      assert.notEqual(r.status, 0, r.output);
      assert.match(r.output, /TFX_ANTIGRAVITY_FALLBACK/);
      assert.deepEqual(r.argv, []);
    });
  }
}

for (const override of [undefined, "codex"]) {
  test(`profile Claude fallback respects runtime override ${override}`, () => {
    const r = runRoute({
      role: "writer",
      profile: "TFX_ANTIGRAVITY_FALLBACK=claude\n",
      env: {
        TFX_DISABLE_ANTIGRAVITY: "1",
        ...(override === undefined
          ? {}
          : { TFX_ANTIGRAVITY_FALLBACK: override }),
      },
    });
    assert.equal(r.status, 0, r.output);
    assert.match(
      r.output,
      new RegExp(`type=${override ?? "claude"} agent=writer`),
    );
    assert.ok(r.argv.length > 0);
  });
}

test("Antigravity fallback setting does not permit author self-review", () => {
  const r = runRoute({
    author: "claude",
    weekly: 85,
    env: { TFX_CODEX_OK: "0", TFX_ANTIGRAVITY_FALLBACK: "claude" },
  });
  assert.equal(r.status, 0, r.output);
  assert.match(r.output, /reviewer=antigravity review_author=claude/);
});

test("리뷰 순번을 받은 라우터는 다른 벤더로 실행하고 끝난 CLI를 기록한다", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "tfx-review-slot-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const finished = ["0", "1"].map((slot) => {
    const r = runRoute({
      author: "claude",
      env: {
        TFX_REVIEW_SLOT: slot,
        TFX_WORKER_MODEL_FILE: join(dir, `${slot}.model.json`),
      },
    });
    assert.equal(r.status, 0, r.output);
    return JSON.parse(readFileSync(join(dir, `${slot}.final.json`), "utf8"));
  });
  assert.deepEqual(finished, [
    { cli: "codex", exitCode: 0 },
    { cli: "antigravity", exitCode: 0 },
  ]);
});

test("호출자가 좁힌 권한은 tmux와 headless 리뷰 명령에 남고 넓은 권한은 새로 넣지 않는다", (t) => {
  const keys = ["TFX_ROUTE_SCRIPT", "TFX_EXECUTION_MODE"];
  const saved = keys.map((key) => process.env[key]);
  const dir = mkdtempSync(join(tmpdir(), "tfx-review-mode-"));
  t.after(() => {
    keys.forEach((key, i) => {
      if (saved[i] === undefined) delete process.env[key];
      else process.env[key] = saved[i];
    });
    rmSync(dir, { recursive: true, force: true });
  });
  process.env.TFX_ROUTE_SCRIPT = route;
  for (const [mode, kept] of [
    ["read_only", true],
    ["bypass", false],
  ]) {
    process.env.TFX_EXECUTION_MODE = mode;
    for (const command of [
      buildCliCommand("security-reviewer", "review"),
      buildHeadlessCommand("claude", "review", join(dir, "r.txt"), {
        role: "security-reviewer",
      }),
    ])
      assert.equal(command.includes(`TFX_EXECUTION_MODE=${mode}`), kept);
  }
});
