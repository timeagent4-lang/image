# Generalized Garment Image Replacement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the current two-image replacement workflow into a generalized garment image workflow that supports underwear, bras, lingerie sets, flat-lay product images, model-worn references, optional successful-result references, and automated detail QA.

**Architecture:** Add a lightweight analysis layer before generation. The adapter will classify the scene, extract product details into JSON, select a prompt template by route, optionally include a quality reference image, then run post-generation QA and a bounded retry when key visual details are missing.

**Tech Stack:** Node.js ESM, built-in `node:test`, existing image-adapter HTTP service, existing review-web vanilla frontend, Volcengine/Seedream provider, reserved OpenAI image provider.

---

## File Structure

- Modify: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\task-store.mjs`
  - Add optional `qualityReference` path and `workflowMode` metadata to tasks.
- Modify: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\generator.mjs`
  - Orchestrate analysis, route selection, generation, QA, and one retry.
- Create: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\analysis\scene-analyzer.mjs`
  - Produce deterministic JSON summaries for product, reference, and optional quality reference.
- Create: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\analysis\prompt-router.mjs`
  - Select prompt family: `still_life`, `model_worn`, `flat_lay`, `packaging`, or `mixed`.
- Create: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\analysis\quality-checker.mjs`
  - Score generated image against extracted product requirements.
- Modify: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\providers\volcengine.mjs`
  - Accept optional quality reference image and per-call prompt.
- Modify: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\providers\openai.mjs`
  - Keep multi-image support aligned with product, reference, and quality reference.
- Modify: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\prompts.mjs`
  - Support prompt template selection by provider and route.
- Create: `D:\code\n8n-image-workflow-delivery\prompts\volcengine_still_life.zh.txt`
- Create: `D:\code\n8n-image-workflow-delivery\prompts\volcengine_model_worn.zh.txt`
- Create: `D:\code\n8n-image-workflow-delivery\prompts\openai_still_life.en.txt`
- Create: `D:\code\n8n-image-workflow-delivery\prompts\openai_model_worn.en.txt`
- Modify: `D:\code\n8n-image-workflow-delivery\services\review-web\src\server.mjs`
  - Allow upload role `quality-reference`.
- Modify: `D:\code\n8n-image-workflow-delivery\services\review-web\public\index.html`
  - Add optional “效果参考图” upload card and mode selector.
- Modify: `D:\code\n8n-image-workflow-delivery\services\review-web\public\app.js`
  - Pass selected mode and optional quality reference into generation tasks.
- Modify: `D:\code\n8n-image-workflow-delivery\services\review-web\public\styles.css`
  - Fit the third upload slot without expanding the page.
- Add tests under:
  - `D:\code\n8n-image-workflow-delivery\services\image-adapter\test\analysis.test.mjs`
  - `D:\code\n8n-image-workflow-delivery\services\image-adapter\test\prompt-router.test.mjs`
  - `D:\code\n8n-image-workflow-delivery\services\image-adapter\test\quality-checker.test.mjs`
  - Extend existing `generator.test.mjs`, `task-store.test.mjs`, and review-web tests.

---

### Task 1: Extend Task Metadata

**Files:**
- Modify: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\task-store.mjs`
- Test: `D:\code\n8n-image-workflow-delivery\services\image-adapter\test\task-store.test.mjs`

- [ ] **Step 1: Write failing tests**

Add tests that create a task with:

```js
{
  product: "input/products/product.png",
  reference: "input/references/reference.png",
  qualityReference: "input/quality-references/success.png",
  workflowMode: "auto"
}
```

Expected assertions:

```js
assert.equal(task.qualityReference, "input/quality-references/success.png");
assert.equal(task.workflowMode, "auto");
```

- [ ] **Step 2: Run focused test**

Run:

```powershell
cd D:\code\n8n-image-workflow-delivery
node --test services/image-adapter/test/task-store.test.mjs
```

Expected: FAIL because `qualityReference` and `workflowMode` are not preserved.

- [ ] **Step 3: Implement metadata preservation**

Update task creation so optional metadata is copied when present and defaults to:

```js
qualityReference: null
workflowMode: "auto"
```

- [ ] **Step 4: Verify and commit**

Run:

```powershell
node --test services/image-adapter/test/task-store.test.mjs
```

Commit:

```powershell
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery add services/image-adapter/src/task-store.mjs services/image-adapter/test/task-store.test.mjs
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery commit -m "feat: store garment workflow metadata"
```

---

### Task 2: Add Scene Analysis Layer

**Files:**
- Create: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\analysis\scene-analyzer.mjs`
- Test: `D:\code\n8n-image-workflow-delivery\services\image-adapter\test\analysis.test.mjs`

- [ ] **Step 1: Write failing tests**

