#!/usr/bin/env node
/**
 * Capture animated preview GIFs for every current and future animation:
 *   1. Embedded GLB animations discovered automatically across:
 *        - src/assets/models/npc/**
 *        - src/assets/test/**
 *        - public/models/**
 *      (Reads only each GLB's JSON chunk header — fast even for 44 MB / 185 MB files.)
 *   2. Procedural / code-driven animations registered in
 *      `src/tools/animationRegistry.ts`.
 *
 * Each GLB is loaded ONCE in headless Edge (SwiftShader WebGL) and stepped
 * deterministically through all of its clips via `window.__ANIM_VIEWER`.
 * Frames are written to `<out>/_frames/<slug>/<clipSlug>/frame_XXXX.png` and
 * then encoded into looping GIFs + per-model filmstrips + `REPORT.md` by
 * `scripts/build-animation-gifs.py`.
 *
 * Usage:
 *   node scripts/capture-animations.mjs [options]
 *     --only=<regex>         Filter by "<slug>", "<clipName>", or "<slug>__<clipSlug>"
 *     --source=all|glb|procedural  Default: all
 *     --view=hero|front|side|back  Default: hero
 *     --frames=<n>           Override auto frame count per clip
 *     --fps=<n>              Target GIF playback FPS (default: 10)
 *     --min-frames=<n>       Auto minimum frames per clip (default: 10)
 *     --max-frames=<n>       Auto maximum frames per clip (default: 24)
 *     --size=<w>x<h>         Viewport/frame size (default: 480x480)
 *     --force                Re-capture even when the GIF already exists
 *     --limit=<n>            Max number of clips to capture
 *     --timeout=<ms>         Per-model load timeout (default: 120000)
 *     --port=<n>             Vite dev server port (default: 5201)
 *     --out=<dir>            Output directory (default: anim-shots)
 *     --no-gifs              Only capture PNG frames; skip GIF encoding
 *     --gifs-only            Skip browser capture; rebuild GIFs/REPORT from existing frames
 *     --clean-frames         Delete PNG frames after GIFs are built
 */
