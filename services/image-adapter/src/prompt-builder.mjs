const CATEGORY_ALIASES = {
  briefs: ["briefs", "panties", "underwear", "内裤", "三角裤", "平角裤", "无痕裤"],
  bra: ["bra", "bralette", "lingerie", "内衣", "文胸", "胸罩", "吊带", "杯型", "下围"],
};

function hasAny(text, terms) {
  const normalized = String(text || "").toLowerCase();
  return terms.some((term) => normalized.includes(term.toLowerCase()));
}

function detectCategory(task = {}) {
  const explicit = task.productCategory || task.garmentType || task.analysis?.product?.category;
  if (explicit === "briefs" || explicit === "bra") {
    return explicit;
  }

  const text = [
    task.productDescription,
    task.referenceDescription,
    task.replacementInstructions,
  ].filter(Boolean).join("\n");

  if (hasAny(text, CATEGORY_ALIASES.briefs)) {
    return "briefs";
  }
  if (hasAny(text, CATEGORY_ALIASES.bra)) {
    return "bra";
  }
  return "garment";
}

function isEnglish({ provider, language } = {}) {
  return language === "en" || provider === "openai";
}

function hasNoLaceSignal(task = {}) {
  return /无蕾丝|不要蕾丝|没有蕾丝|no lace|without lace/i.test([
    task.productDescription,
    task.replacementInstructions,
  ].filter(Boolean).join("\n"));
}

function buildChineseBlocks(task, category, route) {
  const blocks = [
    "可复用换品方法：严格电商换品，不是自由生成，不是重新设计，不是重构场景。",
    "参考图是最终母版：背景、包装、道具、文字区域、构图、相机角度、透视关系、摆放位置、遮挡关系、光影、阴影、亮度、色温和曝光都尽量保持不变。只替换参考图中的商品本体。",
    "数量和目标位必须锁定：参考图里有几件独立商品，最终图就保留几件独立商品；不要把多个目标商品合并成一件，也不要把一件目标商品拆成多件。商品图可以作为款式来源复制到每个目标位，但目标位数量、位置、角度和遮挡关系必须跟参考图一致。",
    "商品图是唯一真实外观来源：颜色、印花、纹路、棉质/针织/光滑面料质感、版型结构、折叠层次、边缘厚度、装饰和小配件都以商品图为准，且仅在商品图中实际存在时保留。",
  ];

  if (category === "briefs") {
    blocks.push(
      "内裤专项：重点保持腰头、裤脚、裆部、侧边、包边/无痕边、折叠厚度、开口弧度、蕾丝、蝴蝶结、印花密度和面料颗粒感。裤脚形态必须跟参考图中的目标姿态匹配，不要把折叠内裤展开或改成另一种裤型。",
    );
  } else if (category === "bra") {
    blocks.push(
      "内衣专项：重点保持肩带、杯型、下围、领口、侧翼、无钢圈/有钢圈结构、蕾丝边、面料弹性、印花位置和穿着/悬挂/折叠形态。不要把软杯改硬杯，不要改变肩带数量、杯型弧度或下围位置。",
    );
  } else {
    blocks.push(
      "服饰专项：按商品图保留真实版型、边缘、开口、折叠、装饰和面料差异；没有出现在商品图里的结构或装饰不要新增。",
    );
  }

  if (route === "model_worn" || task.workflowMode === "model_worn") {
    blocks.push("模特图限制：只替换模特身上的服饰区域，不改变人物身份、姿态、脸部、皮肤、身材比例、发型、手臂位置、背景和文字。");
  }

  if (hasNoLaceSignal(task)) {
    blocks.push("商品明确为无蕾丝时，所有相关边缘保持无蕾丝和平整包边，禁止新增花边、网纱或蕾丝质感。");
  }

  blocks.push(
    "多件或多色套装：每一件都要保留各自颜色、印花、纹路和面料差异，不要平均成同一种白色、米色或纯色，不要增加、减少或复制商品数量。",
    "画质要求：商业产品摄影质感，清晰对焦，边缘干净，面料纹理和印花可辨；不要出现 AI 变形、局部融化、过亮过暗、背景重绘、额外文字、水印或无关物体。",
  );

  return blocks;
}

