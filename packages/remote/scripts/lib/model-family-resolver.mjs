import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { resolveTrifluxHome } from "./machine-profile.mjs";

export const CODEX_FAMILY_DEFAULT_MODELS = Object.freeze({
  sol: "gpt-6.2-sol",
  astra: "gpt-6.2-astra",
  terra: "gpt-6.1-terra",
  luna: "gpt-6-luna",
});

function codexProfile(family, effort) {
  return Object.freeze({
    family,
    effort,
    model: CODEX_FAMILY_DEFAULT_MODELS[family],
  });
}

export const CODEX_FAMILY_PROFILES = Object.freeze({
  sol_high: codexProfile("sol", "high"),
  sol_med: codexProfile("sol", "medium"),
  astra_xhigh: codexProfile("astra", "xhigh"),
  astra_max: codexProfile("astra", "max"),
  astra_ultra: codexProfile("astra", "ultra"),
  terra_high: codexProfile("terra", "high"),
  luna_high: codexProfile("luna", "high"),
  luna_low: codexProfile("luna", "low"),
});
export const AGY_FAMILY_PROFILES = Object.freeze({
  argon_low: {
    family: "argon",
    effort: "low",
    model: "Gemini 4 Argon (Low)",
  },
  argon: {
    family: "argon",
    effort: "medium",
    model: "Gemini 4 Argon (Medium)",
  },
  argon_high: {
    family: "argon",
    effort: "high",
    model: "Gemini 4 Argon (High)",
  },
  hydrogen_low: {
    family: "hydrogen",
    effort: "low",
    model: "Gemini 4 Hydrogen (Low)",
  },
  hydrogen: {
    family: "hydrogen",
    effort: "medium",
    model: "Gemini 4 Hydrogen (Medium)",
  },
  hydrogen_high: {
    family: "hydrogen",
    effort: "high",
    model: "Gemini 4 Hydrogen (High)",
  },
  carbon_low: {
    family: "carbon",
    effort: "low",
    model: "Gemini 4 Carbon (Low)",
  },
  carbon: {
    family: "carbon",
    effort: "medium",
    model: "Gemini 4 Carbon (Medium)",
  },
  carbon_high: {
    family: "carbon",
    effort: "high",
    model: "Gemini 4 Carbon (High)",
  },
});
// 목록에 없는 가족(Carbon은 Ultra 구독 전용)은 앞에서부터 목록에 있는 첫 가족으로 폴백한다.
// Argon은 성능이 낮아 폴백 대상에서 뺐고 명시 입력으로만 받는다.
export const AGY_FAMILY_FALLBACKS = Object.freeze({
  carbon: ["neon", "helium", "hydrogen"],
  neon: ["helium", "hydrogen"],
  helium: ["hydrogen", "neon"],
  hydrogen: ["helium", "neon"],
  argon: ["helium", "hydrogen", "neon"],
});
// 가족 ID 기본값. 결합 이름(AGY_FAMILY_PROFILES)은 옛 가족의 호환 입력으로만 남기고
// 새 가족은 여기에만 올려 `--model <가족 ID> --effort <effort>`로 호출한다(ADR-0049).
export const AGY_FAMILY_DEFAULT_MODELS = Object.freeze({
  argon: "gemini-4-argon",
  hydrogen: "gemini-4-hydrogen",
  carbon: "gemini-4-carbon",
  neon: "gemini-4-neon",
  helium: "gemini-helium",
});
export const AGY_FAMILIES = Object.freeze(
  Object.keys(AGY_FAMILY_DEFAULT_MODELS),
);
const DAY_MS = 86_400_000;
// 가족 목록이 바뀌기 전에 저장한 agy 목록에는 새 가족이 빠져 있으므로 이 키가 다르면 다시 조회한다.
const AGY_CACHE_KEY = AGY_FAMILIES.join(",");
const agyCacheStale = (cached, now, login) =>
  !cached.checked_at ||
  cached.families !== AGY_CACHE_KEY ||
  cached.login !== login ||
  now - Date.parse(cached.checked_at) >= DAY_MS;
const CODEX_SLUG = /^gpt-(\d+(?:\.\d+)*)-(sol|astra|terra|luna)$/;
const AGY_SLUG = new RegExp(
  `^gemini-(?:(\\d+(?:\\.\\d+)*)-)?(${AGY_FAMILIES.join("|")})-(none|low|medium|high|xhigh|max|ultra)$`,
);

// Helium처럼 버전 번호가 없는 ID는 번호가 있는 ID보다 뒤에 둔다.
function compareVersions(a = "0", b = "0") {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] || 0) - (right[i] || 0);
    if (difference) return difference;
  }
  return 0;
}

