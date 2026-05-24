import assert from "node:assert/strict";
import test from "node:test";

import { checkGeneratedDetails, buildRetryPrompt } from "../src/analysis/quality-checker.mjs";

test("checkGeneratedDetails reports missing required and unwanted generated details", () => {
  const result = checkGeneratedDetails({
    requiredDetails: ["smooth_seamless_fabric", "thin_straps", "wide_underband"],
    forbiddenDetails: ["lace", "decorative_bow"],
    generatedDescription: "smooth white wireless bra with thin straps, but lace was added along the neckline",
  });

  assert.equal(result.passed, false);
  assert.deepEqual(result.missing, ["wide_underband"]);
  assert.deepEqual(result.unwanted, ["lace"]);
});

test("checkGeneratedDetails passes when dynamic requirements are present and forbidden details are absent", () => {
  const result = checkGeneratedDetails({
    requiredDetails: ["base_color", "print", "smooth_seamless_fabric"],
    forbiddenDetails: ["lace", "decorative_bow"],
    generatedDescription: "white smooth seamless fabric with dotted blue bow print and a plain clean edge",
  });

  assert.equal(result.passed, true);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.unwanted, []);
});

test("buildRetryPrompt adds concise correction instructions", () => {
  const retryPrompt = buildRetryPrompt("base prompt", {
    missing: ["wide_underband"],
    unwanted: ["lace"],
  });

  assert.match(retryPrompt, /重点修正/);
  assert.match(retryPrompt, /wide_underband/);
  assert.match(retryPrompt, /lace/);
});
