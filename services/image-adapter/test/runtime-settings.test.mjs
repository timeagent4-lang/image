import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { loadRuntimeConfig } from "../src/runtime-settings.mjs";

test("loadRuntimeConfig applies safe admin settings without reading API keys from public settings", async () => {
  const fs = await import("node:fs/promises");
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "adapter-runtime-"));
  try {
    await mkdir(path.join(dataDir, "config"), { recursive: true });
    await writeFile(
      path.join(dataDir, "config", "settings.json"),
      JSON.stringify({
        provider: "openai",
        generateCountPerPair: 3,
        timeoutSeconds: 240,
        retryCount: 4,
        openaiApiKey: "must-not-be-used",
      }),
    );

    const config = await loadRuntimeConfig({
      dataDir,
      provider: "mock",
      generateCountPerPair: 1,
      timeoutSeconds: 180,
      retryCount: 2,
      openai: { apiKey: "", model: "gpt-image-1" },
      volcengine: { apiKey: "", model: "seedream" },
    });

    assert.equal(config.provider, "openai");
    assert.equal(config.generateCountPerPair, 3);
    assert.equal(config.timeoutSeconds, 240);
    assert.equal(config.retryCount, 4);
    assert.equal(config.openai.apiKey, "");
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});
