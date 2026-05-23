# Docker n8n 商品图替换工作流 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个可用 Docker Compose 交付的商品图批量换装审核系统，支持 n8n 编排、mock 出图、火山/即梦与 OpenAI 供应商预留、中文审核界面和管理员配置。

**Architecture:** `image-adapter` 负责扫描文件夹、维护任务元数据、调用图片供应商并写入输出；`review-web` 负责中文审核工作台、审核 API 和管理员配置；`n8n` 通过工作流定时调用 adapter 的扫描/生成接口。两个 Node 服务都只使用 Node 标准库，降低交付依赖。

**Tech Stack:** Docker Compose, n8n, Node.js 20 built-in `http`/`node:test`, vanilla HTML/CSS/JS, local filesystem volumes.

---

## File Structure

- Create `docker-compose.yml`: 定义 `n8n`、`image-adapter`、`review-web` 三个服务和共享数据卷。
- Create `.env.example`: 暴露供应商、API Key、扫描、重试和管理员密码配置。
- Create `.gitignore`: 忽略运行数据、真实 `.env` 和 node 临时文件。
- Create `README.md`: 中文交付说明、启动步骤、目录规则和隐私提示。
- Create `prompts/volcengine_replace_garment.zh.txt`: 火山/即梦中文提示词。
- Create `prompts/openai_replace_garment.en.txt`: OpenAI 英文提示词。
- Create `data/**/.gitkeep`: 交付时保留输入输出目录结构。
- Create `n8n/workflows/image-replacement.json`: 可导入的 n8n 定时工作流。
- Create `services/image-adapter/package.json`: adapter 测试和启动脚本。
- Create `services/image-adapter/Dockerfile`: adapter 容器镜像。
- Create `services/image-adapter/src/config.mjs`: 读取环境变量。
- Create `services/image-adapter/src/paths.mjs`: 路径、文件名和版本工具。
- Create `services/image-adapter/src/task-store.mjs`: 任务扫描、读写、状态更新。
- Create `services/image-adapter/src/prompts.mjs`: 读取供应商提示词。
- Create `services/image-adapter/src/providers/mock.mjs`: mock 图片生成。
- Create `services/image-adapter/src/providers/volcengine.mjs`: 火山/即梦请求适配。
- Create `services/image-adapter/src/providers/openai.mjs`: OpenAI 请求适配。
- Create `services/image-adapter/src/generator.mjs`: 统一生成入口。
- Create `services/image-adapter/src/server.mjs`: adapter HTTP API。
- Create `services/image-adapter/test/task-store.test.mjs`: 任务扫描和版本测试。
- Create `services/image-adapter/test/generator.test.mjs`: mock 生成和供应商选择测试。
- Create `services/review-web/package.json`: review-web 测试和启动脚本。
- Create `services/review-web/Dockerfile`: review-web 容器镜像。
- Create `services/review-web/src/config.mjs`: review-web 环境变量。
- Create `services/review-web/src/review-store.mjs`: 审核操作、配置、文件移动。
- Create `services/review-web/src/server.mjs`: review-web HTTP API 和静态文件服务。
- Create `services/review-web/public/index.html`: 中文审核工作台。
- Create `services/review-web/public/styles.css`: polished 中文 UI 样式。
- Create `services/review-web/public/app.js`: 前端状态、筛选、操作和管理员面板。
- Create `services/review-web/test/review-store.test.mjs`: 审核动作测试。

---

### Task 1: Repository Skeleton And Config

**Files:**
- Create: `.gitignore`
- Create: `.env.example`
- Create: `docker-compose.yml`
- Create: `README.md`
- Create: `prompts/volcengine_replace_garment.zh.txt`
- Create: `prompts/openai_replace_garment.en.txt`
- Create: `data/input/products/.gitkeep`
- Create: `data/input/references/.gitkeep`
- Create: `data/output/review/.gitkeep`
- Create: `data/output/approved/.gitkeep`
- Create: `data/output/rejected/.gitkeep`
- Create: `data/output/failed/.gitkeep`
- Create: `data/queue/.gitkeep`
- Create: `data/tasks/.gitkeep`
- Create: `data/logs/.gitkeep`

- [ ] **Step 1: Create delivery skeleton files**

Write Docker, env, README, prompt, and `.gitkeep` files exactly under the paths above.

- [ ] **Step 2: Verify structure**

Run: `Get-ChildItem -Recurse -File D:\code\n8n-image-workflow-delivery | Select-Object FullName`

Expected: all skeleton files appear.

- [ ] **Step 3: Commit**

Run:
`git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery add .`
`git --git-dir=D:\code\n8n-image-workflow-delivery.gitdb --work-tree=D:\code\n8n-image-workflow-delivery commit -m "chore: add docker delivery skeleton"`

### Task 2: Image Adapter Core With TDD

**Files:**
- Create: `services/image-adapter/package.json`
- Create: `services/image-adapter/src/config.mjs`
- Create: `services/image-adapter/src/paths.mjs`
- Create: `services/image-adapter/src/task-store.mjs`
- Create: `services/image-adapter/test/task-store.test.mjs`

- [ ] **Step 1: Write failing task-store tests**

Tests must cover: product/reference cartesian task creation, skipping existing tasks, stable task id, and `v02` next-version naming.

- [ ] **Step 2: Run tests and verify RED**

