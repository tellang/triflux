import assert from "node:assert/strict";

import { describe, it } from "node:test";

import { createTerminalOpener } from "../../hub/team/terminal-opener.mjs";

describe("terminal-opener adapter", () => {
  it("Windows openCommand uses wt-manager createTab with original command and cwd", async () => {
    const calls = [];
    const opener = createTerminalOpener({
      platform: "win32",
      createWtManager: () => ({
        createTab: async (spec) => {
          calls.push(spec);
        },
      }),
    });

    const opened = await opener.openCommand({
      title: "Worker 1",
      command: "echo $HOME && pwd",
      cwd: "C:\\Users\\example\\Project",
    });

    assert.equal(opened, true);
    assert.deepEqual(calls, [
      {
        title: "Worker 1",
        command: "echo $HOME && pwd",
        cwd: "C:\\Users\\example\\Project",
        profile: "triflux",
      },
    ]);
  });

  it("Windows openCommand reports wt-manager failures", async () => {
    const opener = createTerminalOpener({
      platform: "win32",
      createWtManager: () => ({
        createTab: async () => ({ success: false, reason: "wt-not-installed" }),
      }),
    });

    assert.equal(await opener.openCommand({ command: "echo hi" }), false);
  });

  it("Windows openSession quotes psmux session names for PowerShell", async () => {
    const calls = [];
    const opener = createTerminalOpener({
      platform: "win32",
      psmuxBinaryExists: () => true,
      createWtManager: () => ({
        createTab: async (spec) => {
          calls.push(spec);
        },
      }),
    });

    const opened = await opener.openSession("team one; rm 'x'", {
      cwd: "C:\\Users\\example\\Project",
    });

    assert.equal(opened, true);
    assert.deepEqual(calls, [
      {
        title: "team one; rm 'x'",
        command: "psmux attach-session -t 'team one; rm ''x'''",
        cwd: "C:\\Users\\example\\Project",
        profile: "triflux",
      },
    ]);
    assert.notEqual(
      calls[0].command,
      "psmux attach-session -t team one; rm 'x'",
    );
  });

  it("Windows openSession refuses to create a psmux attach tab when psmux is absent", async () => {
    const calls = [];
    const opener = createTerminalOpener({
      platform: "win32",
      psmuxBinaryExists: () => false,
      createWtManager: () => ({
        createTab: async (spec) => {
          calls.push(spec);
        },
      }),
    });

    assert.equal(await opener.openSession("demo"), false);
    assert.deepEqual(calls, []);
  });

  it("macOS tmux openCommand calls tmuxExec new-window and includes command", async () => {
    const calls = [];
    const opener = createTerminalOpener({
      platform: "darwin",
      mux: "tmux",
      tmuxExec: (command) => {
        calls.push(command);
        return command.startsWith("display-message") ? "lead-session:3\n" : "";
      },
    });

    const opened = await opener.openCommand({
      title: "Worker 2",
      cwd: "/tmp/work tree",
      command: "node --test tests/unit/terminal-opener.test.mjs",
      targetPane: "%42",
    });

    assert.equal(opened, true);
    assert.deepEqual(calls.slice(0, 1), [
      "display-message -p -t %42 '#{session_name}:#{window_index}'",
    ]);
    assert.equal(calls.length, 2);
    assert.match(calls[1], /^new-window -a -t 'lead-session:3' -n 'Worker 2' /);
    assert.match(
      calls[1],
      /node --test tests\/unit\/terminal-opener\.test\.mjs/,
    );
    assert.match(calls[1], /cd '\\''\/tmp\/work tree'\\'' && /);
  });

  it("macOS tmux openSession opens tmux attach-session in a new window", async () => {
    const calls = [];
    const socketPath = "/tmp/tmux-501/triflux.sock";
    const opener = createTerminalOpener({
      platform: "darwin",
      mux: "tmux",
      tmuxExec: (command) => {
        calls.push(command);
        if (command.includes("#{socket_path}")) return socketPath;
        return command.startsWith("display-message") ? "requesting:7" : "";
      },
    });

    assert.equal(
      await opener.openSession("demo", {
        title: "Demo Session",
        targetPane: "%43",
      }),
      true,
    );
    assert.equal(calls[0], "display-message -p -t %43 '#{socket_path}'");
    assert.equal(
      calls[1],
      "display-message -p -t %43 '#{session_name}:#{window_index}'",
    );
    assert.match(
      calls[2],
      /^new-window -a -t 'requesting:7' -n 'Demo Session' /,
    );
    assert.match(calls[2], /env -u TMUX tmux -S/);
    assert.match(calls[2], /\/tmp\/tmux-501\/triflux\.sock/);
    assert.doesNotMatch(calls[2], /psmux attach-session -t/);
  });

  for (const platform of ["darwin", "linux"]) {
    it(`${platform}에서는 psmux 세션 attach와 pane 조작을 실행하지 않는다`, async () => {
      const calls = [];
      const opener = createTerminalOpener({
        platform,
        mux: "psmux",
        psmuxBinaryExists: () => {
          calls.push("probe");
          return true;
        },
        psmuxExec: (args) => calls.push(args),
        tmuxExec: (command) => calls.push(command),
      });
      assert.equal(
        await opener.openSession("demo", { targetPane: "%45" }),
        false,
      );
      assert.equal(opener.focusPane("demo", 1), false);
      assert.deepEqual(calls, []);
    });
  }

  it("tmux-compatible opener는 explicit lead pane 없이는 new-window를 열지 않는다", async () => {
    const calls = [];
    const opener = createTerminalOpener({
      platform: "darwin",
      mux: "tmux",
      tmuxExec: (command) => calls.push(command),
    });

    assert.equal(await opener.openCommand({ command: "echo hi" }), false);
    assert.equal(await opener.openSession("demo"), false);
    assert.deepEqual(calls, []);
  });

  it("lead pane의 window를 해석하지 못하면 new-window를 실행하지 않는다", async () => {
    const calls = [];
    const opener = createTerminalOpener({
      platform: "darwin",
      mux: "tmux",
      tmuxExec: (command) => {
        calls.push(command);
        return "";
      },
    });

    assert.equal(
      await opener.openCommand({
        command: "echo hi",
        targetPane: "%46",
      }),
      false,
    );
    assert.deepEqual(calls, [
      "display-message -p -t %46 '#{session_name}:#{window_index}'",
    ]);
  });

  it("target window의 new-window 실패를 false로 반환한다", async () => {
    const calls = [];
    const opener = createTerminalOpener({
      platform: "darwin",
      mux: "tmux",
      tmuxExec: (command) => {
        calls.push(command);
        if (command.startsWith("display-message")) return "lead:2";
        throw new Error("new-window failed");
      },
    });

    assert.equal(
      await opener.openSession("demo", {
        targetPane: "%47",
      }),
      false,
    );
    assert.equal(calls.length, 3);
    assert.match(calls[2], /^new-window -a -t 'lead:2'/u);
  });

  for (const [caseName, socketResult] of [
    ["빈 값", ""],
    ["예외", new Error("socket lookup failed")],
  ]) {
    it(`lead pane socket_path가 ${caseName}이면 new-window를 열지 않는다`, async () => {
      const calls = [];
      const opener = createTerminalOpener({
        platform: "darwin",
        mux: "tmux",
        tmuxExec: (command) => {
          calls.push(command);
          if (command.includes("#{socket_path}")) {
            if (socketResult instanceof Error) throw socketResult;
            return socketResult;
          }
          return "lead:3";
        },
      });

      assert.equal(
        await opener.openSession("demo", { targetPane: "%48" }),
        false,
      );
      assert.deepEqual(calls, ["display-message -p -t %48 '#{socket_path}'"]);
    });
  }

  it("macOS without mux reports failure instead of an empty Terminal", async () => {
    const opener = createTerminalOpener({ platform: "darwin", mux: null });
    assert.equal(await opener.openCommand({ command: "echo hi" }), false);
  });

  it("focusPane uses psmuxExec for psmux", () => {
    const calls = [];
    const opener = createTerminalOpener({
      platform: "win32",
      mux: "psmux",
      psmuxExec: (args) => calls.push(args),
    });

    assert.equal(opener.focusPane("demo", 3), true);
    assert.deepEqual(calls, [["select-pane", "-t", "demo:0.3"]]);
  });
});