import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const args = {
    only: null,
    source: "all",
    view: "hero",
    frames: null,
    fps: 10,
    minFrames: 10,
    maxFrames: 24,
    width: 480,
    height: 480,
    force: false,
    limit: null,
    timeout: 120_000,
    port: 5201,
    out: path.join(ROOT, "anim-shots"),
    noGifs: false,
    gifsOnly: false,
    cleanFrames: false,
  };
  for (const a of argv) {
    if (a.startsWith("--only=")) args.only = new RegExp(a.slice(7));
    else if (a.startsWith("--source=")) args.source = a.slice(9);
    else if (a.startsWith("--view=")) args.view = a.slice(7);
    else if (a.startsWith("--frames=")) args.frames = Number(a.slice(9));
    else if (a.startsWith("--fps=")) args.fps = Number(a.slice(6));
    else if (a.startsWith("--min-frames=")) args.minFrames = Number(a.slice(13));
    else if (a.startsWith("--max-frames=")) args.maxFrames = Number(a.slice(13));
    else if (a.startsWith("--size=")) {
      const m = /^(\d+)x(\d+)$/.exec(a.slice(7));
      if (!m) throw new Error(`Invalid --size=${a.slice(7)} (expected WxH, e.g. 480x480)`);
      args.width = Number(m[1]);
      args.height = Number(m[2]);
    } else if (a === "--force") args.force = true;
    else if (a.startsWith("--limit=")) args.limit = Number(a.slice(8));
    else if (a.startsWith("--timeout=")) args.timeout = Number(a.slice(10));
    else if (a.startsWith("--port=")) args.port = Number(a.slice(7));
    else if (a.startsWith("--out=")) args.out = path.resolve(a.slice(6));
    else if (a === "--no-gifs") args.noGifs = true;
    else if (a === "--gifs-only") args.gifsOnly = true;
    else if (a === "--clean-frames") args.cleanFrames = true;
    else if (a === "--help") {
      console.log("Usage: node scripts/capture-animations.mjs [--only=<regex>] [--source=all|glb|procedural] [--view=hero|front|side|back] [--frames=<n>] [--fps=<n>] [--size=480x480] [--force] [--limit=<n>] [--no-gifs] [--gifs-only] [--clean-frames] [--out=<dir>]");
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${a}`);
      process.exit(2);
    }
  }
  if (!["all", "glb", "procedural"].includes(args.source)) {
    throw new Error(`Invalid --source=${args.source} (expected all, glb, or procedural)`);
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const BASE = `http://127.0.0.1:${args.port}`;
const DEBUG_PORT = args.port + 100;

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/\.(glb|gltf)$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "clip";
}

function modelPathToSlug(modelPath) {
  return slugify(modelPath.replace(/^(public\/)?models\//, ""));
}

function walkGlbs(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkGlbs(full, out);
    else if (/\.glb$/i.test(entry.name)) out.push(full);
  }
  return out;
}

/**
 * Read only the GLB JSON chunk header so scanning huge files (e.g. 44 MB / 185 MB)
 * takes milliseconds without loading binary geometry/textures into memory.
 */
function inspectGlbAnimations(filePath) {
  const fd = openSync(filePath, "r");
  try {
    const header = Buffer.alloc(20);
    const bytesRead = readSync(fd, header, 0, 20, 0);
    if (bytesRead < 20) return [];
    const magic = header.readUInt32LE(0);
    if (magic !== 0x46546c67) return []; // "glTF"
    const chunkLen = header.readUInt32LE(12);
    const chunkType = header.readUInt32LE(16);
    if (chunkType !== 0x4e4f534a || chunkLen <= 0 || chunkLen > 64 * 1024 * 1024) return [];
    const jsonBuf = Buffer.alloc(chunkLen);
    readSync(fd, jsonBuf, 0, chunkLen, 20);
    const gltf = JSON.parse(jsonBuf.toString("utf8"));
    const accessors = gltf.accessors || [];
    return (gltf.animations || []).map((anim, index) => {
      let minTime = Infinity;
      let maxTime = -Infinity;
      for (const s of anim.samplers || []) {
        const acc = accessors[s.input];
        if (acc?.min?.[0] !== undefined && Number.isFinite(acc.min[0])) {
          minTime = Math.min(minTime, acc.min[0]);
        }
        if (acc?.max?.[0] !== undefined && Number.isFinite(acc.max[0])) {
          maxTime = Math.max(maxTime, acc.max[0]);
        }
      }
      if (!Number.isFinite(minTime) || !Number.isFinite(maxTime)) {
        minTime = 0;
        maxTime = 1;
      }
      const span = Math.max(0.001, maxTime - minTime);
      return {
        index,
        name: anim.name || `animation_${index}`,
        minTime: Number(minTime.toFixed(4)),
        maxTime: Number(maxTime.toFixed(4)),
        span: Number(span.toFixed(4)),
      };
    });
  } finally {
    closeSync(fd);
  }
}

function chooseFrameTiming(spanSeconds) {
  const frameCount = args.frames
    ? Math.max(2, args.frames)
    : Math.max(args.minFrames, Math.min(args.maxFrames, Math.round(spanSeconds * args.fps)));
  // Keep normal-length clips close to real-time playback while capping ultra-long
  // clips (e.g. 36s fly cycles) to a watchable ~4s loop.
  const naturalDurationMs = spanSeconds * 1000;
  const maxPlaybackMs = 4000;
  const minPlaybackMs = 600;
  const targetPlaybackMs = Math.max(minPlaybackMs, Math.min(maxPlaybackMs, naturalDurationMs));
  const frameDelayMs = Math.max(40, Math.round(targetPlaybackMs / frameCount));
  return { frameCount, frameDelayMs };
}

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

function findPython() {
  const candidates = ["python", "python3", "py"];
  for (const cmd of candidates) {
    const check = spawnSync(cmd, ["-c", "import PIL"], { stdio: "ignore" });
    if (check.status === 0) return cmd;
  }
  throw new Error("Python with Pillow is required to encode GIFs (pip install pillow)");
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
  const child = spawn(
    process.execPath,
    [
      path.join(ROOT, "node_modules/vite/bin/vite.js"),
      "--port", String(args.port), "--strictPort", "--host", "127.0.0.1",
    ],
    { cwd: ROOT, stdio: "ignore" },
  );
  await waitFor(async () => {
    const res = await fetch(`${BASE}/animation-viewer.html`);
    return res.ok;
  }, 60_000, "Vite dev server");
  return child;
}

function startEdge(edgePath) {
  const profile = path.join(homedir(), ".cache", "meet-the-ottomans-anim-shots-edge");
  return spawn(
    edgePath,
    [
      "--headless=new", "--no-sandbox", "--disable-dev-shm-usage",
      "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
      `--window-size=${args.width},${args.height}`, "--hide-scrollbars",
      `--remote-debugging-port=${DEBUG_PORT}`, "--remote-debugging-address=127.0.0.1",
      `--user-data-dir=${profile}`, "about:blank",
    ],
    { cwd: ROOT, stdio: "ignore" },
  );
}

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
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
    await this.send("Emulation.setDeviceMetricsOverride", {
      width: args.width,
      height: args.height,
      deviceScaleFactor: 1,
      mobile: false,
    }, sessionId);
    return sessionId;
  }
  async evaluate(sessionId, expression) {
    const { result, exceptionDetails } = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    }, sessionId);
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? "Runtime.evaluate failed");
    }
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
  close() {
    try { this.ws.close(); } catch { /* already closed */ }
  }
}

