import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  absoluteFromRelative,
  buildTaskId,
  exists,
  isImageFile,
  toPosixPath,
} from "./paths.mjs";

function nowIso() {
  return new Date().toISOString();
}

function taskPath(dataDir, taskId) {
  return path.join(dataDir, "tasks", `${taskId}.json`);
}

async function ensureDataDirs(dataDir) {
  const dirs = [
    "input/products",
    "input/references",
    "input/quality-references",
    "output/review",
    "output/approved",
    "output/rejected",
    "output/failed",
    "queue",
    "tasks",
    "logs",
    "config",
  ];

  await Promise.all(dirs.map((dir) => mkdir(path.join(dataDir, ...dir.split("/")), { recursive: true })));
}

async function listImages(dataDir, relativeDir) {
  const absoluteDir = absoluteFromRelative(dataDir, relativeDir);
  await mkdir(absoluteDir, { recursive: true });
  const entries = await readdir(absoluteDir, { withFileTypes: true });

  return entries
    .filter((entry) => entry.isFile() && isImageFile(entry.name))
    .map((entry) => ({
      name: entry.name,
      relativePath: toPosixPath(path.join(relativeDir, entry.name)),
      absolutePath: path.join(absoluteDir, entry.name),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function normalizeWorkflowMode(workflowMode) {
  const allowed = new Set(["auto", "still_life", "model_worn", "flat_lay", "packaging", "mixed"]);
  return allowed.has(workflowMode) ? workflowMode : "auto";
}

export function createTaskStore({ dataDir, provider }) {
  async function readTask(taskId) {
    const content = await readFile(taskPath(dataDir, taskId), "utf8");
    return JSON.parse(content);
  }

  async function writeTask(task) {
    await ensureDataDirs(dataDir);
    const updatedTask = { ...task, updated_at: nowIso() };
    await writeFile(taskPath(dataDir, task.id), `${JSON.stringify(updatedTask, null, 2)}\n`);
    return updatedTask;
  }

  async function listTasks() {
    await ensureDataDirs(dataDir);
    const entries = await readdir(path.join(dataDir, "tasks"), { withFileTypes: true });
    const tasks = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
        .map(async (entry) => JSON.parse(await readFile(path.join(dataDir, "tasks", entry.name), "utf8"))),
    );
    return tasks.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  }

  async function scanPairs(options = {}) {
    await ensureDataDirs(dataDir);
    const products = await listImages(dataDir, "input/products");
    const references = await listImages(dataDir, "input/references");
    const qualityReferences = await listImages(dataDir, "input/quality-references");
    const qualityReference = qualityReferences[0]?.relativePath || null;
    const workflowMode = normalizeWorkflowMode(options.workflowMode);
    const created = [];
    const skipped = [];

    for (const product of products) {
      for (const reference of references) {
        const id = buildTaskId(product.name, reference.name);
        if (await exists(taskPath(dataDir, id))) {
          skipped.push(id);
          continue;
        }

        const timestamp = nowIso();
        const task = {
          id,
          product: product.relativePath,
          reference: reference.relativePath,
          qualityReference,
          useQualityReferenceInGeneration: false,
          workflowMode,
          status: "queued",
          provider,
          version: 0,
          outputs: [],
          error: null,
          created_at: timestamp,
          updated_at: timestamp,
        };
        await writeTask(task);
        created.push(task);
      }
    }

    return {
      created,
      skipped,
      products: products.length,
      references: references.length,
      qualityReferences: qualityReferences.length,
    };
  }

  return {
    dataDir,
    readTask,
    writeTask,
    listTasks,
    scanPairs,
  };
}