Run: `node --test services/image-adapter/test/task-store.test.mjs`

Expected: FAIL because modules do not exist.

- [ ] **Step 3: Implement minimal task-store core**

Implement config, path helpers, JSON task persistence, image extension filtering, task creation, and version naming.

- [ ] **Step 4: Run tests and verify GREEN**

Run: `node --test services/image-adapter/test/task-store.test.mjs`

Expected: PASS.

- [ ] **Step 5: Commit**

Commit with message: `feat: add image adapter task store`.

### Task 3: Generation Providers And Adapter API

**Files:**
- Create: `services/image-adapter/src/prompts.mjs`
- Create: `services/image-adapter/src/providers/mock.mjs`
- Create: `services/image-adapter/src/providers/volcengine.mjs`
- Create: `services/image-adapter/src/providers/openai.mjs`
- Create: `services/image-adapter/src/generator.mjs`
- Create: `services/image-adapter/src/server.mjs`
- Create: `services/image-adapter/test/generator.test.mjs`

- [ ] **Step 1: Write failing generator tests**

Tests must cover: mock generation writes a PNG file, missing API key yields a stable error for real providers, and provider-specific prompt template selection.

- [ ] **Step 2: Run tests and verify RED**

Run: `node --test services/image-adapter/test/generator.test.mjs`

Expected: FAIL because generator modules do not exist.

- [ ] **Step 3: Implement providers and HTTP API**

Implement `POST /api/scan`, `POST /api/generate`, `GET /api/tasks`, `GET /health`. Default `IMAGE_PROVIDER=mock`; `volcengine` and `openai` prepare real HTTP payloads but return stable errors when keys are missing.

- [ ] **Step 4: Run adapter tests and verify GREEN**

Run: `node --test services/image-adapter/test/*.test.mjs`

Expected: PASS.

- [ ] **Step 5: Commit**

Commit with message: `feat: add image generation adapter`.

### Task 4: Review Web Backend With TDD

**Files:**
- Create: `services/review-web/package.json`
- Create: `services/review-web/src/config.mjs`
- Create: `services/review-web/src/review-store.mjs`
- Create: `services/review-web/src/server.mjs`
- Create: `services/review-web/test/review-store.test.mjs`

- [ ] **Step 1: Write failing review-store tests**

Tests must cover: approve moves latest output to approved, reject moves latest output to rejected, retry changes failed task to queued, and admin config persists provider/settings without exposing API keys.

- [ ] **Step 2: Run tests and verify RED**

Run: `node --test services/review-web/test/review-store.test.mjs`

Expected: FAIL because modules do not exist.

- [ ] **Step 3: Implement review backend**

Implement task listing, status filters, image static serving, approve/reject/retry/regenerate API proxy, and admin config read/write.

- [ ] **Step 4: Run review tests and verify GREEN**

Run: `node --test services/review-web/test/review-store.test.mjs`

Expected: PASS.

- [ ] **Step 5: Commit**

Commit with message: `feat: add review web backend`.

### Task 5: Chinese Review UI

**Files:**
- Create: `services/review-web/public/index.html`
- Create: `services/review-web/public/styles.css`
- Create: `services/review-web/public/app.js`

- [ ] **Step 1: Build UI**

Create a Chinese ecommerce retouching workstation: top status bar, left filters, three-image comparison workspace, fixed action bar, zoom modal, versions drawer, failed reason display, and password-protected admin panel.

- [ ] **Step 2: Manual static check**

Run: `node services/review-web/src/server.mjs` with test data and open `http://localhost:8080`.

Expected: Chinese UI loads without console errors.

- [ ] **Step 3: Commit**

Commit with message: `feat: add Chinese review workstation UI`.

### Task 6: n8n Workflow And Docker Verification

**Files:**
- Create: `n8n/workflows/image-replacement.json`
- Modify: `docker-compose.yml`
- Modify: `README.md`

- [ ] **Step 1: Add n8n workflow JSON**

Workflow should run on interval, call `http://image-adapter:7070/api/scan`, then call generation endpoint for queued work.

- [ ] **Step 2: Validate JSON**

Run: `node -e "JSON.parse(require('fs').readFileSync('n8n/workflows/image-replacement.json','utf8')); console.log('ok')"`

Expected: `ok`.

- [ ] **Step 3: Commit**

Commit with message: `feat: add n8n workflow`.

### Task 7: End-To-End Verification

**Files:**
- No new files required unless bugs are found.

- [ ] **Step 1: Run all automated tests**

Run: `node --test services/image-adapter/test/*.test.mjs services/review-web/test/*.test.mjs`

Expected: PASS.

- [ ] **Step 2: Start local services**

Run adapter on port `7070` and review-web on port `8080`.

- [ ] **Step 3: Create sample images**

Create small local PNG fixtures in `data/input/products/` and `data/input/references/`.

- [ ] **Step 4: Exercise API**

Call scan/generate and verify task metadata and review image output are created.

- [ ] **Step 5: Browser verification**

Using Browser, open `http://localhost:8080`; verify status filters, approve, reject, retry, regenerate, zoom, versions drawer, admin password, provider switch, and prompt editing. Check desktop and narrower viewport screenshots for overlapping text.

- [ ] **Step 6: Commit fixes**

Commit any verification fixes with focused messages.

