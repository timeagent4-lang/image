const CATEGORY_PATTERNS = [
  ["bra", /\b(bra|bralette|wireless|cup|underband)\b/i],
  ["briefs", /\b(briefs|panties|underwear|waistband|leg openings?)\b/i],
  ["sleepwear", /\b(sleepwear|pajamas|nightdress|robe)\b/i],
];

function includesAny(text, patterns) {
  return patterns.some((pattern) => pattern.test(text));
}

function hasNegated(text, wordPattern) {
  return new RegExp(`\\b(no|without)\\s+${wordPattern}`, "i").test(text);
}

function pushUnique(items, value) {
  if (!items.includes(value)) {
    items.push(value);
  }
}

function detectCategory(text) {
  for (const [category, pattern] of CATEGORY_PATTERNS) {
    if (pattern.test(text)) {
      return category;
    }
  }
  return "unknown";
}

function analyzeProduct(productDescription) {
  const text = productDescription.toLowerCase();
  const hasLace = includesAny(text, [/\blace\b/]) && !hasNegated(text, "lace");
  const hasDecorativeBow = includesAny(text, [/\bbow\b/]) && !hasNegated(text, "decorative\\s+bow");
  const mustPreserve = [];

  if (includesAny(text, [/\b(white|black|navy|blue|gray|grey|pink|cream|beige|color)\b/])) {
    pushUnique(mustPreserve, "base_color");
  }
  if (includesAny(text, [/\b(print|printed|pattern|floral|dotted|dot|stripe|plaid|check|heart)\b/])) {
    pushUnique(mustPreserve, "print");
  }
  if (includesAny(text, [/\b(cotton|fabric|texture|knit)\b/]) && !includesAny(text, [/\b(smooth|seamless|cooling)\b/])) {
    pushUnique(mustPreserve, "fabric_texture");
  }
  if (includesAny(text, [/\b(smooth|seamless|cooling)\b/])) {
    pushUnique(mustPreserve, "smooth_seamless_fabric");
  }
  if (hasLace && includesAny(text, [/\bwaist lace|waistband lace|waist\b/])) {
    pushUnique(mustPreserve, "waist_lace");
  }
  if (hasLace && includesAny(text, [/\bleg openings?|leg lace|hem lace\b/])) {
    pushUnique(mustPreserve, "leg_lace");
  }
  if (hasDecorativeBow) {
    pushUnique(mustPreserve, "bow");
  }
  if (includesAny(text, [/\bfold|folded|folding|edge|edges\b/])) {
    pushUnique(mustPreserve, "folding_edges");
  }
  if (includesAny(text, [/\bthin straps?|shoulder straps?|straps?\b/])) {
    pushUnique(mustPreserve, "thin_straps");
  }
  if (includesAny(text, [/\bv[ -]?neck|neckline\b/])) {
    pushUnique(mustPreserve, "v_neckline");
  }
  if (includesAny(text, [/\bunderband|wide band|bottom band\b/])) {
    pushUnique(mustPreserve, "wide_underband");
  }
  if (includesAny(text, [/\bwireless|no wire|soft cup|cup shape\b/])) {
    pushUnique(mustPreserve, "wireless_shape");
  }

  return {
    category: detectCategory(text),
    mustPreserve,
    hasLace,
    hasDecorativeBow,
  };
}

function analyzeReference(referenceDescription) {
  const text = referenceDescription.toLowerCase();
  let sceneType = "unknown";

  if (includesAny(text, [/\bmodel\b/, /\bwearing\b/, /\bbody\b/, /\bperson\b/])) {
    sceneType = "model_worn";
  } else if (includesAny(text, [/\bstill life\b/, /\bpackaging\b/, /\bfolded\b/, /\bshelf\b/])) {
    sceneType = "still_life";
  }

  return { sceneType };
}

function analyzeQualityReference(qualityReferenceDescription) {
  const text = qualityReferenceDescription.toLowerCase();
  const styleSignals = [];

  if (includesAny(text, [/\bcrisp\b/, /\bclear\b/, /\bedges?\b/])) {
    pushUnique(styleSignals, "crisp_edges");
  }
  if (includesAny(text, [/\becommerce\b/, /\bcommercial\b/, /\bclean\b/])) {
    pushUnique(styleSignals, "commercial_finish");
  }
  if (includesAny(text, [/\bpackage\b/, /\bpackaging\b/, /\blayout\b/])) {
    pushUnique(styleSignals, "packaging_layout");
  }

  return {
    purpose: "quality_guidance",
    styleSignals,
  };
}

export function analyzeSceneText({
  productDescription = "",
  referenceDescription = "",
  qualityReferenceDescription = "",
} = {}) {
  return {
    product: analyzeProduct(productDescription),
    reference: analyzeReference(referenceDescription),
    qualityReference: qualityReferenceDescription
      ? analyzeQualityReference(qualityReferenceDescription)
      : null,
  };
}
