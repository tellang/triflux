import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as nodeFs from "node:fs";
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  AGY_163_CONVT_SIG,
  AGY_PEER_WAKE_VARIANTS,
  AGY_TIME_AFTER_SIG,
  AGY_WITH_TIMEOUT_SIG,
  applyAgyPeerWakePatch,
  decodeArm64Bl,
  encodeArm64Bl,
  inspectAgyPeerWakePatch,
  inspectMacTimeoutDependency,
} from "../../scripts/lib/doctor-env-checks.mjs";

function makeSyntheticAgyBinary({
  size = 0x1000,
  timeAfterOffset = 0x100,
  callOffset = 0x400,
  variant = "1.5.7",
} = {}) {
  const buf = Buffer.alloc(size, 0);
  AGY_TIME_AFTER_SIG.copy(buf, timeAfterOffset);
  const { orig } = AGY_PEER_WAKE_VARIANTS.find((v) => v.name === variant);
  for (const [at, bytes] of orig) bytes.copy(buf, callOffset + at);
  if (variant === "1.6.0" || variant === "1.6.3") {
    AGY_WITH_TIMEOUT_SIG.copy(buf, AGY_WITH_TIMEOUT_OFFSET);
    if (variant === "1.6.0") {
      encodeArm64Bl(callOffset - 0x160, AGY_CONVT_OFFSET).copy(
        buf,
        callOffset - 0x160,
      );
    } else {
      AGY_163_CONVT_SIG.copy(buf, AGY_CONVT_OFFSET);
    }
  }
  return buf;
}

const AGY_WITH_TIMEOUT_OFFSET = 0x180;
const AGY_CONVT_OFFSET = 0x300;

