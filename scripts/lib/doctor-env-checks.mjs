import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  openSync,
  readFileSync,
  readSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// 공식 설치 스크립트(install.sh)가 실제 바이너리를 두는 곳
const AGY_INSTALL_PATH = join(homedir(), ".local", "bin", "agy");

const defaultFs = {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  openSync,
  readFileSync,
  readSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
};

// ARM64 Mach-O agy 바이너리의 time.After 함수와 유휴 대기 호출부 시그니처 (#1022 peer-wake 패치)
export const AGY_TIME_AFTER_SIG = Buffer.from(
  "900b40f9ff6330eb29010054fe0f1ef8fd831ff8fd2300d16affff97000040f9fd835ff8fe0742f8c0035fd6",
  "hex",
);
export const AGY_PEER_WAKE_ORIG_CALL = Buffer.from(
  "e13740f9220041a9423040f9210c40a9e40302aae20303aa80003fd6",
  "hex",
);
export const AGY_PEER_WAKE_PATCH_PREFIX = Buffer.from(
  "1f2003d51f2003d51f2003d51f2003d5004099524073a772",
  "hex",
);
export const AGY_PEER_WAKE_ORIG_STP = Buffer.from("e08708a9", "hex");
export const AGY_PEER_WAKE_PATCH_STP = Buffer.from("e0ff08a9", "hex");
const AGY_1512_SELECT_TAIL = "e12f40f9e13b00f9e0c30191e1f30091";
// 1.6.0, 1.6.3 context.WithTimeout 본문
export const AGY_WITH_TIMEOUT_SIG = Buffer.from(
  "900b40f9ff6330eb89020054fe0f1bf8fd831ff8fd2300d1e10b06a9e02f00f9f8ebff97e33740f902cfff97e30301aae40302aae5031faae6031faae13340f9e20300aae02f40f956feff97fd835ff8fe0745f8c0035fd6e08700a9e20f00f9e3031eaa1740ff97e08740a9e20f40f9e4ffff17",
  "hex",
);
export const AGY_163_CONVT_SIG = Buffer.from(
  "900b40f9ff6330eb49020054fe0f1df8fd831ff8fd2300d1e08703a9030040f9e10300aae20340b2e00303aaa9ad0194e01300f9e10300aae08b43a9e9af0194e01340f9fd835ff8fe0743f8c0035fd6e08700a9e3031eaaead10194e08740a9e8ffff17",
  "hex",
);

