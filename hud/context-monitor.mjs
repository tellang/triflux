import { clampPercent } from "./utils.mjs";

export function buildContextUsageView(stdin) {
  const limitTokens = Number(stdin?.context_window?.context_window_size || 0);
  const nativePercent = Number(stdin?.context_window?.used_percentage);
  const usage = stdin?.context_window?.current_usage || {};
  const explicitUsed = Number(usage.total_tokens || 0);
  const calculatedUsed =
    Number(usage.input_tokens || 0) +
    Number(usage.cache_creation_input_tokens || 0) +
    Number(usage.cache_read_input_tokens || 0);
  const usedTokens = explicitUsed > 0 ? explicitUsed : calculatedUsed;

  if (limitTokens > 0 && usedTokens > 0) {
    return {
      usedTokens: Math.round(usedTokens),
      percent: clampPercent((usedTokens / limitTokens) * 100),
      source: "stdin.tokens",
    };
  }

  if (limitTokens > 0 && Number.isFinite(nativePercent)) {
    const percent = clampPercent(nativePercent);
    return {
      usedTokens: Math.round((limitTokens * percent) / 100),
      percent,
      source: "stdin.percent",
    };
  }
  return { usedTokens: 0, percent: 0, source: "none" };
}
