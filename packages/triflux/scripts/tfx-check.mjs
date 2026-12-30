import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { closeSync, openSync, unlinkSync, writeSync } from "node:fs";
import { constants } from "node:os";
import { join } from "node:path";
import { privateTmpDir } from "../hub/lib/private-tmp.mjs";

// 검사의 인자와 환경 변수는 기록하지 않는다. 원본 출력은 실행한 기기에만 둔다.
export async function runCheck([command, ...args], quiet) {
  const log = join(privateTmpDir("tfx-check"), `${randomUUID()}.log`);
  const fd = openSync(log, "wx", 0o600);
  let logError;
  const record = (chunk) => {
    if (logError) return;
    try {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      for (let offset = 0; offset < bytes.length; ) {
        offset += writeSync(fd, bytes, offset, bytes.length - offset);
      }
    } catch (error) {
      logError = error;
    }
  };
  const outputFd = quiet ? fd : "pipe";
  const child = spawn(command, args, {
    stdio: ["inherit", outputFd, outputFd],
  });
  const interrupt = () => child.kill("SIGINT");
  const terminate = () => child.kill("SIGTERM");
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", terminate);
  let startError;
  child.once("error", (error) => {
    startError = error;
  });
  for (const [input, output] of [
    [child.stdout, process.stdout],
    [child.stderr, process.stderr],
  ]) {
    if (!input) continue;
    // head 등 출력 필터가 먼저 끝나도 검사는 끝까지 기록한다.
    output.on("error", (error) => {
      if (error.code !== "EPIPE") throw error;
      input.unpipe(output);
      input.resume();
    });
    input.on("data", record);
    input.pipe(output, { end: false });
  }
  const [code, signal] = await new Promise((resolve) => {
    child.once("close", (...result) => resolve(result));
  });
  process.off("SIGINT", interrupt);
  process.off("SIGTERM", terminate);
  const exit = startError
    ? startError.code === "ENOENT"
      ? 127
      : 126
    : (code ?? 128 + (constants.signals[signal] || 0));
  const outcome = startError
    ? `not-started=${startError.code}`
    : signal
      ? `signal=${signal}`
      : `exit=${code}`;
  if (exit) record(`\n[tfx check] ${outcome}\n`);
  closeSync(fd);
  if (logError) console.error(`[tfx check] incomplete log (${logError.code})`);
  if (exit) console.error(`[tfx check] ${outcome} log=${log}`);
  else unlinkSync(log);
  return exit;
}
