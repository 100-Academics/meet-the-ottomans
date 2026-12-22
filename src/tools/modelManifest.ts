import {
  AIR_LADIN_BOSS_SPAWN_OVERRIDES,
  DEFAULT_BAYBARS_BOSS_SPAWN_OPTIONS,
  DEFAULT_BIN_LADIN_BOSS_SPAWN_OPTIONS,
  DEFAULT_CAESAR_BOSS_SPAWN_OPTIONS,
  DEFAULT_CAIN_AND_ABEL_BOSS_SPAWN_OPTIONS,
  DEFAULT_CHRIST_BOSS_SPAWN_OPTIONS,
  DEFAULT_GEORGE_BOSS_SPAWN_OPTIONS,
  DEFAULT_KHAN_BOSS_SPAWN_OPTIONS,
  DEFAULT_KING_GEORGE_III_BOSS_SPAWN_OPTIONS,
  DEFAULT_KING_GESER_BOSS_SPAWN_OPTIONS,
  DEFAULT_KIN_GERORGE_BOSS_SPAWN_OPTIONS,
  DEFAULT_LENIN_BOSS_SPAWN_OPTIONS,
  DEFAULT_MOSES_BOSS_SPAWN_OPTIONS,
  DEFAULT_NAPOLEON_BOSS_SPAWN_OPTIONS,
  DEFAULT_NINE_TAILED_FOX_BOSS_SPAWN_OPTIONS,
  DEFAULT_STALIN_BOSS_SPAWN_OPTIONS,
  DEFAULT_TOWER_BOSS_SPAWN_OPTIONS,
  DEFAULT_UNCLE_SAM_BOSS_SPAWN_OPTIONS,
  DEFAULT_VIETNAM_DRAGON_KING_BOSS_SPAWN_OPTIONS,
  DEFAULT_WILLIAM_BOSS_SPAWN_OPTIONS,
  DEFAULT_WINGED_HUSSAR_BOSS_SPAWN_OPTIONS,
  NPC_TYPE_MODEL_PATHS,
  NPC_TYPE_SPAWN_OVERRIDES,
} from "../world/npc/sceneNpcPresets";
import type { NpcSpawnOverrides } from "../world/npc/sceneNpcSystem";

/**
 * The set of "default positions" the screenshot pass checks.
 *
 * `spawnSceneNpcs` (src/world/npc/sceneNpcSystem.ts) resolves a spawn's
 * model transform in this order:
 *   1. the per-type override in NPC_TYPE_SPAWN_OVERRIDES,
 *   2. the top-level model* fields of the spawn-options object the
 *      scene passed (the DEFAULT_*_BOSS_SPAWN_OPTIONS spread their
 *      boss override in at the top level — this is how bosses with no
 *      per-type override entry, e.g. genghisKhan or moses, get theirs),
 *   3. the spawn-system fallbacks (rotation -90,0,0 / scale 2,2,2).
 * This manifest mirrors all three steps, so a shot shows the model
 * exactly as the game spawns it. Scale is recorded but does not affect
 * orientation, so entries differing only in scale merge into one.
 *
 * GLBs under src/assets/models/npc/** that no spawn path reaches get a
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
  /** NPC type names that spawn this file with this rotation. */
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

function toVec3(v: NpcSpawnOverrides["modelRotation"]): [number, number, number] | null {
  return v ? [v.x, v.y, v.z] : null;
}

/** Boss-options exports, in the order the scenes spawn them. */
const BOSS_OPTION_SETS: Array<{ name: string; options: NpcSpawnOverrides & { typeModelPaths?: unknown; typeSpawnOverrides?: unknown } }> = [
  { name: "KHAN", options: DEFAULT_KHAN_BOSS_SPAWN_OPTIONS },
  { name: "KING_GESER", options: DEFAULT_KING_GESER_BOSS_SPAWN_OPTIONS },
  { name: "CHRIST", options: DEFAULT_CHRIST_BOSS_SPAWN_OPTIONS },
  { name: "WILLIAM", options: DEFAULT_WILLIAM_BOSS_SPAWN_OPTIONS },
  { name: "GEORGE", options: DEFAULT_GEORGE_BOSS_SPAWN_OPTIONS },
  { name: "BAYBARS", options: DEFAULT_BAYBARS_BOSS_SPAWN_OPTIONS },
  { name: "CAESAR", options: DEFAULT_CAESAR_BOSS_SPAWN_OPTIONS },
  { name: "NAPOLEON", options: DEFAULT_NAPOLEON_BOSS_SPAWN_OPTIONS },
  { name: "UNCLE_SAM", options: DEFAULT_UNCLE_SAM_BOSS_SPAWN_OPTIONS },
  { name: "WINGED_HUSSAR_BOSS", options: DEFAULT_WINGED_HUSSAR_BOSS_SPAWN_OPTIONS },
  { name: "VIETNAM_DRAGON_KING", options: DEFAULT_VIETNAM_DRAGON_KING_BOSS_SPAWN_OPTIONS },
  { name: "BIN_LADIN", options: DEFAULT_BIN_LADIN_BOSS_SPAWN_OPTIONS },
  { name: "CAIN_AND_ABEL", options: DEFAULT_CAIN_AND_ABEL_BOSS_SPAWN_OPTIONS },
  { name: "KING_GEORGE_III", options: DEFAULT_KING_GEORGE_III_BOSS_SPAWN_OPTIONS },
  { name: "KIN_GERORGE", options: DEFAULT_KIN_GERORGE_BOSS_SPAWN_OPTIONS },
  { name: "LENIN", options: DEFAULT_LENIN_BOSS_SPAWN_OPTIONS },
  { name: "STALIN", options: DEFAULT_STALIN_BOSS_SPAWN_OPTIONS },
  { name: "TOWER_BOSS", options: DEFAULT_TOWER_BOSS_SPAWN_OPTIONS },
  { name: "NINE_TAILED_FOX", options: DEFAULT_NINE_TAILED_FOX_BOSS_SPAWN_OPTIONS },
  { name: "MOSES", options: DEFAULT_MOSES_BOSS_SPAWN_OPTIONS },
  { name: "AIR_LADIN", options: AIR_LADIN_BOSS_SPAWN_OVERRIDES },
];

