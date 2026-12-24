import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  attachClaudeDaemonSession,
  buildDaemonControlAuth,
  deriveClaudeDaemonPaths,
  extractClaudeDaemonAttachText,
  findDaemonJobByShort,
  interruptClaudeDaemonSession,
  sendClaudeControlRequest,
  sendKillBySessionId,
} from "../../hub/team/claude-daemon-control.mjs";

function listenJsonServer(sockPath, handler) {
  const requests = [];
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let data = "";
    socket.on("data", async (chunk) => {
      data += chunk;
      if (!data.includes("\n")) return;
      const line = data.slice(0, data.indexOf("\n"));
      const request = JSON.parse(line);
      requests.push(request);
      const response = await handler(request);
      socket.end(`${JSON.stringify(response)}\n`);
    });
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(sockPath, () => resolve({ server, requests }));
  });
}

test("deriveClaudeDaemonPaths matches Claude daemon hash convention", () => {
  const configDir = path.join(os.tmpdir(), "claude-control-test");
  const hash = crypto
    .createHash("sha256")
    .update(path.resolve(configDir))
    .digest("hex")
    .slice(0, 8);

  const paths = deriveClaudeDaemonPaths({
    configDir,
    uid: 501,
    tmpRoot: "/tmp",
  });

  assert.equal(paths.configDir, path.resolve(configDir));
  assert.equal(paths.daemonDir, `/tmp/cc-daemon-501/${hash}`);
  assert.equal(paths.controlSock, `/tmp/cc-daemon-501/${hash}/control.sock`);
});