async function fetchViewerManifest(cdp, sessionId) {
  await cdp.navigate(sessionId, `${BASE}/animation-viewer.html?manifest=1`);
  await waitFor(async () => (await cdp.title(sessionId)) === "MANIFEST-READY", 30_000, "animation manifest");
  const json = await cdp.evaluate(sessionId, "document.getElementById('manifest').textContent");
  return JSON.parse(json);
}

const SPAWN_FALLBACK_ROTATIONS = {
  // Mirrors DEFAULT_FALLBACK_NPC_MODEL in src/world/npc/sceneNpcSystem.ts.
  "test/armored_king.glb": [-90, 0, 0],
};

function discoverGlbEntries(modelManifest) {
  const byModelPath = new Map(modelManifest.map((m) => [m.modelPath.replace(/\\/g, "/"), m]));
  const scanDirs = [
    path.join(ROOT, "src/assets/models/npc"),
    path.join(ROOT, "src/assets/test"),
    path.join(ROOT, "public/models"),
  ];
  const entries = [];
  for (const dir of scanDirs) {
    for (const filePath of walkGlbs(dir).sort()) {
      const clips = inspectGlbAnimations(filePath);
      if (clips.length === 0) continue;
      const relFromRoot = path.relative(ROOT, filePath).replace(/\\/g, "/");
      const modelPath = relFromRoot.startsWith("src/assets/")
        ? relFromRoot.slice("src/assets/".length)
        : relFromRoot; // e.g. public/models/...
      const preset = byModelPath.get(modelPath);
      const slug = preset?.slug ?? modelPathToSlug(modelPath);
      const rotation = preset?.rotation ?? SPAWN_FALLBACK_ROTATIONS[modelPath] ?? [0, 0, 0];
      const scale = preset?.scale ?? [1, 1, 1];
      for (const clip of clips) {
        const clipSlug = slugify(clip.name);
        const { frameCount, frameDelayMs } = chooseFrameTiming(clip.span);
        entries.push({
          key: `${slug}__${clipSlug}`,
          slug,
          clipSlug,
          clipName: clip.name,
          clipIndex: clip.index,
          source: "glb",
          modelPath,
          rotation,
          scale,
          view: args.view,
          minTime: clip.minTime,
          maxTime: clip.maxTime,
          span: clip.span,
          frameCount,
          frameDelayMs,
          description: "",
        });
      }
    }
  }
  return entries;
}

