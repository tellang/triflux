// MCP 필터가 읽는 MCP 서버 활성화 매니페스트

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const MANIFEST_PATH = join(homedir(), ".claude", "cache", "mcp-enabled.json");

export function readManifest() {
  if (!existsSync(MANIFEST_PATH)) return null;
  try {
    return JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  } catch {
    return null;
  }
}