// 버전마다 메시지 감시 루프(startMessageWatcherLocked.func2)가 1초마다 깨어나게 한다.
// orig·patched 는 [호출부 기준 오프셋, 바이트] 목록이고 첫 항목으로 위치를 찾는다.
// calls 는 [호출부 기준 오프셋, 호출 대상 파일 오프셋] 목록이며 대상을 못 찾으면 -1 이다.
export const AGY_PEER_WAKE_VARIANTS = [
  {
    name: "1.5.7",
    calls: (_buf, _base, timeAfterOffset) => [
      [AGY_PEER_WAKE_PATCH_PREFIX.length, timeAfterOffset],
    ],
    orig: [
      [0, AGY_PEER_WAKE_ORIG_CALL],
      [0x38, AGY_PEER_WAKE_ORIG_STP],
    ],
    patched: [
      [0, AGY_PEER_WAKE_PATCH_PREFIX],
      [0x38, AGY_PEER_WAKE_PATCH_STP],
    ],
  },
  {
    // 1.5.12 에서 NotifyCh 가 Subscribe 로 바뀌어 신호 채널을 루프 밖에서 한 번만 받는다.
    // 버려진 구독 채널은 송신이 selectnbsend 라 막히지 않고, 감시 goroutine 종료는
    // spawnBackgroundTask 의 ctx 취소(select case2)가 맡아 그대로 남는다.
    name: "1.5.12",
    calls: (_buf, _base, timeAfterOffset) => [[0x0c, timeAfterOffset]],
    orig: [
      [
        0,
        Buffer.from(
          `e1c301913f7c00a93f7c01a93f7c02a9e04b00f9e12b40f9e2ef0091e10b08a9${AGY_1512_SELECT_TAIL}`,
          "hex",
        ),
      ],
    ],
    patched: [
      [
        0x10,
        Buffer.from(
          `e07f08a9ff3f00f9ff4f00f91f2003d5${AGY_1512_SELECT_TAIL}`,
          "hex",
        ),
      ],
      [0, Buffer.from("e04b00f9004099524073a772", "hex")],
    ],
  },
  {
    // 1.6.0 은 select 가 tracing.Select 로 바뀌어 채널만 바꿔 끼울 수 없다. 유휴 신호 case 를
    // contextDoneSelectable{context.WithTimeout(ctx, 1s), 같은 핸들러} 로 바꿔 핸들러가 1초마다
    // shouldWakeUp 을 다시 본다. 두 호출은 원래 mallocgc 호출 뒤 stack map 구간(반환 PC 기준)에
    // 둬서 GC 가 보는 살아 있는 슬롯이 원본과 같다. convT 대상은 이 루프의 기존 호출에서 읽는다.
    name: "1.6.0",
    calls: (buf, base) => [
      [0x30, findUniqueOffset(buf, AGY_WITH_TIMEOUT_SIG)],
      [0x60, decodeArm64Bl(buf, base - 0x160)],
    ],
    orig: [
      [
        0,
        Buffer.from(
          "e12b40f9c10000b5200f06f000001491628907b042001c9116000014e03b00f9e0077db261be05f021002f91e20340b2fa205b979b89079063c34db983000035e52b40f9e63b40f905000014c3e85c97e52b40f9e63b40f9251b00a9051800a9260f06f0c6401591e20300aae00306aa",
          "hex",
        ),
      ],
    ],
    patched: [
      [
        0,
        Buffer.from(
          "e03b00f9e0874fa9024099524273a7721f2003d51f2003d51f2003d51f2003d51f2003d51f2003d51f2003d51f2003d5",
          "hex",
        ),
      ],
      [
        0x34,
        Buffer.from(
          "e0070ca9e23b40f9e26b00f900ef059000c01191e10303911f2003d51f2003d51f2003d51f2003d51f2003d5",
          "hex",
        ),
      ],
      [0x64, Buffer.from("e20300aa200f06f000c01c91", "hex")],
    ],
  },
  {
    name: "1.6.3",
    calls: (buf) => [
      [0x30, findUniqueOffset(buf, AGY_WITH_TIMEOUT_SIG)],
      [0x60, findUniqueOffset(buf, AGY_163_CONVT_SIG)],
    ],
    orig: [
      [
        0,
        Buffer.from(
          "e12740f9c10000b5807c069000c0259162fa079042002d9116000014e03700f9e0077db2c12906f021202d91e20340b2323c57979bfa079063d342b983000035e52740f9e63740f9050000143b045997e52740f9e63740f9251b00a9051800a9667c06f0c6002791e20300aae00306aa",
          "hex",
        ),
      ],
      [-0x1a0, Buffer.from("c15806b021e01891e20340b29b3d5797", "hex")],
      [0x70, Buffer.from("657c06f0a5802e91e63f40f9e59b09a9", "hex")],
    ],
    patched: [
      [
        0,
        Buffer.from(
          "e03700f9e0874ea9024099524273a7721f2003d51f2003d51f2003d51f2003d51f2003d51f2003d51f2003d51f2003d5",
          "hex",
        ),
      ],
      [
        0x34,
        Buffer.from(
          "e08709a9e23740f9e2ff0aa9ffff0ba9c05806b000e01891e16302911f2003d51f2003d51f2003d51f2003d5",
          "hex",
        ),
      ],
      [0x64, Buffer.from("e20300aa607c06f000802e91", "hex")],
    ],
  },
];

export function encodeArm64Bl(pcOffset, targetOffset) {
  const delta = targetOffset - pcOffset;
  if (delta % 4 !== 0 || delta < -0x8000000 || delta > 0x7fffffc) {
    return null;
  }
  const imm26 = (delta >> 2) & 0x03ffffff;
  const out = Buffer.alloc(4);
  out.writeUInt32LE((0x94000000 | imm26) >>> 0, 0);
  return out;
}

export function decodeArm64Bl(buf, pcOffset) {
  if (pcOffset < 0 || pcOffset + 4 > buf.length) return -1;
  const word = buf.readUInt32LE(pcOffset);
  if (word >>> 26 !== 0x25) return -1;
  return pcOffset + (((word & 0x03ffffff) << 6) >> 4);
}

function resolvePeerWakeCalls(variant, buf, base, timeAfterOffset) {
  const calls = variant.calls(buf, base, timeAfterOffset);
  return calls.every(
    ([at, target]) => target >= 0 && encodeArm64Bl(base + at, target),
  )
    ? calls
    : null;
}

function findUniqueOffset(buf, pattern) {
  const first = buf.indexOf(pattern);
  if (first === -1) return -1;
  if (buf.indexOf(pattern, first + 1) !== -1) return -2;
  return first;
}

