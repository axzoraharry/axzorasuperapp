#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const htmlPath = path.join(rootDir, "index.html");
const readmePath = path.join(rootDir, "README.md");

const html = fs.readFileSync(htmlPath, "utf8");
const readme = fs.readFileSync(readmePath, "utf8");

// 1. Static assertions on links & stale copy
assert.equal(
  html.includes("axzora-super-app"),
  false,
  "index.html must not link to private axzora-super-app repo"
);
assert.equal(
  readme.includes("axzora-super-app"),
  false,
  "README.md must not link to private axzora-super-app repo"
);
assert.equal(
  html.includes("18.18"),
  false,
  "index.html must not contain stale 18.18 version"
);
assert.equal(
  html.includes("1d0ae458"),
  false,
  "index.html must not contain truncated unusable SHA-256"
);

// 2. Extract all inline <script> blocks and syntax-check them via vm.Script
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
assert.equal(scripts.length, 2, "Expected early theme script + main script in index.html");
scripts.forEach((src, i) => {
  new vm.Script(src, { filename: `index.html#script-${i + 1}` });
});

// 3. Execute the real main <script> in a minimal DOM/fetch sandbox
const makeNode = (tag) => {
  const node = {
    tagName: tag.toUpperCase(),
    className: "",
    textContent: "",
    nodeValue: "",
    attrs: new Map(),
    children: [],
    listeners: new Map(),
    setAttribute(k, v) {
      this.attrs.set(k, String(v));
    },
    getAttribute(k) {
      return this.attrs.has(k) ? this.attrs.get(k) : null;
    },
    removeAttribute(k) {
      this.attrs.delete(k);
    },
    append(...items) {
      this.children.push(...items);
    },
    addEventListener(type, fn) {
      this.listeners.set(type, fn);
    },
    click() {
      const fn = this.listeners.get("click");
      if (fn) fn();
    },
  };
  return node;
};

const statusRows = makeNode("div");
const themeBtn = makeNode("button");
const recheckBtn = makeNode("button");
const yearEl = makeNode("span");
const themeColorMeta = makeNode("meta");
const otaVersionNodes = [makeNode("span"), makeNode("span")];
const otaApkNodes = [makeNode("span")];

const elementsById = {
  statusRows,
  theme: themeBtn,
  recheck: recheckBtn,
  year: yearEl,
};

let fetchImpl = async () => ({
  status: 200,
  ok: true,
  json: async () => ({ ok: false }),
});

const sandbox = {
  window: {},
  document: {
    documentElement: { dataset: { theme: "dark" } },
    getElementById: (id) => elementsById[id] || null,
    querySelector: (sel) => (sel === 'meta[name="theme-color"]' ? themeColorMeta : null),
    querySelectorAll: (sel) => {
      if (sel === "[data-ota-version]") return otaVersionNodes;
      if (sel === "[data-ota-apk-ver]") return otaApkNodes;
      return [];
    },
    createElement: (tag) => makeNode(tag),
    createTextNode: (text) => ({ nodeType: 3, nodeValue: String(text) }),
  },
  localStorage: {
    store: new Map(),
    getItem(k) {
      return this.store.has(k) ? this.store.get(k) : null;
    },
    setItem(k, v) {
      this.store.set(k, String(v));
    },
  },
  fetch: (...args) => fetchImpl(...args),
  AbortController,
  performance,
  setTimeout,
  clearTimeout,
};

vm.runInNewContext(scripts[1], sandbox, { filename: "index.html#script-2" });

const { formatVersion, endpoints, evaluateResponse } = sandbox.window.__axzoraProbe;
const [otaEp, ludoEp] = endpoints;

// 4. Verify formatVersion normalization
assert.equal(formatVersion("1.2.0"), "v1.2.0");
assert.equal(formatVersion("v1.2.0"), "v1.2.0");
assert.equal(formatVersion("vv1.2.0"), "v1.2.0");
assert.equal(formatVersion("V2.0.1"), "v2.0.1");
assert.equal(formatVersion("  18.59 "), "v18.59");
assert.equal(formatVersion(""), null);
assert.equal(formatVersion("v"), null);
assert.equal(formatVersion(null), null);
assert.equal(formatVersion(undefined), null);

// 5. Verify pick() rejects {"ok": false}, null, and invalid shapes
assert.equal(ludoEp.pick(null), null);
assert.equal(ludoEp.pick(undefined), null);
assert.equal(ludoEp.pick({}), null);
assert.equal(ludoEp.pick({ ok: false }), null);
assert.equal(ludoEp.pick({ ok: false, version: "1.2.0" }), null);
assert.equal(ludoEp.pick({ ok: "true", version: "1.2.0" }), null);