describe("doctor environment checks", () => {
  it("flags macOS when neither timeout nor gtimeout is available (#227)", () => {
    const result = inspectMacTimeoutDependency({
      platform: "darwin",
      commandExists: () => false,
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, "missing");
    assert.match(result.fix, /brew install coreutils/);
  });

  it("accepts gtimeout as the macOS timeout provider (#227)", () => {
    const result = inspectMacTimeoutDependency({
      platform: "darwin",
      commandExists: (name) => name === "gtimeout",
    });

    assert.equal(result.ok, true);
    assert.equal(result.provider, "gtimeout");
  });

  it("detects unpatched agy binary and applies peer-wake patch with metadata (#1022)", () => {
    const dir = mkdtempSync(join(tmpdir(), "tfx-agy-patch-"));
    try {
      const agyPath = join(dir, "agy");
      writeFileSync(agyPath, makeSyntheticAgyBinary(), { mode: 0o755 });

      const before = inspectAgyPeerWakePatch({
        agyPath,
        platform: "darwin",
        arch: "arm64",
      });
      assert.equal(before.ok, false);
      assert.equal(before.status, "unpatched");
      assert.equal(before.variant, "1.5.7");
      assert.equal(before.patchable, true);

      const codesignCalls = [];
      const applied = applyAgyPeerWakePatch({
        agyPath,
        version: "1.4.10",
        platform: "darwin",
        arch: "arm64",
        execFileSyncFn: (cmd, args) => {
          codesignCalls.push([cmd, args]);
          return "";
        },
      });
      assert.equal(applied.ok, true);
      assert.equal(applied.changed, true);
      assert.equal(applied.status, "patched");
      assert.equal(codesignCalls.length, 1);
      assert.equal(codesignCalls[0][0], "codesign");

      const after = inspectAgyPeerWakePatch({
        agyPath,
        platform: "darwin",
        arch: "arm64",
      });
      assert.equal(after.ok, true);
      assert.equal(after.status, "patched");

      const meta = JSON.parse(readFileSync(`${agyPath}.patch.json`, "utf8"));
      assert.equal(meta.version, "1.4.10");
      assert.equal(meta.sha256, after.sha256);
      assert.ok(meta.patches.includes("peer-wake"));
      assert.equal(meta.backups["1.4.10-orig"].sha256, before.sha256);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("PATH 의 agy 가 셸 래퍼면 설치 경로의 실제 바이너리를 패치한다 (#1022)", () => {
    const dir = mkdtempSync(join(tmpdir(), "tfx-agy-wrapper-"));
    try {
      const installPath = join(dir, "agy-real");
      writeFileSync(installPath, makeSyntheticAgyBinary(), { mode: 0o755 });
      const wrapperPath = join(dir, "agy");
      writeFileSync(wrapperPath, `#!/bin/sh\nexec "${installPath}" "$@"\n`, {
        mode: 0o755,
      });
      const options = {
        agyPath: wrapperPath,
        platform: "darwin",
        arch: "arm64",
        installPath,
      };

      const before = inspectAgyPeerWakePatch(options);
      assert.equal(before.status, "unpatched");
      assert.equal(before.path, realpathSync(installPath));

      const applied = applyAgyPeerWakePatch({
        ...options,
        version: "1.6.0",
        execFileSyncFn: () => "",
      });
      assert.equal(applied.status, "patched");
      assert.equal(inspectAgyPeerWakePatch(options).status, "patched");
      assert.match(readFileSync(wrapperPath, "utf8"), /^#!\/bin\/sh/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("래퍼가 설치 경로를 실행하지 않거나 그 바이너리가 없으면 패치 대상을 모른다고 알린다", () => {
    const dir = mkdtempSync(join(tmpdir(), "tfx-agy-wrapper-"));
    try {
      const installPath = join(dir, "agy-real");
      const wrapperPath = join(dir, "agy");
      const inspect = () =>
        inspectAgyPeerWakePatch({
          agyPath: wrapperPath,
          platform: "darwin",
          arch: "arm64",
          installPath,
        });
      writeFileSync(wrapperPath, `#!/bin/sh\nexec "${installPath}" "$@"\n`);
      assert.equal(inspect().reason, "wrapper-target-not-found");

      writeFileSync(installPath, makeSyntheticAgyBinary(), { mode: 0o755 });
      for (const wrapper of [
        '#!/bin/sh\nexec /opt/agy/bin/agy "$@"\n',
        `#!/bin/sh\n# ${installPath}\nexec "${installPath}-new" "$@"\n`,
        `#!/bin/sh\necho "${installPath}"\nexec /opt/agy/bin/agy "$@" # ${installPath}\n`,
        `#!/bin/sh\n[ -n "$X" ] && exec "${installPath}" "$@"\nexec /opt/agy/bin/agy "$@"\n`,
        `#!/bin/sh\nif [ -n "$X" ]; then exec /opt/agy/bin/agy; fi\nexec "${installPath}" "$@"\n`,
        `#!/bin/sh\nA="/opt/agy/bin/agy"\nexec "$A" "$@"\nA="${installPath}"\n`,
        `#!/bin/sh\nexec "${installPath}"-beta "$@"\n`,
        `#!/bin/sh\nA="${installPath}"\nA=/opt/agy/bin/agy # 베타\nexec "$A" "$@"\n`,
      ]) {
        writeFileSync(wrapperPath, wrapper);
        const other = inspect();
        assert.equal(other.status, "unsupported");
        assert.equal(other.reason, "wrapper-target-not-found");
        assert.equal(other.patchable, false);
      }

      // 변수에 담아 실행하는 형식도 인정한다.
      writeFileSync(
        wrapperPath,
        `#!/bin/sh\nAGY_REAL="${installPath}"\nexec "$AGY_REAL" "$@"\n`,
      );
      assert.equal(inspect().status, "unpatched");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("patches the agy 1.5.12 select site that replaced NotifyCh (#1022)", () => {
    const dir = mkdtempSync(join(tmpdir(), "tfx-agy-patch-1512-"));
    try {
      const agyPath = join(dir, "agy");
      writeFileSync(agyPath, makeSyntheticAgyBinary({ variant: "1.5.12" }), {
        mode: 0o755,
      });
      const opts = { agyPath, platform: "darwin", arch: "arm64" };

      const before = inspectAgyPeerWakePatch(opts);
      assert.equal(before.status, "unpatched");
      assert.equal(before.variant, "1.5.12");

      const applied = applyAgyPeerWakePatch({
        ...opts,
        version: "1.5.12",
        execFileSyncFn: () => "",
      });
      assert.equal(applied.status, "patched");

      const after = inspectAgyPeerWakePatch(opts);
      assert.equal(after.status, "patched");
      assert.equal(after.variant, "1.5.12");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  for (const variant of ["1.6.0", "1.6.3"]) {
    it(`patches the agy ${variant} tracing.Select site to poll every second (#1022)`, () => {
      const dir = mkdtempSync(join(tmpdir(), "tfx-agy-patch-"));
      try {
        const agyPath = join(dir, "agy");
        const callOffset = 0x600;
        const original = makeSyntheticAgyBinary({ variant, callOffset });
        writeFileSync(agyPath, original, { mode: 0o755 });
        const opts = { agyPath, platform: "darwin", arch: "arm64" };

        const before = inspectAgyPeerWakePatch(opts);
        assert.equal(before.status, "unpatched");
        assert.equal(before.variant, variant);

        applyAgyPeerWakePatch({
          ...opts,
          version: variant,
          execFileSyncFn: () => "",
        });

        const after = inspectAgyPeerWakePatch(opts);
        assert.equal(after.status, "patched");
        assert.equal(after.variant, variant);
        // 300MB 가 넘는 파일이라 패치한 그대로면 통째로 읽지 않는다.
        const wholeReads = [];
        inspectAgyPeerWakePatch({
          ...opts,
          fs: {
            ...nodeFs,
            readFileSync: (path, ...rest) => {
              wholeReads.push(path);
              return nodeFs.readFileSync(path, ...rest);
            },
          },
        });
        assert.ok(!wholeReads.includes(realpathSync(agyPath)));
        const patched = readFileSync(agyPath);
        assert.equal(
          decodeArm64Bl(patched, callOffset + 0x30),
          AGY_WITH_TIMEOUT_OFFSET,
        );
        assert.equal(
          decodeArm64Bl(patched, callOffset + 0x60),
          AGY_CONVT_OFFSET,
        );
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  }

  it("rejects an ambiguous runtime.convT signature in agy 1.6.3", () => {
    const dir = mkdtempSync(join(tmpdir(), "tfx-agy-patch-163-"));
    try {
      const agyPath = join(dir, "agy");
      const original = makeSyntheticAgyBinary({ variant: "1.6.3" });
      AGY_163_CONVT_SIG.copy(original, 0x800);
      writeFileSync(agyPath, original);
      const state = inspectAgyPeerWakePatch({
        agyPath,
        platform: "darwin",
        arch: "arm64",
      });
      assert.equal(state.status, "unsupported");
      assert.equal(state.patchable, false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects conflicting backups before changing the binary or metadata (#1022)", () => {
    const dir = mkdtempSync(join(tmpdir(), "tfx-agy-backup-conflict-"));
    try {
      const agyPath = join(dir, "agy");
      const original = makeSyntheticAgyBinary();
      const sha256 = createHash("sha256").update(original).digest("hex");
      const backupPath = `${agyPath}.bak-1.4.10-orig`;
      const suffixPath = `${backupPath}-${sha256.slice(0, 8)}`;
      const patchJsonPath = `${agyPath}.patch.json`;
      const originalFiles = new Map([
        [agyPath, original],
        [backupPath, Buffer.from("older-build")],
        [suffixPath, Buffer.from("conflicting-build")],
        [patchJsonPath, Buffer.from('{"patches":["existing-patch"]}\n')],
      ]);
      for (const [path, contents] of originalFiles) {
        writeFileSync(path, contents);
      }

      const codesignCalls = [];
      let patchError;
      try {
        applyAgyPeerWakePatch({
          agyPath,
          version: "1.4.10",
          platform: "darwin",
          arch: "arm64",
          execFileSyncFn: (cmd) => {
            codesignCalls.push(cmd);
            return "";
          },
        });
      } catch (error) {
        patchError = error;
      }

      assert.ok(patchError instanceof Error, "backup conflict must throw");
      assert.match(patchError.message, /backup.*(?:conflict|mismatch)/i);
      for (const [path, contents] of originalFiles) {
        assert.deepEqual(
          readFileSync(path),
          contents,
          `${path} must be preserved`,
        );
      }
      assert.deepEqual(codesignCalls, []);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  for (const backupKind of ["default", "suffix"]) {
    it(`reuses a matching ${backupKind} backup without overwriting it (#1022)`, () => {
      const dir = mkdtempSync(join(tmpdir(), "tfx-agy-backup-reuse-"));
      try {
        const agyPath = join(dir, "agy");
        const original = makeSyntheticAgyBinary();
        const sha256 = createHash("sha256").update(original).digest("hex");
        const defaultPath = `${agyPath}.bak-1.4.10-orig`;
        const backupKey =
          backupKind === "default"
            ? "1.4.10-orig"
            : `1.4.10-orig-${sha256.slice(0, 8)}`;
        const backupPath = `${agyPath}.bak-${backupKey}`;
        writeFileSync(agyPath, original);
        if (backupKind === "suffix") {
          writeFileSync(defaultPath, "older-build");
        }
        writeFileSync(backupPath, original);
        const before = statSync(backupPath, { bigint: true });

        const applied = applyAgyPeerWakePatch({
          agyPath,
          version: "1.4.10",
          platform: "darwin",
          arch: "arm64",
          execFileSyncFn: () => "",
        });

        assert.equal(applied.status, "patched");
        assert.equal(applied.changed, true);
        assert.notDeepEqual(readFileSync(agyPath), original);
        assert.deepEqual(readFileSync(backupPath), original);
        const after = statSync(backupPath, { bigint: true });
        assert.equal(after.ino, before.ino);
        assert.equal(after.mtimeNs, before.mtimeNs);
        if (backupKind === "suffix") {
          assert.equal(readFileSync(defaultPath, "utf8"), "older-build");
        }
        const meta = JSON.parse(readFileSync(`${agyPath}.patch.json`, "utf8"));
        assert.deepEqual(meta.backups[backupKey], {
          path: realpathSync(backupPath),
          sha256,
        });
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  }

  it("refreshes outdated patch.json when binary is already patched (#1022)", () => {
    const dir = mkdtempSync(join(tmpdir(), "tfx-agy-meta-"));
    try {
      const agyPath = join(dir, "agy");
      writeFileSync(agyPath, makeSyntheticAgyBinary(), { mode: 0o755 });

      applyAgyPeerWakePatch({
        agyPath,
        version: "1.4.10",
        platform: "darwin",
        arch: "arm64",
        execFileSyncFn: () => "",
      });
      writeFileSync(
        `${agyPath}.patch.json`,
        JSON.stringify({ sha256: "stale", patches: ["peer-wake"] }),
      );

      const stale = inspectAgyPeerWakePatch({
        agyPath,
        platform: "darwin",
        arch: "arm64",
      });
      assert.equal(stale.ok, false);
      assert.equal(stale.status, "metadata-outdated");
      assert.equal(stale.patchable, true);

      const refreshed = applyAgyPeerWakePatch({
        agyPath,
        version: "1.4.10",
        platform: "darwin",
        arch: "arm64",
        execFileSyncFn: () => {
          throw new Error("codesign should not run for metadata refresh");
        },
      });
      assert.equal(refreshed.ok, true);
      assert.equal(refreshed.changed, true);

      const after = inspectAgyPeerWakePatch({
        agyPath,
        platform: "darwin",
        arch: "arm64",
      });
      assert.equal(after.ok, true);
      assert.equal(after.status, "patched");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("guards against binary replacement, non-object patch.json, and mismatched backup (#1022)", () => {
    const dir = mkdtempSync(join(tmpdir(), "tfx-agy-guard-"));
    try {
      const agyPath = join(dir, "agy");
      writeFileSync(agyPath, makeSyntheticAgyBinary({ callOffset: 0x400 }), {
        mode: 0o755,
      });
      writeFileSync(`${agyPath}.bak-1.4.10-orig`, Buffer.from("older-build"));
      writeFileSync(`${agyPath}.patch.json`, "null");

      assert.throws(() => {
        applyAgyPeerWakePatch({
          agyPath,
          platform: "darwin",
          arch: "arm64",
          execFileSyncFn: (cmd) => {
            if (cmd.endsWith("/agy")) {
              writeFileSync(
                agyPath,
                makeSyntheticAgyBinary({ callOffset: 0x500 }),
                { mode: 0o755 },
              );
              return "agy 1.4.10";
            }
            return "";
          },
        });
      }, /agy binary changed during patch preparation/);

      const applied = applyAgyPeerWakePatch({
        agyPath,
        version: "1.4.10",
        platform: "darwin",
        arch: "arm64",
        execFileSyncFn: () => "",
      });
      assert.equal(applied.ok, true);
      const meta = JSON.parse(readFileSync(`${agyPath}.patch.json`, "utf8"));
      const backupKeys = Object.keys(meta.backups);
      assert.equal(backupKeys.length, 1);
      assert.match(backupKeys[0], /^1\.4\.10-orig-[0-9a-f]{8}$/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
