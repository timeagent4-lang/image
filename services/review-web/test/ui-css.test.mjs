import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const cssPath = path.join(import.meta.dirname, "..", "public", "styles.css");
const htmlPath = path.join(import.meta.dirname, "..", "public", "index.html");

test("hidden panels stay hidden even when component classes set display", async () => {
  const css = await readFile(cssPath, "utf8");

  assert.match(css, /\[hidden\]\s*\{[^}]*display:\s*none\s*!important/i);
});

test("bottom action bar uses clear action-sized buttons", async () => {
  const css = await readFile(cssPath, "utf8");

  assert.match(css, /\.actionbar\s+button\s*\{[^}]*min-height:\s*46px/i);
});

test("workspace exposes product reference and quality reference upload zones", async () => {
  const html = await readFile(htmlPath, "utf8");
  const css = await readFile(cssPath, "utf8");

  assert.match(html, /data-upload-target="products"/);
  assert.match(html, /data-upload-target="references"/);
  assert.match(html, /data-upload-target="quality-references"/);
  assert.match(html, /id="workflowModeSelect"/);
  assert.match(css, /\.upload-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,/s);
  assert.match(css, /\.upload-card\s*\{/);
  assert.match(css, /\.upload-card\.dragging\s*\{/);
});

test("upload controls explain default static mode and quality reference scope", async () => {
  const html = await readFile(htmlPath, "utf8");

  assert.match(html, /<option value="auto">默认静物<\/option>/);
  assert.match(html, /效果参考图仅用于人工对照和后续质检参考/);
  assert.doesNotMatch(html, />自动识别</);
});
