import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { createReviewServer } from "../src/server.mjs";

async function makeFixture() {
  const root = await import("node:fs/promises").then((fs) => fs.mkdtemp(path.join(os.tmpdir(), "review-prompts-")));
  const dataDir = path.join(root, "data");
  const promptsDir = path.join(root, "prompts");
  await mkdir(path.join(dataDir, "tasks"), { recursive: true });
  await mkdir(promptsDir, { recursive: true });
  await writeFile(path.join(promptsDir, "volcengine_still_life.zh.txt"), "active volc prompt");
  await writeFile(path.join(promptsDir, "openai_still_life.en.txt"), "active openai prompt");
  return { root, dataDir, promptsDir };
}

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

async function requestJson(port, pathName, options = {}) {
  const response = await fetch(`http://127.0.0.1:${port}${pathName}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  return { status: response.status, body: await response.json() };
}

test("/api/prompts reads and writes the active still-life generation prompts", async () => {
  const fixture = await makeFixture();
  const server = createReviewServer({
    dataDir: fixture.dataDir,
    promptsDir: fixture.promptsDir,
    adminPassword: "secret",
    adapterUrl: "http://127.0.0.1:1",
    provider: "mock",
  });

  try {
    const port = await listen(server);
    const loaded = await requestJson(port, "/api/prompts");

    assert.equal(loaded.status, 200);
    assert.equal(loaded.body.prompts.volcengine, "active volc prompt");
    assert.equal(loaded.body.prompts.openai, "active openai prompt");

    const saved = await requestJson(port, "/api/prompts", {
      method: "POST",
      body: JSON.stringify({
        password: "secret",
        prompts: {
          volcengine: "updated volc still life",
          openai: "updated openai still life",
        },
      }),
    });

    assert.equal(saved.status, 200);
    assert.equal(
      await readFile(path.join(fixture.promptsDir, "volcengine_still_life.zh.txt"), "utf8"),
      "updated volc still life",
    );
    assert.equal(
      await readFile(path.join(fixture.promptsDir, "openai_still_life.en.txt"), "utf8"),
      "updated openai still life",
    );
  } finally {
    await close(server);
    await rm(fixture.root, { recursive: true, force: true });
  }
});
