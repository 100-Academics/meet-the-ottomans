import { Entity, Quat, Vec3 } from "playcanvas";

/**
 * Lightweight, orientation-agnostic procedural animation system for NPC and
 * boss models.
 *
 * Most models in this repo are static single-mesh GLBs with no skeleton or
 * embedded animations, and spawn rotations vary across assets (`(0, 0, 0)`,
 * `(-90, 0, 0)`, `(0, 90, 0)`). This module computes pose offsets in
 * upright, entity-facing world space and composes them cleanly onto any
 * model's base transform:
 *
 *   - `offsetForward` / `offsetY` translate in facing / world-up space.
 *   - `pitchDeg` / `rollDeg` / `yawOffsetDeg` left-multiply a world-space
 *     delta quaternion onto the model's base quaternion, so positive pitch
 *     ALWAYS leans the head forward toward the travel direction regardless
 *     of the raw GLB axis convention.
 *   - `scaleX` / `scaleY` / `scaleZ` are remapped onto whichever local axes
 *     align with world right / up / forward under the base rotation.
 *
 * Shared directly by gameplay (`npc.ts`) and the GIF preview harness
 * (`src/tools/animationRegistry.ts`) so previews always match runtime.
 */

export type ProceduralAnimClipId =
  | "idle"
  | "walk"
  | "chase"
  | "attack-windup"
  | "attack-strike"
  | "hit-recoil"
  | "death-topple"
  | "immovable-idle";

export interface ProceduralAnimPose {
  /** World-up translation offset, in meters. */
  offsetY: number;
  /** Translation offset along the entity's flat facing direction, in meters. */
  offsetForward: number;
  /** Upright forward(+)/backward(-) pitch in degrees. */
  pitchDeg: number;
  /** Upright side-to-side roll in degrees. */
  rollDeg: number;
  /** Additional upright yaw twist in degrees. */
  yawOffsetDeg: number;
  /** Upright width multiplier (along world right). */
  scaleX: number;
  /** Upright height multiplier (along world up). */
  scaleY: number;
  /** Upright depth multiplier (along world forward). */
  scaleZ: number;
  /** Optional additive emissive RGB tint (0..1) applied during this pose. */
  emissiveRgb?: [number, number, number];
  /** Intensity multiplier for `emissiveRgb`. */
  emissiveIntensity?: number;
}

export interface ProceduralAnimEvalContext {
  /** Normalized clip progress in [0, 1]. */
  progress: number;
  /** Approximate upright model height in meters (scales translations cleanly). */
  modelHeight: number;
  /** Vertical distance from entity pivot down to mesh feet (`entity.y - minY`). */
  pivotToFeetY?: number;
  /** Alternates recoil tilt direction (+1 or -1) so consecutive hits vary. */
  variantSign?: number;
}

export interface ProceduralAnimClipDef {
  id: ProceduralAnimClipId;
  label: string;
  durationSeconds: number;
  loop: boolean;
  description: string;
  evaluate: (ctx: ProceduralAnimEvalContext) => ProceduralAnimPose;
}

