import { readFileSync } from "node:fs";
import path from "node:path";

function parseDotEnv(content) {
  const values = {};
  for (const line of content.split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/u);
    if (!match) continue;
    const [, key, rawValue] = match;
    values[key] = rawValue.replace(/^["']|["']$/gu, "");
  }
  return values;
}

function loadDotEnv(cwd = process.cwd()) {
  try {
    return parseDotEnv(readFileSync(path.join(cwd, ".env"), "utf8"));
  } catch {
    return {};
  }
}

function withDotEnv(env) {
  return { ...loadDotEnv(), ...env };
}

export function readConfig(env = process.env) {
  const mergedEnv = withDotEnv(env);
  return {
    dataDir: path.resolve(mergedEnv.DATA_DIR || path.join(process.cwd(), "data")),
    promptsDir: path.resolve(mergedEnv.PROMPTS_DIR || path.join(process.cwd(), "prompts")),
    adapterUrl: mergedEnv.ADAPTER_URL || "http://localhost:7070",
    port: Number(mergedEnv.PORT || 8080),
    adminPassword: mergedEnv.ADMIN_PASSWORD || "change-me",
    provider: mergedEnv.IMAGE_PROVIDER || "mock",
    generateCountPerPair: Number(mergedEnv.GENERATE_COUNT_PER_PAIR || 1),
    timeoutSeconds: Number(mergedEnv.TASK_TIMEOUT_SECONDS || 180),
    retryCount: Number(mergedEnv.TASK_RETRY_COUNT || 2),
    volcengineApiKey: mergedEnv.VOLCENGINE_API_KEY || "",
    openaiApiKey: mergedEnv.OPENAI_API_KEY || "",
  };
}
