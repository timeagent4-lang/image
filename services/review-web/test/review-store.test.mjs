import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  approveTask,
  getProviderStatus,
  loadPublicSettings,
  rejectTask,
  retryTask,
  saveUploadedFiles,
  savePublicSettings,
} from "../src/review-store.mjs";

async function makeFixture() {
  const fs = await import("node:fs/promises");
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "review-web-"));
  await mkdir(path.join(dataDir, "tasks"), { recursive: true });
  await mkdir(path.join(dataDir, "output", "review"), { recursive: true });
  await mkdir(path.join(dataDir, "output", "approved"), { recursive: true });
  await mkdir(path.join(dataDir, "output", "rejected"), { recursive: true });
  await mkdir(path.join(dataDir, "output", "failed"), { recursive: true });
  await mkdir(path.join(dataDir, "config"), { recursive: true });
  return dataDir;
}

async function writeTask(dataDir, task) {
  await writeFile(path.join(dataDir, "tasks", `${task.id}.json`), `${JSON.stringify(task, null, 2)}\n`);
}

async function readTask(dataDir, taskId) {
  return JSON.parse(await readFile(path.join(dataDir, "tasks", `${taskId}.json`), "utf8"));
}

test("approveTask moves latest review output to approved and updates task status", async () => {
  const dataDir = await makeFixture();
  try {
    await writeFile(path.join(dataDir, "output", "review", "P001__R001__v01.png"), "image");
    await writeTask(dataDir, {
      id: "P001__R001",
      status: "review",
      outputs: ["output/review/P001__R001__v01.png"],
      version: 1,
      error: null,
    });

    const task = await approveTask(dataDir, "P001__R001");

    assert.equal(task.status, "approved");
    assert.equal(task.outputs[0], "output/approved/P001__R001__v01.png");
    assert.equal(await readFile(path.join(dataDir, "output", "approved", "P001__R001__v01.png"), "utf8"), "image");
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("rejectTask moves latest review output to rejected and updates task status", async () => {
  const dataDir = await makeFixture();
  try {
    await writeFile(path.join(dataDir, "output", "review", "P001__R002__v01.png"), "image");
    await writeTask(dataDir, {
      id: "P001__R002",
      status: "review",
      outputs: ["output/review/P001__R002__v01.png"],
      version: 1,
      error: null,
    });

    const task = await rejectTask(dataDir, "P001__R002");

    assert.equal(task.status, "rejected");
    assert.equal(task.outputs[0], "output/rejected/P001__R002__v01.png");
    assert.equal(await readFile(path.join(dataDir, "output", "rejected", "P001__R002__v01.png"), "utf8"), "image");
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("retryTask returns failed task to queued and clears error", async () => {
  const dataDir = await makeFixture();
  try {
    await writeTask(dataDir, {
      id: "P001__R003",
      status: "failed",
      outputs: [],
      version: 0,
      error: { code: "missing_api_key", message: "缺少 Key" },
    });

    const task = await retryTask(dataDir, "P001__R003");

    assert.equal(task.status, "queued");
    assert.equal(task.error, null);
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("public settings persist without exposing API keys", async () => {
  const dataDir = await makeFixture();
  try {
    const saved = await savePublicSettings(dataDir, {
      provider: "openai",
      generateCountPerPair: 2,
      timeoutSeconds: 240,
      retryCount: 3,
      openaiApiKey: "secret",
      volcengineApiKey: "secret",
    });
    const loaded = await loadPublicSettings(dataDir);

    assert.equal(saved.provider, "openai");
    assert.equal(loaded.provider, "openai");
    assert.equal(loaded.generateCountPerPair, 2);
    assert.equal("openaiApiKey" in loaded, false);
    assert.equal("volcengineApiKey" in loaded, false);

    const raw = await readFile(path.join(dataDir, "config", "settings.json"), "utf8");
    assert.equal(raw.includes("secret"), false);
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("saveUploadedFiles stores product images with safe unique names", async () => {
  const dataDir = await makeFixture();
  try {
    const pngBytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=", "base64");
    const dataUrl = `data:image/png;base64,${pngBytes.toString("base64")}`;

    const result = await saveUploadedFiles(dataDir, "products", [
      { name: "../产品 图.png", dataUrl },
      { name: "../产品 图.png", dataUrl },
    ]);

    assert.deepEqual(result.saved.map((item) => item.relativePath), [
      "input/products/产品_图.png",
      "input/products/产品_图-2.png",
    ]);
    assert.deepEqual(await readFile(path.join(dataDir, "input", "products", "产品_图.png")), pngBytes);
    assert.deepEqual(await readFile(path.join(dataDir, "input", "products", "产品_图-2.png")), pngBytes);
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("saveUploadedFiles stores quality reference images in the quality reference folder", async () => {
  const dataDir = await makeFixture();
  try {
    const pngBytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=", "base64");
    const dataUrl = `data:image/png;base64,${pngBytes.toString("base64")}`;

    const result = await saveUploadedFiles(dataDir, "quality-references", [
      { name: "success.png", dataUrl },
    ]);

    assert.equal(result.saved[0].relativePath, "input/quality-references/success.png");
    assert.deepEqual(await readFile(path.join(dataDir, "input", "quality-references", "success.png")), pngBytes);
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("saveUploadedFiles rejects unsupported upload targets and file types", async () => {
  const dataDir = await makeFixture();
  try {
    await assert.rejects(
      () => saveUploadedFiles(dataDir, "misc", [{ name: "a.png", dataUrl: "data:image/png;base64,aW1hZ2U=" }]),
      /上传类型不正确/,
    );
    await assert.rejects(
      () => saveUploadedFiles(dataDir, "products", [{ name: "a.txt", dataUrl: "data:text/plain;base64,aW1hZ2U=" }]),
      /只支持/,
    );
    await assert.rejects(
      () => saveUploadedFiles(dataDir, "products", [{ name: "fake.png", dataUrl: "data:image/png;base64,aW1hZ2U=" }]),
      /不是有效图片/,
    );
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

test("getProviderStatus reports current provider readiness without exposing keys", () => {
  const status = getProviderStatus(
    {
      provider: "volcengine",
      volcengineApiKey: "volc-secret",
      openaiApiKey: "",
    },
    { provider: "openai" },
  );

  assert.equal(status.currentProvider, "openai");
  assert.equal(status.providers.volcengine.configured, true);
  assert.equal(status.providers.openai.configured, false);
  assert.equal(JSON.stringify(status).includes("secret"), false);
});
