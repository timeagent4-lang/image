import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { absoluteFromRelative, nextOutputPath } from "./paths.mjs";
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
    const prompt = await readPromptForProvider(config.promptsDir, config.provider);
    const output = await nextOutputPath(config.dataDir, task);
    const generated = await callProvider(task, prompt, config);

    await mkdir(path.dirname(output.absolutePath), { recursive: true });
    await writeFile(output.absolutePath, generated.imageBuffer);

    const updatedTask = await store.writeTask({
      ...task,
      provider: generated.provider,
      status: "review",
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
