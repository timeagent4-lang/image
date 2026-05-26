import assert from "node:assert/strict";
import test from "node:test";

import { buildPromptForTask } from "../src/prompt-builder.mjs";

test("Chinese underwear prompts preserve brief-specific details without forcing lace", () => {
  const prompt = buildPromptForTask("基础提示", {
    productCategory: "briefs",
    productDescription: "无痕内裤，奶油色纯棉，平整包边，裤脚无蕾丝，无蝴蝶结",
    referenceDescription: "粉色包装静物图，4条内裤叠放展示，底部有中文卖点文字",
    replacementInstructions: "只替换4条内裤，背景、包装、文字和光影全部保持不变",
  }, { provider: "volcengine", route: "still_life" });

  assert.match(prompt, /严格电商换品/);
  assert.match(prompt, /参考图是最终母版/);
  assert.match(prompt, /内裤专项/);
  assert.match(prompt, /腰头/);
  assert.match(prompt, /裤脚/);
  assert.match(prompt, /裆部/);
  assert.match(prompt, /商品图中实际存在/);
  assert.match(prompt, /无蕾丝/);
  assert.doesNotMatch(prompt, /必须保留蕾丝/);
  assert.doesNotMatch(prompt, /添加蕾丝/);
});

test("Chinese bra prompts add bra structure constraints and keep model scenes stable", () => {
  const prompt = buildPromptForTask("基础提示", {
    productCategory: "bra",
    workflowMode: "model_worn",
    productDescription: "白色无钢圈内衣，蓝色小蝴蝶结印花，细肩带，V领蕾丝，下围平整",
    referenceDescription: "模特穿着内衣站在木纹墙前，人物姿态和脸部保持不变",
    replacementInstructions: "只替换模特身上的内衣区域",
  }, { provider: "volcengine", route: "model_worn" });

  assert.match(prompt, /内衣专项/);
  assert.match(prompt, /肩带/);
  assert.match(prompt, /杯型/);
  assert.match(prompt, /下围/);
  assert.match(prompt, /领口/);
  assert.match(prompt, /只替换模特身上的内衣区域/);
  assert.match(prompt, /不改变人物身份、姿态、脸部、皮肤、身材比例/);
});

test("Chinese prompts explicitly forbid merging multiple target garments", () => {
  const prompt = buildPromptForTask("基础提示", {
    productCategory: "bra",
    productDescription: "一件白色碎花内衣，可作为款式来源",
    referenceDescription: "参考图里有两件独立悬挂内衣",
    replacementInstructions: "保留两件内衣的位置和角度",
  }, { provider: "volcengine", route: "still_life" });

  assert.match(prompt, /两件独立/);
  assert.match(prompt, /不要把多个目标商品合并成一件/);
  assert.match(prompt, /商品图可以作为款式来源复制到每个目标位/);
});

test("English prompts carry the same reusable ecommerce replacement structure", () => {
  const prompt = buildPromptForTask("Base prompt", {
    productCategory: "briefs",
    productDescription: "six folded cotton briefs: navy floral, blue gingham, gray hearts, cream floral, white dots; white waist lace and black bows where present",
    referenceDescription: "pink ecommerce packaging still life with six folded briefs and bottom Chinese text",
    replacementInstructions: "keep six target positions and preserve bottom text",
  }, { provider: "openai", route: "still_life" });

  assert.match(prompt, /Strict ecommerce product replacement/);
  assert.match(prompt, /The reference image is the final master/);
  assert.match(prompt, /Underwear-specific constraints/);
  assert.match(prompt, /waistband/);
  assert.match(prompt, /leg openings/);
  assert.match(prompt, /crotch panel/);
  assert.match(prompt, /only when present in the product image/);
  assert.match(prompt, /keep six target positions/);
  assert.doesNotMatch(prompt, /must have lace/i);
});
