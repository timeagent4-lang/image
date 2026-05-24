import assert from "node:assert/strict";
import test from "node:test";

import { analyzeSceneText } from "../src/analysis/scene-analyzer.mjs";

test("analyzeSceneText extracts lace brief product details", () => {
  const analysis = analyzeSceneText({
    productDescription: "navy cotton briefs with white lace leg openings, white waist lace, floral print, folded edges and black bow",
    referenceDescription: "pink still life packaging background with folded garments",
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
    "folding_edges",
  ]);
  assert.equal(analysis.product.hasLace, true);
  assert.equal(analysis.product.hasDecorativeBow, true);
});

test("analyzeSceneText does not invent lace or bows for seamless bras", () => {
  const seamlessBra = analyzeSceneText({
    productDescription: "seamless wireless bra, white smooth cooling fabric, thin straps, dotted blue bow print, soft V neckline, wide underband, no lace, no decorative bow",
    referenceDescription: "model wearing a bra against a wood wall",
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
    "wireless_shape",
  ]);
  assert.equal(seamlessBra.product.hasLace, false);
  assert.equal(seamlessBra.product.hasDecorativeBow, false);
});

test("analyzeSceneText summarizes optional quality references as style guidance only", () => {
  const analysis = analyzeSceneText({
    productDescription: "cotton briefs",
    referenceDescription: "folded products on a pink shelf",
    qualityReferenceDescription: "successful ecommerce image with crisp lace, clear product edges and clean package layout",
  });

  assert.equal(analysis.qualityReference?.purpose, "quality_guidance");
  assert.deepEqual(analysis.qualityReference?.styleSignals, ["crisp_edges", "commercial_finish", "packaging_layout"]);
});
