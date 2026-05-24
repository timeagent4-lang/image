import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { selectRoute } from "../src/analysis/prompt-router.mjs";
import { promptFileForProvider } from "../src/prompts.mjs";

const repoRoot = path.resolve(import.meta.dirname, "..", "..", "..");
const promptsDir = path.join(repoRoot, "prompts");

test("selectRoute respects explicit workflow modes and safe auto defaults", () => {
  assert.equal(selectRoute({ workflowMode: "auto", referenceSceneType: "still_life" }), "still_life");
  assert.equal(selectRoute({ workflowMode: "model_worn", referenceSceneType: "still_life" }), "model_worn");
  assert.equal(selectRoute({ workflowMode: "auto", referenceSceneType: "model_worn" }), "model_worn");
  assert.equal(selectRoute({ workflowMode: "auto", referenceSceneType: "unknown" }), "still_life");
});

test("promptFileForProvider selects provider and route specific templates", () => {
  assert.equal(promptFileForProvider("volcengine", "still_life"), "volcengine_still_life.zh.txt");
  assert.equal(promptFileForProvider("volcengine", "model_worn"), "volcengine_model_worn.zh.txt");
  assert.equal(promptFileForProvider("openai", "still_life"), "openai_still_life.en.txt");
  assert.equal(promptFileForProvider("openai", "model_worn"), "openai_model_worn.en.txt");
  assert.equal(promptFileForProvider("mock", "still_life"), "volcengine_still_life.zh.txt");
});

test("routed prompt templates keep product details dynamic", async () => {
  const stillLifePrompt = await readFile(path.join(promptsDir, "volcengine_still_life.zh.txt"), "utf8");
  const modelWornPrompt = await readFile(path.join(promptsDir, "volcengine_model_worn.zh.txt"), "utf8");

  assert.match(stillLifePrompt, /静物商品图/);
  assert.match(stillLifePrompt, /真实商品外观/);
  assert.match(stillLifePrompt, /按商品识别结果保留真实细节/);
  assert.match(stillLifePrompt, /不要添加商品图中不存在的蕾丝、蝴蝶结、花边或装饰/);
  assert.match(stillLifePrompt, /保留参考图中的包装盒、广告版式和已有文字区域/);
  assert.match(stillLifePrompt, /参考图是折叠陈列时不要展开成穿着或平铺效果/);
  assert.match(modelWornPrompt, /只替换服饰区域/);
  assert.match(modelWornPrompt, /不改变人物身份/);
  assert.match(modelWornPrompt, /保留肩带、杯型、下围、领口、面料和印花等商品真实结构/);
});
