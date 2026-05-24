import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { readConfig } from "./config.mjs";
import {
  approveTask,
  getProviderStatus,
  listTasks,
  loadPublicSettings,
  readPrompt,
  rejectTask,
  retryTask,
  saveUploadedFiles,
  savePublicSettings,
  writePrompt,
} from "./review-store.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "..", "public");
const ACTIVE_PROMPT_FILES = {
  volcengine: "volcengine_still_life.zh.txt",
  openai: "openai_still_life.en.txt",
};

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".json": "application/json; charset=utf-8",
};

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

function sendText(response, statusCode, body, contentType = "text/plain; charset=utf-8") {
  response.writeHead(statusCode, { "Content-Type": contentType });
  response.end(body);
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function assertAdmin(config, body) {
  if (body.password !== config.adminPassword) {
    const error = new Error("管理员密码不正确。");
    error.statusCode = 401;
    throw error;
  }
}

async function proxyAdapter(config, pathName, body = {}) {
  const response = await fetch(`${config.adapterUrl}${pathName}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return await response.json();
}

function safeDataPath(dataDir, encodedRelativePath) {
  const relativePath = decodeURIComponent(encodedRelativePath);
  const absolutePath = path.resolve(dataDir, ...relativePath.split("/"));
  const root = path.resolve(dataDir);
  if (!absolutePath.startsWith(root)) {
    throw Object.assign(new Error("非法文件路径。"), { statusCode: 400 });
  }
  return absolutePath;
}

async function serveFile(response, filePath) {
  try {
    const bytes = await readFile(filePath);
    const contentType = CONTENT_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    response.writeHead(200, { "Content-Type": contentType });
    response.end(bytes);
  } catch {
    sendText(response, 404, "Not found");
  }
}

export function createReviewServer(config = readConfig()) {
  return http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost");

      if (request.method === "GET" && url.pathname === "/api/tasks") {
        const status = url.searchParams.get("status") || "all";
        const tasks = await listTasks(config.dataDir);
        sendJson(response, 200, {
          tasks: status === "all" ? tasks : tasks.filter((task) => task.status === status),
        });
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/scan") {
        const body = await readJson(request);
        sendJson(response, 200, await proxyAdapter(config, "/api/scan", body));
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/generate") {
        const body = await readJson(request);
        sendJson(response, 200, await proxyAdapter(config, "/api/generate", body));
        return;
      }

      if (request.method === "POST" && url.pathname.startsWith("/api/tasks/")) {
        const [, , , taskId, action] = url.pathname.split("/");
        if (action === "approve") {
          sendJson(response, 200, { task: await approveTask(config.dataDir, decodeURIComponent(taskId)) });
          return;
        }
        if (action === "reject") {
          sendJson(response, 200, { task: await rejectTask(config.dataDir, decodeURIComponent(taskId)) });
          return;
        }
        if (action === "retry") {
          sendJson(response, 200, { task: await retryTask(config.dataDir, decodeURIComponent(taskId)) });
          return;
        }
        if (action === "regenerate") {
          await retryTask(config.dataDir, decodeURIComponent(taskId));
          sendJson(response, 200, await proxyAdapter(config, "/api/generate", { id: decodeURIComponent(taskId) }));
          return;
        }
      }

      if (request.method === "GET" && url.pathname === "/api/settings") {
        const settings = await loadPublicSettings(config.dataDir, config);
        sendJson(response, 200, {
          settings,
          providerStatus: getProviderStatus(config, settings),
        });
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/settings") {
        const body = await readJson(request);
        assertAdmin(config, body);
        sendJson(response, 200, {
          settings: await savePublicSettings(config.dataDir, body.settings || {}),
        });
        return;
      }

      if (request.method === "GET" && url.pathname === "/api/prompts") {
        sendJson(response, 200, {
          prompts: {
            volcengine: await readPrompt(config.promptsDir, ACTIVE_PROMPT_FILES.volcengine),
            openai: await readPrompt(config.promptsDir, ACTIVE_PROMPT_FILES.openai),
          },
        });
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/prompts") {
        const body = await readJson(request);
        assertAdmin(config, body);
        await writePrompt(config.promptsDir, ACTIVE_PROMPT_FILES.volcengine, body.prompts?.volcengine || "");
        await writePrompt(config.promptsDir, ACTIVE_PROMPT_FILES.openai, body.prompts?.openai || "");
        sendJson(response, 200, { ok: true });
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/upload") {
        const body = await readJson(request);
        sendJson(response, 200, await saveUploadedFiles(config.dataDir, body.target, body.files || []));
        return;
      }

      if (request.method === "GET" && url.pathname.startsWith("/media/")) {
        await serveFile(response, safeDataPath(config.dataDir, url.pathname.slice("/media/".length)));
        return;
      }

      if (request.method === "GET") {
        const filePath = url.pathname === "/"
          ? path.join(PUBLIC_DIR, "index.html")
          : path.join(PUBLIC_DIR, url.pathname);
        await serveFile(response, filePath);
        return;
      }

      sendJson(response, 404, { error: { code: "not_found", message: "接口不存在。" } });
    } catch (error) {
      sendJson(response, error.statusCode || 500, {
        error: {
          code: error.statusCode === 401 ? "unauthorized" : "server_error",
          message: error.message || "服务异常。",
        },
      });
    }
  });
}

export function isMainModule(moduleUrl, argvPath) {
  if (!argvPath) return false;
  return path.resolve(fileURLToPath(moduleUrl)) === path.resolve(argvPath);
}

if (typeof process !== "undefined" && isMainModule(import.meta.url, process.argv[1])) {
  const config = readConfig();
  createReviewServer(config).listen(config.port, () => {
    console.log(`review-web listening on ${config.port}`);
  });
}
