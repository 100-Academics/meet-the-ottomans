import { Quat, type Entity, type Vec3 } from "playcanvas";
import {
  applyProceduralPose,
  evaluateProceduralClip,
  measureEntityVerticalMetrics,
  PROCEDURAL_ANIM_CLIP_LIST,
  type EntityVerticalMetrics,
} from "../world/npc/npcProceduralAnim";

/**
 * Registry of code-driven (procedural) model animations that
 * `animation-viewer.html` and `npm run anims` automatically preview as GIFs.
 *
 * Automatically pulls every clip defined in
 * `src/world/npc/npcProceduralAnim.ts` (`PROCEDURAL_ANIM_CLIP_LIST`) so the
 * generated GIF previews always match the exact runtime math — zero drift.
 *
 * Add any new clip to `PROCEDURAL_ANIM_CLIPS` (or append a custom spec to
 * `PROCEDURAL_ANIMATIONS` below) and `npm run anims` will pick it up.
 */

export interface ProceduralAnimationContext {
  entity: Entity;
  basePosition: Vec3;
  baseEuler: Vec3;
  baseScale: Vec3;
  timeSeconds: number;
  durationSeconds: number;
  /** Normalized progress in [0, 1]. */
  progress: number;
  /** Apply or clear a temporary emissive tint on cloned entity materials. */
  setEmissiveOverride: (rgb: [number, number, number] | null, intensity?: number) => void;
}

export interface ProceduralAnimationSpec {
  id: string;
  label: string;
  durationSeconds: number;
  loop?: boolean;
  /** Target manifest slug to preview on (defaults to "npc-crusader"). */
  targetSlug?: string;
  description?: string;
  apply: (ctx: ProceduralAnimationContext) => void;
}

export interface ProceduralAnimationSummary {
  id: string;
  label: string;
  durationSeconds: number;
  loop: boolean;
  targetSlug: string;
  description: string;
}

export const DEFAULT_PROCEDURAL_TARGET_SLUG = "npc-crusader";

const DEFAULT_CLIP_TARGETS: Partial<Record<string, string>> = {
  "immovable-idle": "npc-boss-throne",
};

const _baseQuat = new Quat();
// Cache upright metrics per entity on first frame (before tilt/squash alters its AABB).
const _cachedMetrics = new WeakMap<Entity, EntityVerticalMetrics>();

export const PROCEDURAL_ANIMATIONS: ProceduralAnimationSpec[] = PROCEDURAL_ANIM_CLIP_LIST.map((clip) => ({
  id: clip.id,
  label: clip.label,
  durationSeconds: clip.durationSeconds,
  loop: clip.loop,
  targetSlug: DEFAULT_CLIP_TARGETS[clip.id] ?? DEFAULT_PROCEDURAL_TARGET_SLUG,
  description: clip.description,
  apply({ entity, basePosition, baseEuler, baseScale, progress, setEmissiveOverride }) {
    let metrics = _cachedMetrics.get(entity);
    if (!metrics) {
      metrics = measureEntityVerticalMetrics(entity, 2.0);
      _cachedMetrics.set(entity, metrics);
    }
    const pose = evaluateProceduralClip(clip.id, progress, metrics.height, 1, metrics.pivotToFeetY);
    _baseQuat.setFromEulerAngles(baseEuler.x, baseEuler.y, baseEuler.z);
    applyProceduralPose(
      entity,
      {
        position: basePosition,
        rotation: _baseQuat,
        scale: baseScale,
        forwardX: 0,
        forwardZ: 1,
      },
      pose,
    );
    if (pose.emissiveRgb) {
      setEmissiveOverride(pose.emissiveRgb, pose.emissiveIntensity ?? 1.3);
    } else {
      setEmissiveOverride(null);
    }
  },
}));

export function listProceduralAnimationSummaries(): ProceduralAnimationSummary[] {
  return PROCEDURAL_ANIMATIONS.map((entry) => ({
    id: entry.id,
    label: entry.label,
    durationSeconds: entry.durationSeconds,
    loop: entry.loop ?? false,
    targetSlug: entry.targetSlug ?? DEFAULT_PROCEDURAL_TARGET_SLUG,
    description: entry.description ?? "",
  }));
}
