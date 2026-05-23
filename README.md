# 商品图替换工作流交付包

这是一个面向内衣、内裤、文胸、塑身衣等相近服饰品类的本地批量换装工作流。客户把商品图和参考图放进本地目录，系统会按“每张商品图 x 每张参考图”创建任务，生成结果进入中文审核工作台。

## 快速启动

1. 安装 Docker Desktop。
2. 复制 `.env.example` 为 `.env`。
3. 默认 `IMAGE_PROVIDER=mock` 可直接演示，不会调用外部模型。
4. 如果要调用即梦/火山，把 `.env` 改为 `IMAGE_PROVIDER=volcengine`，填入 `VOLCENGINE_API_KEY` 和模型参数。
5. 如果后续切换 GPT Image，把 `.env` 改为 `IMAGE_PROVIDER=openai`，填入 `OPENAI_API_KEY`。
6. 运行：

```powershell
docker compose up --build
```

访问：

- 审核工作台：http://localhost:8080
- n8n：http://localhost:5678
- image-adapter 健康检查：http://localhost:7070/health

## 图片目录

商品图放入：

```text
data/input/products/
```

参考图放入：

```text
data/input/references/
```

生成后目录：

```text
data/output/review/      待审核
data/output/approved/    已通过
data/output/rejected/    已废弃
data/output/failed/      失败信息
data/tasks/              任务元数据
```

## 审核操作

- 通过：把当前生成图移动到 `data/output/approved/`。
- 废弃：把当前生成图移动到 `data/output/rejected/`。
- 重做：对同一商品图和参考图组合生成新版本，例如 `v02`。
- 重试：失败任务会回到队列。
- 管理员：切换供应商、调整生成参数、编辑中文/英文提示词。

## 隐私说明

默认 mock 模式只在本地生成演示图片，不上传图片。切换到火山/即梦或 OpenAI 后，系统会把商品图和参考图发送给当前配置的模型供应商。交付给客户时请明确告知这一点。
