import { access, mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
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

async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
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

const UPLOAD_TARGETS = {
  products: "input/products",
  references: "input/references",
  "quality-references": "input/quality-references",
};

const UPLOAD_MIME_EXTENSIONS = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

function sanitizeUploadName(fileName, extension) {
  const parsed = path.parse(path.basename(fileName || `image${extension}`));
  const baseName = (parsed.name || "image")
    .replace(/\s+/gu, "_")
    .replace(/[^\p{L}\p{N}._-]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .slice(0, 80) || "image";
  return `${baseName}${extension}`;
}

function decodeDataUrl(dataUrl, originalName) {
  const match = String(dataUrl || "").match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error(`${originalName || "图片"} 只支持 jpg、png、webp 图片。`);
  }
  const [, mimeType, base64] = match;
  const bytes = Buffer.from(base64, "base64");
  if (!isValidImageBytes(bytes, mimeType)) {
    throw new Error(`${originalName || "图片"} 不是有效图片。`);
  }
  return {
    extension: UPLOAD_MIME_EXTENSIONS[mimeType],
    bytes,
  };
}

function isValidImageBytes(bytes, mimeType) {
  if (mimeType === "image/png") {
    return bytes.length > 8
      && bytes[0] === 0x89
      && bytes[1] === 0x50
      && bytes[2] === 0x4e
      && bytes[3] === 0x47;
  }
  if (mimeType === "image/jpeg") {
    return bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9;
  }
  if (mimeType === "image/webp") {
    return bytes.length > 12
      && bytes.subarray(0, 4).toString("ascii") === "RIFF"
      && bytes.subarray(8, 12).toString("ascii") === "WEBP";
  }
  return false;
}

async function uniqueUploadPath(targetDir, fileName) {
  const parsed = path.parse(fileName);
  let candidate = fileName;
  let index = 2;

  while (await exists(path.join(targetDir, candidate))) {
    candidate = `${parsed.name}-${index}${parsed.ext}`;
    index += 1;
  }

  return candidate;
}

export async function saveUploadedFiles(dataDir, target, files = []) {
  const relativeDir = UPLOAD_TARGETS[target];
  if (!relativeDir) {
    throw new Error("上传类型不正确。");
  }

  const absoluteDir = absoluteFromRelative(dataDir, relativeDir);
  await mkdir(absoluteDir, { recursive: true });

  const saved = [];
  for (const file of files) {
    const decoded = decodeDataUrl(file.dataUrl, file.name);
    const sanitizedName = sanitizeUploadName(file.name, decoded.extension);
    const uniqueName = await uniqueUploadPath(absoluteDir, sanitizedName);
    const relativePath = toPosixPath(path.join(relativeDir, uniqueName));
    await writeFile(path.join(absoluteDir, uniqueName), decoded.bytes);
    saved.push({ name: uniqueName, relativePath, size: decoded.bytes.length });
  }

  return { target, saved };
}

export function getProviderStatus(config = {}, settings = {}) {
  const currentProvider = settings.provider || config.provider || "mock";
  return {
    currentProvider,
    providers: {
      mock: {
        configured: true,
        label: "mock 演示",
        message: "可直接演示，不会调用外部模型。",
      },
      volcengine: {
        configured: Boolean(config.volcengineApiKey),
        label: "火山引擎 / 即梦",
        message: config.volcengineApiKey ? "API Key 已配置。" : "缺少 VOLCENGINE_API_KEY。",
      },
      openai: {
        configured: Boolean(config.openaiApiKey),
        label: "OpenAI GPT Image",
        message: config.openaiApiKey ? "API Key 已配置。" : "缺少 OPENAI_API_KEY。",
      },
    },
  };
}