/** Spawn-point type names for boss options whose file has no type-map entry. */
const BOSS_OPTION_TYPE_NAMES: Record<string, string> = {
  KHAN: "genghisKhan",
  KING_GESER: "kingGeser",
  CHRIST: "christ",
  WILLIAM: "williamTheConquerer",
  GEORGE: "georgeWashington",
  MOSES: "moses",
};

function typesForPath(modelPath: string): string[] {
  const types: string[] = [];
  for (const [type, typeModelPath] of Object.entries(NPC_TYPE_MODEL_PATHS)) {
    if (typeModelPath === modelPath || NPC_TYPE_SPAWN_OVERRIDES[type]?.modelPath === modelPath) {
      types.push(type);
    }
  }
  return types;
}

export function buildModelManifest(): ModelShotEntry[] {
  const byKey = new Map<string, ModelShotEntry & { explicit: boolean }>();
  const upsert = (
    modelPath: string,
    rotation: [number, number, number],
    scale: [number, number, number],
    types: string[],
    explicitRotation: boolean,
  ) => {
    const key = `${modelPath}|${rotation.join(",")}`;
    const existing = byKey.get(key);
    if (existing) {
      for (const t of types) if (!existing.types.includes(t)) existing.types.push(t);
      // Later passes (boss options) are the path real scenes take.
      existing.scale = scale;
      existing.explicit = existing.explicit || explicitRotation;
      return;
    }
    // A pass-1 entry built purely from spawn fallbacks is a placeholder:
    // an explicit boss-options rotation for the same file replaces it
    // rather than producing a second, unreachable entry.
    if (explicitRotation) {
      for (const [otherKey, other] of byKey) {
        if (other.modelPath === modelPath && !other.explicit) {
          byKey.delete(otherKey);
          for (const t of types) if (!other.types.includes(t)) other.types.push(t);
          other.rotation = rotation;
          other.scale = scale;
          other.explicit = true;
          byKey.set(key, other);
          return;
        }
      }
    }
    byKey.set(key, { slug: slugify(modelPath), modelPath, types: [...types], rotation, scale, source: "preset", explicit: explicitRotation });
  };

  // Pass 1: per-type resolution (type override, else spawn fallbacks).
  for (const [type, typeModelPath] of Object.entries(NPC_TYPE_MODEL_PATHS)) {
    const overrides = NPC_TYPE_SPAWN_OVERRIDES[type];
    const modelPath = overrides?.modelPath ?? typeModelPath;
    upsert(
      modelPath,
      toVec3(overrides?.modelRotation) ?? [...FALLBACK_ROTATION],
      toVec3(overrides?.modelScale) ?? [...FALLBACK_SCALE],
      [type],
      overrides?.modelRotation !== undefined,
    );
  }

  // Pass 2: boss-options top-level fallbacks. This is the only source
  // for bosses with no per-type override entry, and it also confirms
  // (or overrides, via its own modelRotation) pass-1 entries.
  for (const { name, options } of BOSS_OPTION_SETS) {
    if (!options.modelPath) continue;
    // Only this option's own type(s) — typesForPath would wrongly pull
    // in other types that spawn the same file under a different
    // rotation (osama_bin_laden: binLadin at -90 vs airLadin at 0).
    const rotationForFilter = toVec3(options.modelRotation);
    const types = BOSS_OPTION_TYPE_NAMES[name]
      ? [BOSS_OPTION_TYPE_NAMES[name]]
      : typesForPath(options.modelPath).filter(
          (t) => !rotationForFilter || toVec3(NPC_TYPE_SPAWN_OVERRIDES[t]?.modelRotation)?.join() === rotationForFilter.join(),
        );
    upsert(
      options.modelPath,
      toVec3(options.modelRotation) ?? [...FALLBACK_ROTATION],
      toVec3(options.modelScale) ?? [...FALLBACK_SCALE],
      types,
      options.modelRotation !== undefined,
    );
  }

  // Disambiguate slugs when one file is shot under more than one rotation.
  const slugCounts = new Map<string, number>();
  for (const entry of byKey.values()) slugCounts.set(entry.slug, (slugCounts.get(entry.slug) ?? 0) + 1);
  for (const entry of byKey.values()) {
    if ((slugCounts.get(entry.slug) ?? 0) > 1) {
      entry.slug = `${entry.slug}__rot-${rotKey(entry.rotation)}`;
    }
  }

  const referencedPaths = new Set([...byKey.values()].map((e) => e.modelPath));
  const entries: ModelShotEntry[] = [...byKey.values()].map(({ explicit: _explicit, ...rest }) => rest);

  for (const sourcePath of Object.keys(npcModelUrls).sort()) {
    const modelPath = sourcePath.replace(/^\.\.\/assets\//, "").replace(/\\/g, "/");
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
