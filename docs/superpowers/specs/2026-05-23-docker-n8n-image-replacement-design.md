# Docker n8n Image Replacement Workflow Design

## Goal

Build a deliverable Docker-based workflow for batch product image replacement. The customer places product images and reference images into local folders. The system generates candidate images by applying each product to each reference image, sends results to an approval queue, and lets the customer review, approve, retry, or reject outputs in a simple web interface.

The first product category is underwear and lingerie, but the system must support adjacent garment categories such as briefs, bras, sets, shapewear, and similar apparel.

## Delivery Model

The project is delivered as a Docker Compose package. The customer's machine only needs Docker Desktop and model API credentials.

Core services:

- `n8n`: visual workflow orchestration, scheduling, queue creation, and task dispatch.
- `image-adapter`: small local API used by n8n to call image providers through a stable internal interface.
- `review-web`: customer-facing review and admin interface.

The customer mainly uses `review-web`. n8n remains available for debugging and workflow visibility.

## Project Structure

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

## File Matching Rules

The first version uses full matching:

```text
each product image x each reference image
```

Example:

```text
data/input/products/
  P001_black_lace_bra.jpg
  P002_white_brief.jpg

data/input/references/
  R001_studio_front.jpg
  R002_bedroom_side.jpg
```

Outputs:

```text
P001_black_lace_bra__R001_studio_front__v01.png
P001_black_lace_bra__R002_bedroom_side__v01.png
P002_white_brief__R001_studio_front__v01.png
P002_white_brief__R002_bedroom_side__v01.png
```

The workflow skips already generated product-reference-version combinations unless the user explicitly requests retry or regeneration.

## Task Metadata

Each product-reference pair has a task metadata file under `data/tasks/`.

Example:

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

Allowed statuses:

- `queued`
- `generating`
- `review`
- `approved`
- `rejected`
- `failed`

## n8n Workflow

The n8n workflow owns batch orchestration:

```text
Cron Trigger
  -> Scan product directory
  -> Scan reference directory
  -> Create product-reference tasks
  -> Skip completed combinations
  -> Split in batches
  -> POST task to image-adapter
  -> Write task metadata
  -> Move successful outputs to output/review
  -> Move failed tasks to output/failed
```

The workflow should expose simple knobs through environment variables:

```env
SCAN_INTERVAL_MINUTES=5
MAX_CONCURRENT_TASKS=2
GENERATE_COUNT_PER_PAIR=1
TASK_TIMEOUT_SECONDS=180
TASK_RETRY_COUNT=2
```

## Image Provider Abstraction

n8n calls only the local `image-adapter`. It does not directly know whether the backend model is Volcengine/Jimeng or OpenAI.

Internal request:

```json
{
  "product_image": "data/input/products/P001_black_lace_bra.jpg",
  "reference_image": "data/input/references/R001_studio_front.jpg",
  "task_type": "replace_garment",
  "version": 1
}
```

Internal response:

```json
{
  "status": "success",
  "provider": "volcengine",
  "output_path": "data/output/review/P001_black_lace_bra__R001_studio_front__v01.png",
  "error": null
}
```

Provider configuration:

```env
IMAGE_PROVIDER=volcengine

VOLCENGINE_API_KEY=
VOLCENGINE_MODEL=
VOLCENGINE_BASE_URL=

OPENAI_API_KEY=
OPENAI_IMAGE_MODEL=gpt-image-1
```

The default provider is `volcengine`. Switching to OpenAI should only require changing `IMAGE_PROVIDER=openai` and providing `OPENAI_API_KEY`.

## Prompt Templates

Use provider-specific prompt templates instead of one shared translation.

```text
prompts/
  volcengine_replace_garment.zh.txt
  openai_replace_garment.en.txt
```

Volcengine/Jimeng Chinese template:

```text
请以参考图作为目标画面，保留参考图中的人物姿势、身材比例、镜头角度、背景、光线和整体构图。
将参考图中模特身上的内衣/内裤/服装替换为商品图中的产品。
需要准确保留商品图中产品的颜色、版型、面料质感、蕾丝、肩带、腰边、花纹、装饰和可见设计细节。
生成结果要自然真实，适合电商展示。
不要改变人物脸部、肤色、体型、姿势、背景和光线，除非为了让商品自然贴合身体有轻微调整。
不要生成多余文字、水印、品牌 Logo 或不相关服饰。
```

OpenAI English template:

```text
Use the reference image as the target scene. Preserve the model's pose, body proportions, face, skin tone, camera angle, lighting, background, and overall composition.
Replace only the visible underwear or garment worn by the model with the product shown in the product image.
Preserve the product's color, silhouette, fabric texture, lace, straps, waistband, trims, pattern, and visible design details.
Make the garment fit naturally on the body while keeping the result realistic, clean, and commercially usable.
Do not alter the model's identity, pose, body shape, background, or lighting except for minimal adjustments needed for garment fit.
Do not add text, watermark, logos, extra accessories, or unrelated clothing.
```

The adapter selects the default template from `IMAGE_PROVIDER`. Admin users may edit templates through the review web interface.

## Review Web Interface

The interface should feel like a polished ecommerce retouching workstation: clean, bright, efficient, and image-first. It should avoid a marketing landing page. The first screen is the working review queue.

Main layout:

- Top bar: project name, active provider, pending count, admin entry.
- Left sidebar: status filters, product filter, reference filter.
- Main comparison area: three large panes for product image, reference image, and generated image.
- Bottom action bar: approve, regenerate, reject, download, view versions.

Customer actions:

- Approve: move output to `data/output/approved/` and update task status.
- Regenerate: create the next version such as `v02` for the same product-reference pair.
- Reject: move output to `data/output/rejected/` and update status.
- Retry failed task: requeue a failed task.
- View failure reason.
- Zoom images.
- Compare generated image with reference image.
- View historical versions for the same task.

Admin actions:

- Switch provider between `volcengine` and `openai`.
- Edit Chinese and English prompt templates.
- Set generation count per pair.
- Set timeout and retry count.
- Adjust provider-specific options when supported by the selected model.

Ordinary customers should not see prompt-editing controls.

## Error Handling

The adapter normalizes provider errors into stable task errors.

Common failure types:

- Missing API key.
- Unsupported image format.
- Provider timeout.
- Provider quota or billing error.
- Moderation or safety rejection.
- Empty image response.
- File write failure.

Failed tasks write:

```text
data/output/failed/<task-id>.json
data/logs/adapter.log
```

The review web UI displays a human-readable error and a retry action.

## Security And Privacy

API keys are stored in `.env` and are not shown to ordinary customer users. The review web admin area should require a simple admin password in the first version.

Generated files remain local unless sent to the configured model provider. The delivery package should document that product and reference images are uploaded to the selected provider during generation.

## Testing And Verification

Initial verification should cover:

- Docker Compose starts all services.
- n8n can read mounted product and reference folders.
- A sample product-reference pair creates one task.
- The adapter can run in mock mode without external API calls.
- Provider selection switches prompt template correctly.
- Failed mock tasks appear in the review web failed queue.
- Review actions move files and update task metadata.
- Regeneration creates `v02` without overwriting `v01`.
- Review UI renders cleanly on desktop and common laptop widths.

## Open Decisions For Implementation

Implementation still needs exact provider request schemas for the purchased Volcengine/Jimeng API and the selected OpenAI image endpoint. The design keeps this isolated inside `image-adapter` so the rest of the system does not change when provider details are finalized.
