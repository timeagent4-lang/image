import { readFile } from "node:fs/promises";
import path from "node:path";

import { absoluteFromRelative } from "../paths.mjs";

export function missingOpenAIKeyError() {
  return {
    code: "missing_api_key",
    message: "缺少 OPENAI_API_KEY，无法调用 OpenAI 图片模型。",
    provider: "openai",
  };
}

async function imageBlob(dataDir, relativePath) {
  const absolutePath = absoluteFromRelative(dataDir, relativePath);
  const ext = path.extname(absolutePath).toLowerCase().replace(".", "") || "png";
  const mime = ext === "jpg" ? "jpeg" : ext;
  const bytes = await readFile(absolutePath);
  return new Blob([bytes], { type: `image/${mime}` });
}

export async function generateWithOpenAI(task, prompt, config) {
  if (!config.openai?.apiKey) {
    throw missingOpenAIKeyError();
  }

  const form = new FormData();
  form.append("model", config.openai.model);
  form.append("prompt", prompt);
  form.append("size", config.openai.size);
  form.append("image[]", await imageBlob(config.dataDir, task.reference), path.basename(task.reference));
  form.append("image[]", await imageBlob(config.dataDir, task.product), path.basename(task.product));
  if (task.useQualityReferenceInGeneration && task.qualityReference) {
    form.append("image[]", await imageBlob(config.dataDir, task.qualityReference), path.basename(task.qualityReference));
  }

  const response = await fetch(config.openai.baseUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.openai.apiKey}`,
    },
    body: form,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw {
      code: "provider_request_failed",
      message: payload.error?.message || `OpenAI 请求失败：HTTP ${response.status}`,
      provider: "openai",
      detail: payload,
    };
  }

  const firstImage = payload.data?.[0];
  if (firstImage?.b64_json) {
    return {
      provider: "openai",
      imageBuffer: Buffer.from(firstImage.b64_json, "base64"),
      description: firstImage.revised_prompt || firstImage.description || "",
    };
  }

  if (firstImage?.url) {
    const imageResponse = await fetch(firstImage.url);
    if (!imageResponse.ok) {
      throw {
        code: "provider_image_download_failed",
        message: "OpenAI 返回了图片 URL，但本地下载失败。",
        provider: "openai",
      };
    }
    return {
      provider: "openai",
      imageBuffer: Buffer.from(await imageResponse.arrayBuffer()),
      description: firstImage.revised_prompt || firstImage.description || "",
    };
  }

  throw {
    code: "no_image_returned",
    message: "OpenAI 没有返回可用图片。",
    provider: "openai",
    detail: payload,
  };
}
