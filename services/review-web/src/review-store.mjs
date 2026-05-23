import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

function nowIso() {
  return new Date().toISOString();
}

function toPosixPath(filePath) {
  return filePath.split(path.sep).join("/");
}

function absoluteFromRelative(dataDir, relativePath) {
  return path.join(dataDir, ...relativePath.split("/"));
}

function taskPath(dataDir, taskId) {
  return path.join(dataDir, "tasks", `${taskId}.json`);
}

async function readTask(dataDir, taskId) {
  return JSON.parse(await readFile(taskPath(dataDir, taskId), "utf8"));
}

async function writeTask(dataDir, task) {
  const updated = { ...task, updated_at: nowIso() };
  await mkdir(path.join(dataDir, "tasks"), { recursive: true });
  await writeFile(taskPath(dataDir, task.id), `${JSON.stringify(updated, null, 2)}\n`);
  return updated;
}

async function moveLatestOutput(dataDir, taskId, status, outputDir) {
  const task = await readTask(dataDir, taskId);
  const outputs = [...(task.outputs || [])];
  if (outputs.length === 0) {
    return await writeTask(dataDir, { ...task, status });
  }

  const latestIndex = outputs.length - 1;
  const latest = outputs[latestIndex];
  const fileName = path.basename(latest);
  const targetRelative = toPosixPath(path.join("output", outputDir, fileName));
  const sourceAbsolute = absoluteFromRelative(dataDir, latest);
  const targetAbsolute = absoluteFromRelative(dataDir, targetRelative);

  await mkdir(path.dirname(targetAbsolute), { recursive: true });
  await rename(sourceAbsolute, targetAbsolute);
  outputs[latestIndex] = targetRelative;

  return await writeTask(dataDir, {
    ...task,
    status,
    outputs,
    error: null,
  });
}

export async function listTasks(dataDir) {
  const tasksDir = path.join(dataDir, "tasks");
  await mkdir(tasksDir, { recursive: true });
  const entries = await readdir(tasksDir, { withFileTypes: true });
  const tasks = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map(async (entry) => JSON.parse(await readFile(path.join(tasksDir, entry.name), "utf8"))),
  );

  return tasks
    .map((task) => ({
      ...task,
      currentOutput: task.outputs?.[task.outputs.length - 1] || null,
    }))
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
}

export async function approveTask(dataDir, taskId) {
  return await moveLatestOutput(dataDir, taskId, "approved", "approved");
}

export async function rejectTask(dataDir, taskId) {
  return await moveLatestOutput(dataDir, taskId, "rejected", "rejected");
}

export async function retryTask(dataDir, taskId) {
  const task = await readTask(dataDir, taskId);
  return await writeTask(dataDir, {
    ...task,
    status: "queued",
    error: null,
  });
}

function settingsPath(dataDir) {
  return path.join(dataDir, "config", "settings.json");
}

export function sanitizeSettings(settings = {}) {
  return {
    provider: settings.provider || "mock",
    generateCountPerPair: Number(settings.generateCountPerPair || 1),
    timeoutSeconds: Number(settings.timeoutSeconds || 180),
    retryCount: Number(settings.retryCount || 2),
    volcengineSize: settings.volcengineSize || "2K",
    openaiSize: settings.openaiSize || "1024x1024",
  };
}

export async function loadPublicSettings(dataDir, defaults = {}) {
  try {
    const stored = JSON.parse(await readFile(settingsPath(dataDir), "utf8"));
    return sanitizeSettings({ ...defaults, ...stored });
  } catch {
    return sanitizeSettings(defaults);
  }
}

export async function savePublicSettings(dataDir, settings) {
  const sanitized = sanitizeSettings(settings);
  await mkdir(path.join(dataDir, "config"), { recursive: true });
  await writeFile(settingsPath(dataDir), `${JSON.stringify(sanitized, null, 2)}\n`);
  return sanitized;
}

export async function readPrompt(promptsDir, fileName) {
  return await readFile(path.join(promptsDir, fileName), "utf8");
}

export async function writePrompt(promptsDir, fileName, content) {
  await mkdir(promptsDir, { recursive: true });
  await writeFile(path.join(promptsDir, fileName), content);
  return { fileName, content };
}
