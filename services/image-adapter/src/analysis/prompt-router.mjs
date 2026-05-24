const ROUTES = new Set(["still_life", "model_worn", "flat_lay", "packaging", "mixed"]);

export function selectRoute({ workflowMode = "auto", referenceSceneType = "unknown" } = {}) {
  if (ROUTES.has(workflowMode)) {
    return workflowMode;
  }

  if (ROUTES.has(referenceSceneType)) {
    return referenceSceneType;
  }

  return "still_life";
}