function buildProceduralEntries(modelManifest, proceduralSummaries) {
  const bySlug = new Map(modelManifest.map((m) => [m.slug, m]));
  return proceduralSummaries.map((proc) => {
    const target = bySlug.get(proc.targetSlug);
    const clipSlug = slugify(proc.id);
    const { frameCount, frameDelayMs } = chooseFrameTiming(proc.durationSeconds);
    return {
      key: `${proc.targetSlug}__${clipSlug}`,
      slug: proc.targetSlug,
      clipSlug,
      clipName: proc.label,
      proceduralId: proc.id,
      source: "procedural",
      modelPath: target?.modelPath ?? "models/npc/Crusader.glb",
      rotation: target?.rotation ?? [0, 0, 0],
      scale: target?.scale ?? [1, 1, 1],
      view: args.view,
      minTime: 0,
      maxTime: proc.durationSeconds,
      span: proc.durationSeconds,
      frameCount,
      frameDelayMs,
      description: proc.description ?? "",
    };
  });
}

function runGifBuilder() {
  const pythonCmd = findPython();
  const scriptPath = path.join(ROOT, "scripts/build-animation-gifs.py");
  console.log(`Building GIFs and contact sheets with ${pythonCmd}…`);
  const result = spawnSync(pythonCmd, [scriptPath, "--out", args.out], {
    cwd: ROOT,
    stdio: "inherit",
  });
  if (result.status !== 0) {
    throw new Error(`build-animation-gifs.py exited with code ${result.status}`);
  }
  if (args.cleanFrames) {
    rmSync(path.join(args.out, "_frames"), { recursive: true, force: true });
  }
}