test("sendClaudeControlRequest sends one JSON line and parses first response line", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "claude-control-"));
  const sockPath = path.join(dir, "control.sock");
  const { server, requests } = await listenJsonServer(sockPath, (request) => ({
    ok: true,
    op: request.op,
    jobs: [],
  }));

  try {
    const response = await sendClaudeControlRequest(sockPath, {
      proto: 1,
      op: "list",
    });

    assert.deepEqual(response, { ok: true, op: "list", jobs: [] });
    assert.deepEqual(requests, [{ proto: 1, op: "list" }]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("extractClaudeDaemonAttachText returns the last assistant block without chrome", () => {
  const text = [
    "❯ echoed prompt",
    "⏺ first answer",
    "✻ Brewed for 1s",
    "❯ another prompt",
    "⏺ final answer",
    "  continuation line",
    "✻ Brewed for 2s",
    "Image in clipboard · ctrl+v to paste",
    "──────────────── Claude ────────────────",
    "❯ ",
  ].join("\n");

  assert.equal(
    extractClaudeDaemonAttachText(text),
    "final answer\ncontinuation line",
  );
});

test("extractClaudeDaemonAttachText excludes HUD summaries with either ctx label", () => {
  for (const hud of [
    "c:17%/42% x:31%/54% a: GCP ctx:25%",
    "c:--%/--% x:--%/--% ctx:--%",
    "c:17%/42% CTX:25%",
  ]) {
    assert.equal(
      extractClaudeDaemonAttachText(["⏺ final answer", hud].join("\n")),
      "final answer",
    );
  }
});

test("extractClaudeDaemonAttachText stops before settings overlays", () => {
  const text = [
    "⏺ ACK",
    "- keep UDS and tmux separate",
    "▔▔▔▔▔▔▔▔▔▔",
    "SettingsStatus Config UsageStats",
    "╭────────────────────╮",
    "│⌕ Search settings…│",
    "╰────────────────────╯",
    "❯ Auto-compactfalse",
    "Showtipsfalse",
    "Space to change · Enter to save · Esc to cancel",
  ].join("\n");

  assert.equal(
    extractClaudeDaemonAttachText(text),
    "ACK\n- keep UDS and tmux separate",
  );
});

test("extractClaudeDaemonAttachText stops before transient runtime status lines", () => {
  const text = [
    "⏺ STRUCTURED_RETURN_OK",
    "2",
    "·3",
    "W(3s · ↓1 tokens)",
    "Undulating…(1s · ↓1 tokens)",
    "Smooshing…",
    "2 MCP servers failed · /mcp",
    "❯ ",
  ].join("\n");

  assert.equal(extractClaudeDaemonAttachText(text), "STRUCTURED_RETURN_OK");
});

test("extractClaudeDaemonAttachText strips transient status lines after numeric replies", () => {
  assert.equal(
    extractClaudeDaemonAttachText(
      [
        "⏺ 2",
        "Harmonizing…(1s · ↓1 tokens)",
        "·Harmonizing…2",
        "Harmonizing…3",
        "❯ ",
      ].join("\n"),
    ),
    "2",
  );

  assert.equal(
    extractClaudeDaemonAttachText(
      ["⏺ 4", "Baking…(1s · ↓1 tokens)", "❯ "].join("\n"),
    ),
    "4",
  );

  assert.equal(
    extractClaudeDaemonAttachText(["⏺ 4", "lin…", "❯ "].join("\n")),
    "4",
  );

  assert.equal(
    extractClaudeDaemonAttachText(
      [
        "⏺ SELF_PEER_OK",
        "Thought for 4s)",
        "RaccoonJuggling for 4s)",
        "Zorbling…7",
        "❯ ",
      ].join("\n"),
    ),
    "SELF_PEER_OK",
  );
});

test("extractClaudeDaemonAttachText rejoins soft-wrapped rows without dropping boundary spaces", () => {
  const text = ["⏺ 캡처에서 completion까지 보존", "✻ Brewed for 1s", "❯ "].join(
    "\n",
  );

  assert.equal(
    extractClaudeDaemonAttachText(text, { cols: 8 }),
    "캡처에서 completion까지 보존",
  );
});

test("extractClaudeDaemonAttachText keeps hard newlines after full-width rows", () => {
  const fullWidthCodeLine = "x".repeat(80);
  const text = [
    "⏺ generated code:",
    fullWidthCodeLine,
    "return result;",
    "✻ Brewed for 1s",
    "❯ ",
  ].join("\n");

  assert.equal(
    extractClaudeDaemonAttachText(text, { cols: 80 }),
    ["generated code:", fullWidthCodeLine, "return result;"].join("\n"),
  );
});

test("extractClaudeDaemonAttachText applies repaint overwrites before extracting", () => {
  const text = ["⏺ latency 750s\x1b[Dms", "✻ Brewed for 1s", "❯ "].join("\n");

  assert.equal(extractClaudeDaemonAttachText(text), "latency 750ms");
});

test("extractClaudeDaemonAttachText respects Hangul cell width at soft-wrap boundaries", () => {
  const text = ["⏺ 한글한 글 경계 보존", "✻ Brewed for 1s", "❯ "].join("\n");

  assert.equal(
    extractClaudeDaemonAttachText(text, { cols: 6 }),
    "한글한 글 경계 보존",
  );
});

test("attachClaudeDaemonSession pastes into a live daemon PTY and returns response text", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "claude-attach-"));
  const sockPath = path.join(dir, "control.sock");
  let attachedRequest = null;
  let attachedInput = "";
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let firstLine = "";
    socket.on("data", (chunk) => {
      if (!attachedRequest) {
        firstLine += chunk;
        if (!firstLine.includes("\n")) return;
        const line = firstLine.slice(0, firstLine.indexOf("\n"));
        attachedRequest = JSON.parse(line);
        socket.write(
          `${JSON.stringify({
            ok: true,
            op: "attach",
            via: "spare",
            tempo: "idle",
            state: "done",
          })}\n`,
        );
        return;
      }

      attachedInput += chunk;
      if (!attachedInput.includes("\r")) return;
      socket.write("❯ relayed prompt\n");
      socket.write("✻ Fermenting… (esc to interrupt)\n");
      socket.write("⏺ ATTACH_RESPONSE\n");
      socket.write("✻ Brewed for 1s\n");
      socket.write("❯ \n");
    });
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });

    const result = await attachClaudeDaemonSession({
      controlSock: sockPath,
      short: "da387370",
      input: "hello peer",
      timeoutMs: 1000,
    });

    assert.deepEqual(attachedRequest, {
      proto: 1,
      op: "attach",
      short: "da387370",
      cols: 240,
      rows: 40,
      caps: { terminal: null, mux: null, ssh: false },
    });
    assert.match(attachedInput, /\x15/);
    assert.match(attachedInput, /\x1b\[200~hello peer\x1b\[201~/);
    assert.match(attachedInput, /\r/);
    assert.equal(result.handshake.ok, true);
    assert.equal(result.inputSent, true);
    assert.equal(result.matchedCompletion, true);
    assert.equal(result.text, "ATTACH_RESPONSE");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("attachClaudeDaemonSession includes auth in attach request when provided", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "claude-attach-auth-"));
  const sockPath = path.join(dir, "control.sock");
  let attachedRequest = null;
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let firstLine = "";
    socket.on("data", (chunk) => {
      if (attachedRequest) return;
      firstLine += chunk;
      if (!firstLine.includes("\n")) return;
      attachedRequest = JSON.parse(firstLine.slice(0, firstLine.indexOf("\n")));
      socket.end(
        `${JSON.stringify({
          ok: true,
          op: "attach",
          via: "spare",
          tempo: "idle",
          state: "done",
        })}\n`,
      );
    });
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });

    const result = await attachClaudeDaemonSession({
      controlSock: sockPath,
      short: "authface",
      auth: "attach-secret",
      timeoutMs: 1000,
    });

    assert.deepEqual(attachedRequest, {
      proto: 1,
      op: "attach",
      short: "authface",
      cols: 240,
      rows: 40,
      caps: { terminal: null, mux: null, ssh: false },
      auth: "attach-secret",
    });
    assert.equal(result.handshake.ok, true);
    assert.equal(result.closed, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("interruptClaudeDaemonSession includes auth in attach request when provided", async () => {
  const dir = await fs.mkdtemp(
    path.join(os.tmpdir(), "claude-interrupt-auth-"),
  );
  const sockPath = path.join(dir, "control.sock");
  let attachedRequest = null;
  let attachedInput = "";
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let firstLine = "";
    let attached = false;
    socket.on("data", (chunk) => {
      if (attached) {
        attachedInput += chunk;
        if (attachedInput.includes("\x1b")) socket.end("interrupted\n");
        return;
      }
      firstLine += chunk;
      if (!firstLine.includes("\n")) return;
      attachedRequest = JSON.parse(firstLine.slice(0, firstLine.indexOf("\n")));
      socket.write(
        `${JSON.stringify({
          ok: true,
          op: "attach",
          via: "spare",
          tempo: "active",
          state: "working",
        })}\n`,
      );
      attached = true;
    });
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });

    const result = await interruptClaudeDaemonSession({
      controlSock: sockPath,
      short: "stopface",
      auth: "interrupt-secret",
      timeoutMs: 1000,
    });

    assert.deepEqual(attachedRequest, {
      proto: 1,
      op: "attach",
      short: "stopface",
      cols: 240,
      rows: 40,
      caps: { terminal: null, mux: null, ssh: false },
      auth: "interrupt-secret",
    });
    assert.equal(result.inputSent, true);
    assert.match(attachedInput, /\x1b/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("attachClaudeDaemonSession extracts only the response after injected input", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "claude-attach-delta-"));
  const sockPath = path.join(dir, "control.sock");
  let attachedInput = "";
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let firstLine = "";
    socket.on("data", (chunk) => {
      if (!firstLine.includes("\n")) {
        firstLine += chunk;
        if (!firstLine.includes("\n")) return;
        socket.write(
          `${JSON.stringify({
            ok: true,
            op: "attach",
            via: "spare",
            tempo: "idle",
            state: "done",
          })}\n`,
        );
        socket.write("⏺ OLD_READY_TEXT\n");
        socket.write("❯ \n");
        return;
      }

      attachedInput += chunk;
      if (!attachedInput.includes("\r")) return;
      socket.write("❯ injected prompt\n");
      socket.write("✻ Fermenting… (esc to interrupt)\n");
      socket.write("⏺ STRUCTURED_RETURN_OK\n");
      socket.write("❯ \n");
    });
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });

    const result = await attachClaudeDaemonSession({
      controlSock: sockPath,
      short: "df3d9c2d",
      input: "Reply with exactly STRUCTURED_RETURN_OK and then stop.",
      timeoutMs: 1000,
    });

    assert.equal(result.inputSent, true);
    assert.equal(result.matchedCompletion, true);
    assert.equal(result.timedOut, false);
    assert.equal(result.text, "STRUCTURED_RETURN_OK");
    assert.doesNotMatch(result.text, /OLD_READY_TEXT/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("attachClaudeDaemonSession waits for post-input busy before matching completion", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "claude-attach-busy-"));
  const sockPath = path.join(dir, "control.sock");
  let attachedInput = "";
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let firstLine = "";
    socket.on("data", (chunk) => {
      if (!firstLine.includes("\n")) {
        firstLine += chunk;
        if (!firstLine.includes("\n")) return;
        socket.write(
          `${JSON.stringify({
            ok: true,
            op: "attach",
            via: "spare",
            tempo: "idle",
            state: "done",
          })}\n`,
        );
        socket.write("⏺ OLD_SELF_PEER_REPLY\n");
        socket.write("❯ \n");
        return;
      }

      attachedInput += chunk;
      if (!attachedInput.includes("\r")) return;
      socket.write("⏺ OLD_SELF_PEER_REPLY\n");
      socket.write("❯ \n");
      setTimeout(() => {
        socket.write("✻ Fermenting… (esc to interrupt)\n");
        socket.write("⏺ NEW_SELF_PEER_REPLY\n");
        socket.write("❯ \n");
      }, 20);
    });
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });

    const result = await attachClaudeDaemonSession({
      controlSock: sockPath,
      short: "busy001",
      input: "Reply with NEW_SELF_PEER_REPLY",
      timeoutMs: 1000,
    });

    assert.equal(result.inputSent, true);
    assert.equal(result.matchedCompletion, true);
    assert.equal(result.text, "NEW_SELF_PEER_REPLY");
    assert.doesNotMatch(result.text, /OLD_SELF_PEER_REPLY/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("attachClaudeDaemonSession waits through dynamic progress before returning multi-paragraph response", async () => {
  const dir = await fs.mkdtemp(
    path.join(os.tmpdir(), "claude-attach-partial-"),
  );
  const sockPath = path.join(dir, "control.sock");
  let attachedInput = "";
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let firstLine = "";
    socket.on("data", (chunk) => {
      if (!firstLine.includes("\n")) {
        firstLine += chunk;
        if (!firstLine.includes("\n")) return;
        socket.write(
          `${JSON.stringify({
            ok: true,
            op: "attach",
            via: "spare",
            tempo: "idle",
            state: "done",
          })}\n`,
        );
        return;
      }

      attachedInput += chunk;
      if (!attachedInput.includes("\r")) return;
      socket.write("✻ Fermenting… (esc to interrupt)\n");
      socket.write("⏺ First paragraph only.\n");
      socket.write("❯ \n");
      setTimeout(() => socket.write("✶ Fermenting…1\n"), 15);
      setTimeout(() => socket.write("✳ Fermenting…2\n"), 30);
      setTimeout(() => {
        socket.write(
          "⏺ First paragraph only.\n\nSecond paragraph with design opinion.\n\nQuestion for Codex?\n",
        );
        socket.write("❯ \n");
      }, 45);
    });
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });

    const result = await attachClaudeDaemonSession({
      controlSock: sockPath,
      short: "partial1",
      input: "Reply with three paragraphs.",
      timeoutMs: 1000,
      completionQuiescenceMs: 80,
    });

    assert.equal(result.inputSent, true);
    assert.equal(result.matchedCompletion, true);
    assert.equal(
      result.text,
      [
        "First paragraph only.",
        "",
        "Second paragraph with design opinion.",
        "",
        "Question for Codex?",
      ].join("\n"),
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("attachClaudeDaemonSession 은 재평가가 미뤄져도 마지막 출력부터 완료 대기를 센다", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "claude-attach-late-"));
  const sockPath = path.join(dir, "control.sock");
  const server = net.createServer((socket) => {
    socket.once("data", () => {
      socket.write(`${JSON.stringify({ ok: true, op: "attach" })}\nstart`);
      setTimeout(() => socket.write("DONE"), 250);
    });
  });
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });
    // 판정 한 번이 200ms 라 다음 판정은 1초 무렵으로 밀린다. 마지막 출력은 0.25초에 온다.
    for (const timeoutMs of [800, 1400]) {
      const result = await attachClaudeDaemonSession({
        controlSock: sockPath,
        short: "late0001",
        timeoutMs,
        completionQuiescenceMs: 300,
        completionMatched: (text) => {
          const until = performance.now() + 200;
          while (performance.now() < until);
          return text.includes("DONE");
        },
      });
      assert.equal(result.timedOut, false, `timeoutMs=${timeoutMs}`);
      assert.equal(result.matchedCompletion, true);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("attachClaudeDaemonSession 은 판정 중 제한 시간이 지나도 그동안 온 출력을 읽고 끝낸다", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "claude-attach-tail-"));
  const sockPath = path.join(dir, "control.sock");
  let peer;
  const server = net.createServer((socket) => {
    peer = socket;
    socket.once("data", () => {
      socket.write(`${JSON.stringify({ ok: true, op: "attach" })}\nDONE`);
    });
  });
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });
    let tailSent = false;
    const result = await attachClaudeDaemonSession({
      controlSock: sockPath,
      short: "tail0001",
      timeoutMs: 300,
      completionQuiescenceMs: 200,
      completionMatched: (text) => {
        if (!tailSent) {
          tailSent = true;
          peer.write(" TAIL");
          const until = performance.now() + 400;
          while (performance.now() < until);
        }
        return text.includes("DONE");
      },
    });
    assert.match(result.streamText, /DONE TAIL/);
    assert.equal(result.matchedCompletion, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("attachClaudeDaemonSession accepts prompt echo as post-input transition", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "claude-attach-echo-"));
  const sockPath = path.join(dir, "control.sock");
  let attachedInput = "";
  const prompt = "Reply with exactly PROMPT_ECHO_OK";
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let firstLine = "";
    socket.on("data", (chunk) => {
      if (!firstLine.includes("\n")) {
        firstLine += chunk;
        if (!firstLine.includes("\n")) return;
        socket.write(
          `${JSON.stringify({
            ok: true,
            op: "attach",
            via: "spare",
            tempo: "active",
            state: "working",
          })}\n`,
        );
        socket.write("⏺ OLD_IDLE_REPLY\n");
        socket.write("❯ \n");
        return;
      }

      attachedInput += chunk;
      if (!attachedInput.includes("\r")) return;
      socket.write("⏺ OLD_IDLE_REPLY\n");
      socket.write("❯ \n");
      socket.write(`❯ ${prompt}\n`);
      socket.write("⏺ PROMPT_ECHO_OK\n");
      socket.write("❯ \n");
    });
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });

    const result = await attachClaudeDaemonSession({
      controlSock: sockPath,
      short: "echo001",
      input: prompt,
      timeoutMs: 1000,
    });

    assert.equal(result.inputSent, true);
    assert.equal(result.matchedCompletion, true);
    assert.equal(result.text, "PROMPT_ECHO_OK");
    assert.doesNotMatch(result.text, /OLD_IDLE_REPLY/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("attachClaudeDaemonSession accepts elapsed summary completion without verb allowlist", async () => {
  const dir = await fs.mkdtemp(
    path.join(os.tmpdir(), "claude-attach-elapsed-"),
  );
  const sockPath = path.join(dir, "control.sock");
  let attachedInput = "";
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let firstLine = "";
    socket.on("data", (chunk) => {
      if (!firstLine.includes("\n")) {
        firstLine += chunk;
        if (!firstLine.includes("\n")) return;
        socket.write(
          `${JSON.stringify({
            ok: true,
            op: "attach",
            via: "spare",
            tempo: "idle",
            state: "done",
          })}\n`,
        );
        return;
      }

      attachedInput += chunk;
      if (!attachedInput.includes("\r")) return;
      socket.write("❯ elapsed prompt\n");
      socket.write("✻ Zorbling… (esc to interrupt)\n");
      socket.write("⏺ ELAPSED_SUMMARY_OK\n");
      socket.write("(2s · ↓1 tokens)\n");
      socket.write("Wombatizing…8\n");
    });
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });

    const result = await attachClaudeDaemonSession({
      controlSock: sockPath,
      short: "elapsed1",
      input: "Reply with ELAPSED_SUMMARY_OK",
      timeoutMs: 1000,
    });

    assert.equal(result.inputSent, true);
    assert.equal(result.matchedCompletion, true);
    assert.equal(result.timedOut, false);
    assert.equal(result.text, "ELAPSED_SUMMARY_OK");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("attachClaudeDaemonSession does not treat settings selector as completed composer", async () => {
  const dir = await fs.mkdtemp(
    path.join(os.tmpdir(), "claude-attach-settings-"),
  );
  const sockPath = path.join(dir, "control.sock");
  let attachedInput = "";
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let firstLine = "";
    socket.on("data", (chunk) => {
      if (!firstLine.includes("\n")) {
        firstLine += chunk;
        if (!firstLine.includes("\n")) return;
        socket.write(
          `${JSON.stringify({
            ok: true,
            op: "attach",
            via: "spare",
            tempo: "idle",
            state: "done",
          })}\n`,
        );
        return;
      }

      attachedInput += chunk;
      if (!attachedInput.includes("\r")) return;
      socket.write("⏺ ACK_FROM_CLAUDE\n");
      socket.write("SettingsStatus Config UsageStats\n");
      socket.write("❯ Auto-compactfalse\n");
    });
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });

    const result = await attachClaudeDaemonSession({
      controlSock: sockPath,
      short: "52059f6d",
      input: "hello peer",
      initialDrainMs: 0,
      timeoutMs: 50,
    });

    assert.equal(result.inputSent, true);
    assert.equal(result.timedOut, true);
    assert.equal(result.matchedCompletion, false);
    assert.equal(result.text, "ACK_FROM_CLAUDE");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("attachClaudeDaemonSession marks socket close before completion as closed", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "claude-attach-closed-"));
  const sockPath = path.join(dir, "control.sock");
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let firstLine = "";
    socket.on("data", (chunk) => {
      if (firstLine.includes("\n")) return;
      firstLine += chunk;
      if (!firstLine.includes("\n")) return;
      socket.write(`${JSON.stringify({ ok: true, op: "attach" })}\n`);
      socket.end("⏺ PARTIAL_RESPONSE\n");
    });
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });

    const result = await attachClaudeDaemonSession({
      controlSock: sockPath,
      short: "closed01",
      input: "hello",
      initialDrainMs: 0,
      timeoutMs: 1000,
    });

    // 서버가 handshake와 FIN을 연달아 보내므로 클라이언트가 input을 쓰기 전에
    // close를 관찰할 수도(inputSent=false), 못 할 수도(inputSent=true) 있다.
    // 이 순서는 스케줄링 우연이라 단언하지 않는다(2026-07-07 CI flake 실측 2회).
    // 본질 계약: 완료 마커 없이 닫히면 closed=true, timeout으로 오분류하지 않는다.
    assert.equal(result.closed, true);
    assert.equal(result.matchedCompletion, false);
    assert.equal(result.timedOut, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("attachClaudeDaemonSession 은 출력 조각마다 화면 전체를 다시 판정하지 않는다", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "claude-attach-burst-"));
  const sockPath = path.join(dir, "control.sock");
  const chunks = 200;
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let received = "";
    let started = false;
    socket.on("error", () => {});
    socket.on("data", (chunk) => {
      if (!received.includes("\n")) {
        received += chunk;
        if (received.includes("\n"))
          socket.write(`${JSON.stringify({ ok: true, active: true })}\n`);
        return;
      }
      if (started || !chunk.includes("\r")) return;
      started = true;
      socket.write("❯ burst prompt here\n⏺ start\n");
      let sent = 0;
      const timer = setInterval(() => {
        if (sent < chunks) {
          socket.write(`line ${sent}\n`);
          sent += 1;
          return;
        }
        clearInterval(timer);
        socket.write("LAST_LINE\n❯ \n");
      }, 2);
    });
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });
    let evaluations = 0;
    const startedAt = Date.now();
    const result = await attachClaudeDaemonSession({
      controlSock: sockPath,
      short: "burst001",
      input: "burst prompt here",
      timeoutMs: 10_000,
      completionQuiescenceMs: 100,
      completionMatched: (text) => {
        evaluations += 1;
        return text.includes("LAST_LINE");
      },
    });

    assert.equal(result.matchedCompletion, true);
    assert.match(result.text, /line 199\nLAST_LINE$/);
    assert.ok(
      evaluations <= (Date.now() - startedAt) / 50 + 5,
      `판정 ${evaluations}회`,
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("attachClaudeDaemonSession rejects malformed daemon attach handshakes", async () => {
  const dir = await fs.mkdtemp(
    path.join(os.tmpdir(), "claude-attach-malformed-"),
  );
  const sockPath = path.join(dir, "control.sock");
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    socket.on("data", () => {
      socket.end("{not-json}\n");
    });
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(sockPath, resolve);
    });

    await assert.rejects(
      attachClaudeDaemonSession({
        controlSock: sockPath,
        short: "badjson1",
        input: "hello",
        initialDrainMs: 0,
        timeoutMs: 1000,
      }),
      /Expected property name|JSON/u,
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("findDaemonJobByShort returns a daemon list job by short id", () => {
  const job = findDaemonJobByShort(
    { ok: true, jobs: [{ short: "11111111" }, { short: "22222222", pid: 42 }] },
    "22222222",
  );

  assert.deepEqual(job, {
    short: "22222222",
    pid: 42,
    id: "22222222",
    sessionId: "",
    session_id: "",
    state: "unknown",
    status: "unknown",
  });
  assert.equal(findDaemonJobByShort({ ok: true, jobs: [] }, "missing"), null);
});

test("buildDaemonControlAuth omits auth for explicit undefined configDir", async () => {
  const originalClaudeConfigDir = process.env.CLAUDE_CONFIG_DIR;
  const configDir = await fs.mkdtemp(
    path.join(os.tmpdir(), "tfx-daemon-auth-default-"),
  );
  await fs.mkdir(path.join(configDir, "daemon"), { recursive: true });
  await fs.writeFile(
    path.join(configDir, "daemon", "control.key"),
    "default-secret\n",
    "utf8",
  );
  process.env.CLAUDE_CONFIG_DIR = configDir;
  try {
    assert.deepEqual(await buildDaemonControlAuth(undefined), {});
    assert.deepEqual(await buildDaemonControlAuth(configDir), {
      auth: "default-secret",
    });
    // OMC 실행 폴더에는 key 가 없고 원본 설정 폴더가 발급한 key 를 쓴다.
    const runtimeDir = path.join(configDir, ".omc-launch");
    await fs.mkdir(runtimeDir);
    await fs.writeFile(
      path.join(runtimeDir, ".omc-launch-profile.json"),
      JSON.stringify({ sourceConfigDir: configDir }),
    );
    assert.deepEqual(await buildDaemonControlAuth(runtimeDir), {
      auth: "default-secret",
    });
  } finally {
    if (originalClaudeConfigDir === undefined) {
      delete process.env.CLAUDE_CONFIG_DIR;
    } else process.env.CLAUDE_CONFIG_DIR = originalClaudeConfigDir;
    await fs.rm(configDir, { recursive: true, force: true });
  }
});

test("killDaemonJobBySessionId resolves short then sends kill", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "claude-kill-session-"));
  const sockPath = path.join(dir, "control.sock");
  const configDir = path.join(dir, "claude");
  await fs.mkdir(path.join(configDir, "daemon"), { recursive: true });
  await fs.writeFile(
    path.join(configDir, "daemon", "control.key"),
    "kill-secret\n",
    "utf8",
  );
  const seen = [];
  const { server } = await listenJsonServer(sockPath, (request) => {
    seen.push(request);
    if (request.op === "list") {
      return {
        ok: true,
        op: "list",
        jobs: [
          { short: "keep1111", sessionId: "other-session" },
          { short: "kill2222", sessionId: "session-target" },
        ],
      };
    }
    return { ok: true, op: request.op, killed: request.short };
  });

  try {
    const result = await sendKillBySessionId({
      daemonPaths: { controlSock: sockPath, configDir },
      sessionId: "session-target",
    });

    assert.equal(result.ok, true);
    assert.equal(result.killed, "kill2222");
    assert.deepEqual(seen, [
      { proto: 1, op: "list" },
      { proto: 1, op: "kill", short: "kill2222", auth: "kill-secret" },
    ]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("killDaemonJobBySessionId omits auth when control.key is absent", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "claude-kill-noauth-"));
  const sockPath = path.join(dir, "control.sock");
  const configDir = path.join(dir, "claude");
  const seen = [];
  const { server } = await listenJsonServer(sockPath, (request) => {
    seen.push(request);
    if (request.op === "list") {
      return {
        ok: true,
        op: "list",
        jobs: [{ short: "kill3333", sessionId: "session-target" }],
      };
    }
    return { ok: true, op: request.op, killed: request.short };
  });

  try {
    const result = await sendKillBySessionId({
      daemonPaths: { controlSock: sockPath, configDir },
      sessionId: "session-target",
    });

    assert.equal(result.ok, true);
    assert.equal(result.killed, "kill3333");
    assert.deepEqual(seen, [
      { proto: 1, op: "list" },
      { proto: 1, op: "kill", short: "kill3333" },
    ]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});