Test deterministic extraction from fixture descriptions:

```js
const analysis = analyzeSceneText({
  productDescription: "navy cotton briefs with white lace leg openings and black bow",
  referenceDescription: "pink still life packaging background with folded garments"
});

assert.equal(analysis.product.category, "briefs");
assert.equal(analysis.reference.sceneType, "still_life");
assert.deepEqual(analysis.product.mustPreserve, [
  "base_color",
  "print",
  "fabric_texture",
  "waist_lace",
  "leg_lace",
  "bow",
  "folding_edges"
]);
```

- [ ] **Step 1b: Write no-lace product tests**

Add a second product case so the analyzer does not hard-code lace or bows:

```js
const seamlessBra = analyzeSceneText({
  productDescription: "seamless wireless bra, white smooth cooling fabric, thin straps, dotted blue bow print, soft V neckline, wide underband, no lace, no decorative bow",
  referenceDescription: "model wearing a bra against a wood wall"
});

assert.equal(seamlessBra.product.category, "bra");
assert.equal(seamlessBra.reference.sceneType, "model_worn");
assert.deepEqual(seamlessBra.product.mustPreserve, [
  "base_color",
  "print",
  "smooth_seamless_fabric",
  "thin_straps",
  "v_neckline",
  "wide_underband",
  "wireless_shape"
]);
assert.equal(seamlessBra.product.hasLace, false);
assert.equal(seamlessBra.product.hasDecorativeBow, false);
```

- [ ] **Step 2: Run focused test**

```powershell
node --test services/image-adapter/test/analysis.test.mjs
```

Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement minimal analyzer**

Create pure functions:

```js
export function analyzeSceneText({ productDescription = "", referenceDescription = "", qualityReferenceDescription = "" }) {
  return {
    product: analyzeProduct(productDescription),
    reference: analyzeReference(referenceDescription),
    qualityReference: qualityReferenceDescription ? analyzeQualityReference(qualityReferenceDescription) : null
  };
}
```

Keep this first implementation deterministic and testable. Do not call external vision APIs yet. The first production version can build prompt JSON from known task metadata and route-specific safety rules.

- [ ] **Step 4: Verify and commit**

```powershell
node --test services/image-adapter/test/analysis.test.mjs
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery add services/image-adapter/src/analysis/scene-analyzer.mjs services/image-adapter/test/analysis.test.mjs
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery commit -m "feat: add garment scene analysis"
```

---

### Task 3: Add Prompt Routing

**Files:**
- Create: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\analysis\prompt-router.mjs`
- Modify: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\prompts.mjs`
- Test: `D:\code\n8n-image-workflow-delivery\services\image-adapter\test\prompt-router.test.mjs`

- [ ] **Step 1: Write failing tests**

Cases:

```js
assert.equal(selectRoute({ workflowMode: "auto", referenceSceneType: "still_life" }), "still_life");
assert.equal(selectRoute({ workflowMode: "model_worn", referenceSceneType: "still_life" }), "model_worn");
assert.equal(promptFileForProvider("volcengine", "still_life"), "volcengine_still_life.zh.txt");
assert.equal(promptFileForProvider("openai", "model_worn"), "openai_model_worn.en.txt");
```

- [ ] **Step 2: Run focused test**

```powershell
node --test services/image-adapter/test/prompt-router.test.mjs
```

Expected: FAIL because route-aware prompt selection does not exist.

- [ ] **Step 3: Implement routing**

Rules:

```js
const ALLOWED_ROUTES = new Set(["auto", "still_life", "model_worn", "flat_lay", "packaging", "mixed"]);
```

Auto mode maps:

- `model_worn` reference scene -> `model_worn`
- `still_life`, `flat_lay`, `packaging`, `mixed` -> matching safe static route
- unknown -> `still_life`

- [ ] **Step 4: Verify and commit**

```powershell
node --test services/image-adapter/test/prompt-router.test.mjs services/image-adapter/test/generator.test.mjs
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery add services/image-adapter/src/analysis/prompt-router.mjs services/image-adapter/src/prompts.mjs services/image-adapter/test/prompt-router.test.mjs
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery commit -m "feat: route garment prompts by scene"
```

---

### Task 4: Add Safe Prompt Templates

**Files:**
- Create: `D:\code\n8n-image-workflow-delivery\prompts\volcengine_still_life.zh.txt`
- Create: `D:\code\n8n-image-workflow-delivery\prompts\volcengine_model_worn.zh.txt`
- Create: `D:\code\n8n-image-workflow-delivery\prompts\openai_still_life.en.txt`
- Create: `D:\code\n8n-image-workflow-delivery\prompts\openai_model_worn.en.txt`
- Test: `D:\code\n8n-image-workflow-delivery\services\image-adapter\test\prompt-router.test.mjs`

