const DETAIL_PATTERNS = {
  base_color: /\b(white|black|navy|blue|gray|grey|pink|cream|beige|color)\b/i,
  print: /\b(print|printed|pattern|floral|dotted|dot|stripe|plaid|check|heart)\b/i,
  fabric_texture: /\b(cotton|fabric|texture|knit)\b/i,
  smooth_seamless_fabric: /\b(smooth|seamless|cooling)\b/i,
  waist_lace: /\b(waist lace|waistband lace|lace waistband)\b/i,
  leg_lace: /\b(leg lace|lace leg|lace opening|lace hem)\b/i,
  bow: /\b(bow)\b/i,
  decorative_bow: /\b(decorative bow|raised bow|attached bow)\b/i,
  folding_edges: /\b(fold|folded|folding|edge|edges)\b/i,
  thin_straps: /\b(thin straps?|shoulder straps?|straps?)\b/i,
  v_neckline: /\b(v[ -]?neck|neckline)\b/i,
  wide_underband: /\b(wide underband|underband|wide band|bottom band)\b/i,
  wireless_shape: /\b(wireless|no wire|soft cup|cup shape)\b/i,
  lace: /\b(lace|lacy)\b/i,
};

function detailPattern(detail) {
  return DETAIL_PATTERNS[detail] || new RegExp(detail.replaceAll("_", "[ _-]?"), "i");
}

export function checkGeneratedDetails({
  requiredDetails = [],
  forbiddenDetails = [],
  generatedDescription = "",
} = {}) {
  const missing = requiredDetails.filter((detail) => !detailPattern(detail).test(generatedDescription));
  const unwanted = forbiddenDetails.filter((detail) => detailPattern(detail).test(generatedDescription));

  return {
    passed: missing.length === 0 && unwanted.length === 0,
    missing,
    unwanted,
  };
}

export function buildRetryPrompt(prompt, qaResult) {
  const missing = qaResult.missing?.length ? `补齐缺失细节：${qaResult.missing.join(", ")}。` : "";
  const unwanted = qaResult.unwanted?.length ? `去掉错误新增细节：${qaResult.unwanted.join(", ")}。` : "";
  return `${prompt}\n\n重点修正：${missing}${unwanted}真实商品图没有的元素不要添加。`;
}
