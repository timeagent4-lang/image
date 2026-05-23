# Docker n8n 商品图替换工作流设计

## 目标

构建一个可交付的 Docker 工作流系统，用于批量生成商品换装图。客户把商品图和参考图放进本地文件夹后，系统会自动把每张商品图套用到每张参考图上，生成候选图片，并进入人工审核队列。客户可以在网页中查看、通过、重做或废弃生成结果。

第一类商品是内衣，但系统需要支持相近品类，例如内裤、文胸、套装、塑身衣和其他类似服饰。

## 交付方式

项目以 Docker Compose 包的形式交付。客户电脑只需要安装 Docker Desktop，并配置模型 API Key。

核心服务：

- `n8n`：负责可视化自动化流程，包括定时扫描、任务创建、队列调度和任务分发。
- `image-adapter`：本地轻量 API 服务，负责用统一接口调用不同图片模型供应商。
- `review-web`：面向客户的审核网页和管理员配置页面。

客户日常主要使用 `review-web`。n8n 保留给交付方或管理员排查流程、查看日志和调整自动化节点。

## 项目结构

```text
n8n-image-workflow-delivery/
  docker-compose.yml
  .env.example
  data/
    input/
      products/
      references/
    output/
      review/
      approved/
      rejected/
      failed/
    queue/
    tasks/
    logs/
  n8n/
    workflows/
      image-replacement.json
  prompts/
    volcengine_replace_garment.zh.txt
    openai_replace_garment.en.txt
  services/
    image-adapter/
    review-web/
  docs/
    superpowers/
      specs/
```

## 文件匹配规则

第一版使用全量匹配：

```text
每张商品图 x 每张参考图
```

示例：

```text
data/input/products/
  P001_black_lace_bra.jpg
  P002_white_brief.jpg

data/input/references/
  R001_studio_front.jpg
  R002_bedroom_side.jpg
```

生成结果：

```text
P001_black_lace_bra__R001_studio_front__v01.png
P001_black_lace_bra__R002_bedroom_side__v01.png
P002_white_brief__R001_studio_front__v01.png
P002_white_brief__R002_bedroom_side__v01.png
```

工作流默认跳过已经生成过的商品图和参考图组合。只有客户点击“重做”或“重试”时，才会生成新版本。

## 任务元数据

每个商品图和参考图组合都会在 `data/tasks/` 下生成一个任务元数据文件。

示例：

```json
{
  "id": "P001_black_lace_bra__R001_studio_front",
  "product": "data/input/products/P001_black_lace_bra.jpg",
  "reference": "data/input/references/R001_studio_front.jpg",
  "status": "review",
  "provider": "volcengine",
  "version": 1,
  "outputs": [
    "data/output/review/P001_black_lace_bra__R001_studio_front__v01.png"
  ],
  "error": null,
  "created_at": "2026-05-23T00:00:00+08:00",
  "updated_at": "2026-05-23T00:00:00+08:00"
}
```

允许的任务状态：

- `queued`：已排队
- `generating`：生成中
- `review`：待审核
- `approved`：已通过
- `rejected`：已废弃
- `failed`：生成失败

## n8n 工作流

n8n 负责批量任务编排：

```text
Cron Trigger
  -> 扫描商品图目录
  -> 扫描参考图目录
  -> 创建商品图和参考图组合任务
  -> 跳过已完成组合
  -> 分批处理任务
  -> POST 任务到 image-adapter
  -> 写入任务元数据
  -> 成功结果进入 output/review
  -> 失败任务进入 output/failed
```

工作流通过环境变量暴露简单配置：

```env
SCAN_INTERVAL_MINUTES=5
MAX_CONCURRENT_TASKS=2
GENERATE_COUNT_PER_PAIR=1
TASK_TIMEOUT_SECONDS=180
TASK_RETRY_COUNT=2
```

## 图片模型供应商抽象

n8n 只调用本地 `image-adapter`，不直接关心底层是火山引擎/即梦，还是 OpenAI。

内部请求：

```json
{
  "product_image": "data/input/products/P001_black_lace_bra.jpg",
  "reference_image": "data/input/references/R001_studio_front.jpg",
  "task_type": "replace_garment",
  "version": 1
}
```

内部响应：

```json
{
  "status": "success",
  "provider": "volcengine",
  "output_path": "data/output/review/P001_black_lace_bra__R001_studio_front__v01.png",
  "error": null
}
```

供应商配置：

```env
IMAGE_PROVIDER=volcengine

VOLCENGINE_API_KEY=
VOLCENGINE_MODEL=
VOLCENGINE_BASE_URL=

OPENAI_API_KEY=
OPENAI_IMAGE_MODEL=gpt-image-1
```

