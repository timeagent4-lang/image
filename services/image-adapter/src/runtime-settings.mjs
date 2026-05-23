import { readFile } from "node:fs/promises";
import path from "node:path";

const ALLOWED_PROVIDERS = new Set(["mock", "volcengine", "openai"]);

function numberOrDefault(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export async function loadRuntimeConfig(baseConfig) {
  let settings = {};
  try {
    settings = JSON.parse(await readFile(path.join(baseConfig.dataDir, "config", "settings.json"), "utf8"));
  } catch {
    settings = {};
  }

  const provider = ALLOWED_PROVIDERS.has(settings.provider) ? settings.provider : baseConfig.provider;

  return {
    ...baseConfig,
    provider,
    generateCountPerPair: numberOrDefault(settings.generateCountPerPair, baseConfig.generateCountPerPair),
    timeoutSeconds: numberOrDefault(settings.timeoutSeconds, baseConfig.timeoutSeconds),
    retryCount: numberOrDefault(settings.retryCount, baseConfig.retryCount),
    volcengine: {
      ...baseConfig.volcengine,
      size: settings.volcengineSize || baseConfig.volcengine?.size,
    },
    openai: {
      ...baseConfig.openai,
      size: settings.openaiSize || baseConfig.openai?.size,
    },
  };
}
