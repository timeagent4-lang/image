import { readFile } from "node:fs/promises";
import path from "node:path";

const PROMPT_FILES = {
  mock: {
    still_life: "volcengine_still_life.zh.txt",
    model_worn: "volcengine_model_worn.zh.txt",
    default: "volcengine_still_life.zh.txt",
  },
  volcengine: {
    still_life: "volcengine_still_life.zh.txt",
    model_worn: "volcengine_model_worn.zh.txt",
    default: "volcengine_still_life.zh.txt",
  },
  openai: {
    still_life: "openai_still_life.en.txt",
    model_worn: "openai_model_worn.en.txt",
    default: "openai_still_life.en.txt",
  },
};

const LEGACY_PROMPT_FILES = {
  mock: "volcengine_replace_garment.zh.txt",
  volcengine: "volcengine_replace_garment.zh.txt",
  openai: "openai_replace_garment.en.txt",
};

export function promptFileForProvider(provider, route = "still_life") {
  const providerPrompts = PROMPT_FILES[provider] || PROMPT_FILES.volcengine;
  return providerPrompts[route] || providerPrompts.default;
}

export async function readPromptForProvider(promptsDir, provider, route = "still_life") {
  const filePath = path.join(promptsDir, promptFileForProvider(provider, route));
  try {
    return (await readFile(filePath, "utf8")).trim();
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
    const legacyFile = LEGACY_PROMPT_FILES[provider] || LEGACY_PROMPT_FILES.volcengine;
    return (await readFile(path.join(promptsDir, legacyFile), "utf8")).trim();
  }
}
