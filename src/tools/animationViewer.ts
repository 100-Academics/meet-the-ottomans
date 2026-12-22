import {
  AnimClip,
  AnimEvaluator,
  AnimTrack,
  AppBase,
  AppOptions,
  Asset,
  BoxGeometry,
  CameraComponentSystem,
  Color,
  ContainerHandler,
  createGraphicsDevice,
  DefaultAnimBinder,
  Entity,
  FILLMODE_FILL_WINDOW,
  LightComponentSystem,
  Mesh,
  MeshInstance,
  PlaneGeometry,
  Quat,
  RenderComponentSystem,
  RESOLUTION_AUTO,
  StandardMaterial,
  TextureHandler,
  Vec3,
} from "playcanvas";
import { getOrCloneEntityStandardMaterials, pushMaterialEmissiveOverride } from "../util/combatFeedback";
import { loadModel } from "../util/loadModel";
import {
  listProceduralAnimationSummaries,
  PROCEDURAL_ANIMATIONS,
  type ProceduralAnimationSpec,
} from "./animationRegistry";
import { buildModelManifest, type ModelShotEntry } from "./modelManifest";

/**
 * Dev-only animation viewer:
 *   animation-viewer.html?slug=<slug>&clip=<nameOrIndex>&view=hero|front|side|back
 *   animation-viewer.html?procedural=<id>&slug=<optionalSlug>&view=hero
 *   animation-viewer.html?slug=<slug>&clip=0&play=1    (interactive live loop)
 *   animation-viewer.html?manifest=1                   (JSON dump, no WebGL)
 *
 * Loads a GLB model ONCE and exposes `window.__ANIM_VIEWER` so
 * `scripts/capture-animations.mjs` can step through every embedded clip
 * (and every registered procedural animation) deterministically without
 * reloading heavy GLBs per clip or waiting in real time.
 *
 * Important PlayCanvas/glTF quirk: `glb-parser.js` does NOT shift track
 * keyframe timestamps to start at 0, so concatenated timelines (like
 * dragon_king.glb's `Qishilong_walk`) have `inputs` in e.g. [134.10, 135.83].
 * We scan `track.inputs` to find the true active `[minTime, maxTime]` span.
 */

export type AnimView = "front" | "side" | "back" | "hero";

const VIEW_DIRECTIONS: Record<AnimView, Vec3> = {
  front: new Vec3(0, 0.1, 1).normalize(),
  back: new Vec3(0, 0.1, -1).normalize(),
  side: new Vec3(1, 0.1, 0).normalize(),
  hero: new Vec3(1, 0.42, 1).normalize(),
};

interface WorldAabb {
  min: Vec3;
  max: Vec3;
  center: Vec3;
  size: Vec3;
}

interface NodeTransformSnapshot {
  node: Entity;
  position: Vec3;
  rotation: Quat;
  scale: Vec3;
}

export interface ClipMeta {
  index: number;
  name: string;
  minTime: number;
  maxTime: number;
  span: number;
  trackDuration: number;
}

interface LoadedContainerInfo {
  entity: Entity;
  tracks: AnimTrack[];
  clips: ClipMeta[];
  restTransforms: NodeTransformSnapshot[];
  rootBasePosition: Vec3;
  rootBaseEuler: Vec3;
  rootBaseScale: Vec3;
}

interface ViewerApi {
  ready: boolean;
  modelPath: string;
  slug: string;
  clips: ClipMeta[];
  selectGlbClip: (clipIndex: number, view?: AnimView) => Promise<ClipMeta>;
  selectProcedural: (id: string, view?: AnimView) => Promise<{ id: string; durationSeconds: number }>;
  seekNormalized: (tNorm: number) => Promise<{ time: number; progress: number }>;
  seekTime: (timeSeconds: number) => Promise<{ time: number; progress: number }>;
  waitFrames: (count?: number) => Promise<void>;
  setView: (view: AnimView) => void;
}

declare global {
  interface Window {
    __ANIM_VIEWER?: ViewerApi;
  }
}

