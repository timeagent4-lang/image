import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readConfig } from "./config.mjs";
import { generateQueuedTasks, generateTask } from "./generator.mjs";
import { loadRuntimeConfig } from "./runtime-settings.mjs";
import { createTaskStore } from "./task-store.mjs";

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  });
  response.end(JSON.stringify(payload));
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  if (chunks.length === 0) {
    return {};
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function notFound(response) {
  sendJson(response, 404, { error: { code: "not_found", message: "接口不存在。" } });
}

export function createAdapterServer(config = readConfig()) {
  return http.createServer(async (request, response) => {
    try {
      const runtimeConfig = await loadRuntimeConfig(config);
      const store = createTaskStore({ dataDir: runtimeConfig.dataDir, provider: runtimeConfig.provider });
      const url = new URL(request.url, "http://localhost");

      if (request.method === "OPTIONS") {
        sendJson(response, 204, {});
        return;
      }

      if (request.method === "GET" && url.pathname === "/health") {
        sendJson(response, 200, { ok: true, provider: runtimeConfig.provider });
        return;
      }

      if (request.method === "GET" && url.pathname === "/api/tasks") {
        sendJson(response, 200, { tasks: await store.listTasks() });
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/scan") {
        const body = await readJson(request);
        const scan = await store.scanPairs({ workflowMode: body.workflowMode });
        sendJson(response, 200, scan);
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/generate") {
        const body = await readJson(request);
        if (body.id) {
          sendJson(response, 200, await generateTask(body.id, runtimeConfig));
          return;
        }
        const limit = Number(body.limit || runtimeConfig.generateCountPerPair || 1);
        sendJson(response, 200, { results: await generateQueuedTasks(runtimeConfig, limit) });
        return;
      }

      notFound(response);
    } catch (error) {
      sendJson(response, 500, {
        error: {
          code: "server_error",
          message: error?.message || "服务异常。",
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
  createAdapterServer(config).listen(config.port, () => {
    console.log(`image-adapter listening on ${config.port}`);
  });
}
