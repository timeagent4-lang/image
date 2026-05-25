import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { buildPromptForTask, generateTask } from "../src/generator.mjs";
import { readPromptForProvider } from "../src/prompts.mjs";
import { createTaskStore } from "../src/task-store.mjs";

const TEST_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l2E1tQAAAABJRU5ErkJggg==";

async function makeFixture() {
  const fs = await import("node:fs/promises");
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "image-adapter-gen-"));
  const dataDir = path.join(root, "data");
  const promptsDir = path.join(root, "prompts");
  await mkdir(path.join(dataDir, "input", "products"), { recursive: true });
  await mkdir(path.join(dataDir, "input", "references"), { recursive: true });
  await mkdir(promptsDir, { recursive: true });
  await writeFile(path.join(dataDir, "input", "products", "P001.png"), "product");
  await writeFile(path.join(dataDir, "input", "references", "R001.png"), "reference");
  await writeFile(path.join(promptsDir, "volcengine_replace_garment.zh.txt"), "中文提示词");
  await writeFile(path.join(promptsDir, "openai_replace_garment.en.txt"), "English prompt");
  return { root, dataDir, promptsDir };
}

test("readPromptForProvider selects provider-specific prompt templates", async () => {
  const fixture = await makeFixture();
  try {
    assert.equal(await readPromptForProvider(fixture.promptsDir, "volcengine"), "中文提示词");
    assert.equal(await readPromptForProvider(fixture.promptsDir, "openai"), "English prompt");
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test("generateTask in mock mode writes a PNG and moves task to review", async () => {
  const fixture = await makeFixture();
  try {
    const store = createTaskStore({ dataDir: fixture.dataDir, provider: "mock" });
    const scan = await store.scanPairs();
    const task = scan.created[0];

    const result = await generateTask(task.id, {
      dataDir: fixture.dataDir,
      promptsDir: fixture.promptsDir,
      provider: "mock",
    });

    assert.equal(result.status, "success");
    const updated = await store.readTask(task.id);
    assert.equal(updated.status, "review");
    assert.equal(updated.version, 1);
    assert.equal(updated.outputs.length, 1);

    const bytes = await readFile(path.join(fixture.dataDir, ...updated.outputs[0].split("/")));
    assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test("generateTask records a stable missing_api_key error for real providers", async () => {
  const fixture = await makeFixture();
  try {
    const store = createTaskStore({ dataDir: fixture.dataDir, provider: "openai" });
    const scan = await store.scanPairs();
    const task = scan.created[0];

    const result = await generateTask(task.id, {
      dataDir: fixture.dataDir,
      promptsDir: fixture.promptsDir,
      provider: "openai",
      openai: { apiKey: "", model: "gpt-image-1" },
    });

    assert.equal(result.status, "failed");
    assert.equal(result.error.code, "missing_api_key");
    const updated = await store.readTask(task.id);
    assert.equal(updated.status, "failed");
    assert.equal(updated.error.code, "missing_api_key");
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test("generateTask retries once when QA finds missing or unwanted details", async () => {
  const fixture = await makeFixture();
  try {
    const store = createTaskStore({ dataDir: fixture.dataDir, provider: "mock" });
    const scan = await store.scanPairs();
    const task = await store.writeTask({
      ...scan.created[0],
      requiredDetails: ["smooth_seamless_fabric", "wide_underband"],
      forbiddenDetails: ["lace"],
    });

    const result = await generateTask(task.id, {
      dataDir: fixture.dataDir,
      promptsDir: fixture.promptsDir,
      provider: "mock",
      mock: {
        responses: [
          { description: "smooth seamless fabric, but lace appears at neckline" },
          { description: "smooth seamless fabric with wide underband and clean edge" },
        ],
      },
    });

    assert.equal(result.status, "success");
    assert.equal(result.task.qa.attempts, 2);
    assert.equal(result.task.qa.passed, true);
    assert.match(result.task.qa.retryPrompt, /重点修正/);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test("generateTask skips visual QA retries for real providers without a vision checker", async () => {
  const fixture = await makeFixture();
  const originalFetch = globalThis.fetch;
  let requestCount = 0;
  globalThis.fetch = async () => {
    requestCount += 1;
    return {
      ok: true,
      async json() {
        return { data: [{ b64_json: TEST_PNG_BASE64 }] };
      },
    };
  };

  try {
    const store = createTaskStore({ dataDir: fixture.dataDir, provider: "volcengine" });
    const scan = await store.scanPairs();
    const task = await store.writeTask({
      ...scan.created[0],
      requiredDetails: ["black_bow", "cotton_texture"],
      forbiddenDetails: ["extra_lace"],
    });

    const result = await generateTask(task.id, {
      dataDir: fixture.dataDir,
      promptsDir: fixture.promptsDir,
      provider: "volcengine",
      volcengine: {
        apiKey: "test-key",
        model: "test-model",
        baseUrl: "https://example.test/images",
        responseFormat: "b64_json",
        size: "1024x1024",
        watermark: false,
      },
    });

    assert.equal(result.status, "success");
    assert.equal(requestCount, 1);
    assert.equal(result.task.qa.mode, "metadata_only");
    assert.equal(result.task.qa.skippedReason, "no_vision_checker");
    assert.equal(result.task.qa.attempts, 1);
  } finally {
    globalThis.fetch = originalFetch;
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test("buildPromptForTask appends optional task-level recognition notes", () => {
  const prompt = buildPromptForTask("base prompt", {
    productDescription: "six folded cotton briefs with black bows and distinct prints",
    referenceDescription: "pink still-life layout with packaging and bottom text",
    replacementInstructions: "preserve each colorway and do not change brightness",
  });

  assert.match(prompt, /base prompt/);
  assert.match(prompt, /任务补充识别信息/);
  assert.match(prompt, /six folded cotton briefs/);
  assert.match(prompt, /pink still-life layout/);
  assert.match(prompt, /preserve each colorway/);
});