function getTrackTimeRange(track: AnimTrack): { minTime: number; maxTime: number; span: number } {
  let minTime = Number.POSITIVE_INFINITY;
  let maxTime = Number.NEGATIVE_INFINITY;
  const inputs = track.inputs ?? [];
  for (const animData of inputs) {
    const data = animData?.data;
    if (!data || data.length === 0) continue;
    const first = data[0];
    const last = data[data.length - 1];
    if (Number.isFinite(first)) minTime = Math.min(minTime, first);
    if (Number.isFinite(last)) maxTime = Math.max(maxTime, last);
  }
  if (!Number.isFinite(minTime) || !Number.isFinite(maxTime)) {
    const fallbackMax = Number.isFinite(track.duration) && track.duration > 0 ? track.duration : 1;
    return { minTime: 0, maxTime: fallbackMax, span: fallbackMax };
  }
  const span = Math.max(0.001, maxTime - minTime);
  return { minTime, maxTime, span };
}

function snapshotHierarchyTransforms(root: Entity): NodeTransformSnapshot[] {
  const out: NodeTransformSnapshot[] = [];
  const visit = (node: Entity) => {
    out.push({
      node,
      position: node.getLocalPosition().clone(),
      rotation: node.getLocalRotation().clone(),
      scale: node.getLocalScale().clone(),
    });
    for (const child of node.children) {
      visit(child as Entity);
    }
  };
  visit(root);
  return out;
}

function restoreHierarchyTransforms(snapshots: NodeTransformSnapshot[]): void {
  for (const snap of snapshots) {
    snap.node.setLocalPosition(snap.position);
    snap.node.setLocalRotation(snap.rotation);
    snap.node.setLocalScale(snap.scale);
  }
}

