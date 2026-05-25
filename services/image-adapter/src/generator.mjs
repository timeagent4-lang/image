import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { nextOutputPath } from "./paths.mjs";
import { selectRoute } from "./analysis/prompt-router.mjs";
import { buildRetryPrompt, checkGeneratedDetails } from "./analysis/quality-checker.mjs";
import { readPromptForProvider } from "./prompts.mjs";
import { createTaskStore } from "./task-store.mjs";
import { generateWithMock } from "./providers/mock.mjs";
import { generateWithOpenAI } from "./providers/openai.mjs";
import { generateWithVolcengine } from "./providers/volcengine.mjs";

function normalizeProviderError(error, provider) {
  if (error?.code && error?.message) {
    return error;
  }
  return {
    code: "provider_error",
    message: error?.message || "图片生成失败。",
    provider,
  };
}

async function writeFailure(dataDir, taskId, error) {
  const failedDir = path.join(dataDir, "output", "failed");
  await mkdir(failedDir, { recursive: true });
  await writeFile(path.join(failedDir, `${taskId}.json`), `${JSON.stringify(error, null, 2)}\n`);
}

async function callProvider(task, prompt, config) {
  if (config.provider === "mock") {
    return await generateWithMock(task, prompt, config);
  }
  if (config.provider === "openai") {
    return await generateWithOpenAI(task, prompt, config);
  }
  if (config.provider === "volcengine") {
    return await generateWithVolcengine(task, prompt, config);
  }
  throw {
    code: "unsupported_provider",
    message: `不支持的图片供应商：${config.provider}`,
    provider: config.provider,
  };
}

function qaForGenerated(task, generated) {
  return checkGeneratedDetails({
    requiredDetails: task.requiredDetails || task.analysis?.product?.mustPreserve || [],
    forbiddenDetails: task.forbiddenDetails || [],
    generatedDescription: generated.description || "",
  });
}

export function buildPromptForTask(basePrompt, task = {}) {
  const notes = [
    task.productDescription ? `- 商品图识别：${task.productDescription}` : null,
    task.referenceDescription ? `- 参考图识别：${task.referenceDescription}` : null,
    task.replacementInstructions ? `- 替换要求：${task.replacementInstructions}` : null,
  ].filter(Boolean);

  if (notes.length === 0) {
    return basePrompt;
  }

  return `${basePrompt}\n\n任务补充识别信息：\n${notes.join("\n")}`;
}

function metadataOnlyQa() {
  return {
    mode: "metadata_only",
    passed: null,
    missing: [],
    unwanted: [],
    attempts: 1,
    skippedReason: "no_vision_checker",
  };
}

async function generateWithQa(task, prompt, config) {
  const first = await callProvider(task, prompt, config);
  if (config.provider !== "mock") {
    return {
      generated: first,
      qa: metadataOnlyQa(),
      prompt,
    };
  }

  const firstQa = qaForGenerated(task, first);

  if (firstQa.passed || (!firstQa.missing.length && !firstQa.unwanted.length)) {
    return {
      generated: first,
      qa: { ...firstQa, attempts: 1 },
      prompt,
    };
  }

  const retryPrompt = buildRetryPrompt(prompt, firstQa);
  const second = await callProvider(task, retryPrompt, config);
  const secondQa = qaForGenerated(task, second);
  return {
    generated: second,
    qa: { ...secondQa, attempts: 2, retryPrompt },
    prompt: retryPrompt,
  };
}

export async function generateTask(taskId, config) {
  const store = createTaskStore({ dataDir: config.dataDir, provider: config.provider });
  const originalTask = await store.readTask(taskId);
  const task = await store.writeTask({
    ...originalTask,
    status: "generating",
    provider: config.provider,
    error: null,
  });

  try {
    const route = selectRoute({
      workflowMode: task.workflowMode,
      referenceSceneType: task.analysis?.reference?.sceneType || task.referenceSceneType,
    });
    const basePrompt = await readPromptForProvider(config.promptsDir, config.provider, route);
    const prompt = buildPromptForTask(basePrompt, task);
    const output = await nextOutputPath(config.dataDir, task);
    const { generated, qa } = await generateWithQa(task, prompt, config);

    await mkdir(path.dirname(output.absolutePath), { recursive: true });
    await writeFile(output.absolutePath, generated.imageBuffer);

    const updatedTask = await store.writeTask({
      ...task,
      provider: generated.provider,
      status: "review",
      route,
      qa,
      version: output.version,
      outputs: [...(task.outputs || []), output.relativePath],
      error: null,
    });

    return {
      status: "success",
      provider: generated.provider,
      output_path: output.relativePath,
      task: updatedTask,
      error: null,
    };
  } catch (error) {
    const normalized = normalizeProviderError(error, config.provider);
    await writeFailure(config.dataDir, task.id, normalized);
    const failedTask = await store.writeTask({
      ...task,
      status: "failed",
      error: normalized,
    });
    return {
      status: "failed",
      provider: config.provider,
      output_path: null,
      task: failedTask,
      error: normalized,
    };
  }
}

export async function generateQueuedTasks(config, limit = 1) {
  const store = createTaskStore({ dataDir: config.dataDir, provider: config.provider });
  const queued = (await store.listTasks()).filter((task) => task.status === "queued").slice(0, limit);
  const results = [];

  for (const task of queued) {
    results.push(await generateTask(task.id, config));
  }

  return results;
}
