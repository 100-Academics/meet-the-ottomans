import type { AppBase } from "playcanvas";

export function unloadAll(app: AppBase) {
  while (app.root.children.length > 0) {
    app.root.children[0].destroy();
  }

  // PlayCanvas caches btTriangleMesh instances forever until CollisionComponentSystem.destroy(),
  // which leaks WASM heap across battlefield scene transitions inside ammojs3's fixed 64 MB heap.
  const collisionSystem = (app.systems as { collision?: { _triMeshCache?: Record<string, unknown> } } | undefined)?.collision;
  const triMeshCache = collisionSystem?._triMeshCache;
  const ammo = (globalThis as { Ammo?: { destroy?: (obj: unknown) => void } }).Ammo;
  if (triMeshCache && typeof ammo?.destroy === "function") {
    for (const key of Object.keys(triMeshCache)) {
      try {
        ammo.destroy(triMeshCache[key]);
      } catch {
        // Already destroyed or invalid handle.
      }
      delete triMeshCache[key];
    }
  }
}
