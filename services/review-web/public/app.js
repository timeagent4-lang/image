const state = {
  tasks: [],
  selectedId: null,
  status: "all",
  search: "",
  settings: {},
  providerStatus: null,
  prompts: { volcengine: "", openai: "" },
};

const el = {
  providerLine: document.querySelector("#providerLine"),
  countReview: document.querySelector("#countReview"),
  countFailed: document.querySelector("#countFailed"),
  countDone: document.querySelector("#countDone"),
  refreshButton: document.querySelector("#refreshButton"),
  scanButton: document.querySelector("#scanButton"),
  adminButton: document.querySelector("#adminButton"),
  uploadCards: document.querySelectorAll("[data-upload-target]"),
  productUploadInput: document.querySelector("#productUploadInput"),
  referenceUploadInput: document.querySelector("#referenceUploadInput"),
  qualityUploadInput: document.querySelector("#qualityUploadInput"),
  workflowModeSelect: document.querySelector("#workflowModeSelect"),
  uploadMessage: document.querySelector("#uploadMessage"),
  providerStatusBar: document.querySelector("#providerStatusBar"),
  statusFilters: document.querySelector("#statusFilters"),
  searchInput: document.querySelector("#searchInput"),
  taskList: document.querySelector("#taskList"),
  emptyState: document.querySelector("#emptyState"),
  compareGrid: document.querySelector("#compareGrid"),
  actionbar: document.querySelector("#actionbar"),
  productImage: document.querySelector("#productImage"),
  referenceImage: document.querySelector("#referenceImage"),
  outputImage: document.querySelector("#outputImage"),
  failureBox: document.querySelector("#failureBox"),
  detailStrip: document.querySelector("#detailStrip"),
  selectedTaskId: document.querySelector("#selectedTaskId"),
  selectedStatus: document.querySelector("#selectedStatus"),
  selectedVersion: document.querySelector("#selectedVersion"),
  selectedProvider: document.querySelector("#selectedProvider"),
  approveButton: document.querySelector("#approveButton"),
  rejectButton: document.querySelector("#rejectButton"),
  regenerateButton: document.querySelector("#regenerateButton"),
  retryButton: document.querySelector("#retryButton"),
  historyButton: document.querySelector("#historyButton"),
  zoomDialog: document.querySelector("#zoomDialog"),
  zoomImage: document.querySelector("#zoomImage"),
  closeZoomButton: document.querySelector("#closeZoomButton"),
  historyDrawer: document.querySelector("#historyDrawer"),
  historyList: document.querySelector("#historyList"),
  closeHistoryButton: document.querySelector("#closeHistoryButton"),
  adminDrawer: document.querySelector("#adminDrawer"),
  closeAdminButton: document.querySelector("#closeAdminButton"),
  adminPassword: document.querySelector("#adminPassword"),
  providerSelect: document.querySelector("#providerSelect"),
  generateCountInput: document.querySelector("#generateCountInput"),
  timeoutInput: document.querySelector("#timeoutInput"),
  retryInput: document.querySelector("#retryInput"),
  volcPrompt: document.querySelector("#volcPrompt"),
  openaiPrompt: document.querySelector("#openaiPrompt"),
  saveAdminButton: document.querySelector("#saveAdminButton"),
  adminMessage: document.querySelector("#adminMessage"),
  toast: document.querySelector("#toast"),
};

const statusLabels = {
  queued: "排队中",
  generating: "生成中",
  review: "待审核",
  approved: "已通过",
  rejected: "已废弃",
  failed: "失败",
};

function mediaUrl(relativePath) {
  return `/media/${encodeURIComponent(relativePath)}`;
}

function showToast(message) {
  el.toast.textContent = message;
  el.toast.hidden = false;
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    el.toast.hidden = true;
  }, 2600);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error?.message || "请求失败");
  }
  return payload;
}

function filteredTasks() {
  return state.tasks.filter((task) => {
    const matchesStatus = state.status === "all" || task.status === state.status;
    const haystack = `${task.id} ${task.product || ""} ${task.reference || ""}`.toLowerCase();
    return matchesStatus && haystack.includes(state.search.toLowerCase());
  });
}

function selectedTask() {
  return state.tasks.find((task) => task.id === state.selectedId) || filteredTasks()[0] || null;
}

function renderMetrics() {
  el.countReview.textContent = state.tasks.filter((task) => task.status === "review").length;
  el.countFailed.textContent = state.tasks.filter((task) => task.status === "failed").length;
  el.countDone.textContent = state.tasks.filter((task) => ["approved", "rejected"].includes(task.status)).length;
  el.providerLine.textContent = `模型：${state.settings.provider || "mock"}`;

  const provider = state.providerStatus?.providers?.[state.providerStatus.currentProvider || state.settings.provider];
  if (provider) {
    el.providerStatusBar.className = `provider-status ${provider.configured ? "ready" : "missing"}`;
    el.providerStatusBar.innerHTML = `<strong>${provider.label}</strong><span>${provider.message}</span>`;
  } else {
    el.providerStatusBar.className = "provider-status";
    el.providerStatusBar.textContent = "模型配置加载中";
  }
}

