import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  modelEffortFromProfile,
  normalizeAgyProfileName,
} from "./model-effort.mjs";
import {
  AGY_FAMILY_PROFILES,
  modelFamilyPaths,
  resolveModelFamilies,
  writeModelFile,
} from "./model-family-resolver.mjs";

const DEFAULT_AGY_PROFILES = {
  model: AGY_FAMILY_PROFILES.hydrogen.model,
  profiles: Object.fromEntries(
    Object.entries(AGY_FAMILY_PROFILES).map(([name, { model }]) => [
      name,
      { model },
    ]),
  ),
};

export { normalizeAgyProfileName };

// 용도별 agy 프로필 매핑 (SSOT, ADR-0054, ADR-0059)
// Carbon / Helium 가족과 effort를 역할군 등급에 맞춰 배정한다. Argon은 명시 입력으로만 쓴다.
const AGY_PROFILE_BY_PURPOSE = Object.freeze({
  architect: "carbon_high",
  planner: "carbon_high",
  critic: "carbon_high",
  analyst: "carbon_high",
  debugger: "carbon_high",
  "deep-executor": "carbon_high",
  "scientist-deep": "carbon_high",
  "security-reviewer": "carbon_high",
  lead: "carbon_high",
  reviewer: "helium_high",
  "code-reviewer": "helium_high",
  "quality-reviewer": "helium_high",
  designer: "helium_high",
  verifier: "helium_high",
  "qa-tester": "helium_high",
  scientist: "helium_high",
  "test-engineer": "helium_high",
  executor: "helium",
  codex: "helium",
  worker: "helium",
  antigravity: "helium",
  agy: "helium",
  gemini: "helium",
  writer: "helium",
  "document-specialist": "helium",
  researcher: "helium",
  communication: "helium",
  "communication-report": "helium",
  "build-fixer": "helium_low",
  cleanup: "helium_low",
  deslop: "helium_low",
  summarizer: "helium_low",
  classifier: "helium_low",
  triage: "helium_low",
  translator: "helium_low",
  formatter: "helium_low",
  explore: "helium_low",
  spark: "helium_low",
  "communication-relay": "helium_low",
});
const AGY_DEFAULT_PURPOSE_PROFILE = "helium";

function resolveAgyProfileForPurpose(name) {
  const key = String(name ?? "")
    .trim()
    .toLowerCase();
  return AGY_PROFILE_BY_PURPOSE[key] || AGY_DEFAULT_PURPOSE_PROFILE;
}

// 프로필 이름을 agy display name으로 푼다. 사용자 파일(~/.gemini/triflux-profiles.json)이
// 우선하고, 없으면 DEFAULT_AGY_PROFILES 로 떨어진다. 이미 모델명이면 그대로 돌려준다.
function resolveAgyModel(profileOrModel, opts = {}) {
  const raw = String(profileOrModel ?? "").trim();
  if (!raw) return DEFAULT_AGY_PROFILES.model;
  if (/^gemini[\s-]/i.test(raw)) return raw;
  const profilesPath =
    opts.profilesPath ||
    process.env.GEMINI_PROFILES_PATH ||
    join(modelFamilyPaths(opts).home, ".gemini", "triflux-profiles.json");
  let cfg = null;
  try {
    cfg = JSON.parse(readFileSync(profilesPath, "utf8"));
  } catch {
    cfg = null;
  }
  const name = normalizeAgyProfileName(raw);
  const modelValue = (entry) =>
    typeof entry === "string"
      ? entry
      : typeof entry?.model === "string"
        ? entry.model
        : entry?.model?.name || entry?.name;
  for (const bucket of [
    cfg?.profiles,
    cfg?.model?.profiles,
    cfg?.modelProfiles,
    cfg?.models,
  ]) {
    // 옛 Flash 이름은 정규화한 이름으로만 찾는다. 원래 이름으로 찾으면 남은 Flash 항목이 돌아온다.
    const entry = bucket?.[name];
    const value = modelValue(entry);
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  if (name !== "default" && DEFAULT_AGY_PROFILES.profiles[name])
    return DEFAULT_AGY_PROFILES.profiles[name].model;
  const fallback =
    cfg?.defaultModel ||
    cfg?.default_profile ||
    cfg?.defaultProfile ||
    (typeof cfg?.model === "string" ? cfg.model : cfg?.model?.default);
  if (typeof fallback === "string" && fallback.trim()) return fallback.trim();
  const defaultProfile = normalizeAgyProfileName(
    (opts.env || process.env).TFX_GEMINI_DEFAULT_PROFILE,
  );
  return (
    modelValue(cfg?.profiles?.[defaultProfile]) ||
    DEFAULT_AGY_PROFILES.profiles[defaultProfile]?.model ||
    DEFAULT_AGY_PROFILES.model
  );
}

// 프로필 이름, 사용자 프로필, 모델 ID를 실행할 가족과 effort로 푼다. 모르는 모델이면 null이다.
function resolveAgyProfileModelEffort(profileOrModel, opts = {}) {
  return (
    modelEffortFromProfile("agy", profileOrModel) ||
    modelEffortFromProfile("agy", resolveAgyModel(profileOrModel, opts))
  );
}

function ensureAgyProfiles(opts = {}) {
  const geminiDir =
    opts.geminiDir || join(modelFamilyPaths(opts).home, ".gemini");
  const profilesPath =
    opts.profilesPath ||
    process.env.GEMINI_PROFILES_PATH ||
    join(geminiDir, "triflux-profiles.json");
  try {
    let cfg;
    let created = !existsSync(profilesPath);
    if (!created) {
      try {
        cfg = JSON.parse(readFileSync(profilesPath, "utf8"));
      } catch {
        copyFileSync(profilesPath, `${profilesPath}.bak.${Date.now()}`);
        created = true;
      }
    }
    if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) cfg = {};
    if (
      !cfg.profiles ||
      typeof cfg.profiles !== "object" ||
      Array.isArray(cfg.profiles)
    )
      cfg.profiles = {};
    const { profiles } = resolveModelFamilies("agy", {
      ...opts,
      home: opts.home || dirname(geminiDir),
    });
    let added = 0;
    for (const [name, { model }] of Object.entries(profiles)) {
      if (!cfg.profiles[name]) added++;
      cfg.profiles[name] = { model };
    }
    if (
      !cfg.model ||
      /^Gemini \d+(?:\.\d+)* (?:Flash|Argon) \(/.test(cfg.model)
    )
      cfg.model = profiles.hydrogen.model;
    const changed = writeModelFile(
      profilesPath,
      `${JSON.stringify(cfg, null, 2)}\n`,
    );
    return {
      ok: true,
      created,
      changed,
      added,
      count: Object.keys(cfg.profiles).length,
      message: null,
    };
  } catch (error) {
    return {
      ok: false,
      created: false,
      changed: false,
      added: 0,
      count: 0,
      message: error.message,
    };
  }
}

export {
  DEFAULT_AGY_PROFILES,
  ensureAgyProfiles,
  resolveAgyModel,
  resolveAgyProfileForPurpose,
  resolveAgyProfileModelEffort,
};
