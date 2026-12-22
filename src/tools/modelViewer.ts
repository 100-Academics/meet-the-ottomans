import {
  AppBase,
  AppOptions,
  BoxGeometry,
  CameraComponentSystem,
  Color,
  ContainerHandler,
  createGraphicsDevice,
  Entity,
  FILLMODE_FILL_WINDOW,
  LightComponentSystem,
  Mesh,
  MeshInstance,
  PlaneGeometry,
  RenderComponentSystem,
  RESOLUTION_AUTO,
  StandardMaterial,
  TextureHandler,
  Vec3,
} from "playcanvas";
import { loadModel } from "../util/loadModel";
import { buildModelManifest, type ModelShotEntry } from "./modelManifest";

/**
 * Dev-only orientation viewer: `model-viewer.html?slug=<slug>&view=front|side|back|hero`
 *
 * Loads one model with the rotation/scale `spawnSceneNpcs`
 * (src/world/npc/sceneNpcSystem.ts) would give it (see modelManifest.ts),
 * re-centres it on its world AABB (feet on y=0, XZ centre at the origin —
 * the same ground-snap the spawn system does), and frames that AABB
 * with a fixed camera. Views are taken from the model's own axes, not
 * the camera's:
 *
 *   front = camera on +Z looking at -Z (what a player at spawn sees
 *           first when the NPC's yaw is 0)
 *   back  = camera on -Z
 *   side  = camera on +X
 *   hero  = diagonal (1, 0.45, 1), for a sanity check only
 *
 * The screenshot driver (scripts/screenshot-models.mjs) waits for
 * document.title to become `READY:<slug>:<view>` before capturing.
 *
 * `?manifest=1` instead dumps the manifest as JSON in <pre id="manifest">
 * and never touches WebGL, so the driver can enumerate the work list
 * without rendering anything.
 */

export type ShotView = "front" | "side" | "back" | "hero";

const VIEW_DIRECTIONS: Record<ShotView, Vec3> = {
  front: new Vec3(0, 0, 1),
  back: new Vec3(0, 0, -1),
  side: new Vec3(1, 0, 0),
  hero: new Vec3(1, 0.45, 1).normalize(),
};

interface WorldAabb {
  min: Vec3;
  max: Vec3;
  center: Vec3;
  size: Vec3;
}

/** World-space AABB over every render mesh, same traversal as getEntityMinY. */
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
        min.x = Math.min(min.x, lo.x); min.y = Math.min(min.y, lo.y); min.z = Math.min(min.z, lo.z);
        max.x = Math.max(max.x, hi.x); max.y = Math.max(max.y, hi.y); max.z = Math.max(max.z, hi.z);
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

function addBox(app: AppBase, geometry: BoxGeometry | PlaneGeometry, material: StandardMaterial, position: Vec3, scale: Vec3) {
  const mesh = Mesh.fromGeometry(app.graphicsDevice, geometry);
  const entity = new Entity("prop");
  entity.addComponent("render", { meshInstances: [new MeshInstance(mesh, material)] });
  entity.setLocalPosition(position);
  entity.setLocalScale(scale);
  app.root.addChild(entity);
  return entity;
}

function addAxisBox(app: AppBase, color: Color, position: Vec3, scale: Vec3) {
  const material = new StandardMaterial();
  material.diffuse = color.clone();
  material.emissive = color.clone();
  material.emissiveIntensity = 1;
  return addBox(app, new BoxGeometry(), material, position, scale);
}

function addGround(app: AppBase, halfExtent: number) {
  const material = new StandardMaterial();
  material.diffuse = new Color(0.32, 0.35, 0.4);
  material.emissive = new Color(0.05, 0.05, 0.06);
  // Default PlaneGeometry is 1x1 in XZ; scale it to the wanted size.
  return addBox(app, new PlaneGeometry(), material, new Vec3(0, -0.001, 0), new Vec3(halfExtent * 2, 1, halfExtent * 2));
}

function addLight(app: AppBase, position: Vec3, intensity: number) {
  const light = new Entity("light");
  light.addComponent("light", { type: "directional", color: new Color(1, 0.96, 0.9), intensity });
  light.setLocalPosition(position);
  light.lookAt(new Vec3(0, 0, 0));
  app.root.addChild(light);
}

function setLabel(entry: ModelShotEntry, view: ShotView, aabb: WorldAabb | null, status: string) {
  const label = document.getElementById("label");
  if (!label) return;
  label.textContent = [
    `${entry.slug}  [${view}]  ${status}`,
    entry.modelPath,
    `types: ${entry.types.length ? entry.types.join(", ") : "(unreferenced — identity transform)"}`,
    `rotation: (${entry.rotation.join(", ")})   scale: (${entry.scale.join(", ")})   source: ${entry.source}`,
    aabb
      ? `AABB extents: X=${aabb.size.x.toFixed(2)}  Y=${aabb.size.y.toFixed(2)}  Z=${aabb.size.z.toFixed(2)}  (feet grounded at y=0)`
      : "AABB: (no render meshes found)",
    "axes: X red, Y blue (up), Z green   ·   camera on +Z (front), −Z (back) or +X (side)",
  ].join("\n");
}