function renderTaskList() {
  const tasks = filteredTasks();
  el.taskList.innerHTML = "";

  if (tasks.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = "<p>当前筛选下没有任务</p>";
    el.taskList.append(empty);
    return;
  }

  for (const task of tasks) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `task-item ${task.id === state.selectedId ? "active" : ""}`;
    button.innerHTML = `
      <div class="task-title">${task.id}</div>
      <div class="task-meta">
        <span class="status-pill status-${task.status}">${statusLabels[task.status] || task.status}</span>
        <span>v${String(task.version || 0).padStart(2, "0")}</span>
      </div>
    `;
    button.addEventListener("click", () => {
      state.selectedId = task.id;
      render();
    });
    el.taskList.append(button);
  }
}

function setImage(image, relativePath) {
  if (relativePath) {
    image.src = mediaUrl(relativePath);
    image.hidden = false;
  } else {
    image.removeAttribute("src");
    image.hidden = true;
  }
}

function renderSelectedTask() {
  const task = selectedTask();
  if (task && !state.selectedId) {
    state.selectedId = task.id;
  }

  const hasTask = Boolean(task);
  el.emptyState.hidden = hasTask;
  el.compareGrid.hidden = !hasTask;
  el.actionbar.hidden = !hasTask;
  el.detailStrip.hidden = !hasTask;

  if (!task) return;

  setImage(el.productImage, task.product);
  setImage(el.referenceImage, task.reference);
  setImage(el.outputImage, task.currentOutput);

  el.selectedTaskId.textContent = task.id;
  el.selectedStatus.textContent = statusLabels[task.status] || task.status;
  el.selectedVersion.textContent = `v${String(task.version || 0).padStart(2, "0")}`;
  el.selectedProvider.textContent = task.provider || "-";

  el.failureBox.hidden = task.status !== "failed";
  el.failureBox.textContent = task.error ? `${task.error.code || "error"}：${task.error.message || "生成失败"}` : "";

  el.approveButton.disabled = task.status !== "review";
  el.rejectButton.disabled = task.status !== "review";
  el.retryButton.disabled = task.status !== "failed";
  el.regenerateButton.disabled = !["review", "approved", "rejected", "failed"].includes(task.status);
}

function renderHistory() {
  const task = selectedTask();
  el.historyList.innerHTML = "";
  for (const output of task?.outputs || []) {
    const item = document.createElement("div");
    item.className = "history-item";
    item.innerHTML = `<img src="${mediaUrl(output)}" alt="历史版本"><strong>${output}</strong>`;
    el.historyList.append(item);
  }
  if (!task?.outputs?.length) {
    el.historyList.innerHTML = "<p>这个任务还没有生成图。</p>";
  }
}

function renderAdmin() {
  el.providerSelect.value = state.settings.provider || "mock";
  el.generateCountInput.value = state.settings.generateCountPerPair || 1;
  el.timeoutInput.value = state.settings.timeoutSeconds || 180;
  el.retryInput.value = state.settings.retryCount || 2;
  el.volcPrompt.value = state.prompts.volcengine || "";
  el.openaiPrompt.value = state.prompts.openai || "";
}

function render() {
  renderMetrics();
  renderTaskList();
  renderSelectedTask();
  renderHistory();
  renderAdmin();
}

async function loadAll() {
  const [settings, prompts, tasks] = await Promise.all([
    api("/api/settings"),
    api("/api/prompts"),
    api("/api/tasks"),
  ]);
  state.settings = settings.settings || {};
  state.providerStatus = settings.providerStatus || null;
  state.prompts = prompts.prompts || state.prompts;
  state.tasks = tasks.tasks || [];
  if (!state.tasks.find((task) => task.id === state.selectedId)) {
    state.selectedId = state.tasks[0]?.id || null;
  }
  render();
}

async function taskAction(action, successMessage) {
  const task = selectedTask();
  if (!task) return;
  await api(`/api/tasks/${encodeURIComponent(task.id)}/${action}`, { method: "POST" });
  await loadAll();
  showToast(successMessage);
}

