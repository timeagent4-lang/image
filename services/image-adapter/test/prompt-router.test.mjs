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
  const openAiStillLifePrompt = await readFile(path.join(promptsDir, "openai_still_life.en.txt"), "utf8");
  const modelWornPrompt = await readFile(path.join(promptsDir, "volcengine_model_worn.zh.txt"), "utf8");

  assert.match(stillLifePrompt, /只替换参考图中的商品主体/);
  assert.match(stillLifePrompt, /商品数量、位置和遮挡关系必须与参考图一致/);
  assert.match(stillLifePrompt, /不要新增、删除或复制商品/);
  assert.match(stillLifePrompt, /不要改变背景、包装、文字区域、构图、相机角度、阴影、亮度、色温和曝光/);
  assert.match(stillLifePrompt, /仅在商品图中实际存在时保留/);
  assert.match(stillLifePrompt, /多件或多色商品/);
  assert.match(stillLifePrompt, /不要统一改成白色、米色或纯色/);
  assert.match(stillLifePrompt, /印花形状、大小、间距和密度/);
  assert.match(stillLifePrompt, /黑色蝴蝶结必须保持黑色/);
  assert.match(stillLifePrompt, /不要添加商品图中不存在的蕾丝、蝴蝶结、花边、印花、肩带、填充或装饰/);
  assert.match(stillLifePrompt, /不要把折叠商品展开/);
  assert.match(stillLifePrompt, /不要改变全图亮度/);
  assert.doesNotMatch(stillLifePrompt, /效果参考/);
  assert.match(openAiStillLifePrompt, /Replace only the product subject in the reference image/);
  assert.match(openAiStillLifePrompt, /The number, positions, and occlusion relationships of products must match the reference image/);
  assert.match(openAiStillLifePrompt, /Do not add, remove, or duplicate products/);
  assert.match(openAiStillLifePrompt, /Do not change the background, packaging, text regions, composition, camera angle, shadows, brightness, color temperature, or exposure/);
  assert.match(openAiStillLifePrompt, /only if they actually appear in the product image/);
  assert.match(openAiStillLifePrompt, /multi-item or multi-color product set/i);
  assert.match(openAiStillLifePrompt, /Do not simplify them into all-white, beige, or plain items/);
  assert.match(openAiStillLifePrompt, /print shapes, scale, spacing, and density/i);
  assert.match(openAiStillLifePrompt, /black bows must remain black/i);
  assert.doesNotMatch(openAiStillLifePrompt, /quality reference/i);
  assert.match(modelWornPrompt, /只替换服饰区域/);
  assert.match(modelWornPrompt, /不改变人物身份/);
  assert.match(modelWornPrompt, /保留肩带、杯型、下围、领口、面料和印花等商品真实结构/);
});
