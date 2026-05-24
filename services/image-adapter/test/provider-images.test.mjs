import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { generateWithVolcengine } from "../src/providers/volcengine.mjs";

async function makeDataDir() {
  const dataDir = await import("node:fs/promises").then((fs) =>
    fs.mkdtemp(path.join(os.tmpdir(), "image-adapter-provider-")),
  );
  await mkdir(path.join(dataDir, "input", "products"), { recursive: true });
  await mkdir(path.join(dataDir, "input", "references"), { recursive: true });
  await mkdir(path.join(dataDir, "input", "quality-references"), { recursive: true });
  await writeFile(path.join(dataDir, "input", "products", "product.png"), "product");
  await writeFile(path.join(dataDir, "input", "references", "reference.png"), "reference");
  await writeFile(path.join(dataDir, "input", "quality-references", "success.png"), "success");
  return dataDir;
}

test("generateWithVolcengine does not send quality reference by default", async () => {
  const dataDir = await makeDataDir();
  const originalFetch = globalThis.fetch;
  let requestBody;

  try {
    globalThis.fetch = async (_url, init) => {
      requestBody = JSON.parse(init.body);
      return Response.json({ data: [{ b64_json: Buffer.from("png").toString("base64") }] });
    };

    await generateWithVolcengine(
      {
        product: "input/products/product.png",
        reference: "input/references/reference.png",
        qualityReference: "input/quality-references/success.png",
        useQualityReferenceInGeneration: false,
      },
      "prompt with 效果参考",
      {
        dataDir,
        volcengine: {
          apiKey: "key",
          baseUrl: "https://example.test/images",
          model: "model",
          responseFormat: "b64_json",
          size: "1024x1024",
          watermark: false,
        },
      },
    );

    assert.equal(requestBody.image.length, 2);
    assert.match(requestBody.image[0], /^data:image\/png;base64,/);
    assert.match(requestBody.image[1], /^data:image\/png;base64,/);
    assert.match(requestBody.prompt, /效果参考/);
  } finally {
    globalThis.fetch = originalFetch;
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("generateWithVolcengine sends quality reference only when explicitly enabled", async () => {
  const dataDir = await makeDataDir();
  const originalFetch = globalThis.fetch;
  let requestBody;

  try {
    globalThis.fetch = async (_url, init) => {
      requestBody = JSON.parse(init.body);
      return Response.json({ data: [{ b64_json: Buffer.from("png").toString("base64") }] });
    };

    await generateWithVolcengine(
      {
        product: "input/products/product.png",
        reference: "input/references/reference.png",
        qualityReference: "input/quality-references/success.png",
        useQualityReferenceInGeneration: true,
      },
      "prompt with 效果参考",
      {
        dataDir,
        volcengine: {
          apiKey: "key",
          baseUrl: "https://example.test/images",
          model: "model",
          responseFormat: "b64_json",
          size: "1024x1024",
          watermark: false,
        },
      },
    );

    assert.equal(requestBody.image.length, 3);
    assert.match(requestBody.image[0], /^data:image\/png;base64,/);
    assert.match(requestBody.image[1], /^data:image\/png;base64,/);
    assert.match(requestBody.image[2], /^data:image\/png;base64,/);
    assert.match(requestBody.prompt, /效果参考/);
  } finally {
    globalThis.fetch = originalFetch;
    await rm(dataDir, { recursive: true, force: true });
  }
});