el.refreshButton.addEventListener("click", () => loadAll().then(() => showToast("已刷新")));
el.scanButton.addEventListener("click", async () => {
  el.scanButton.disabled = true;
  const originalLabel = el.scanButton.textContent;
  try {
    el.scanButton.textContent = "扫描素材中";
    const scan = await api("/api/scan", {
      method: "POST",
      body: JSON.stringify({ workflowMode: el.workflowModeSelect.value }),
    });
    el.scanButton.textContent = "生成图片中";
    const generated = await api("/api/generate", { method: "POST", body: JSON.stringify({ limit: Number(state.settings.generateCountPerPair || 1) }) });
    await loadAll();
    showToast(`已新增 ${scan.created?.length || 0} 个任务，生成 ${generated.results?.length || 0} 张`);
  } finally {
    el.scanButton.disabled = false;
    el.scanButton.textContent = originalLabel;
  }
});

function inputForTarget(target) {
  if (target === "products") return el.productUploadInput;
  if (target === "references") return el.referenceUploadInput;
  return el.qualityUploadInput;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result));
    reader.addEventListener("error", () => reject(new Error(`${file.name} 读取失败`)));
    reader.readAsDataURL(file);
  });
}

async function uploadFiles(target, fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;

  el.uploadMessage.textContent = `正在上传 ${files.length} 张图片...`;
  try {
    const payload = {
      target,
      files: await Promise.all(files.map(async (file) => ({
        name: file.name,
        dataUrl: await fileToDataUrl(file),
      }))),
    };
    const result = await api("/api/upload", { method: "POST", body: JSON.stringify(payload) });
    el.uploadMessage.textContent = `已上传 ${result.saved?.length || 0} 张，可点击扫描并生成。`;
    await loadAll();
    const labels = {
      products: "商品图已上传",
      references: "参考图已上传",
      "quality-references": "效果参考图已上传",
    };
    showToast(labels[target] || "图片已上传");
  } catch (error) {
    el.uploadMessage.textContent = error.message;
    showToast(error.message);
  }
}

for (const card of el.uploadCards) {
  const target = card.dataset.uploadTarget;
  const input = inputForTarget(target);
  card.addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    uploadFiles(target, input.files).finally(() => {
      input.value = "";
    });
  });
  card.addEventListener("dragover", (event) => {
    event.preventDefault();
    card.classList.add("dragging");
  });
  card.addEventListener("dragleave", () => card.classList.remove("dragging"));
  card.addEventListener("drop", (event) => {
    event.preventDefault();
    card.classList.remove("dragging");
    uploadFiles(target, event.dataTransfer.files);
  });
}

el.statusFilters.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-status]");
  if (!button) return;
  state.status = button.dataset.status;
  for (const item of el.statusFilters.querySelectorAll("button")) {
    item.classList.toggle("active", item === button);
  }
  state.selectedId = null;
  render();
});

el.searchInput.addEventListener("input", () => {
  state.search = el.searchInput.value;
  state.selectedId = null;
  render();
});

el.approveButton.addEventListener("click", () => taskAction("approve", "已通过"));
el.rejectButton.addEventListener("click", () => taskAction("reject", "已废弃"));
el.retryButton.addEventListener("click", () => taskAction("retry", "已重新排队"));
el.regenerateButton.addEventListener("click", () => taskAction("regenerate", "已重做并生成新版本"));

document.querySelectorAll("[data-zoom]").forEach((button) => {
  button.addEventListener("click", () => {
    const task = selectedTask();
    if (!task) return;
    const source = {
      product: task.product,
      reference: task.reference,
      output: task.currentOutput,
    }[button.dataset.zoom];
    if (!source) return;
    el.zoomImage.src = mediaUrl(source);
    el.zoomDialog.showModal();
  });
});

el.closeZoomButton.addEventListener("click", () => el.zoomDialog.close());
el.historyButton.addEventListener("click", () => el.historyDrawer.classList.add("open"));
el.closeHistoryButton.addEventListener("click", () => el.historyDrawer.classList.remove("open"));
el.adminButton.addEventListener("click", () => el.adminDrawer.classList.add("open"));
el.closeAdminButton.addEventListener("click", () => el.adminDrawer.classList.remove("open"));

el.saveAdminButton.addEventListener("click", async () => {
  el.adminMessage.textContent = "保存中";
  try {
    await api("/api/settings", {
      method: "POST",
      body: JSON.stringify({
        password: el.adminPassword.value,
        settings: {
          provider: el.providerSelect.value,
          generateCountPerPair: Number(el.generateCountInput.value),
          timeoutSeconds: Number(el.timeoutInput.value),
          retryCount: Number(el.retryInput.value),
        },
      }),
    });
    await api("/api/prompts", {
      method: "POST",
      body: JSON.stringify({
        password: el.adminPassword.value,
        prompts: {
          volcengine: el.volcPrompt.value,
          openai: el.openaiPrompt.value,
        },
      }),
    });
    await loadAll();
    el.adminMessage.textContent = "已保存";
    showToast("管理员设置已保存");
  } catch (error) {
    el.adminMessage.textContent = error.message;
  }
});

loadAll().catch((error) => {
  showToast(error.message);
  render();
});
