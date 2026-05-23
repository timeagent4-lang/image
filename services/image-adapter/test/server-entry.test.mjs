import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import { isMainModule } from "../src/server.mjs";

test("isMainModule recognizes Windows and file URL entrypoints", () => {
  const entryPath = path.resolve("services/image-adapter/src/server.mjs");

  assert.equal(isMainModule(pathToFileURL(entryPath).href, entryPath), true);
  assert.equal(isMainModule(pathToFileURL(entryPath).href, entryPath.replaceAll("\\", "/")), true);
  assert.equal(isMainModule(pathToFileURL(entryPath).href, path.resolve("other.mjs")), false);
});