function computeWorldAabb(root: Entity): WorldAabb | null {
  const min = new Vec3(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
  const max = new Vec3(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY);
  let found = false;

  const visit = (node: Entity) => {
    const renderComp = node.render as { syncBoundingBox?: () => void } | undefined;
    if (typeof renderComp?.syncBoundingBox === "function") {
      renderComp.syncBoundingBox();
    }
    const meshInstances: MeshInstance[] | undefined = node.render?.meshInstances;
    if (meshInstances) {
      for (const meshInstance of meshInstances) {
        const aabb = meshInstance.aabb;
        if (!aabb) continue;
        const lo = aabb.getMin();
        const hi = aabb.getMax();
        if (!Number.isFinite(lo.x) || !Number.isFinite(hi.x)) continue;
        min.x = Math.min(min.x, lo.x);
        min.y = Math.min(min.y, lo.y);
        min.z = Math.min(min.z, lo.z);
        max.x = Math.max(max.x, hi.x);
        max.y = Math.max(max.y, hi.y);
        max.z = Math.max(max.z, hi.z);
        found = true;
      }
    }
    for (const child of node.children) visit(child as Entity);
  };

  visit(root);
  if (!found) return null;
  const center = new Vec3((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
  const size = new Vec3(max.x - min.x, max.y - min.y, max.z - min.z);
  return { min, max, center, size };
}

function unionAabbs(list: WorldAabb[]): WorldAabb | null {
  if (list.length === 0) return null;
  const min = list[0].min.clone();
  const max = list[0].max.clone();
  for (let i = 1; i < list.length; i++) {
    const a = list[i];
    min.x = Math.min(min.x, a.min.x);
    min.y = Math.min(min.y, a.min.y);
    min.z = Math.min(min.z, a.min.z);
    max.x = Math.max(max.x, a.max.x);
    max.y = Math.max(max.y, a.max.y);
    max.z = Math.max(max.z, a.max.z);
  }
  const center = new Vec3((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
  const size = new Vec3(max.x - min.x, max.y - min.y, max.z - min.z);
  return { min, max, center, size };
}

function addPropBox(
  app: AppBase,
  geometry: BoxGeometry | PlaneGeometry,
  material: StandardMaterial,
  position: Vec3,
  scale: Vec3,
): Entity {
  const mesh = Mesh.fromGeometry(app.graphicsDevice, geometry);
  const entity = new Entity("anim-prop");
  entity.addComponent("render", { meshInstances: [new MeshInstance(mesh, material)] });
  entity.setLocalPosition(position);
  entity.setLocalScale(scale);
  app.root.addChild(entity);
  return entity;
}

function addLight(app: AppBase, position: Vec3, intensity: number): void {
  const light = new Entity("light");
  light.addComponent("light", { type: "directional", color: new Color(1, 0.96, 0.9), intensity });
  light.setLocalPosition(position);
  light.lookAt(new Vec3(0, 0, 0));
  app.root.addChild(light);
}

function parseVec3(raw: string | null): [number, number, number] | null {
  if (!raw) return null;
  const parts = raw.split(",").map(Number);
  if (parts.length === 1 && Number.isFinite(parts[0])) return [parts[0], parts[0], parts[0]];
  if (parts.length === 3 && parts.every(Number.isFinite)) return parts as [number, number, number];
  return null;
}

/**
 * Load a container GLB and return both the instantiated entity and its parsed
 * `AnimTrack`s. Resolves `src/assets/**` via Vite's `import.meta.glob` (same
 * index as `loadModel.ts`), and also supports `/models/...` files under `public/`.
 */
const allAssetUrls = import.meta.glob("../assets/**/*.{glb,gltf}", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

function resolveContainerUrl(modelPath: string): string | null {
  const cleaned = modelPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (cleaned.startsWith("public/")) {
    return `./${cleaned.slice("public/".length)}`;
  }
  const direct = `../assets/${cleaned}`;
  if (allAssetUrls[direct]) return allAssetUrls[direct];
  const underModels = `../assets/models/${cleaned}`;
  if (allAssetUrls[underModels]) return allAssetUrls[underModels];
  return null;
}

function loadContainerWithTracks(
  app: AppBase,
  modelPath: string,
  rotation: [number, number, number],
  scale: [number, number, number],
): Promise<LoadedContainerInfo> {
  const resolvedUrl = resolveContainerUrl(modelPath);
  if (!resolvedUrl) {
    // Fallback to loadModel (no tracks) only if URL wasn't found above.
    return loadModel(modelPath, app, {
      autoCollision: false,
      position: [0, 0, 0],
      rotation: [...rotation],
      scale: [...scale],
    }).then((m) => {
      m.modelEntity.syncHierarchy();
      return {
        entity: m.modelEntity,
        tracks: [],
        clips: [],
        restTransforms: snapshotHierarchyTransforms(m.modelEntity),
        rootBasePosition: m.modelEntity.getLocalPosition().clone(),
        rootBaseEuler: m.modelEntity.getLocalEulerAngles().clone(),
        rootBaseScale: m.modelEntity.getLocalScale().clone(),
      };
    });
  }

  return new Promise((resolve, reject) => {
    app.assets.loadFromUrl(resolvedUrl, "container", (err, asset?: Asset) => {
      if (err || !asset?.resource) {
        return reject(new Error(`Failed to load container "${modelPath}": ${err ?? "no resource"}`));
      }
      const res = asset.resource as {
        instantiateRenderEntity?: () => Entity;
        instantiateModel?: () => Entity;
        animations?: Asset[];
      };
      const entity = res.instantiateRenderEntity?.() ?? res.instantiateModel?.();
      if (!entity) {
        return reject(new Error(`No render entity could be instantiated from "${modelPath}"`));
      }
      entity.name = entity.name || "AnimModel";
      entity.setLocalPosition(0, 0, 0);
      entity.setLocalEulerAngles(rotation[0], rotation[1], rotation[2]);
      entity.setLocalScale(scale[0], scale[1], scale[2]);
      app.root.addChild(entity);
      entity.syncHierarchy();

      const tracks: AnimTrack[] = [];
      const clips: ClipMeta[] = [];
      for (const animAsset of res.animations ?? []) {
        const track = animAsset?.resource as AnimTrack | undefined;
        if (!track) continue;
        const range = getTrackTimeRange(track);
        clips.push({
          index: tracks.length,
          name: track.name || `animation_${tracks.length}`,
          minTime: range.minTime,
          maxTime: range.maxTime,
          span: range.span,
          trackDuration: track.duration,
        });
        tracks.push(track);
      }

      resolve({
        entity,
        tracks,
        clips,
        restTransforms: snapshotHierarchyTransforms(entity),
        rootBasePosition: entity.getLocalPosition().clone(),
        rootBaseEuler: entity.getLocalEulerAngles().clone(),
        rootBaseScale: entity.getLocalScale().clone(),
      });
    });
  });
}

function resolveModelConfig(
  slug: string | null,
  modelPathParam: string | null,
  rotParam: string | null,
  scaleParam: string | null,
  manifest: ModelShotEntry[],
): { slug: string; modelPath: string; rotation: [number, number, number]; scale: [number, number, number] } | null {
  const manifestEntry = slug ? manifest.find((e) => e.slug === slug) : undefined;
  if (manifestEntry) {
    return {
      slug: manifestEntry.slug,
      modelPath: manifestEntry.modelPath,
      rotation: parseVec3(rotParam) ?? [...manifestEntry.rotation],
      scale: parseVec3(scaleParam) ?? [...manifestEntry.scale],
    };
  }
  if (modelPathParam) {
    const inferredSlug = slug ?? modelPathParam
      .replace(/^(public\/)?models\//, "")
      .replace(/\.(glb|gltf)$/i, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase();
    return {
      slug: inferredSlug,
      modelPath: modelPathParam,
      rotation: parseVec3(rotParam) ?? [0, 0, 0],
      scale: parseVec3(scaleParam) ?? [1, 1, 1],
    };
  }
  return null;
}

async function runViewer(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const modelManifest = buildModelManifest();

  if (params.get("manifest") === "1") {
    const pre = document.createElement("pre");
    pre.id = "manifest";
    pre.textContent = JSON.stringify(
      {
        models: modelManifest,
        procedural: listProceduralAnimationSummaries(),
      },
      null,
      2,
    );
    document.body.appendChild(pre);
    document.title = "MANIFEST-READY";
    return;
  }

  const proceduralParam = params.get("procedural");
  const initialProcSpec = proceduralParam
    ? PROCEDURAL_ANIMATIONS.find((p) => p.id === proceduralParam) ?? null
    : null;
  if (proceduralParam && !initialProcSpec) {
    document.title = `ERROR:unknown procedural=${proceduralParam}`;
    document.body.textContent = `Unknown procedural animation "${proceduralParam}". Valid: ${PROCEDURAL_ANIMATIONS.map((p) => p.id).join(", ")}`;
    return;
  }

  const requestedSlug = params.get("slug") ?? initialProcSpec?.targetSlug ?? null;
  const modelConfig = resolveModelConfig(
    requestedSlug,
    params.get("modelPath"),
    params.get("rot"),
    params.get("scale"),
    modelManifest,
  );
  if (!modelConfig) {
    document.title = `ERROR:unknown slug=${requestedSlug}`;
    document.body.textContent = `Unknown slug "${requestedSlug}" and no ?modelPath= provided.`;
    return;
  }

  const initialView = ((params.get("view") ?? "hero") as AnimView);
  let activeView: AnimView = initialView in VIEW_DIRECTIONS ? initialView : "hero";

  const canvas = document.getElementById("application-canvas") as HTMLCanvasElement;
  const app = new AppBase(canvas);
  (globalThis as unknown as { app: AppBase }).app = app;
  const createOptions = new AppOptions();
  createOptions.graphicsDevice = await createGraphicsDevice(canvas);
  createOptions.componentSystems = [
    RenderComponentSystem,
    CameraComponentSystem,
    LightComponentSystem,
  ];
  createOptions.resourceHandlers = [TextureHandler, ContainerHandler];
  app.init(createOptions);
  app.setCanvasFillMode(FILLMODE_FILL_WINDOW);
  app.setCanvasResolution(RESOLUTION_AUTO);
  app.start();

  addLight(app, new Vec3(10, 18, 8), 1.45);
  addLight(app, new Vec3(-12, 8, -10), 0.55);

  const cameraEntity = new Entity("camera");
  cameraEntity.addComponent("camera", { fov: 40, nearClip: 0.1, farClip: 10000 });
  if (cameraEntity.camera) {
    cameraEntity.camera.clearColor = new Color(0.13, 0.15, 0.19);
    cameraEntity.camera.clearColorBuffer = true;
  }
  app.root.addChild(cameraEntity);

  const loaded = await loadContainerWithTracks(
    app,
    modelConfig.modelPath,
    modelConfig.rotation,
    modelConfig.scale,
  );

  // Persistent emissive override handles for procedural animations.
  let emissiveReleases: Array<() => void> = [];
  const clearEmissiveOverrides = () => {
    for (const release of emissiveReleases) release();
    emissiveReleases = [];
  };
  const setEmissiveOverride = (rgb: [number, number, number] | null, intensity = 1.3) => {
    clearEmissiveOverrides();
    if (!rgb) return;
    try {
      const materials = getOrCloneEntityStandardMaterials(loaded.entity);
      for (const mat of materials) {
        emissiveReleases.push(pushMaterialEmissiveOverride(mat, rgb, intensity));
      }
    } catch {
      // Ignore if material cloning isn't supported.
    }
  };

  let propEntities: Entity[] = [];
  const clearProps = () => {
    for (const p of propEntities) p.destroy();
    propEntities = [];
  };

  const labelEl = document.getElementById("label");
  let activeMode: "glb" | "procedural" = "glb";
  let activeClipMeta: ClipMeta | null = null;
  let activeProcSpec: ProceduralAnimationSpec | null = null;
  let activeEvaluator: AnimEvaluator | null = null;
  let activeAnimClip: AnimClip | null = null;
  let framedAabb: WorldAabb | null = null;
  let framedBasePosition = loaded.rootBasePosition.clone();

  const waitFrames = (count = 2): Promise<void> =>
    new Promise((resolve) => {
      let remaining = Math.max(1, count);
      const onPostRender = () => {
        remaining -= 1;
        if (remaining <= 0) {
          app.off("postrender", onPostRender);
          resolve();
        }
      };
      app.on("postrender", onPostRender);
    });

  const updateLabel = (timeSeconds: number, progress: number) => {
    if (!labelEl) return;
    const clipLabel = activeMode === "glb"
      ? `${activeClipMeta?.name ?? "(none)"} [glb]`
      : `${activeProcSpec?.label ?? "(none)"} [procedural]`;
    const spanText = activeMode === "glb" && activeClipMeta
      ? `${timeSeconds.toFixed(2)}s  (${activeClipMeta.minTime.toFixed(2)}–${activeClipMeta.maxTime.toFixed(2)}s, ${activeClipMeta.span.toFixed(2)}s)`
      : `${timeSeconds.toFixed(2)}s / ${(activeProcSpec?.durationSeconds ?? 1).toFixed(2)}s`;
    labelEl.textContent = [
      `${modelConfig.slug}  ·  ${clipLabel}`,
      `${spanText}  ·  ${(progress * 100).toFixed(0)}%  ·  view=${activeView}`,
    ].join("\n");
  };

  const applyCameraAndProps = (aabb: WorldAabb | null, buildProps: boolean) => {
    if (buildProps) {
      clearProps();
      const radius = aabb ? aabb.size.length() / 2 : 1;
      const extent = Math.max(radius * 2.6, 1);
      const groundMat = new StandardMaterial();
      groundMat.diffuse = new Color(0.32, 0.35, 0.4);
      groundMat.emissive = new Color(0.05, 0.05, 0.06);
      propEntities.push(
        addPropBox(app, new PlaneGeometry(), groundMat, new Vec3(0, -0.001, 0), new Vec3(extent * 2, 1, extent * 2)),
      );
      const t = Math.max(radius * 0.022, 0.01);
      const axis = (color: Color, pos: Vec3, scale: Vec3) => {
        const m = new StandardMaterial();
        m.diffuse = color.clone();
        m.emissive = color.clone();
        m.emissiveIntensity = 1;
        propEntities.push(addPropBox(app, new BoxGeometry(), m, pos, scale));
      };
      axis(new Color(0.9, 0.15, 0.1), new Vec3(extent / 2, t / 2, 0), new Vec3(extent, t, t));
      axis(new Color(0.1, 0.85, 0.2), new Vec3(0, t / 2, extent / 2), new Vec3(t, t, extent));
      axis(new Color(0.2, 0.45, 1), new Vec3(0, extent / 2, 0), new Vec3(t, extent, t));
    }

    const radius = aabb ? Math.max(0.25, aabb.size.length() / 2) : 1;
    const center = aabb?.center ?? new Vec3(0, 1, 0);
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const vFov = (40 * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    // Slightly looser margin than model-viewer so swinging limbs/tails stay framed.
    const distance = (radius / Math.tan(Math.min(vFov, hFov) / 2)) * 1.24;
    const dir = VIEW_DIRECTIONS[activeView];
    cameraEntity.setPosition(
      center.x + dir.x * distance,
      center.y + dir.y * distance,
      center.z + dir.z * distance,
    );
    cameraEntity.lookAt(center);
    if (cameraEntity.camera) {
      cameraEntity.camera.nearClip = Math.max(distance / 100, 0.01);
      cameraEntity.camera.farClip = distance * 25;
    }
  };

  const applyGlbTime = (timeSeconds: number): { time: number; progress: number } => {
    if (!activeEvaluator || !activeAnimClip || !activeClipMeta) {
      return { time: 0, progress: 0 };
    }
    const clamped = Math.max(activeClipMeta.minTime, Math.min(activeClipMeta.maxTime, timeSeconds));
    activeAnimClip.time = clamped;
    activeEvaluator.update(0);
    loaded.entity.syncHierarchy();
    const progress = (clamped - activeClipMeta.minTime) / Math.max(0.001, activeClipMeta.span);
    updateLabel(clamped, progress);
    return { time: clamped, progress };
  };

  const applyProceduralTime = (timeSeconds: number): { time: number; progress: number } => {
    if (!activeProcSpec) return { time: 0, progress: 0 };
    const duration = Math.max(0.001, activeProcSpec.durationSeconds);
    const clamped = Math.max(0, Math.min(duration, timeSeconds));
    const progress = clamped / duration;
    activeProcSpec.apply({
      entity: loaded.entity,
      basePosition: framedBasePosition,
      baseEuler: loaded.rootBaseEuler,
      baseScale: loaded.rootBaseScale,
      timeSeconds: clamped,
      durationSeconds: duration,
      progress,
      setEmissiveOverride,
    });
    loaded.entity.syncHierarchy();
    updateLabel(clamped, progress);
    return { time: clamped, progress };
  };

  const resetModelState = () => {
    clearEmissiveOverrides();
    activeEvaluator = null;
    activeAnimClip = null;
    restoreHierarchyTransforms(loaded.restTransforms);
    loaded.entity.syncHierarchy();
  };

  const sampleAndFrameCurrentAnimation = async (sampleCount: number): Promise<void> => {
    // First rough frame so skinned meshes run one skinning pass.
    if (activeMode === "glb" && activeClipMeta) {
      applyGlbTime(activeClipMeta.minTime);
    } else if (activeMode === "procedural") {
      framedBasePosition = loaded.rootBasePosition.clone();
      applyProceduralTime(0);
    }
    applyCameraAndProps(computeWorldAabb(loaded.entity), false);
    await waitFrames(1);

    const samples: WorldAabb[] = [];
    const n = Math.max(1, sampleCount);
    for (let i = 0; i < n; i++) {
      const tNorm = n === 1 ? 0 : i / (n - 1);
      if (activeMode === "glb" && activeClipMeta) {
        applyGlbTime(activeClipMeta.minTime + tNorm * activeClipMeta.span);
      } else if (activeMode === "procedural" && activeProcSpec) {
        applyProceduralTime(tNorm * activeProcSpec.durationSeconds);
      }
      await waitFrames(1);
      const a = computeWorldAabb(loaded.entity);
      if (a) samples.push(a);
    }

    const rawUnion = unionAabbs(samples);
    if (rawUnion) {
      const shiftX = -rawUnion.center.x;
      const shiftY = -rawUnion.min.y;
      const shiftZ = -rawUnion.center.z;
      const pos = loaded.entity.getPosition();
      loaded.entity.setPosition(pos.x + shiftX, pos.y + shiftY, pos.z + shiftZ);
      loaded.entity.syncHierarchy();
      framedBasePosition = loaded.entity.getLocalPosition().clone();
      framedAabb = {
        min: new Vec3(rawUnion.min.x + shiftX, rawUnion.min.y + shiftY, rawUnion.min.z + shiftZ),
        max: new Vec3(rawUnion.max.x + shiftX, rawUnion.max.y + shiftY, rawUnion.max.z + shiftZ),
        center: new Vec3(0, rawUnion.center.y + shiftY, 0),
        size: rawUnion.size.clone(),
      };
    } else {
      framedBasePosition = loaded.rootBasePosition.clone();
      framedAabb = null;
    }

    if (activeMode === "glb" && activeClipMeta) {
      applyGlbTime(activeClipMeta.minTime);
    } else if (activeMode === "procedural") {
      applyProceduralTime(0);
    }
    applyCameraAndProps(framedAabb, true);
    await waitFrames(2);
  };

  const selectGlbClip = async (clipIndex: number, view?: AnimView): Promise<ClipMeta> => {
    const track = loaded.tracks[clipIndex];
    const meta = loaded.clips[clipIndex];
    if (!track || !meta) {
      throw new Error(`Clip index ${clipIndex} out of range (0..${loaded.clips.length - 1})`);
    }
    if (view && view in VIEW_DIRECTIONS) activeView = view;
    resetModelState();
    activeMode = "glb";
    activeProcSpec = null;
    activeClipMeta = meta;

    const binder = new DefaultAnimBinder(loaded.entity);
    const evaluator = new AnimEvaluator(binder);
    const animClip = new AnimClip(track, meta.minTime, 0, true, false);
    evaluator.addClip(animClip);
    activeEvaluator = evaluator;
    activeAnimClip = animClip;

    await sampleAndFrameCurrentAnimation(5);
    return meta;
  };

  const selectProcedural = async (
    id: string,
    view?: AnimView,
  ): Promise<{ id: string; durationSeconds: number }> => {
    const spec = PROCEDURAL_ANIMATIONS.find((p) => p.id === id);
    if (!spec) {
      throw new Error(`Unknown procedural animation "${id}"`);
    }
    if (view && view in VIEW_DIRECTIONS) activeView = view;
    resetModelState();
    activeMode = "procedural";
    activeClipMeta = null;
    activeProcSpec = spec;

    await sampleAndFrameCurrentAnimation(5);
    return { id: spec.id, durationSeconds: spec.durationSeconds };
  };

  const seekNormalized = async (tNorm: number): Promise<{ time: number; progress: number }> => {
    const clamped = Math.max(0, Math.min(1, tNorm));
    let result: { time: number; progress: number };
    if (activeMode === "glb" && activeClipMeta) {
      result = applyGlbTime(activeClipMeta.minTime + clamped * activeClipMeta.span);
    } else if (activeMode === "procedural" && activeProcSpec) {
      result = applyProceduralTime(clamped * activeProcSpec.durationSeconds);
    } else {
      result = { time: 0, progress: 0 };
    }
    await waitFrames(2);
    return result;
  };

  const seekTime = async (timeSeconds: number): Promise<{ time: number; progress: number }> => {
    const result = activeMode === "glb"
      ? applyGlbTime(timeSeconds)
      : applyProceduralTime(timeSeconds);
    await waitFrames(2);
    return result;
  };

  const api: ViewerApi = {
    ready: false,
    modelPath: modelConfig.modelPath,
    slug: modelConfig.slug,
    clips: loaded.clips,
    selectGlbClip,
    selectProcedural,
    seekNormalized,
    seekTime,
    waitFrames,
    setView: (view: AnimView) => {
      if (view in VIEW_DIRECTIONS) {
        activeView = view;
        applyCameraAndProps(framedAabb, false);
      }
    },
  };
  window.__ANIM_VIEWER = api;

  // Initialize whichever clip/procedural the URL asked for (defaulting to clip 0 if present).
  if (initialProcSpec) {
    await selectProcedural(initialProcSpec.id, activeView);
  } else if (loaded.clips.length > 0) {
    const clipParam = params.get("clip") ?? "0";
    const parsedIndex = Number(clipParam);
    const clipIndex = Number.isInteger(parsedIndex) && parsedIndex >= 0 && parsedIndex < loaded.clips.length
      ? parsedIndex
      : Math.max(0, loaded.clips.findIndex((c) => c.name === clipParam));
    await selectGlbClip(clipIndex, activeView);
  } else {
    document.title = `ERROR:no animations in ${modelConfig.modelPath}`;
    if (labelEl) labelEl.textContent = `No animations found in ${modelConfig.modelPath}`;
    return;
  }

  api.ready = true;
  document.title = `READY:${modelConfig.slug}`;

  // Optional live looping playback when opened interactively with `?play=1`.
  if (params.get("play") === "1") {
    let elapsed = 0;
    app.on("update", (dt: number) => {
      if (activeMode === "glb" && activeClipMeta) {
        elapsed = (elapsed + dt) % Math.max(0.001, activeClipMeta.span);
        applyGlbTime(activeClipMeta.minTime + elapsed);
      } else if (activeMode === "procedural" && activeProcSpec) {
        elapsed = (elapsed + dt) % Math.max(0.001, activeProcSpec.durationSeconds);
        applyProceduralTime(elapsed);
      }
    });
  }
}

void runViewer().catch((err) => {
  console.error(err);
  document.title = `ERROR:${err instanceof Error ? err.message : String(err)}`;
});
