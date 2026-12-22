#!/usr/bin/env node
/**
 * Screenshot every NPC/boss model in its default (spawn) position.
 *
 * Starts a Vite dev server, drives headless Edge over the Chrome
 * DevTools Protocol (no puppeteer dependency — Node's built-in fetch
 * and WebSocket), and for each manifest entry × view navigates to
 * model-viewer.html, waits for the viewer to set
 * document.title = "READY:<slug>:<view>", then captures a PNG.
 *
 * Usage:
 *   node scripts/screenshot-models.mjs [--views=front,side,back]
 *       [--only=<regex>] [--force] [--limit=<n>] [--timeout=<ms>]
 *       [--port=<vite port>] [--out=<dir>]
 *
 * Output: <out>/<slug>__<view>.png plus <out>/manifest.json and
 * <out>/index.json (per-shot status). Run
 * `python3 scripts/build-contact-sheets.py` afterwards for review
 * sheets. Re-runs skip PNGs that already exist unless --force.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const args = {
    views: ["front", "side", "back"],
    only: null,
    force: false,
    limit: null,
    timeout: 90_000,
    port: 5199,
    out: path.join(ROOT, "model-shots"),
    rot: null,
    scale: null,
  };
  for (const a of argv) {
    if (a.startsWith("--views=")) args.views = a.slice(8).split(",").filter(Boolean);
    else if (a.startsWith("--only=")) args.only = new RegExp(a.slice(7));
    else if (a === "--force") args.force = true;
    else if (a.startsWith("--limit=")) args.limit = Number(a.slice(8));
    else if (a.startsWith("--timeout=")) args.timeout = Number(a.slice(10));
    else if (a.startsWith("--port=")) args.port = Number(a.slice(7));
    else if (a.startsWith("--rot=")) args.rot = a.slice(6);
    else if (a.startsWith("--scale=")) args.scale = a.slice(8);
    else if (a.startsWith("--out=")) args.out = path.resolve(a.slice(6));
    else if (a === "--help") {
      console.log("Usage: node scripts/screenshot-models.mjs [--views=front,side,back] [--only=<regex>] [--force] [--limit=<n>] [--timeout=<ms>] [--port=<n>] [--out=<dir>]");
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${a}`);
      process.exit(2);
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const BASE = `http://127.0.0.1:${args.port}`;
const DEBUG_PORT = args.port + 100;

function findEdge() {
  if (process.env.EDGE_PATH && existsSync(process.env.EDGE_PATH)) return process.env.EDGE_PATH;
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/microsoft-edge",
    "/usr/bin/microsoft-edge-stable",
    "/opt/microsoft/msedge/msedge",
  ];
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error("Microsoft Edge executable not found (set EDGE_PATH)");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeoutMs, what) {
  const deadline = Date.now() + timeoutMs;
  let lastErr;
  while (Date.now() < deadline) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      lastErr = e;
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${what}${lastErr ? ` (last: ${lastErr.message})` : ""}`);
}

async function startVite() {
  const child = spawn(process.execPath, [
    path.join(ROOT, "node_modules/vite/bin/vite.js"),
    "--port", String(args.port), "--strictPort", "--host", "127.0.0.1",
  ], { cwd: ROOT, stdio: "ignore" });
  await waitFor(async () => {
    const res = await fetch(`${BASE}/model-viewer.html`);
    return res.ok;
  }, 60_000, "Vite dev server");
  return child;
}

function startEdge(edgePath) {
  const profile = path.join(homedir(), ".cache", "meet-the-ottomans-model-shots-edge");
  const child = spawn(edgePath, [
    "--headless=new", "--no-sandbox", "--disable-dev-shm-usage",
    "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--window-size=640,800", "--hide-scrollbars",
    `--remote-debugging-port=${DEBUG_PORT}`, "--remote-debugging-address=127.0.0.1",
    `--user-data-dir=${profile}`, "about:blank",
  ], { cwd: ROOT, stdio: "ignore" });
  return child;
}

/** Minimal CDP client over one browser-level WebSocket, flattened sessions. */
class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.sessions = new Map(); // sessionId -> resolve queue not needed; we route by sessionId
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(typeof ev.data === "string" ? ev.data : ev.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP ${msg.id}: ${JSON.stringify(msg.error)}`));
        else resolve(msg.result);
      }
    };
  }
  static async connect() {
    const version = await waitFor(async () => {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      return res.ok ? res.json() : null;
    }, 30_000, "Edge DevTools endpoint");
    const cdp = new Cdp(version.webSocketDebuggerUrl);
    await new Promise((res, rej) => { cdp.ws.onopen = res; cdp.ws.onerror = rej; });
    return cdp;
  }
  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }
  async newPage() {
    const { targetId } = await this.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    await this.send("Page.enable", {}, sessionId);
    await this.send("Runtime.enable", {}, sessionId);
    await this.send("Emulation.setDeviceMetricsOverride", { width: 640, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
    return sessionId;
  }
  async evaluate(sessionId, expression) {
    const { result, exceptionDetails } = await this.send("Runtime.evaluate", {
      expression, returnByValue: true, awaitPromise: true,
    }, sessionId);
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? "Runtime.evaluate failed");
    return result?.value;
  }
  async title(sessionId) {
    return this.evaluate(sessionId, "document.title");
  }
  async navigate(sessionId, url) {
    await this.send("Page.navigate", { url }, sessionId);
  }
  async screenshot(sessionId, outPath) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" }, sessionId);
    writeFileSync(outPath, Buffer.from(data, "base64"));
  }
  close() { try { this.ws.close(); } catch { /* already closed */ } }
}

async function fetchManifest(cdp, sessionId) {
  await cdp.navigate(sessionId, `${BASE}/model-viewer.html?manifest=1`);
  await waitFor(async () => (await cdp.title(sessionId)) === "MANIFEST-READY", 30_000, "manifest page");
  const json = await cdp.evaluate(sessionId, "document.getElementById('manifest').textContent");
  return JSON.parse(json);
}

async function shoot(cdp, sessionId, entry, view) {
  const trialParts = [];
  if (args.rot) trialParts.push(`rot-${args.rot.replace(/,/g, "_")}`);
  if (args.scale) trialParts.push(`scale-${args.scale.replace(/,/g, "_")}`);
  const trialSuffix = trialParts.length ? `__trial-${trialParts.join("-")}` : "";
  const outPath = path.join(args.out, `${entry.slug}__${view}${trialSuffix}.png`);
  if (!args.force && existsSync(outPath)) {
    console.log(`skip (exists) ${path.relative(ROOT, outPath)}`);
    return { slug: entry.slug, view, status: "skipped", file: outPath };
  }
  let url = `${BASE}/model-viewer.html?slug=${encodeURIComponent(entry.slug)}&view=${view}`;
  if (args.rot) url += `&rot=${encodeURIComponent(args.rot)}`;
  if (args.scale) url += `&scale=${encodeURIComponent(args.scale)}`;
  await cdp.navigate(sessionId, url);
  let status = "ok";
  try {
    const title = await waitFor(async () => {
      const t = await cdp.title(sessionId);
      if (t?.startsWith("ERROR")) throw new Error(t);
      return t === `READY:${entry.slug}:${view}` ? t : null;
    }, args.timeout, `READY:${entry.slug}:${view}`);
    void title;
  } catch (e) {
    status = e.message.startsWith("Timed out") ? "timeout" : "error";
    console.warn(`  ! ${entry.slug} ${view}: ${e.message}`);
  }
  // Capture even on timeout/error so the failure is inspectable.
  await cdp.screenshot(sessionId, outPath);
  console.log(`${status === "ok" ? "ok" : "!! " + status} ${path.relative(ROOT, outPath)}`);
  return { slug: entry.slug, view, status, file: outPath };
}

let vite;
let edge;
let cdp;
try {
  mkdirSync(args.out, { recursive: true });
  vite = await startVite();
  console.log(`Vite up at ${BASE}`);
  const edgePath = findEdge();
  edge = startEdge(edgePath);
  console.log(`Edge up: ${edgePath}`);
  cdp = await Cdp.connect();
  const sessionId = await cdp.newPage();
  const manifest = await fetchManifest(cdp, sessionId);
  writeFileSync(path.join(args.out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(`Manifest: ${manifest.length} entries × ${args.views.length} views`);

  const jobs = [];
  for (const entry of manifest) {
    if (args.only && !args.only.test(entry.slug)) continue;
    for (const view of args.views) jobs.push({ entry, view });
  }
  const selected = args.limit ? jobs.slice(0, args.limit) : jobs;
  console.log(`Capturing ${selected.length} shot(s)…`);

  const index = [];
  for (const { entry, view } of selected) {
    index.push(await shoot(cdp, sessionId, entry, view));
  }
  writeFileSync(path.join(args.out, "index.json"), JSON.stringify(index, null, 2) + "\n");
  const bad = index.filter((r) => r.status !== "ok" && r.status !== "skipped");
  console.log(`Done: ${index.length - bad.length}/${index.length} ok${bad.length ? `, ${bad.length} problem(s): ${bad.map((b) => `${b.slug}/${b.view} (${b.status})`).join(", ")}` : ""}`);
  if (bad.length) process.exitCode = 1;
} finally {
  cdp?.close();
  for (const child of [edge, vite]) {
    if (child && !child.killed) { try { child.kill(); } catch { /* already gone */ } }
  }
}
