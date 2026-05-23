import path from "node:path";
import { access } from "node:fs/promises";

export const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

export function isImageFile(fileName) {
  return IMAGE_EXTENSIONS.has(path.extname(fileName).toLowerCase());
}

export function stripExtension(fileName) {
  return path.basename(fileName, path.extname(fileName));
}

export function buildTaskId(productFileName, referenceFileName) {
  return `${stripExtension(productFileName)}__${stripExtension(referenceFileName)}`;
}

export function toPosixPath(filePath) {
  return filePath.split(path.sep).join("/");
}

export function absoluteFromRelative(dataDir, relativePath) {
  return path.join(dataDir, ...relativePath.split("/"));
}

export async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function nextOutputPath(dataDir, task) {
  let version = Number(task.version || 0) + 1;

  while (true) {
    const versionLabel = String(version).padStart(2, "0");
    const relativePath = `output/review/${task.id}__v${versionLabel}.png`;
    const absolutePath = absoluteFromRelative(dataDir, relativePath);

    if (!(await exists(absolutePath))) {
      return { version, relativePath, absolutePath };
    }

    version += 1;
  }
}
