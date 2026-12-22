import {
  AppBase,
  BoxGeometry,
  Color,
  DirectionalLight,
  Entity,
  Mesh,
  MeshInstance,
  MeshStandardMaterial,
  PlaneGeometry,
  StandardMaterial,
  Vec3,
} from "playcanvas";
import { loadModel } from "../util/loadModel";
import { buildModelManifest, type ModelShotEntry } from "./modelManifest";

/**
 * Dev-only orientation viewer: `model-viewer.html?slug=<slug>&view=front|side|back|hero`
 *
 * Loads one model with the rotation/scale `spawnSceneNpcs` would give it
 * (see modelManifest.ts), re-centres it on its world AABB (feet on y=0,
 * XZ centre at the origin — the same ground-snap the spawn system does),
 * and frames that AABB with a fixed camera. Views are taken from the
 * model's own axes, not the camera's:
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

function addBox(app: AppBase, device: any, geometry: BoxGeometry | PlaneGeometry, material: any, position: Vec3, scale: Vec3) {
  const mesh = Mesh.fromGeometry(device, geometry, { material });
  const entity = new Entity("prop");
  entity.addComponent("render", { meshInstances: [new MeshInstance(mesh)] });
  entity.setLocalPosition(position);
  entity.setLocalScale(scale);
  app.root.addChild(entity);
  return entity;
}

function addAxisBox(app: AppBase, device: any, length: number, thickness: number, color: Color, position: Vec3, scale: Vec3) {
  const material = new MeshStandardMaterial();
  material.diffuse = color.clone();
  material.emissive = color.clone();
  material.emissiveIntensity = 1;
  void length;
  void thickness;
  return addBox(app, device, new BoxGeometry(), material, position, scale);
}

function addGround(app: AppBase, device: any, halfExtent: number) {
  const material = new StandardMaterial();
  material.diffuse = new Color(0.32, 0.35, 0.4);
  material.emissive = new Color(0.05, 0.05, 0.06);
  return addBox(app, device, new PlaneGeometry(halfExtent * 2, halfExtent * 2), material, new Vec3(0, -0.001, 0), new Vec3(1, 1, 1));
}

function addLight(app: AppBase, position: Vec3, intensity: number) {
  const light = new Entity("light");
  light.addComponent("light", {
    type: DirectionalLight,
    color: new Color(1, 0.96, 0.9),
    intensity,
  });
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
  const entry = manifest.find((e) => e.slug === slug);
  if (!entry || !(view in VIEW_DIRECTIONS)) {
    document.title = `ERROR:unknown slug/view slug=${slug} view=${view}`;
    document.body.textContent = `Unknown slug or view. Valid slugs: ${manifest.map((e) => e.slug).join(", ")}`;
    return;
  }

  const canvas = document.getElementById("application-canvas") as HTMLCanvasElement;
  const app = new AppBase(canvas);
  (globalThis as any).app = app;
  app.setClearColor(new Color(0.13, 0.15, 0.19));
  app.start();

  addLight(app, new Vec3(10, 18, 8), 1.4);
  addLight(app, new Vec3(-12, 6, -10), 0.45);

  const cameraEntity = new Entity("camera");
  cameraEntity.addComponent("camera");
  cameraEntity.camera.fov = 40;
  cameraEntity.camera.near = 0.1;
  cameraEntity.camera.far = 10000;
  app.root.addChild(cameraEntity);

  const model = await loadModel(entry.modelPath, app, {
    autoCollision: false,
    position: [0, 0, 0],
    rotation: [...entry.rotation],
    scale: [...entry.scale],
  });
  model.modelEntity.syncHierarchy();

  const aabb = computeWorldAabb(model.modelEntity);
  if (aabb) {
    // Ground the model and centre it in XZ, mirroring spawnSceneNpcs'
    // min-Y snap so the shot shows the model standing, not floating.
    const pos = model.modelEntity.getPosition();
    model.modelEntity.setPosition(
      pos.x - aabb.center.x,
      pos.y - aabb.min.y,
      pos.z - aabb.center.z,
    );
    model.modelEntity.syncHierarchy();
  }
  const framed = aabb ? computeWorldAabb(model.modelEntity) : null;
  setLabel(entry, view, framed, "loaded");

  const radius = framed ? framed.size.length() / 2 : 1;
  const center = framed?.center ?? new Vec3(0, 1, 0);
  const extent = Math.max(radius * 2.4, 1);

  addGround(app, app.graphicsDevice, extent / 2);
  const t = Math.max(radius * 0.025, 0.01);
  // Long axis is X for the box; stretch the requested axis, keep the
  // others at `t`, and offset half a length from the origin.
  addAxisBox(app, app.graphicsDevice, extent, t, new Color(0.9, 0.15, 0.1), new Vec3(extent / 2, t / 2, 0), new Vec3(extent, t, t));
  addAxisBox(app, app.graphicsDevice, extent, t, new Color(0.1, 0.85, 0.2), new Vec3(0, t / 2, extent / 2), new Vec3(t, t, extent));
  addAxisBox(app, app.graphicsDevice, extent, t, new Color(0.2, 0.45, 1), new Vec3(0, extent / 2, 0), new Vec3(t, extent, t));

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
  cameraEntity.camera.near = Math.max(distance / 100, 0.01);
  cameraEntity.camera.far = distance * 20;
  cameraEntity.camera.updateProjectionMatrix();

  // Signal readiness only after a few frames have actually rendered, so
  // the capture sees the model (and not the first clear-colour frame).
  let frames = 0;
  app.on("postrender", () => {
    frames += 1;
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