function buildEnglishBlocks(task, category, route) {
  const blocks = [
    "Reusable replacement method: Strict ecommerce product replacement, not free generation, not redesign, and not scene reconstruction.",
    "The reference image is the final master: keep the background, packaging, props, text regions, composition, camera angle, perspective, product placement, occlusion, lighting, shadows, brightness, color temperature, and exposure as unchanged as possible. Replace only the product body.",
    "Lock the number and target slots: if the reference image has multiple separate product targets, the final image must keep the same separate targets. Do not merge multiple target products into one product, and do not split one target product into multiple products. The product image may be used as the style source for each target slot, but target count, position, angle, and occlusion must match the reference image.",
    "The product image is the only source of truth for the real product appearance. Preserve colors, prints, weave, cotton/knit/smooth fabric texture, garment structure, folded layers, edge thickness, decorations, and small accessories only when present in the product image.",
  ];

  if (category === "briefs") {
    blocks.push(
      "Underwear-specific constraints: preserve the waistband, leg openings, crotch panel, side edges, bound or seamless hems, folded thickness, opening curves, lace, bows, print density, and cotton texture. Match the target pose in the reference image and do not unfold folded briefs or change them into a different underwear cut.",
    );
  } else if (category === "bra") {
    blocks.push(
      "Bra-specific constraints: preserve straps, cup shape, underband, neckline, side wings, wired or wireless structure, lace trim, elastic fabric, print placement, and worn/hanging/folded form. Do not turn soft cups into hard cups or change strap count, cup curvature, or underband position.",
    );
  } else {
    blocks.push(
      "Garment-specific constraints: preserve the real structure, edges, openings, folds, decorations, and fabric differences from the product image. Do not introduce structures or decorations that are absent from the product image.",
    );
  }

  if (route === "model_worn" || task.workflowMode === "model_worn") {
    blocks.push("Model-worn constraint: replace only the garment area on the model. Do not change identity, pose, face, skin, body proportions, hair, arm positions, background, or text.");
  }

  if (hasNoLaceSignal(task)) {
    blocks.push("When the product is explicitly lace-free, keep all related edges lace-free with clean binding or seamless hems. Do not introduce ruffles, mesh, or lace texture.");
  }

  blocks.push(
    "Multi-item or multi-color sets: preserve the distinct colors, prints, textures, and fabric differences for each item. Do not average them into all-white, beige, or plain variants, and do not add, remove, or duplicate products.",
    "Quality requirements: commercial product photography, sharp focus, clean edges, visible fabric texture and readable print details. Avoid AI deformation, melted details, over-brightening, darkening, background repainting, extra text, watermarks, or unrelated objects.",
  );

  return blocks;
}

function buildRecognitionNotes(task, english) {
  const labels = english
    ? {
        heading: "Task-specific recognition notes:",
        product: "Product image recognition",
        reference: "Reference image recognition",
        replacement: "Replacement instructions",
      }
    : {
        heading: "任务补充识别信息：",
        product: "商品图识别",
        reference: "参考图识别",
        replacement: "替换要求",
      };

  const notes = [
    task.productDescription ? `- ${labels.product}：${task.productDescription}` : null,
    task.referenceDescription ? `- ${labels.reference}：${task.referenceDescription}` : null,
    task.replacementInstructions ? `- ${labels.replacement}：${task.replacementInstructions}` : null,
  ].filter(Boolean);

  return notes.length ? `\n\n${labels.heading}\n${notes.join("\n")}` : "";
}

export function buildPromptForTask(basePrompt, task = {}, options = {}) {
  const english = isEnglish(options);
  const category = detectCategory(task);
  const route = options.route || task.workflowMode || "still_life";
  const methodBlocks = english
    ? buildEnglishBlocks(task, category, route)
    : buildChineseBlocks(task, category, route);
  const notes = buildRecognitionNotes(task, english);

  return `${basePrompt}\n\n${methodBlocks.join("\n")}${notes}`;
}