function locatePeerWakeSite(buf, checks) {
  const [anchorAt, anchor] = checks[0];
  const found = findUniqueOffset(buf, anchor);
  if (found < 0) return found;
  const base = found - anchorAt;
  const matches =
    base >= 0 &&
    checks.every(
      ([at, bytes]) =>
        base + at >= 0 &&
        base + at + bytes.length <= buf.length &&
        buf.subarray(base + at, base + at + bytes.length).equals(bytes),
    );
  return matches ? base : -1;
}

function readPeerWakeRecord(patchJsonPath, fs) {
  try {
    const meta = JSON.parse(fs.readFileSync(patchJsonPath, "utf8"));
    return Array.isArray(meta?.patches) && meta.patches.includes("peer-wake")
      ? meta
      : null;
  } catch {
    return null;
  }
}

function hashFile(path, fs) {
  const hash = createHash("sha256");
  const chunk = Buffer.allocUnsafe(1024 * 1024);
  const fd = fs.openSync(path, "r");
  try {
    for (let size; (size = fs.readSync(fd, chunk, 0, chunk.length, null)); )
      hash.update(chunk.subarray(0, size));
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest("hex");
}

export function inspectAgyPeerWakePatch({
  agyPath,
  platform = process.platform,
  arch = process.arch,
  fs = defaultFs,
  installPath = AGY_INSTALL_PATH,
} = {}) {
  if (platform !== "darwin" || arch !== "arm64") {
    return { ok: true, status: "skipped", platform, arch };
  }
  if (!agyPath) {
    return { ok: true, status: "skipped", reason: "agy-not-installed" };
  }
  let resolvedPath = agyPath;
  try {
    resolvedPath = fs.realpathSync(agyPath);
  } catch {
    return { ok: true, status: "skipped", reason: "agy-not-found" };
  }
  if (!fs.existsSync(resolvedPath)) {
    return { ok: true, status: "skipped", reason: "agy-not-found" };
  }

  const patchJsonPath = `${resolvedPath}.patch.json`;
  const record = readPeerWakeRecord(patchJsonPath, fs);
  let buf;
  try {
    // agy 는 300MB 가 넘는다. 패치한 그대로면 나눠 읽어 해시만 비교하고 끝낸다.
    if (record && record.sha256 === hashFile(resolvedPath, fs)) {
      return {
        ok: true,
        status: "patched",
        patchable: false,
        binaryPatched: true,
        path: resolvedPath,
        patchJsonPath,
        sha256: record.sha256,
        variant: record.variant,
      };
    }
    buf = fs.readFileSync(resolvedPath);
  } catch (error) {
    return {
      ok: false,
      status: "error",
      patchable: false,
      path: resolvedPath,
      patchJsonPath,
      reason: "read-failed",
      message: error?.message || String(error),
    };
  }
  // PATH 의 agy 가 셸 래퍼면 래퍼가 공식 설치 경로를 실행할 때만 그 바이너리를 본다.
  if (buf.subarray(0, 2).toString() === "#!") {
    const home = homedir();
    const homeRelative = installPath?.startsWith(`${home}/`)
      ? installPath.slice(home.length)
      : null;
    const installRefs = installPath
      ? [
          installPath,
          ...(homeRelative
            ? [
                `$HOME${homeRelative}`,
                `\${HOME}${homeRelative}`,
                `~${homeRelative}`,
              ]
            : []),
        ]
      : [];
    const wrapperCode = buf
      .toString("utf8")
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("#"))
      .join("\n");
    // 줄 머리의 단순 exec 가 모두 설치 경로(직접 쓴 경로나 한 번만 대입한 변수 값)를 실행할 때만
    // 인정한다. 분기 안 exec, 재대입 변수, 따옴표 뒤에 이어 붙인 경로처럼 해석하지 못하면 거절한다.
    const codeLines = wrapperCode.split("\n");
    const assignmentValues = new Map();
    for (const line of codeLines) {
      // 형식과 관계없이 대입 줄은 모두 센다. 두 번 이상 대입한 변수는 해석하지 않는다.
      const name = /^\s*(?:export\s+)?([A-Za-z_]\w*)=/.exec(line)?.[1];
      if (!name) continue;
      const m =
        /^\s*(?:export\s+)?([A-Za-z_]\w*)=(?:"([^"]*)"|'([^']*)'|([^\s"']*))\s*$/.exec(
          line,
        );
      const values = assignmentValues.get(name) ?? [];
      values.push(m ? (m[2] ?? m[3] ?? m[4]) : null);
      assignmentValues.set(name, values);
    }
    const execLines = codeLines.filter((line) =>
      /(^|[^\w$-])exec\b/.test(line),
    );
    const execTargets = execLines.map((line) => {
      const m = /^\s*exec\s+(?:"([^"]+)"|'([^']+)'|([^\s"']+))(?=\s|$)/.exec(
        line,
      );
      if (!m) return null;
      const target = m[1] ?? m[2] ?? m[3];
      const variable = /^\$\{?([A-Za-z_]\w*)\}?$/.exec(target)?.[1];
      if (!variable) return target;
      const values = assignmentValues.get(variable);
      return values?.length === 1 ? values[0] : null;
    });
    const runsInstallPath =
      execTargets.length > 0 &&
      execTargets.every((target) => installRefs.includes(target));
    const target = runsInstallPath
      ? inspectAgyPeerWakePatch({
          agyPath: installPath,
          platform,
          arch,
          fs,
          installPath: null,
        })
      : null;
    if (target && target.status !== "skipped") return target;
    return {
      ok: false,
      status: "unsupported",
      patchable: false,
      path: resolvedPath,
      reason: "wrapper-target-not-found",
    };
  }
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const timeAfterOffset = findUniqueOffset(buf, AGY_TIME_AFTER_SIG);

  for (const variant of AGY_PEER_WAKE_VARIANTS) {
    const base = locatePeerWakeSite(buf, variant.patched);
    if (base < 0) continue;
    const calls = resolvePeerWakeCalls(variant, buf, base, timeAfterOffset);
    const callsPatched = calls?.every(([at, target]) =>
      buf
        .subarray(base + at, base + at + 4)
        .equals(encodeArm64Bl(base + at, target)),
    );
    if (!callsPatched) continue;
    return {
      ok: false,
      status: "metadata-outdated",
      patchable: true,
      binaryPatched: true,
      path: resolvedPath,
      patchJsonPath,
      sha256,
      variant: variant.name,
      callOffset: base,
      timeAfterOffset,
      fix: "tfx doctor --fix",
    };
  }

  let ambiguous = false;
  for (const variant of AGY_PEER_WAKE_VARIANTS) {
    const base = locatePeerWakeSite(buf, variant.orig);
    if (base === -2) ambiguous = true;
    if (base < 0 || !resolvePeerWakeCalls(variant, buf, base, timeAfterOffset))
      continue;
    return {
      ok: false,
      status: "unpatched",
      patchable: true,
      binaryPatched: false,
      path: resolvedPath,
      patchJsonPath,
      sha256,
      variant: variant.name,
      callOffset: base,
      timeAfterOffset,
      fix: "tfx doctor --fix",
    };
  }

  return {
    ok: false,
    status: "unsupported",
    patchable: false,
    path: resolvedPath,
    patchJsonPath,
    sha256,
    reason: ambiguous
      ? "ambiguous-call-site-signature"
      : "call-site-signature-not-found",
  };
}

