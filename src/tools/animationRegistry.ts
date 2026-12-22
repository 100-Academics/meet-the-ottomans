import type { Entity, Vec3 } from "playcanvas";

/**
 * Registry of code-driven (procedural) model animations that
 * `animation-viewer.html` and `npm run anims` automatically preview as GIFs.
 *
 * Whenever you add a new procedural animation in gameplay (idle breathing,
 * walk bob/waddle, attack lunge, hit recoil, death topple, etc.), register
 * it here so `npm run anims` picks it up automatically alongside every
 * embedded GLB animation clip.
 *
 * Example:
 * ```ts
 * {
 *   id: "walk-bob",
 *   label: "Walk bob",
 *   durationSeconds: 0.6,
 *   loop: true,
 *   description: "Vertical stride bob + subtle side roll while moving.",
 *   apply({ entity, basePosition, baseEuler, progress }) {
 *     const angle = progress * Math.PI * 2;
 *     entity.setPosition(basePosition.x, basePosition.y + Math.abs(Math.sin(angle)) * 0.14, basePosition.z);
 *     entity.setLocalEulerAngles(baseEuler.x, baseEuler.y, baseEuler.z + Math.sin(angle) * 5);
 *   },
 * }
 * ```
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

/**
 * Current procedural model animations in the codebase.
 * Mirrors `npc.startAttackWindup` / `npc.updateAttackWindupVisual`
 * (src/world/npc/npc.ts).
 */
export const PROCEDURAL_ANIMATIONS: ProceduralAnimationSpec[] = [
  {
    id: "attack-windup",
    label: "Attack windup (npc.ts)",
    durationSeconds: 0.4,
    loop: false,
    targetSlug: "npc-crusader",
    description: "Foe melee telegraph: uniform swell to 1.16x with orange emissive tint (0.4s).",
    apply({ entity, basePosition, baseEuler, baseScale, progress, setEmissiveOverride }) {
      const clamped = Math.max(0, Math.min(1, progress));
      // Brief settle at the end of the GIF so the snap-back on release is visible.
      const release = clamped > 0.85;
      const swellProgress = release ? 0 : clamped / 0.85;
      const swell = 1 + swellProgress * 0.16;
      entity.setPosition(basePosition);
      entity.setLocalEulerAngles(baseEuler);
      entity.setLocalScale(baseScale.x * swell, baseScale.y * swell, baseScale.z * swell);
      if (release) {
        setEmissiveOverride(null);
      } else {
        setEmissiveOverride([1, 0.45, 0.08], 1.3);
      }
    },
  },
];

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