- [ ] **Step 1: Write failing tests**

Assert prompt files exist and include required safety phrases. Do not require lace-specific phrases globally because many products are seamless or plain:

```js
assert.match(stillLifePrompt, /静物商品图/);
assert.match(stillLifePrompt, /真实商品外观/);
assert.match(stillLifePrompt, /按商品识别结果保留真实细节/);
assert.match(stillLifePrompt, /不要添加商品图中不存在的蕾丝、蝴蝶结、花边或装饰/);
assert.match(modelWornPrompt, /只替换服饰区域/);
assert.match(modelWornPrompt, /不改变人物身份/);
assert.match(modelWornPrompt, /保留肩带、杯型、下围、领口、面料和印花等商品真实结构/);
```

- [ ] **Step 2: Run focused test**

```powershell
node --test services/image-adapter/test/prompt-router.test.mjs
```

Expected: FAIL because new files do not exist.

- [ ] **Step 3: Add prompts**

Still-life prompt must say:

- Use product image as the source of truth for detected color, print, fabric, structure, decoration, fold, and edge detail.
- Use reference image as composition, lighting, background, and placement.
- Optional quality reference controls detail density and commercial finish, not product identity.
- Generate only still product imagery.
- Avoid people, body, skin, wearing scenes, adult/sexy framing, extra text, watermark, and unrelated products.
- Never add lace, bows, floral print, text, padding, straps, or other decorations unless they are detected from the product image.

Model-worn prompt must say:

- Preserve model pose, face, identity, body shape, background, and lighting.
- Replace only the garment area.
- Product appearance is source of truth.
- Preserve only the product's detected structures, such as shoulder straps, cup shape, neckline, underband, waistband, leg opening, lace, seamless edges, plain fabric, print, or decorative bow.
- Do not invent missing decoration. A seamless product should remain seamless; a plain product should remain plain.
- Avoid changing body exposure, sexualized pose, age, identity, or skin.

- [ ] **Step 4: Verify and commit**

```powershell
node --test services/image-adapter/test/prompt-router.test.mjs
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery add prompts services/image-adapter/test/prompt-router.test.mjs
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery commit -m "feat: add routed garment prompts"
```

---

### Task 5: Support Optional Quality Reference in Providers

**Files:**
- Modify: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\providers\volcengine.mjs`
- Modify: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\providers\openai.mjs`
- Test: `D:\code\n8n-image-workflow-delivery\services\image-adapter\test\generator.test.mjs`

- [ ] **Step 1: Write failing tests**

Mock fetch and assert image order:

```js
assert.deepEqual(body.image.length, 3);
assert.match(body.prompt, /效果参考/);
```

For OpenAI:

```js
assert.equal(formImages.length, 3);
```

- [ ] **Step 2: Run focused test**

```powershell
node --test services/image-adapter/test/generator.test.mjs
```

Expected: FAIL because providers only send product and reference images.

- [ ] **Step 3: Implement optional image attachment**

Use image order:

1. reference image
2. product image
3. optional quality reference image

Never require the third image. Generation must behave exactly as today when `qualityReference` is null.

- [ ] **Step 4: Verify and commit**

```powershell
node --test services/image-adapter/test/generator.test.mjs
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery add services/image-adapter/src/providers/volcengine.mjs services/image-adapter/src/providers/openai.mjs services/image-adapter/test/generator.test.mjs
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery commit -m "feat: pass optional quality reference to image providers"
```

---

### Task 6: Add Generation QA and One Retry

**Files:**
- Create: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\analysis\quality-checker.mjs`
- Modify: `D:\code\n8n-image-workflow-delivery\services\image-adapter\src\generator.mjs`
- Test: `D:\code\n8n-image-workflow-delivery\services\image-adapter\test\quality-checker.test.mjs`
- Test: `D:\code\n8n-image-workflow-delivery\services\image-adapter\test\generator.test.mjs`

- [ ] **Step 1: Write failing tests**

Quality checker:

```js
const result = checkGeneratedDetails({
  requiredDetails: ["smooth_seamless_fabric", "thin_straps", "wide_underband"],
  forbiddenDetails: ["lace", "decorative_bow"],
  generatedDescription: "smooth white wireless bra with thin straps, but lace was added along the neckline"
});