export function selectCodexModel(models, family, effort) {
  return (
    (models || [])
      .filter((item) => {
        const match = CODEX_SLUG.exec(item?.slug);
        return (
          match?.[2] === family &&
          item.visibility === "list" &&
          (effort === undefined ||
            (Array.isArray(item.supported_reasoning_levels) &&
              item.supported_reasoning_levels.some(
                (level) => (level?.effort ?? level) === effort,
              )))
        );
      })
      .sort((a, b) =>
        compareVersions(CODEX_SLUG.exec(b.slug)[1], CODEX_SLUG.exec(a.slug)[1]),
      )[0] || null
  );
}

export function parseAgyModels(output) {
  return String(output)
    .split(/\r?\n/)
    .flatMap((line) => {
      const [slug, model] = line.trim().split("\t");
      return AGY_SLUG.test(slug) && model?.trim()
        ? [{ slug, model: model.trim() }]
        : [];
    });
}

export function selectAgyModel(models, family, effort) {
  return (
    (models || [])
      .filter((item) => {
        const match = AGY_SLUG.exec(item?.slug);
        return (
          match?.[2] === family &&
          (effort === undefined || match?.[3] === effort) &&
          typeof item.model === "string"
        );
      })
      .sort((a, b) =>
        compareVersions(AGY_SLUG.exec(b.slug)[1], AGY_SLUG.exec(a.slug)[1]),
      )[0] || null
  );
}

export function modelFamilyPaths(opts = {}) {
  const env = opts.env || process.env;
  const platform = opts.platform || process.platform;
  const home = opts.home || resolveTrifluxHome({ env, platform });
  const stateDir =
    opts.stateDir ||
    join(
      platform === "win32"
        ? env.APPDATA || join(home, "AppData", "Roaming")
        : env.XDG_CONFIG_HOME || join(home, ".config"),
      "triflux",
    );
  return {
    home,
    stateDir,
    codexHome:
      opts.codexHome ||
      env.CODEX_HOME ||
      env.TFX_CODEX_HOME ||
      join(home, ".codex"),
    pinsPath: join(stateDir, "models.json"),
    adminSettingsPath:
      opts.adminSettingsPath ||
      "/Library/Application Support/Antigravity/admin_settings.json",
  };
}

function readJson(path) {
  try {
    const value = JSON.parse(readFileSync(path, "utf8"));
    return value && typeof value === "object" && !Array.isArray(value)
      ? value
      : null;
  } catch {
    return null;
  }
}

function signature(path) {
  try {
    const stat = statSync(path);
    return `${path}:${stat.ino}:${stat.mtimeMs}:${stat.size}`;
  } catch {
    return `${path}:missing`;
  }
}