默认供应商为 `volcengine`。如果后续即梦效果不理想，只需要改为 `IMAGE_PROVIDER=openai` 并配置 `OPENAI_API_KEY`，n8n 工作流、文件夹结构和审核页都不用改。

## 提示词模板

系统使用按供应商区分的提示词模板，而不是简单共用一份翻译。

```text
prompts/
  volcengine_replace_garment.zh.txt
  openai_replace_garment.en.txt
```

火山引擎/即梦中文模板：

```text
请以参考图作为目标画面，保留参考图中的人物姿势、身材比例、镜头角度、背景、光线和整体构图。
将参考图中模特身上的内衣/内裤/服装替换为商品图中的产品。
需要准确保留商品图中产品的颜色、版型、面料质感、蕾丝、肩带、腰边、花纹、装饰和可见设计细节。
生成结果要自然真实，适合电商展示。
不要改变人物脸部、肤色、体型、姿势、背景和光线，除非为了让商品自然贴合身体有轻微调整。
不要生成多余文字、水印、品牌 Logo 或不相关服饰。
```

OpenAI 英文模板：

```text
Use the reference image as the target scene. Preserve the model's pose, body proportions, face, skin tone, camera angle, lighting, background, and overall composition.
Replace only the visible underwear or garment worn by the model with the product shown in the product image.
Preserve the product's color, silhouette, fabric texture, lace, straps, waistband, trims, pattern, and visible design details.
Make the garment fit naturally on the body while keeping the result realistic, clean, and commercially usable.
Do not alter the model's identity, pose, body shape, background, or lighting except for minimal adjustments needed for garment fit.
Do not add text, watermark, logos, extra accessories, or unrelated clothing.
```

`image-adapter` 根据 `IMAGE_PROVIDER` 自动选择默认模板。管理员可以在审核网页中编辑中文和英文模板，普通客户不能看到提示词编辑入口。

## 审核网页设计

审核页应该像一个专业的电商修图工作台：干净、明亮、高效，以图片为核心。第一屏就是审核队列，不做营销落地页。

主界面布局：

- 顶部栏：项目名、当前模型供应商、待审核数量、管理员入口。
- 左侧栏：状态筛选、商品筛选、参考图筛选。
- 主对比区：三栏大图，分别展示商品图、参考图、生成图。
- 底部操作栏：通过、重做、废弃、下载、查看历史版本。

普通客户功能：

- 通过：把图片移动到 `data/output/approved/`，并更新任务状态。
- 重做：对同一商品图和参考图组合生成新版本，例如 `v02`。
- 废弃：把图片移动到 `data/output/rejected/`，并更新任务状态。
- 重试失败任务：把失败任务重新加入队列。
- 查看失败原因。
- 放大查看图片。
- 对比生成图和参考图。
- 查看同一任务的历史版本。

管理员功能：

- 切换供应商：`volcengine` 或 `openai`。
- 编辑中文和英文提示词模板。
- 设置每组生成数量。
- 设置超时时间和重试次数。
- 在模型支持时调整供应商专属参数，例如尺寸、质量或风格强度。

普通客户不显示提示词编辑、供应商切换和生成参数配置。

## 错误处理

`image-adapter` 会把不同供应商的错误统一转换为稳定的任务错误格式。

常见失败类型：

- 缺少 API Key。
- 图片格式不支持。
- 模型供应商请求超时。
- 额度不足或账单异常。
- 内容安全或审核拒绝。
- 模型没有返回图片。
- 本地文件写入失败。

失败任务写入：

```text
data/output/failed/<task-id>.json
data/logs/adapter.log
```

审核网页显示可读的失败原因，并提供“重试”操作。

## 安全和隐私

API Key 存放在 `.env` 中，不向普通客户用户展示。审核网页的管理员区域第一版使用简单管理员密码保护。

生成文件默认保存在本地。系统调用图片模型时，会把商品图和参考图上传到当前配置的模型供应商。交付文档需要明确告知客户这一点。

## 测试和验收

第一版需要验证：

- Docker Compose 能启动所有服务。
- n8n 能读取挂载的商品图和参考图目录。
- 一组商品图和参考图能创建一个任务。
- `image-adapter` 支持 mock 模式，不依赖真实外部 API 也能跑通流程。
- 切换供应商时能选择正确提示词模板。
- mock 失败任务能出现在审核网页的失败队列。
- 审核操作能移动文件并更新任务元数据。
- 重做能生成 `v02`，不会覆盖 `v01`。
- 审核界面在桌面和常见笔记本宽度下显示美观、无重叠。

## 实现阶段待确认

实现时仍需要根据你购买的火山引擎/即梦图片 API 文档确认具体请求字段，并根据实际选择的 OpenAI 图片接口确认请求格式。这个不影响总体设计，因为所有供应商细节都被隔离在 `image-adapter` 里。
