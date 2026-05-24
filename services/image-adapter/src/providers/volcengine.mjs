import { readFile } from "node:fs/promises";
import path from "node:path";

import { absoluteFromRelative } from "../paths.mjs";

export function missingVolcengineKeyError() {
  return {
    code: "missing_api_key",
    message: "缺少 VOLCENGINE_API_KEY，无法调用火山引擎/即梦图片模型。",
    provider: "volcengine",
  };
}

async function imageAsDataUrl(dataDir, relativePath) {
  const absolutePath = absoluteFromRelative(dataDir, relativePath);
  const ext = path.extname(absolutePath).toLowerCase().replace(".", "") || "png";
  const mime = ext === "jpg" ? "jpeg" : ext;
  const bytes = await readFile(absolutePath);
  return `data:image/${mime};base64,${bytes.toString("base64")}`;
}

export async function generateWithVolcengine(task, prompt, config) {
  if (!config.volcengine?.apiKey) {
    throw missingVolcengineKeyError();
  }

  const productImage = await imageAsDataUrl(config.dataDir, task.product);
  const referenceImage = await imageAsDataUrl(config.dataDir, task.reference);
  const qualityReferenceImage = task.useQualityReferenceInGeneration && task.qualityReference
    ? await imageAsDataUrl(config.dataDir, task.qualityReference)
    : null;
  const images = [referenceImage, productImage];
  if (qualityReferenceImage) {
    images.push(qualityReferenceImage);
  }

  const response = await fetch(config.volcengine.baseUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.volcengine.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.volcengine.model,
      prompt,
      image: images,
      response_format: config.volcengine.responseFormat,
      size: config.volcengine.size,
      watermark: config.volcengine.watermark,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw {
      code: "provider_request_failed",
      message: payload.error?.message || `火山引擎请求失败：HTTP ${response.status}`,
      provider: "volcengine",
      detail: payload,
    };
  }

  const firstImage = payload.data?.[0];
  if (firstImage?.b64_json) {
    return {
      provider: "volcengine",
      imageBuffer: Buffer.from(firstImage.b64_json, "base64"),
      description: firstImage.revised_prompt || firstImage.description || "",
    };
  }

  if (firstImage?.url) {
    const imageResponse = await fetch(firstImage.url);
    if (!imageResponse.ok) {
      throw {
        code: "provider_image_download_failed",
        message: "火山引擎返回了图片 URL，但本地下载失败。",
        provider: "volcengine",
      };
    }
    return {
      provider: "volcengine",
      imageBuffer: Buffer.from(await imageResponse.arrayBuffer()),
      description: firstImage.revised_prompt || firstImage.description || "",
    };
  }

  throw {
    code: "no_image_returned",
    message: "火山引擎没有返回可用图片。",
    provider: "volcengine",
    detail: payload,
  };
}