export function writeModelFile(path, content) {
  try {
    if (readFileSync(path, "utf8") === content) return false;
  } catch {}
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.tmp`;
  writeFileSync(temp, content, { encoding: "utf8", mode: 0o600 });
  renameSync(temp, path);
  return true;
}

function saveJson(path, value) {
  try {
    writeModelFile(path, `${JSON.stringify(value)}\n`);
  } catch {
    // 읽기 전용 상태 디렉터리여도 이번 실행의 해석 결과는 쓸 수 있다.
  }
}

// agy 모델 목록은 로그인 방식마다 다르다. gateway는 관리자 파일이, GCP 프로젝트는 사용자 설정이 정한다.
function agyLoginKey({ home, adminSettingsPath }) {
  const gcp = readJson(
    join(home, ".gemini", "antigravity-cli", "settings.json"),
  )?.gcp;
  return JSON.stringify([signature(adminSettingsPath), gcp ?? null]);
}

const codexCatalogs = new Map();
export function readCodexModelCatalog(opts = {}) {
  const path = join(modelFamilyPaths(opts).codexHome, "models_cache.json");
  const key = signature(path);
  let cached = codexCatalogs.get(path);
  if (cached?.key !== key) {
    const value = readJson(path);
    cached = { key, catalog: Array.isArray(value?.models) ? value : null };
    codexCatalogs.set(path, cached);
  }
  return cached.catalog;
}

export function resolveModelFamilies(provider, opts = {}) {
  const paths = modelFamilyPaths(opts);
  const definitions =
    provider === "codex" ? CODEX_FAMILY_PROFILES : AGY_FAMILY_PROFILES;
  const recordPath = join(paths.stateDir, `${provider}-model-resolution.json`);
  const previous = readJson(recordPath) || {};
  const now = (opts.now || Date.now)();
  const fetchedAt = new Date(now).toISOString();
  const run =
    opts.runCommand ||
    ((command, args) =>
      execFileSync(command, args, {
        encoding: "utf8",
        timeout: 10_000,
        stdio: ["ignore", "pipe", "ignore"],
        env: {
          ...(opts.env || process.env),
          HOME: paths.home,
          CODEX_HOME: paths.codexHome,
        },
        maxBuffer: 4 * 1024 * 1024,
      }));
  let catalog = null;
  let sourceSignature;
  let checkedAt = previous.checked_at;
  if (provider === "codex") {
    const cachePath = join(paths.codexHome, "models_cache.json");
    sourceSignature = signature(cachePath);
    if (sourceSignature !== previous.sourceSignature || !previous.families)
      catalog = readCodexModelCatalog(opts);
    if (
      sourceSignature.endsWith(":missing") &&
      opts.allowCommand !== false &&
      (!checkedAt || now - Date.parse(checkedAt) >= DAY_MS)
    ) {
      checkedAt = fetchedAt;
      try {
        const parsed = JSON.parse(
          run(opts.command || "codex", ["debug", "models"]),
        );
        if (Array.isArray(parsed?.models))
          catalog = { ...parsed, fetched_at: parsed.fetched_at || fetchedAt };
      } catch {}
    }
  } else {
    const cachePath = join(paths.stateDir, "agy-models.json");
    const login = agyLoginKey(paths);
    let cached = readJson(cachePath) || {};
    if (opts.allowCommand !== false && agyCacheStale(cached, now, login)) {
      const lock = `${cachePath}.lock`;
      let acquired = false;
      try {
        if (opts.persist !== false) {
          mkdirSync(paths.stateDir, { recursive: true });
          // 프로세스가 끊긴 잠금만 회수한다. CLI 조회 제한은 10초다.
          try {
            if (now - statSync(lock).mtimeMs > 60_000)
              rmSync(lock, { recursive: true, force: true });
          } catch {}
          mkdirSync(lock);
          acquired = true;
          cached = readJson(cachePath) || cached;
        }
        if (agyCacheStale(cached, now, login)) {
          cached.checked_at = fetchedAt;
          cached.families = AGY_CACHE_KEY;
          try {
            const models = parseAgyModels(
              run(opts.command || "agy", ["models"]),
            );
            if (models.length)
              cached = {
                models,
                fetched_at: fetchedAt,
                checked_at: fetchedAt,
                families: AGY_CACHE_KEY,
                login,
              };
          } catch {}
          if (opts.persist !== false) saveJson(cachePath, cached);
        }
      } catch {
        // 다른 디스패치가 갱신 중이면 기존 결과로 실행한다.
      } finally {
        if (acquired) rmSync(lock, { recursive: true, force: true });
      }
    }
    sourceSignature = signature(cachePath);
    checkedAt = cached.checked_at;
    if (Array.isArray(cached.models)) catalog = cached;
  }
  const profiles = {};
  const selectedProfiles = {};
  const families = {};
  const selectedFamilies = {};
  const pins = readJson(paths.pinsPath) || {};
  for (const [name, definition] of Object.entries(definitions)) {
    const saved = previous.profiles?.[name];
    const last =
      typeof saved?.model === "string" && saved.effort === definition.effort
        ? saved
        : null;
    const candidate =
      provider === "codex"
        ? selectCodexModel(
            catalog?.models,
            definition.family,
            definition.effort,
          )
        : selectAgyModel(catalog?.models, definition.family, definition.effort);
    profiles[name] =
      candidate &&
      (!last?.fetched_at ||
        !catalog.fetched_at ||
        Date.parse(catalog.fetched_at) >= Date.parse(last.fetched_at))
        ? {
            model: provider === "codex" ? candidate.slug : candidate.model,
            effort: definition.effort,
            fetched_at: catalog.fetched_at || fetchedAt,
          }
        : last || {
            model: definition.model,
            effort: definition.effort,
            fetched_at: null,
          };
    selectedProfiles[name] = { ...profiles[name] };
    const pin = pins[definition.family];
    const agyPin =
      provider === "agy" && typeof pin === "string"
        ? AGY_SLUG.exec(`${pin}-${definition.effort}`)
        : null;
    if (
      typeof pin === "string" &&
      provider === "codex" &&
      CODEX_SLUG.exec(pin)?.[2] === definition.family
    ) {
      selectedProfiles[name] = {
        model: pin,
        effort: definition.effort,
        source: paths.pinsPath,
        fetched_at: null,
      };
    } else if (agyPin?.[2] === definition.family) {
      const slug = `${pin}-${definition.effort}`;
      const version = agyPin[1];
      const family =
        definition.family[0].toUpperCase() + definition.family.slice(1);
      const effort =
        definition.effort[0].toUpperCase() + definition.effort.slice(1);
      selectedProfiles[name] = {
        model:
          catalog?.models?.find((item) => item.slug === slug)?.model ||
          `${["Gemini", version, family].filter(Boolean).join(" ")} (${effort})`,
        effort: definition.effort,
        source: paths.pinsPath,
        fetched_at: null,
      };
    }
    if (provider === "codex" && !Object.hasOwn(families, definition.family)) {
      const latest = selectCodexModel(catalog?.models, definition.family);
      const lastFamily =
        previous.families?.[definition.family] || profiles[name];
      families[definition.family] =
        latest &&
        (!lastFamily.fetched_at ||
          !catalog.fetched_at ||
          Date.parse(catalog.fetched_at) >= Date.parse(lastFamily.fetched_at))
          ? { model: latest.slug, fetched_at: catalog.fetched_at || fetchedAt }
          : { model: lastFamily.model, fetched_at: lastFamily.fetched_at };
      selectedFamilies[definition.family] =
        typeof pin === "string" &&
        CODEX_SLUG.exec(pin)?.[2] === definition.family
          ? { model: pin, source: paths.pinsPath, fetched_at: null }
          : { ...families[definition.family] };
    }
  }
  if (provider === "agy") {
    for (const family of AGY_FAMILIES) {
      const latest = selectAgyModel(catalog?.models, family);
      const label = family[0].toUpperCase() + family.slice(1);
      const labelPattern = new RegExp(
        `^Gemini (\\d+(?:\\.\\d+)*) ${label} \\(`,
        "i",
      );
      // 옛 기록에는 가족 ID가 없으므로 마지막 성공 프로필의 표시 이름에서 복원한다.
      const savedModels = [
        ...Object.values(AGY_FAMILY_PROFILES),
        ...Object.values(profiles),
      ].flatMap((profile) => {
        const match = labelPattern.exec(profile.model);
        return match
          ? [
              {
                ...profile,
                slug: `gemini-${match[1]}-${family}-${profile.effort}`,
              },
            ]
          : [];
      });
      const saved = selectAgyModel(savedModels, family);
      const last =
        previous.families?.[family] ||
        (saved
          ? {
              model: saved.slug.replace(/-[^-]+$/, ""),
              fetched_at: saved.fetched_at,
            }
          : { model: AGY_FAMILY_DEFAULT_MODELS[family], fetched_at: null });
      families[family] =
        latest &&
        (!last.fetched_at ||
          !catalog.fetched_at ||
          Date.parse(catalog.fetched_at) >= Date.parse(last.fetched_at))
          ? {
              model: latest.slug.replace(/-[^-]+$/, ""),
              fetched_at: catalog.fetched_at || fetchedAt,
            }
          : last;
      const pin = pins[family];
      selectedFamilies[family] =
        typeof pin === "string" && AGY_SLUG.exec(`${pin}-low`)?.[2] === family
          ? { model: pin, source: paths.pinsPath, fetched_at: null }
          : { ...families[family] };
      const supported = catalog?.models
        ?.filter((item) =>
          item.slug.startsWith(`${selectedFamilies[family].model}-`),
        )
        .map((item) => AGY_SLUG.exec(item.slug)?.[3])
        .filter(Boolean);
      if (supported?.length)
        selectedFamilies[family].supportedEfforts = supported;
    }
    // 목록을 읽었는데 요청 가족이 없으면 폴백 순서에서 목록에 있는 첫 가족을 쓴다. 고정한 가족은 그대로 둔다.
    const listed = (family) =>
      catalog?.models?.some(
        (item) => AGY_SLUG.exec(item?.slug)?.[2] === family,
      );
    for (const family of AGY_FAMILIES) {
      if (
        !catalog?.models?.length ||
        listed(family) ||
        AGY_SLUG.exec(`${pins[family]}-low`)?.[2] === family
      )
        continue;
      const target = AGY_FAMILY_FALLBACKS[family].find(listed);
      if (!target) continue;
      selectedFamilies[family] = {
        ...selectedFamilies[target],
        fallbackFamily: target,
        fallbackFrom: family,
      };
      // 옛 결합 이름은 결합 이름이 있는 폴백 가족 중 같은 effort로 옮긴다.
      for (const [name, definition] of Object.entries(definitions)) {
        if (definition.family !== family) continue;
        const base = Object.keys(definitions).find(
          (key) =>
            AGY_FAMILY_FALLBACKS[family].includes(definitions[key].family) &&
            listed(definitions[key].family) &&
            definitions[key].effort === definition.effort,
        );
        if (base)
          selectedProfiles[name] = {
            ...selectedProfiles[base],
            fallbackFrom: family,
          };
      }
    }
  }
  const record = {
    sourceSignature,
    checked_at: checkedAt || null,
    profiles,
    selectedProfiles,
    families,
  };
  if (opts.persist !== false) saveJson(recordPath, record);
  return {
    profiles: selectedProfiles,
    families: selectedFamilies,
  };
}