assert.equal(result.passed, false);
assert.deepEqual(result.missing, ["wide_underband"]);
assert.deepEqual(result.unwanted, ["lace"]);
```

Generator retry:

```js
assert.equal(providerCalls.length, 2);
assert.match(providerCalls[1].prompt, /重点修正/);
```

- [ ] **Step 2: Run focused tests**

```powershell
node --test services/image-adapter/test/quality-checker.test.mjs services/image-adapter/test/generator.test.mjs
```

Expected: FAIL because QA and retry do not exist.

- [ ] **Step 3: Implement bounded QA**

First version uses deterministic metadata checks and provider response metadata when available. It must:

- Never retry more than once.
- Store QA result in task version metadata.
- Retry only when required details are missing.
- Retry when unwanted details appear, for example adding lace to a seamless product.
- Keep provider safety errors visible instead of hiding them.

- [ ] **Step 4: Verify and commit**

```powershell
node --test services/image-adapter/test/quality-checker.test.mjs services/image-adapter/test/generator.test.mjs
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery add services/image-adapter/src/analysis/quality-checker.mjs services/image-adapter/src/generator.mjs services/image-adapter/test/quality-checker.test.mjs services/image-adapter/test/generator.test.mjs
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery commit -m "feat: add garment detail QA retry"
```

---

### Task 7: Add Review UI Controls

**Files:**
- Modify: `D:\code\n8n-image-workflow-delivery\services\review-web\src\server.mjs`
- Modify: `D:\code\n8n-image-workflow-delivery\services\review-web\public\index.html`
- Modify: `D:\code\n8n-image-workflow-delivery\services\review-web\public\app.js`
- Modify: `D:\code\n8n-image-workflow-delivery\services\review-web\public\styles.css`
- Test: `D:\code\n8n-image-workflow-delivery\services\review-web\test\review-store.test.mjs`
- Test: `D:\code\n8n-image-workflow-delivery\services\review-web\test\ui-css.test.mjs`

- [ ] **Step 1: Write failing tests**

Server upload:

```js
assert.equal(resolveUploadRole("quality-reference"), "input/quality-references");
```

UI CSS:

```js
assert.match(css, /\.upload-grid/);
assert.match(css, /grid-template-columns/);
```

- [ ] **Step 2: Run focused tests**

```powershell
node --test services/review-web/test/*.test.mjs
```

Expected: FAIL because the new role and UI affordances do not exist.

- [ ] **Step 3: Implement UI**

Add:

- Third upload card labeled `效果参考图`.
- Mode selector with `自动识别`, `静物商品图`, `模特穿着图`.
- Small helper text: `效果参考只控制成片风格和细节标准，真实商品以商品图为准。`
- Do not enlarge the top area. Use compact three-column upload cards.

- [ ] **Step 4: Verify and commit**

```powershell
node --test services/review-web/test/*.test.mjs
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery add services/review-web/src/server.mjs services/review-web/public/index.html services/review-web/public/app.js services/review-web/public/styles.css services/review-web/test
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery commit -m "feat: add quality reference review controls"
```

---

### Task 8: End-to-End Verification

**Files:**
- Modify if needed: `D:\code\n8n-image-workflow-delivery\README.md`

- [ ] **Step 1: Run all automated tests**

```powershell
cd D:\code\n8n-image-workflow-delivery
node --test services/image-adapter/test/*.test.mjs services/review-web/test/*.test.mjs
```

Expected: all tests pass.

- [ ] **Step 2: Start local services**

```powershell
cd D:\code\n8n-image-workflow-delivery
Start-Process -WindowStyle Hidden powershell -ArgumentList '-NoProfile','-Command','cd D:\code\n8n-image-workflow-delivery; node services/image-adapter/src/server.mjs'
Start-Process -WindowStyle Hidden powershell -ArgumentList '-NoProfile','-Command','cd D:\code\n8n-image-workflow-delivery; node services/review-web/src/server.mjs'
```

- [ ] **Step 3: Browser acceptance**

Open:

```text
http://localhost:8080
```

Verify:

- Upload product image.
- Upload reference image.
- Upload optional quality reference image.
- Select `自动识别`.
- Click `扫描并生成`.
- Confirm product image, reference image, and generated image all render.
- Confirm task metadata shows route and QA result.
- For a model-worn reference, confirm route changes to `model_worn`.

- [ ] **Step 4: Commit docs**

If README changes were needed:

```powershell
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery add README.md
git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery commit -m "docs: document generalized garment workflow"
```

---

## Self-Review

- The plan covers optional successful-result references, underwear and bra generalization, seamless/no-lace products, static product scenes, model-worn scenes, provider prompt routing, and QA retry.
- The first version avoids adding a new paid vision-analysis provider. It creates a deterministic analysis boundary now, so a real multimodal analyzer can be plugged in later without rewriting generation.
- Prompt safety is explicit: static prompts avoid people and body terms; model-worn prompts preserve identity and replace only garment regions.
- Product details are dynamic. Lace, bows, waist lace, leg lace, straps, cup shape, underband, seamless edges, and plain fabric are preserved only when detected from the product image, and missing decorations must not be invented.
- The OpenAI provider remains optional and uses the existing API key configuration path.