export const NEUTRAL_POSE: ProceduralAnimPose = {
  offsetY: 0,
  offsetForward: 0,
  pitchDeg: 0,
  rollDeg: 0,
  yawOffsetDeg: 0,
  scaleX: 1,
  scaleY: 1,
  scaleZ: 1,
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInQuad(t: number): number {
  const c = clamp01(t);
  return c * c;
}

export const PROCEDURAL_ANIM_CLIPS: Record<ProceduralAnimClipId, ProceduralAnimClipDef> = {
  idle: {
    id: "idle",
    label: "Idle breathing",
    durationSeconds: 2.4,
    loop: true,
    description: "Gentle chest breathing squash-stretch and subtle side sway while standing still.",
    evaluate({ progress }) {
      const a = clamp01(progress) * Math.PI * 2;
      const breath = Math.sin(a);
      const sway = Math.sin(a * 0.5 + 0.4);
      return {
        offsetY: 0,
        offsetForward: 0,
        pitchDeg: breath * 1.1,
        rollDeg: sway * 1.8,
        yawOffsetDeg: Math.sin(a) * 1.2,
        scaleX: 1 - breath * 0.015,
        scaleY: 1 + breath * 0.028,
        scaleZ: 1 - breath * 0.015,
      };
    },
  },

  "immovable-idle": {
    id: "immovable-idle",
    label: "Monolith pulse (immovable)",
    durationSeconds: 3.2,
    loop: true,
    description: "Slow ominous breathing pulse for immovable bosses (e.g. TowerBoss).",
    evaluate({ progress }) {
      const a = clamp01(progress) * Math.PI * 2;
      const pulse = Math.sin(a);
      return {
        offsetY: 0,
        offsetForward: 0,
        pitchDeg: 0,
        rollDeg: 0,
        yawOffsetDeg: 0,
        scaleX: 1 + pulse * 0.016,
        scaleY: 1 + pulse * 0.022,
        scaleZ: 1 + pulse * 0.016,
      };
    },
  },

  walk: {
    id: "walk",
    label: "Walk bob & waddle",
    durationSeconds: 0.72,
    loop: true,
    description: "Two-step stride bob, alternating side roll, mild forward lean, and counter-yaw.",
    evaluate({ progress, modelHeight }) {
      const phase = clamp01(progress) * Math.PI * 2;
      const stride = Math.sin(phase);
      const hop = stride * stride;
      const impact = Math.cos(phase * 2); // +1 at contact, -1 at apex
      return {
        offsetY: hop * modelHeight * 0.038,
        offsetForward: 0,
        pitchDeg: 4.5 + impact * 1.8,
        rollDeg: stride * 2.6,
        yawOffsetDeg: -Math.sin(phase - 0.35) * 2.8,
        scaleX: 1 + impact * 0.02,
        scaleY: 1 - impact * 0.028,
        scaleZ: 1 + impact * 0.02,
      };
    },
  },

  chase: {
    id: "chase",
    label: "Chase run",
    durationSeconds: 0.44,
    loop: true,
    description: "Faster, punchier run cycle with deeper forward lean, stronger stride hop, and squash-stretch.",
    evaluate({ progress, modelHeight }) {
      const phase = clamp01(progress) * Math.PI * 2;
      const stride = Math.sin(phase);
      const hop = stride * stride;
      const impact = Math.cos(phase * 2);
      return {
        offsetY: hop * modelHeight * 0.049,
        offsetForward: -Math.sin(phase * 2) * modelHeight * 0.012,
        pitchDeg: 11.5 + impact * 3.0,
        rollDeg: stride * 4,
        yawOffsetDeg: -Math.sin(phase - 0.35) * 4.5,
        scaleX: 1 + impact * 0.012,
        scaleY: 1 - impact * 0.021,
        scaleZ: 1 + impact * 0.012,
      };
    },
  },

  "attack-windup": {
    id: "attack-windup",
    label: "Attack windup (npc.ts)",
    durationSeconds: 0.4,
    loop: false,
    description: "Foe melee telegraph: coil backward with 1.16x swell and orange emissive tint (0.4s).",
    evaluate({ progress, modelHeight }) {
      const clamped = clamp01(progress);
      // Slight settle window only for previewing snap-back cleanly; gameplay clears at release.
      const eased = easeOutCubic(clamped);
      const swell = 1 + clamped * 0.16;
      return {
        offsetY: -eased * modelHeight * 0.012,
        offsetForward: -eased * modelHeight * 0.08,
        pitchDeg: -eased * 10,
        rollDeg: 0,
        yawOffsetDeg: -eased * 6,
        scaleX: swell * (1 + eased * 0.03),
        scaleY: swell * (1 - eased * 0.04),
        scaleZ: swell * (1 + eased * 0.03),
        emissiveRgb: [1, 0.45, 0.08],
        emissiveIntensity: 1.3,
      };
    },
  },

  "attack-strike": {
    id: "attack-strike",
    label: "Attack lunge strike",
    durationSeconds: 0.28,
    loop: false,
    description: "Snappy forward melee lunge with pitch snap and recovery back to stance.",
    evaluate({ progress, modelHeight }) {
      const t = clamp01(progress);
      // Fast snap forward (0..0.32), smooth recoil recovery (0.32..1.0).
      const envelope = t < 0.32
        ? easeOutCubic(t / 0.32)
        : 1 - easeInQuad((t - 0.32) / 0.68);
      return {
        offsetY: Math.sin(t * Math.PI) * modelHeight * 0.035,
        offsetForward: envelope * modelHeight * 0.22,
        pitchDeg: envelope * 19,
        rollDeg: envelope * 4,
        yawOffsetDeg: envelope * 10,
        scaleX: 1 - envelope * 0.05,
        scaleY: 1 + envelope * 0.02,
        scaleZ: 1 + envelope * 0.11,
      };
    },
  },

  "hit-recoil": {
    id: "hit-recoil",
    label: "Hit recoil",
    durationSeconds: 0.22,
    loop: false,
    description: "Sharp backward flinch, alternating side twist, and horizontal squash on damage.",
    evaluate({ progress, modelHeight, variantSign = 1 }) {
      const t = clamp01(progress);
      const decay = t < 0.2 ? easeOutCubic(t / 0.2) : Math.pow(1 - (t - 0.2) / 0.8, 1.8);
      const sign = variantSign < 0 ? -1 : 1;
      return {
        offsetY: decay * modelHeight * 0.015,
        offsetForward: -decay * modelHeight * 0.09,
        pitchDeg: -decay * 15,
        rollDeg: sign * decay * 8,
        yawOffsetDeg: sign * decay * 7,
        scaleX: 1 + decay * 0.08,
        scaleY: 1 - decay * 0.09,
        scaleZ: 1 + decay * 0.08,
      };
    },
  },

  "death-topple": {
    id: "death-topple",
    label: "Death topple",
    durationSeconds: 0.55,
    loop: false,
    description: "Forward fall with small bounce on impact and ground settle (handles feet- or waist-origin pivots).",
    evaluate({ progress, modelHeight, pivotToFeetY = 0, variantSign = 1 }) {
      const t = clamp01(progress);
      const sign = variantSign < 0 ? -1 : 1;
      let fall: number;
      if (t < 0.72) {
        fall = easeInQuad(t / 0.72);
      } else {
        // Small damped bounce as the body hits the ground.
        const b = (t - 0.72) / 0.28;
        fall = 1 - Math.sin(b * Math.PI) * 0.09 * (1 - b);
      }
      // Drop waist-origin models down so the prone body rests on the floor instead of hovering.
      const bodyThicknessHalf = modelHeight * 0.12;
      const settleDrop = Math.max(0, pivotToFeetY - bodyThicknessHalf);
      return {
        offsetY: -fall * (settleDrop + modelHeight * 0.02),
        offsetForward: fall * modelHeight * 0.08,
        pitchDeg: fall * 84,
        rollDeg: sign * fall * 10,
        yawOffsetDeg: sign * fall * 8,
        scaleX: 1 + fall * 0.04,
        scaleY: 1 - fall * 0.06,
        scaleZ: 1,
      };
    },
  },
};

export const PROCEDURAL_ANIM_CLIP_LIST: ProceduralAnimClipDef[] = Object.values(PROCEDURAL_ANIM_CLIPS);

export function evaluateProceduralClip(
  clipId: ProceduralAnimClipId,
  progress: number,
  modelHeight = 2.0,
  variantSign = 1,
  pivotToFeetY = 0,
): ProceduralAnimPose {
  const def = PROCEDURAL_ANIM_CLIPS[clipId];
  return def.evaluate({
    progress,
    modelHeight: Math.max(0.25, modelHeight),
    pivotToFeetY: Math.max(0, pivotToFeetY),
    variantSign,
  });
}

// Reusable scratch math objects to keep the per-NPC frame loop allocation-free.
const _scratchRight = new Vec3();
const _scratchFwd = new Vec3();
const _scratchUp = new Vec3(0, 1, 0);
const _scratchBasisX = new Vec3();
const _scratchBasisY = new Vec3();
const _scratchBasisZ = new Vec3();
const _scratchQuatPitch = new Quat();
const _scratchQuatRoll = new Quat();
const _scratchQuatYaw = new Quat();
const _scratchQuatDelta = new Quat();
const _scratchQuatFinal = new Quat();

export interface BaseEntityTransform {
  position: Vec3;
  rotation: Quat;
  scale: Vec3;
  /** Flat unit forward vector in world XZ space. */
  forwardX: number;
  forwardZ: number;
}

/**
 * Apply an upright `ProceduralAnimPose` onto `entity` relative to `base`.
 * Safe in both browser PlayCanvas and headless unit tests.
 */
export function applyProceduralPose(
  entity: Entity,
  base: BaseEntityTransform,
  pose: ProceduralAnimPose,
): void {
  const fLen = Math.hypot(base.forwardX, base.forwardZ);
  const fx = fLen > 0.0001 ? base.forwardX / fLen : 0;
  const fz = fLen > 0.0001 ? base.forwardZ / fLen : 1;
  _scratchFwd.set(fx, 0, fz);
  // Right-handed: worldUp (0,1,0) × worldFwd (fx,0,fz) = (fz, 0, -fx).
  _scratchRight.set(fz, 0, -fx);

  entity.setPosition(
    base.position.x + fx * pose.offsetForward,
    base.position.y + pose.offsetY,
    base.position.z + fz * pose.offsetForward,
  );

  // Left-multiply delta rotations in upright world/facing space so pitch/roll
  // match visual forward regardless of the raw GLB's base Euler orientation.
  _scratchQuatPitch.setFromAxisAngle(_scratchRight, pose.pitchDeg);
  _scratchQuatRoll.setFromAxisAngle(_scratchFwd, pose.rollDeg);
  _scratchQuatYaw.setFromAxisAngle(_scratchUp, pose.yawOffsetDeg);

  _scratchQuatDelta.mul2(_scratchQuatYaw, _scratchQuatPitch);
  _scratchQuatDelta.mul(_scratchQuatRoll);
  _scratchQuatFinal.mul2(_scratchQuatDelta, base.rotation);
  entity.setLocalRotation(_scratchQuatFinal);

  // Map upright (scaleX=width, scaleY=height, scaleZ=depth) onto the model's
  // actual local axes under base.rotation (handles -90° X-rotated GLBs).
  base.rotation.transformVector(Vec3.RIGHT, _scratchBasisX);
  base.rotation.transformVector(Vec3.UP, _scratchBasisY);
  base.rotation.transformVector(Vec3.FORWARD, _scratchBasisZ);

  const axisMult = (basis: Vec3): number =>
    Math.abs(basis.dot(_scratchRight)) * pose.scaleX +
    Math.abs(basis.dot(_scratchUp)) * pose.scaleY +
    Math.abs(basis.dot(_scratchFwd)) * pose.scaleZ;

  entity.setLocalScale(
    base.scale.x * axisMult(_scratchBasisX),
    base.scale.y * axisMult(_scratchBasisY),
    base.scale.z * axisMult(_scratchBasisZ),
  );
}

export interface EntityVerticalMetrics {
  height: number;
  /** Vertical distance from entity origin down to the lowest mesh vertex (`>= 0`). */
  pivotToFeetY: number;
}

/** Measure an entity's world-space height and pivot-to-feet offset from render mesh AABBs (headless-safe). */
export function measureEntityVerticalMetrics(
  entity: Entity,
  fallbackHeight = 2.0,
): EntityVerticalMetrics {
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let found = false;

  const visit = (node: Entity) => {
    const meshInstances = node.render?.meshInstances;
    if (Array.isArray(meshInstances)) {
      for (const mi of meshInstances) {
        const aabb = mi?.aabb;
        if (!aabb) continue;
        const lo = aabb.getMin();
        const hi = aabb.getMax();
        if (!Number.isFinite(lo.y) || !Number.isFinite(hi.y)) continue;
        minY = Math.min(minY, lo.y);
        maxY = Math.max(maxY, hi.y);
        found = true;
      }
    }
    for (const child of node.children ?? []) {
      visit(child as Entity);
    }
  };

  try {
    visit(entity);
  } catch {
    return { height: fallbackHeight, pivotToFeetY: 0 };
  }

  if (!found || maxY <= minY) return { height: fallbackHeight, pivotToFeetY: 0 };
  const pivotY = entity.getPosition().y;
  return {
    height: Math.max(0.4, maxY - minY),
    pivotToFeetY: Math.max(0, pivotY - minY),
  };
}

/** Measure an entity's world-space height from render mesh AABBs (headless-safe). */
export function measureEntityHeight(entity: Entity, fallbackHeight = 2.0): number {
  return measureEntityVerticalMetrics(entity, fallbackHeight).height;
}
