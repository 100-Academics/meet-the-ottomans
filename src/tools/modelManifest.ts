import {
  NPC_TYPE_MODEL_PATHS,
  NPC_TYPE_SPAWN_OVERRIDES,
} from "../world/npc/sceneNpcPresets";

/**
 * The set of "default positions" the screenshot pass checks.
 *
 * For every NPC type this resolves the rotation/scale exactly the way
 * `spawnSceneNpcs` (src/world/npc/sceneNpcSystem.ts) does when a battle
 * scene spawns it: per-type override first, then the spawn-system
 * fallbacks (rotation -90,0,0 / scale 2,2,2). Duplicates — the same file
 * spawned with the same transform under several type names — collapse
 * into one entry, since they render identically.
 *
 * GLBs under src/assets/models/npc/** that no type references get a
 * second kind of entry at identity rotation/scale 1, so the raw asset
 * orientation can be judged without any spawn transform in the way.
 * (Their in-game "default" would otherwise be loadModel's
 * (0, 90, 90) / 0.05, which no NPC uses.)
 */
export type ModelShotSource = "preset" | "unreferenced";

export interface ModelShotEntry {
  slug: string;
  /** Model path in loadModel form, e.g. "models/npc/boss/Napolean.glb". */
  modelPath: string;
  /** NPC type names that spawn this file with this transform. */
  types: string[];
  rotation: [number, number, number];
  scale: [number, number, number];
  source: ModelShotSource;
}

const FALLBACK_ROTATION: [number, number, number] = [-90, 0, 0];
const FALLBACK_SCALE: [number, number, number] = [2, 2, 2];

const npcModelUrls = import.meta.glob("../assets/models/npc/**/*.glb", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

function slugify(path: string): string {
  return path
    .replace(/^models\//, "")
    .replace(/\.(glb|gltf)$/i, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

function rotKey(r: readonly number[]): string {
  return r.map((v) => (v < 0 ? `m${-v}` : `${v}`)).join("_");
}

export function buildModelManifest(): ModelShotEntry[] {
  const byKey = new Map<string, ModelShotEntry>();

  for (const [type, typeModelPath] of Object.entries(NPC_TYPE_MODEL_PATHS)) {
    const overrides = NPC_TYPE_SPAWN_OVERRIDES[type];
    const modelPath = overrides?.modelPath ?? typeModelPath;
    const rotation: [number, number, number] = overrides?.modelRotation
      ? [overrides.modelRotation.x, overrides.modelRotation.y, overrides.modelRotation.z]
      : [...FALLBACK_ROTATION];
    const scale: [number, number, number] = overrides?.modelScale
      ? [overrides.modelScale.x, overrides.modelScale.y, overrides.modelScale.z]
      : [...FALLBACK_SCALE];
    const key = `${modelPath}|${rotation.join(",")}|${scale.join(",")}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.types.push(type);
    } else {
      byKey.set(key, {
        slug: slugify(modelPath),
        modelPath,
        types: [type],
        rotation,
        scale,
        source: "preset",
      });
    }
  }

  // Disambiguate slugs when one file is shot under more than one transform.
  const slugCounts = new Map<string, number>();
  for (const entry of byKey.values()) {
    slugCounts.set(entry.slug, (slugCounts.get(entry.slug) ?? 0) + 1);
  }
  for (const entry of byKey.values()) {
    if ((slugCounts.get(entry.slug) ?? 0) > 1) {
      entry.slug = `${entry.slug}__rot-${rotKey(entry.rotation)}`;
    }
  }

  const referencedPaths = new Set([...byKey.values()].map((e) => e.modelPath));
  const entries: ModelShotEntry[] = [...byKey.values()];

  for (const sourcePath of Object.keys(npcModelUrls).sort()) {
    const modelPath = sourcePath
      .replace(/^\.\.\/assets\//, "")
      .replace(/\\/g, "/");
    if (referencedPaths.has(modelPath)) continue;
    entries.push({
      slug: slugify(modelPath),
      modelPath,
      types: [],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      source: "unreferenced",
    });
  }

  entries.sort((a, b) => a.slug.localeCompare(b.slug));
  return entries;
}
