import { readFile } from "node:fs/promises";
import path from "node:path";

const PROMPT_FILES = {
  mock: "volcengine_replace_garment.zh.txt",
  volcengine: "volcengine_replace_garment.zh.txt",
  openai: "openai_replace_garment.en.txt",
};

export function promptFileForProvider(provider) {
  return PROMPT_FILES[provider] || PROMPT_FILES.volcengine;
}

export async function readPromptForProvider(promptsDir, provider) {
  const filePath = path.join(promptsDir, promptFileForProvider(provider));
  return (await readFile(filePath, "utf8")).trim();
}
