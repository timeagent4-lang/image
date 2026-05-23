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
  const dataDir = path.resolve(mergedEnv.DATA_DIR || path.join(process.cwd(), "data"));
  const promptsDir = path.resolve(mergedEnv.PROMPTS_DIR || path.join(process.cwd(), "prompts"));

  return {
    dataDir,
    promptsDir,
    port: Number(mergedEnv.PORT || 7070),
    provider: mergedEnv.IMAGE_PROVIDER || "mock",
    generateCountPerPair: Number(mergedEnv.GENERATE_COUNT_PER_PAIR || 1),
    timeoutSeconds: Number(mergedEnv.TASK_TIMEOUT_SECONDS || 180),
    retryCount: Number(mergedEnv.TASK_RETRY_COUNT || 2),
    volcengine: {
      apiKey: mergedEnv.VOLCENGINE_API_KEY || "",
      model: mergedEnv.VOLCENGINE_MODEL || "doubao-seedream-4-0-250828",
      baseUrl: mergedEnv.VOLCENGINE_BASE_URL || "https://ark.cn-beijing.volces.com/api/v3/images/generations",
      responseFormat: mergedEnv.VOLCENGINE_RESPONSE_FORMAT || "b64_json",
      size: mergedEnv.VOLCENGINE_SIZE || "2K",
      watermark: (mergedEnv.VOLCENGINE_WATERMARK || "false") === "true",
    },
    openai: {
      apiKey: mergedEnv.OPENAI_API_KEY || "",
      model: mergedEnv.OPENAI_IMAGE_MODEL || "gpt-image-1",
      baseUrl: mergedEnv.OPENAI_BASE_URL || "https://api.openai.com/v1/images/edits",
      size: mergedEnv.OPENAI_SIZE || "1024x1024",
    },
  };
}
