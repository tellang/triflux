#!/usr/bin/env node
// MCP inventory cache for dynamic MCP filtering.

import { execSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { normalizeServerMetadata } from "./lib/mcp-server-catalog.mjs";

const CACHE_DIR = join(homedir(), ".claude", "cache");
const CACHE_FILE = join(CACHE_DIR, "mcp-inventory.json");

function countConfiguredTools(config = {}, fallbackToolCount = 0) {
  const directKeys = ["tools", "toolNames", "allowedTools", "includeTools"];
  for (const key of directKeys) {
    if (Array.isArray(config[key])) return config[key].length;
  }

  if (Array.isArray(config.excludeTools)) {
    return Math.max(0, fallbackToolCount - config.excludeTools.length);
  }

  return fallbackToolCount;
}

export function createServerRecord(name, status, config = {}) {
  const normalizedName = typeof name === "string" ? name.trim() : "";
  const fallback = normalizeServerMetadata(normalizedName, {});
  const toolCount = countConfiguredTools(config, fallback.tool_count);
  const domainTags = Array.isArray(config.domain_tags)
    ? config.domain_tags
    : Array.isArray(config.domainTags)
      ? config.domainTags
      : [];

  const metadata = normalizeServerMetadata(normalizedName, {
    ...config,
    tool_count: toolCount,
    domain_tags: domainTags,
  });

  return {
    name: normalizedName,
    status,
    tool_count: metadata.tool_count,
    domain_tags: metadata.domain_tags,
  };
}

export function parseCodexMcpList(output) {
  const lines = output
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.trim());
  const servers = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(/\s{2,}/);
    if (cols.length < 2) continue;

    const name = cols[0].trim();
    // stdio 표와 HTTP 표가 따로 찍혀 두 번째 표의 머리글도 행으로 들어온다.
    // 서버 이름이 Name 일 수 있으므로 두 번째 열까지 머리글 모양인지 본다.
    if (name === "Name" && ["Command", "Url"].includes(cols[1]?.trim()))
      continue;
    const statusMatch = lines[i].match(/\b(enabled|disabled)\b/i);
    const status = statusMatch ? statusMatch[1].toLowerCase() : "unknown";
    if (!name || name.startsWith("-")) continue;
    servers.push(createServerRecord(name, status));
  }
  return servers;
}

export function getCodexMcp() {
  try {
    const output = execSync("codex mcp list", {
      encoding: "utf8",
      timeout: 15000,
      stdio: ["pipe", "pipe", "ignore"],
      windowsHide: true,
    });
    return parseCodexMcpList(output);
  } catch {
    return null;
  }
}

const CLAUDE_DIR = join(homedir(), ".claude");

function readJsonSafe(filePath) {
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function extractMcpServerNames(mcpJsonPath) {
  const data = readJsonSafe(mcpJsonPath);
  if (!data?.mcpServers || typeof data.mcpServers !== "object") return [];
  return Object.entries(data.mcpServers)
    .filter(([name]) => typeof name === "string" && name.trim())
    .map(([name, config]) => ({ name: name.trim(), config: config || {} }));
}

function walkUpForMcpJson(startDir, maxDepth = 5) {
  const found = [];
  let dir = resolve(startDir);
  for (let i = 0; i < maxDepth; i += 1) {
    for (const candidate of [
      join(dir, ".claude", "mcp.json"),
      join(dir, ".mcp.json"),
    ]) {
      if (existsSync(candidate)) found.push(candidate);
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return found;
}

function scanPluginsMcpJson() {
  const pluginsDir = join(CLAUDE_DIR, "plugins");
  if (!existsSync(pluginsDir)) return [];
  const found = [];
  const walk = (dir, depth = 0) => {
    if (depth > 4) return;
    try {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === ".git") continue;
        const full = join(dir, entry.name);
        if (entry.isFile() && entry.name === ".mcp.json") {
          found.push(full);
        } else if (entry.isDirectory()) {
          walk(full, depth + 1);
        }
      }
    } catch {}
  };
  walk(pluginsDir);
  return found;
}

export function getClaudeMcp(cwd = process.cwd()) {
  const serverMap = new Map();

  for (const mcpJson of walkUpForMcpJson(cwd)) {
    for (const { name, config } of extractMcpServerNames(mcpJson)) {
      if (!serverMap.has(name)) {
        serverMap.set(name, createServerRecord(name, "configured", config));
      }
    }
  }

  for (const mcpJson of scanPluginsMcpJson()) {
    for (const { name, config } of extractMcpServerNames(mcpJson)) {
      if (!serverMap.has(name)) {
        serverMap.set(name, createServerRecord(name, "configured", config));
      }
    }
  }

  const claudeJson = readJsonSafe(join(homedir(), ".claude.json"));
  for (const servers of [
    readJsonSafe(join(CLAUDE_DIR, "settings.json"))?.mcpServers,
    readJsonSafe(join(CLAUDE_DIR, "settings.local.json"))?.mcpServers,
    claudeJson?.projects?.[resolve(cwd)]?.mcpServers,
    claudeJson?.mcpServers,
  ]) {
    for (const [name, config] of Object.entries(servers ?? {})) {
      if (typeof name !== "string" || !name.trim()) continue;
      if (!serverMap.has(name.trim())) {
        serverMap.set(
          name.trim(),
          createServerRecord(name.trim(), "configured", config || {}),
        );
      }
    }
  }

  return [...serverMap.values()];
}

export function buildInventory(cwd = process.cwd()) {
  const inventory = {
    timestamp: new Date().toISOString(),
    codex: { available: false, servers: [] },
    claude: { available: true, servers: [] },
  };

  const codexServers = getCodexMcp();
  if (codexServers !== null) {
    inventory.codex.available = true;
    inventory.codex.servers = codexServers;
  }

  inventory.claude.servers = getClaudeMcp(cwd);

  return inventory;
}

export function writeInventoryCache(inventory = buildInventory()) {
  if (!existsSync(CACHE_DIR)) mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(CACHE_FILE, JSON.stringify(inventory, null, 2));
  return inventory;
}

export function main() {
  writeInventoryCache();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