// Verify Ludo pick() valid payloads (no "vok" or "vv1.2.0")
assert.equal(ludoEp.pick({ ok: true }), "healthy");
assert.equal(ludoEp.pick({ ok: true, version: "" }), "healthy");
assert.equal(ludoEp.pick({ ok: true, version: "1.2.0" }), "v1.2.0");
assert.equal(ludoEp.pick({ ok: true, version: "v1.2.0", rooms: 3 }), "v1.2.0 · 3 rooms");
assert.equal(ludoEp.pick({ ok: true, rooms: 0 }), "healthy · 0 rooms");

// Verify OTA pick() rejects invalid payloads and normalizes valid ones
assert.equal(otaEp.pick(null), null);
assert.equal(otaEp.pick({}), null);
assert.equal(otaEp.pick({ ok: false }), null);
assert.equal(otaEp.pick({ versionName: "18.59", versionCode: 251 }), "v18.59 · code 251");
assert.equal(otaEp.pick({ versionName: "v18.59", versionCode: 251 }), "v18.59 · code 251");
assert.equal(otaEp.pick({ version: "18.60" }), "v18.60");

// 6. Verify evaluateResponse NEVER paints green on null or {"ok": false}
const html200 = evaluateResponse(ludoEp, 200, true, null, 42);
assert.equal(html200.tone, "bad");
assert.equal(html200.text, "invalid response");

const unhealthyLudo = evaluateResponse(ludoEp, 200, true, { ok: false }, 35);
assert.equal(unhealthyLudo.tone, "bad");
assert.equal(unhealthyLudo.text, "unhealthy");

const unhealthyOta = evaluateResponse(otaEp, 200, true, { ok: false }, 28);
assert.equal(unhealthyOta.tone, "bad");
assert.equal(unhealthyOta.text, "unhealthy");

const notDeployed = evaluateResponse(otaEp, 404, false, null, 15);
assert.equal(notDeployed.tone, "warn");
assert.equal(notDeployed.text, "not deployed");

const http500 = evaluateResponse(ludoEp, 500, false, { error: "boom" }, 50);
assert.equal(http500.tone, "bad");
assert.equal(http500.text, "http 500");

const okOta = evaluateResponse(otaEp, 200, true, { versionName: "18.61", versionCode: 255 }, 19);
assert.equal(okOta.tone, "ok");
assert.equal(okOta.text, "online");
assert.match(okOta.detail, /v18\.61 · code 255/);

// 7. Verify deterministic row order, Recheck button, CORS handling, and dynamic OTA DOM update
assert.equal(statusRows.children.length, 2, "Pre-rendered 2 rows in fixed order");
assert.equal(statusRows.children[0].children[0].children[0].textContent, "OTA manifest");
assert.equal(statusRows.children[1].children[0].children[0].textContent, "Ludo server");

let fetchCalls = 0;
fetchImpl = async (url) => {
  fetchCalls += 1;
  if (url.includes("axzora-server")) {
    await new Promise((r) => setTimeout(r, 20));
    return {
      status: 200,
      ok: true,
      json: async () => ({ versionName: "18.62", versionCode: 260 }),
    };
  }
  // Simulate faster Ludo CORS/network failure to verify row order stays intact
  throw new TypeError("Failed to fetch");
};

recheckBtn.click();
await new Promise((r) => setTimeout(r, 60));

assert.equal(fetchCalls, 2, "Recheck triggers both probes");
assert.equal(statusRows.children[0].children[1].className, "badge ok");
assert.equal(statusRows.children[0].children[1].children[1].nodeValue, "online");
assert.equal(statusRows.children[1].children[1].className, "badge bad");
assert.equal(statusRows.children[1].children[1].children[1].nodeValue, "CORS / offline");
assert.equal(otaVersionNodes[0].textContent, "v18.62 (code 260)");
assert.equal(otaApkNodes[0].textContent, "18.62");

// 8. Verify theme toggle syncs aria-pressed and theme-color meta
assert.equal(themeBtn.getAttribute("aria-pressed"), "true");
assert.equal(themeColorMeta.getAttribute("content"), "#06070e");
themeBtn.click();
assert.equal(sandbox.document.documentElement.dataset.theme, "light");
assert.equal(themeBtn.getAttribute("aria-pressed"), "false");
assert.equal(themeColorMeta.getAttribute("content"), "#f6f7fb");

console.log("ALL VERIFICATION CHECKS PASSED (static, syntax, probe validation, DOM sync, theme sync)");