if (args.gifsOnly) {
  runGifBuilder();
  process.exit(0);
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

  const viewerManifest = await fetchViewerManifest(cdp, sessionId);
  const glbEntries = args.source === "procedural" ? [] : discoverGlbEntries(viewerManifest.models);
  const procEntries = args.source === "glb"
    ? []
    : buildProceduralEntries(viewerManifest.models, viewerManifest.procedural);

  // Deduplicate clipSlug collisions within the same model slug.
  const allEntries = [...glbEntries, ...procEntries];
  const seenKeys = new Map();
  for (const entry of allEntries) {
    const count = (seenKeys.get(entry.key) ?? 0) + 1;
    seenKeys.set(entry.key, count);
    if (count > 1) {
      entry.clipSlug = `${entry.clipSlug}-${count}`;
      entry.key = `${entry.slug}__${entry.clipSlug}`;
    }
  }

  writeFileSync(path.join(args.out, "manifest.json"), JSON.stringify(allEntries, null, 2) + "\n");
  console.log(`Manifest: ${glbEntries.length} GLB clip(s), ${procEntries.length} procedural animation(s)`);

  const filtered = allEntries.filter((entry) => {
    if (!args.only) return true;
    return args.only.test(entry.key) || args.only.test(entry.slug) || args.only.test(entry.clipName);
  });
  const selected = args.limit ? filtered.slice(0, args.limit) : filtered;
  console.log(`Capturing ${selected.length} animation(s)…`);

  // Group by modelPath so heavy GLBs load ONCE per run.
  const groups = new Map();
  for (const entry of selected) {
    const gifPath = path.join(args.out, `${entry.key}.gif`);
    if (!args.force && existsSync(gifPath)) {
      console.log(`skip (exists) ${path.relative(ROOT, gifPath)}`);
      continue;
    }
    const groupKey = `${entry.slug}|${entry.modelPath}|${entry.rotation.join(",")}|${entry.scale.join(",")}`;
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey).push(entry);
  }

  const index = [];
  for (const entry of selected) {
    const gifPath = path.join(args.out, `${entry.key}.gif`);
    if (!args.force && existsSync(gifPath)) {
      index.push({ key: entry.key, slug: entry.slug, clipSlug: entry.clipSlug, status: "skipped" });
    }
  }

  for (const entries of groups.values()) {
    const first = entries[0];
    let url = `${BASE}/animation-viewer.html?slug=${encodeURIComponent(first.slug)}&modelPath=${encodeURIComponent(first.modelPath)}&rot=${encodeURIComponent(first.rotation.join(","))}&scale=${encodeURIComponent(first.scale.join(","))}&view=${encodeURIComponent(first.view)}`;
    if (first.source === "procedural") {
      url += `&procedural=${encodeURIComponent(first.proceduralId)}`;
    } else {
      url += `&clip=${encodeURIComponent(String(first.clipIndex))}`;
    }

    console.log(`Loading ${first.slug} (${first.modelPath}) for ${entries.length} clip(s)…`);
    let pageReady = false;
    try {
      await cdp.navigate(sessionId, url);
      await waitFor(async () => {
        const t = await cdp.title(sessionId);
        if (t?.startsWith("ERROR")) throw new Error(t);
        return t?.startsWith("READY:") ? t : null;
      }, args.timeout, `READY:${first.slug}`);
      pageReady = true;
    } catch (e) {
      console.error(`  ! failed to load ${first.slug}: ${e.message}`);
      for (const entry of entries) {
        index.push({ key: entry.key, slug: entry.slug, clipSlug: entry.clipSlug, status: "error", error: e.message });
      }
      continue;
    }

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const framesDir = path.join(args.out, "_frames", entry.slug, entry.clipSlug);
      rmSync(framesDir, { recursive: true, force: true });
      mkdirSync(framesDir, { recursive: true });
      try {
        if (i > 0 || !pageReady) {
          if (entry.source === "procedural") {
            await cdp.evaluate(sessionId, `window.__ANIM_VIEWER.selectProcedural(${JSON.stringify(entry.proceduralId)}, ${JSON.stringify(entry.view)})`);
          } else {
            await cdp.evaluate(sessionId, `window.__ANIM_VIEWER.selectGlbClip(${entry.clipIndex}, ${JSON.stringify(entry.view)})`);
          }
        }
        const n = entry.frameCount;
        for (let f = 0; f < n; f++) {
          const tNorm = n === 1 ? 0 : f / (n - 1);
          await cdp.evaluate(sessionId, `window.__ANIM_VIEWER.seekNormalized(${tNorm})`);
          const framePath = path.join(framesDir, `frame_${String(f).padStart(4, "0")}.png`);
          await cdp.screenshot(sessionId, framePath);
        }
        console.log(`ok ${entry.key} (${n} frames, ${entry.span.toFixed(2)}s span)`);
        index.push({ key: entry.key, slug: entry.slug, clipSlug: entry.clipSlug, status: "ok", frames: n });
      } catch (e) {
        console.warn(`  ! ${entry.key}: ${e.message}`);
        index.push({ key: entry.key, slug: entry.slug, clipSlug: entry.clipSlug, status: "error", error: e.message });
      }
    }
  }

  writeFileSync(path.join(args.out, "index.json"), JSON.stringify(index, null, 2) + "\n");
  const bad = index.filter((r) => r.status === "error");
  console.log(`Capture done: ${index.length - bad.length}/${index.length} ok${bad.length ? `, ${bad.length} error(s)` : ""}`);

  if (!args.noGifs) {
    runGifBuilder();
  }
  if (bad.length) process.exitCode = 1;
} finally {
  cdp?.close();
  for (const child of [edge, vite]) {
    if (child && !child.killed) {
      try { child.kill(); } catch { /* already gone */ }
    }
  }
}