async function runViewer() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("manifest") === "1") {
    const pre = document.createElement("pre");
    pre.id = "manifest";
    pre.textContent = JSON.stringify(buildModelManifest(), null, 2);
    document.body.appendChild(pre);
    document.title = "MANIFEST-READY";
    return;
  }

  const slug = params.get("slug");
  const view = (params.get("view") ?? "front") as ShotView;
  const manifest = buildModelManifest();
  const found = manifest.find((e) => e.slug === slug);
  if (!found || !(view in VIEW_DIRECTIONS)) {
    document.title = `ERROR:unknown slug/view slug=${slug} view=${view}`;
    document.body.textContent = `Unknown slug or view. Valid slugs: ${manifest.map((e) => e.slug).join(", ")}`;
    return;
  }
  // Trial overrides for orientation fixing: &rot=x,y,z and &scale=s
  // (uniform) or &scale=x,y,z. The entry shown is the manifest entry
  // with the override applied, so the label reports what was shot.
  const parseVec3 = (raw: string | null): [number, number, number] | null => {
    if (!raw) return null;
    const parts = raw.split(",").map(Number);
    if (parts.length === 1 && Number.isFinite(parts[0])) return [parts[0], parts[0], parts[0]];
    if (parts.length === 3 && parts.every(Number.isFinite)) return parts as [number, number, number];
    return null;
  };
  const entry: ModelShotEntry = {
    ...found,
    rotation: parseVec3(params.get("rot")) ?? found.rotation,
    scale: parseVec3(params.get("scale")) ?? found.scale,
  };

  const canvas = document.getElementById("application-canvas") as HTMLCanvasElement;
  const app = new AppBase(canvas);
  (globalThis as any).app = app;
  // AppBase(canvas) alone creates no graphics device — the scenes do
  // createGraphicsDevice() + app.init() before anything can render.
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

  addLight(app, new Vec3(10, 18, 8), 1.4);
  addLight(app, new Vec3(-12, 6, -10), 0.45);

  const cameraEntity = new Entity("camera");
  cameraEntity.addComponent("camera", { fov: 40, nearClip: 0.1, farClip: 10000 });
  if (cameraEntity.camera) {
    cameraEntity.camera.clearColor = new Color(0.13, 0.15, 0.19);
    cameraEntity.camera.clearColorBuffer = true;
  }
  app.root.addChild(cameraEntity);

  const model = await loadModel(entry.modelPath, app, {
    autoCollision: false,
    position: [0, 0, 0],
    rotation: [...entry.rotation],
    scale: [...entry.scale],
  });
  model.modelEntity.syncHierarchy();

  // Frame the model on its world AABB: ground it (min Y at 0) and
  // centre it in XZ, mirroring spawnSceneNpcs' min-Y snap so the shot
  // shows the model standing, not floating. This runs twice — once
  // before the first render and once after it — because skinned
  // meshes (nine-tailed_fox) report a bind-pose AABB until PlayCanvas
  // has skinned them for a frame; the pre-render AABB can be far
  // smaller than the model actually is on screen. Ground and axis
  // props are built only on the post-render pass, sized from the
  // corrected AABB.
  const frameModel = (buildProps: boolean) => {
    const aabb = computeWorldAabb(model.modelEntity);
    if (aabb) {
      const pos = model.modelEntity.getPosition();
      model.modelEntity.setPosition(
        pos.x - aabb.center.x,
        pos.y - aabb.min.y,
        pos.z - aabb.center.z,
      );
      model.modelEntity.syncHierarchy();
    }
    const framed = aabb ? computeWorldAabb(model.modelEntity) : null;
    const radius = framed ? framed.size.length() / 2 : 1;
    if (buildProps) {
      const extent = Math.max(radius * 2.4, 1);
      addGround(app, extent / 2);
      const t = Math.max(radius * 0.025, 0.01);
      // Long axis is X for the box; stretch the requested axis, keep
      // the others at `t`, and offset half a length from the origin.
      addAxisBox(app, new Color(0.9, 0.15, 0.1), new Vec3(extent / 2, t / 2, 0), new Vec3(extent, t, t));
      addAxisBox(app, new Color(0.1, 0.85, 0.2), new Vec3(0, t / 2, extent / 2), new Vec3(t, t, extent));
      addAxisBox(app, new Color(0.2, 0.45, 1), new Vec3(0, extent / 2, 0), new Vec3(t, extent, t));
    }
    const center = framed?.center ?? new Vec3(0, 1, 0);
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const vFov = (40 * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const distance = (radius / Math.tan(Math.min(vFov, hFov) / 2)) * 1.12;
    const dir = VIEW_DIRECTIONS[view];
    cameraEntity.setPosition(
      center.x + dir.x * distance,
      center.y + dir.y * distance,
      center.z + dir.z * distance,
    );
    cameraEntity.lookAt(center);
    if (cameraEntity.camera) {
      cameraEntity.camera.nearClip = Math.max(distance / 100, 0.01);
      cameraEntity.camera.farClip = distance * 20;
    }
    setLabel(entry, view, framed, "framing");
    return framed;
  };

  // First pass: crude frame so the first render has something to skin
  // against. The post-render pass below replaces it.
  frameModel(false);

  // Re-frame after the first rendered frame (skinned AABBs), then
  // signal readiness only once a few frames have actually rendered.
  let frames = 0;
  let framed: WorldAabb | null = null;
  app.on("postrender", () => {
    frames += 1;
    if (frames === 1) {
      framed = frameModel(true);
    }
    if (frames === 3) {
      setLabel(entry, view, framed, "ready");
      document.title = `READY:${slug}:${view}`;
      (window as any).__SHOT_READY = true;
    }
  });
}

void runViewer().catch((err) => {
  console.error(err);
  document.title = `ERROR:${err instanceof Error ? err.message : String(err)}`;
});
