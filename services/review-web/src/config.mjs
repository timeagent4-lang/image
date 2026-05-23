import path from "node:path";

export function readConfig(env = process.env) {
  return {
    dataDir: path.resolve(env.DATA_DIR || path.join(process.cwd(), "data")),
    promptsDir: path.resolve(env.PROMPTS_DIR || path.join(process.cwd(), "prompts")),
    adapterUrl: env.ADAPTER_URL || "http://localhost:7070",
    port: Number(env.PORT || 8080),
    adminPassword: env.ADMIN_PASSWORD || "change-me",
    provider: env.IMAGE_PROVIDER || "mock",
    generateCountPerPair: Number(env.GENERATE_COUNT_PER_PAIR || 1),
    timeoutSeconds: Number(env.TASK_TIMEOUT_SECONDS || 180),
    retryCount: Number(env.TASK_RETRY_COUNT || 2),
    volcengineApiKey: env.VOLCENGINE_API_KEY || "",
    openaiApiKey: env.OPENAI_API_KEY || "",
  };
}
