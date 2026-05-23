import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { readConfig } from "../src/config.mjs";

test("readConfig loads .env values for local Node startup", async () => {
  const tempDir = await mkdir(path.join(os.tmpdir(), "adapter-config-"), { recursive: true }).then(async () => {
    const fs = await import("node:fs/promises");
    return await fs.mkdtemp(path.join(os.tmpdir(), "adapter-config-"));
  });
  const originalCwd = process.cwd();
  try {
    await writeFile(path.join(tempDir, ".env"), [
      "IMAGE_PROVIDER=volcengine",
      "VOLCENGINE_API_KEY=volc-key",
      "VOLCENGINE_MODEL=doubao-test",
      "",
    ].join("\n"));
    process.chdir(tempDir);

    const config = readConfig({});

    assert.equal(config.provider, "volcengine");
    assert.equal(config.volcengine.apiKey, "volc-key");
    assert.equal(config.volcengine.model, "doubao-test");
  } finally {
    process.chdir(originalCwd);
    await rm(tempDir, { recursive: true, force: true });
  }
});
