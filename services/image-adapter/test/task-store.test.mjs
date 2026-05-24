import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { createTaskStore } from "../src/task-store.mjs";
import { buildTaskId, nextOutputPath } from "../src/paths.mjs";

async function makeTempDataDir() {
  const fs = await import("node:fs/promises");
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "image-adapter-"));
  await mkdir(path.join(root, "input", "products"), { recursive: true });
  await mkdir(path.join(root, "input", "references"), { recursive: true });
  await mkdir(path.join(root, "input", "quality-references"), { recursive: true });
  await mkdir(path.join(root, "output", "review"), { recursive: true });
  await mkdir(path.join(root, "tasks"), { recursive: true });
  return root;
}

test("buildTaskId creates stable product-reference ids", () => {
  assert.equal(
    buildTaskId("P001_black_lace_bra.jpg", "R001_studio_front.png"),
    "P001_black_lace_bra__R001_studio_front",
  );
});

test("scan creates every product x reference task and skips existing tasks", async () => {
  const dataDir = await makeTempDataDir();
  try {
    await writeFile(path.join(dataDir, "input", "products", "P001.jpg"), "product-a");
    await writeFile(path.join(dataDir, "input", "products", "P002.png"), "product-b");
    await writeFile(path.join(dataDir, "input", "products", "notes.txt"), "ignore me");
    await writeFile(path.join(dataDir, "input", "references", "R001.jpg"), "reference-a");
    await writeFile(path.join(dataDir, "input", "references", "R002.webp"), "reference-b");

    const store = createTaskStore({ dataDir, provider: "mock" });
    const firstScan = await store.scanPairs();
    const secondScan = await store.scanPairs();

    assert.equal(firstScan.created.length, 4);
    assert.equal(firstScan.skipped.length, 0);
    assert.equal(secondScan.created.length, 0);
    assert.equal(secondScan.skipped.length, 4);

    const task = JSON.parse(
      await readFile(path.join(dataDir, "tasks", "P001__R001.json"), "utf8"),
    );
    assert.equal(task.status, "queued");
    assert.equal(task.product, "input/products/P001.jpg");
    assert.equal(task.reference, "input/references/R001.jpg");
    assert.equal(task.provider, "mock");
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("writeTask preserves optional garment workflow metadata", async () => {
  const dataDir = await makeTempDataDir();
  try {
    const store = createTaskStore({ dataDir, provider: "mock" });
    const task = await store.writeTask({
      id: "product__reference",
      product: "input/products/product.png",
      reference: "input/references/reference.png",
      qualityReference: "input/quality-references/success.png",
      useQualityReferenceInGeneration: false,
      workflowMode: "auto",
      status: "queued",
      provider: "mock",
      version: 0,
      outputs: [],
      error: null,
      created_at: "2026-05-24T00:00:00.000Z",
      updated_at: "2026-05-24T00:00:00.000Z",
    });

    assert.equal(task.qualityReference, "input/quality-references/success.png");
    assert.equal(task.useQualityReferenceInGeneration, false);
    assert.equal(task.workflowMode, "auto");

    const saved = await store.readTask("product__reference");
    assert.equal(saved.qualityReference, "input/quality-references/success.png");
    assert.equal(saved.useQualityReferenceInGeneration, false);
    assert.equal(saved.workflowMode, "auto");
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("scan initializes garment workflow metadata defaults", async () => {
  const dataDir = await makeTempDataDir();
  try {
    await writeFile(path.join(dataDir, "input", "products", "P001.jpg"), "product-a");
    await writeFile(path.join(dataDir, "input", "references", "R001.jpg"), "reference-a");

    const store = createTaskStore({ dataDir, provider: "mock" });
    await store.scanPairs();

    const task = await store.readTask("P001__R001");
    assert.equal(task.qualityReference, null);
    assert.equal(task.useQualityReferenceInGeneration, false);
    assert.equal(task.workflowMode, "auto");
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("scan attaches optional quality reference and workflow mode to new tasks", async () => {
  const dataDir = await makeTempDataDir();
  try {
    await writeFile(path.join(dataDir, "input", "products", "P001.jpg"), "product-a");
    await writeFile(path.join(dataDir, "input", "references", "R001.jpg"), "reference-a");
    await writeFile(path.join(dataDir, "input", "quality-references", "success.png"), "quality-a");

    const store = createTaskStore({ dataDir, provider: "mock" });
    await store.scanPairs({ workflowMode: "model_worn" });

    const task = await store.readTask("P001__R001");
    assert.equal(task.qualityReference, "input/quality-references/success.png");
    assert.equal(task.useQualityReferenceInGeneration, false);
    assert.equal(task.workflowMode, "model_worn");
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("nextOutputPath increments versions without overwriting earlier outputs", async () => {
  const dataDir = await makeTempDataDir();
  try {
    const task = {
      id: "P001__R001",
      version: 1,
      outputs: ["output/review/P001__R001__v01.png"],
    };
    await writeFile(path.join(dataDir, "output", "review", "P001__R001__v01.png"), "v1");

    const next = await nextOutputPath(dataDir, task);

    assert.equal(next.version, 2);
    assert.equal(next.relativePath, "output/review/P001__R001__v02.png");
    assert.equal(path.basename(next.absolutePath), "P001__R001__v02.png");
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});
