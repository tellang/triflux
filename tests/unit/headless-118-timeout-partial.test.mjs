import assert from "node:assert/strict";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  cleanStaleResultArtifacts,
  readResult,
} from "../../hub/team/headless.mjs";

const TEST_DIR = join(tmpdir(), "tfx-118-partial-test");
const RESULT_FILE = join(TEST_DIR, "worker-1.txt");

describe("issue #118 fix — readResult .partial fallback chain (real fn)", () => {
  // Review R1 MEDIUM 반영: readResult 를 module export 로 바꾸고 실제 함수를 테스트.
  // paneId 를 empty 로 주면 capturePsmuxPane 은 빈 문자열을 반환하도록 psmux.mjs 가 보장.
  const PANE_EMPTY = "";

  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
    cleanStaleResultArtifacts(RESULT_FILE);
  });

  afterEach(() => {
    try {
      rmSync(TEST_DIR, { recursive: true, force: true });
    } catch {
      /* */
    }
  });

  it(".partial 이 .err 보다 우선한다 (더 풍부한 정보)", () => {
    writeFileSync(`${RESULT_FILE}.partial`, "meaningful partial", "utf8");
    writeFileSync(`${RESULT_FILE}.err`, "stderr noise", "utf8");
    assert.equal(
      readResult(RESULT_FILE, PANE_EMPTY),
      "[partial] meaningful partial",
    );
  });

  it("resultFile 이 있으면 .partial 을 무시한다 (정상 완료 경로)", () => {
    writeFileSync(RESULT_FILE, "completed output", "utf8");
    writeFileSync(`${RESULT_FILE}.partial`, "stale partial", "utf8");
    assert.equal(readResult(RESULT_FILE, PANE_EMPTY), "completed output");
  });

  it(".partial 이 비어있으면 .err 로 fallback", () => {
    writeFileSync(`${RESULT_FILE}.partial`, "   \n   ", "utf8");
    writeFileSync(`${RESULT_FILE}.err`, "codex exit 1", "utf8");
    assert.equal(readResult(RESULT_FILE, PANE_EMPTY), "[stderr] codex exit 1");
  });
});

describe("issue #118 review R1 HIGH — cleanStaleResultArtifacts", () => {
  beforeEach(() => mkdirSync(TEST_DIR, { recursive: true }));
  afterEach(() => {
    try {
      rmSync(TEST_DIR, { recursive: true, force: true });
    } catch {
      /* */
    }
  });

  it("이전 run 의 .txt / .partial / .err 를 모두 제거한다", () => {
    writeFileSync(RESULT_FILE, "prev completed", "utf8");
    writeFileSync(`${RESULT_FILE}.partial`, "prev partial", "utf8");
    writeFileSync(`${RESULT_FILE}.err`, "prev stderr", "utf8");

    cleanStaleResultArtifacts(RESULT_FILE);

    assert.equal(existsSync(RESULT_FILE), false, ".txt 제거 확인");
    assert.equal(
      existsSync(`${RESULT_FILE}.partial`),
      false,
      ".partial 제거 확인",
    );
    assert.equal(existsSync(`${RESULT_FILE}.err`), false, ".err 제거 확인");
  });
});

it("빈 표준 출력은 실패한 명령의 stderr를 가리지 않는다", () => {
  mkdirSync(TEST_DIR, { recursive: true });
  try {
    writeFileSync(RESULT_FILE, "\n");
    writeFileSync(`${RESULT_FILE}.err`, "failure");
    assert.equal(readResult(RESULT_FILE, ""), "[stderr] failure");
  } finally {
    cleanStaleResultArtifacts(RESULT_FILE);
    rmSync(TEST_DIR, { recursive: true, force: true });
  }
});
