import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isPathWithin, normalizePath, pipePath } from "../../hub/platform.mjs";

describe("hub/platform.mjs", () => {
  it("normalizes Windows paths for comparison-friendly slash output", () => {
    assert.equal(
      normalizePath("C:\\Users\\example\\Desktop\\..\\tmp\\file.txt", {
        platform: "win32",
      }),
      "C:/Users/example/tmp/file.txt",
    );
  });

  it("normalizes POSIX paths without introducing Windows separators", () => {
    assert.equal(
      normalizePath("/tmp/project/../repo/file.txt", { platform: "linux" }),
      "/tmp/repo/file.txt",
    );
  });

  it("isPathWithin 은 .. 경로 요소만 밖으로 보고 점 두 개로 시작하는 이름은 안으로 본다", () => {
    for (const [platform, dir, cases] of [
      [
        "linux",
        "/a/proj",
        { "/a/proj/..notes.md": true, "/a/x": false, "/a": false },
      ],
      [
        "win32",
        "C:\\a\\proj",
        { "C:\\a\\proj\\..notes.md": true, "C:\\a\\x": false, "D:\\x": false },
      ],
    ])
      for (const [target, expected] of Object.entries(cases))
        assert.equal(isPathWithin(target, dir, { platform }), expected, target);
  });

  it("pipePath builds Windows named pipe paths", () => {
    assert.equal(
      pipePath("triflux", 1234, { platform: "win32" }),
      "\\\\.\\pipe\\triflux-1234",
    );
  });

  it("pipePath builds Unix socket paths in the supplied temp dir", () => {
    assert.equal(
      pipePath("triflux", 1234, { platform: "linux", tempDir: "/tmp" }),
      "/tmp/triflux-1234.sock",
    );
  });
});
