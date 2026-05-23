import assert from "node:assert/strict";
import { rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { readConfig } from "../src/config.mjs";

test("readConfig loads .env values for local Node startup", async () => {
  const fs = await import("node:fs/promises");
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "review-config-"));
  const originalCwd = process.cwd();
  try {
    await writeFile(path.join(tempDir, ".env"), [
      "IMAGE_PROVIDER=volcengine",
      "ADMIN_PASSWORD=secret-admin",
      "VOLCENGINE_API_KEY=volc-key",
      "",
    ].join("\n"));
    process.chdir(tempDir);

    const config = readConfig({});

    assert.equal(config.provider, "volcengine");
    assert.equal(config.adminPassword, "secret-admin");
    assert.equal(config.volcengineApiKey, "volc-key");
  } finally {
    process.chdir(originalCwd);
    await rm(tempDir, { recursive: true, force: true });
  }
});
