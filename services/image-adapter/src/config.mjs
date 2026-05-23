import path from "node:path";

export function readConfig(env = process.env) {
  const dataDir = path.resolve(env.DATA_DIR || path.join(process.cwd(), "data"));
  const promptsDir = path.resolve(env.PROMPTS_DIR || path.join(process.cwd(), "prompts"));

  return {
    dataDir,
    promptsDir,
    port: Number(env.PORT || 7070),
    provider: env.IMAGE_PROVIDER || "mock",
    generateCountPerPair: Number(env.GENERATE_COUNT_PER_PAIR || 1),
    timeoutSeconds: Number(env.TASK_TIMEOUT_SECONDS || 180),
    retryCount: Number(env.TASK_RETRY_COUNT || 2),
    volcengine: {
      apiKey: env.VOLCENGINE_API_KEY || "",
      model: env.VOLCENGINE_MODEL || "doubao-seedream-4-0-250828",
      baseUrl: env.VOLCENGINE_BASE_URL || "https://ark.cn-beijing.volces.com/api/v3/images/generations",
      responseFormat: env.VOLCENGINE_RESPONSE_FORMAT || "b64_json",
      size: env.VOLCENGINE_SIZE || "2K",
      watermark: (env.VOLCENGINE_WATERMARK || "false") === "true",
    },
    openai: {
      apiKey: env.OPENAI_API_KEY || "",
      model: env.OPENAI_IMAGE_MODEL || "gpt-image-1",
      baseUrl: env.OPENAI_BASE_URL || "https://api.openai.com/v1/images/edits",
      size: env.OPENAI_SIZE || "1024x1024",
    },
  };
}