export function applyAgyPeerWakePatch({
  agyPath,
  version,
  platform = process.platform,
  arch = process.arch,
  fs = defaultFs,
  execFileSyncFn = execFileSync,
  installPath = AGY_INSTALL_PATH,
} = {}) {
  const state = inspectAgyPeerWakePatch({
    agyPath,
    platform,
    arch,
    fs,
    installPath,
  });
  if (state.status === "patched" || state.status === "skipped") {
    return { ...state, changed: false };
  }
  if (!state.patchable) {
    return { ...state, ok: false, changed: false };
  }

  let resolvedVersion = version || "";
  if (!resolvedVersion) {
    try {
      const out = String(
        execFileSyncFn(state.path, ["--version"], {
          encoding: "utf8",
          timeout: 5000,
          stdio: ["ignore", "pipe", "ignore"],
        }) || "",
      );
      resolvedVersion = out.match(/\b(\d+\.\d+\.\d+)\b/)?.[1] || "unknown";
    } catch {
      resolvedVersion = "unknown";
    }
  }

  let finalSha256 = state.sha256;
  let backupEntry = null;
  if (state.status === "unpatched") {
    const rawBuf = fs.readFileSync(state.path);
    const currentSha256 = createHash("sha256").update(rawBuf).digest("hex");
    if (currentSha256 !== state.sha256) {
      throw new Error("agy binary changed during patch preparation");
    }

    let backupKey = `${resolvedVersion}-orig`;
    let backupPath = `${state.path}.bak-${backupKey}`;
    if (fs.existsSync(backupPath)) {
      const existingBackupSha = createHash("sha256")
        .update(fs.readFileSync(backupPath))
        .digest("hex");
      if (existingBackupSha !== state.sha256) {
        backupKey = `${resolvedVersion}-orig-${state.sha256.slice(0, 8)}`;
        backupPath = `${state.path}.bak-${backupKey}`;
        if (fs.existsSync(backupPath)) {
          const suffixBackupSha = createHash("sha256")
            .update(fs.readFileSync(backupPath))
            .digest("hex");
          if (suffixBackupSha !== state.sha256) {
            throw new Error(`agy backup conflict: ${backupPath}`);
          }
        } else {
          fs.copyFileSync(state.path, backupPath);
        }
      }
    } else {
      fs.copyFileSync(state.path, backupPath);
    }
    backupEntry = { key: backupKey, path: backupPath, sha256: state.sha256 };

    const buf = Buffer.from(rawBuf);
    const variant = AGY_PEER_WAKE_VARIANTS.find(
      (candidate) => candidate.name === state.variant,
    );
    const calls = resolvePeerWakeCalls(
      variant,
      buf,
      state.callOffset,
      state.timeAfterOffset,
    );
    for (const [at, bytes] of variant.patched) {
      bytes.copy(buf, state.callOffset + at);
    }
    for (const [at, target] of calls) {
      encodeArm64Bl(state.callOffset + at, target).copy(
        buf,
        state.callOffset + at,
      );
    }

    const tmpPath = `${state.path}.tmp-${process.pid}`;
    fs.writeFileSync(tmpPath, buf, { mode: 0o755 });
    try {
      fs.chmodSync(tmpPath, 0o755);
      execFileSyncFn("codesign", ["-f", "-s", "-", tmpPath], {
        stdio: "ignore",
        timeout: 30000,
      });
      const preRenameSha256 = createHash("sha256")
        .update(fs.readFileSync(state.path))
        .digest("hex");
      if (preRenameSha256 !== state.sha256) {
        throw new Error("agy binary changed before atomic replace");
      }
      // 설치한 뒤에 다시 읽으면 그 사이 업데이트된 원본을 패치본으로 기록할 수 있다.
      finalSha256 = hashFile(tmpPath, fs);
      fs.renameSync(tmpPath, state.path);
    } catch (error) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {}
      throw error;
    }
  }

  let existingMeta = {};
  if (fs.existsSync(state.patchJsonPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(state.patchJsonPath, "utf8"));
      existingMeta =
        parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? parsed
          : {};
    } catch {
      existingMeta = {};
    }
  }
  const patches = Array.isArray(existingMeta.patches)
    ? [...new Set([...existingMeta.patches, "peer-wake"])]
    : ["peer-wake"];
  const backups = {
    ...(backupEntry
      ? {
          [backupEntry.key]: {
            path: backupEntry.path,
            sha256: backupEntry.sha256,
          },
        }
      : {}),
    ...(existingMeta.backups && typeof existingMeta.backups === "object"
      ? existingMeta.backups
      : {}),
  };
  const nextMeta = {
    ...existingMeta,
    version:
      resolvedVersion !== "unknown"
        ? resolvedVersion
        : existingMeta.version || "unknown",
    sha256: finalSha256,
    variant: state.variant,
    patches,
    appliedAt: new Date().toISOString(),
    backups,
  };
  fs.writeFileSync(
    state.patchJsonPath,
    `${JSON.stringify(nextMeta, null, 2)}\n`,
    "utf8",
  );

  return {
    ok: true,
    status: "patched",
    changed: true,
    binaryPatched: true,
    previousStatus: state.status,
    path: state.path,
    patchJsonPath: state.patchJsonPath,
    sha256: finalSha256,
  };
}

export function commandExists(name) {
  try {
    execFileSync("sh", ["-c", 'command -v "$1" >/dev/null 2>&1', "sh", name], {
      stdio: "ignore",
      timeout: 2000,
    });
    return true;
  } catch {
    return false;
  }
}

export function inspectMacTimeoutDependency({
  platform = process.platform,
  commandExists: exists = commandExists,
} = {}) {
  if (platform !== "darwin") {
    return { ok: true, status: "skipped", platform };
  }

  if (exists("gtimeout")) {
    return { ok: true, status: "ok", platform, provider: "gtimeout" };
  }
  if (exists("timeout")) {
    return { ok: true, status: "ok", platform, provider: "timeout" };
  }

  return {
    ok: false,
    status: "missing",
    platform,
    fix: "brew install coreutils",
  };
}
