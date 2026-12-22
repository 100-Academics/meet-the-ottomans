import {
  AnimCurve,
  AnimData,
  AnimTrack,
  INTERPOLATION_LINEAR,
  type Entity,
} from "playcanvas";

/**
 * Node-transform animation for split-chunk models.
 *
 * `scripts/split-model.py` turns a single-mesh GLB into one node per body
 * chunk (head / armL / armR / legL / legR / torso), each pivoted at its
 * joint. Animating `localRotation` / `localPosition` on those named nodes
 * gives walk-style motion with no skinning: no SkinInstance, no per-vertex
 * skinning, no per-frame bone matrices — just a handful of curve
 * evaluations per entity.
 *
 * The model faces +Z in its local space (verified against the source
 * mesh), so limb swing is rotation about the X axis. Chunk geometry is
 * stored relative to the chunk node's pivot translation, so rotating the
 * node swings the chunk around the joint.
 *
 * Pilot scope: a single looping "walk" track. Speed is driven by
 * `setSplitWalkSpeed`; movement-state wiring lives with the caller.
 */

export const SPLIT_CHUNK_NAMES = ["head", "armL", "armR", "legL", "legR", "torso"] as const;
export type SplitChunkName = (typeof SPLIT_CHUNK_NAMES)[number];

export const WALK_DURATION_SECONDS = 0.8;

// Swing amplitudes (radians). Kept modest: chunk seams are cut through the
// mesh, so large angles would visibly separate adjacent chunks.
const ARM_SWING = 0.28;
const LEG_SWING = 0.35;
const HEAD_SWING = 0.06;
const TORSO_LEAN = 0.04;
const TORSO_BOB = 0.015;

/** Quaternion rotating `angle` radians about the X axis: (sin(a/2), 0, 0, cos(a/2)). */
function quatAboutX(angle: number): number[] {
  return [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)];
}

/** Pivot translations written by scripts/split-model.py. */
export const CHUNK_PIVOTS: Record<SplitChunkName, [number, number, number]> = {
  head: [0, 0.62, 0],
  armL: [0.26, 0.55, 0],
  armR: [-0.26, 0.55, 0],
  legL: [0.13, -0.28, 0],
  legR: [-0.13, -0.28, 0],
  torso: [0, -0.28, 0],
};

/**
 * Build the looping walk clip for a split-chunk model whose root entity
 * is named `rootName` (the glTF root node, e.g. "world").
 *
 * Arm and leg swings are opposite-phase; the head counter-rotates and the
 * torso bobs and leans slightly. All curves share one keyframe timeline
 * (0, 0.2, 0.4, 0.6, 0.8 s) and the final keyframe repeats the first so
 * the loop is seamless.
 */
export function buildWalkTrack(rootName: string): AnimTrack {
  const inputs = [new AnimData(1, new Float32Array([0, WALK_DURATION_SECONDS / 4, WALK_DURATION_SECONDS / 2, (3 * WALK_DURATION_SECONDS) / 4, WALK_DURATION_SECONDS]))];
  const outputs: AnimData[] = [];
  const curves: AnimCurve[] = [];

  // NOTE: the 2.17 .d.ts types AnimCurve paths as string[], but the
  // runtime binder (DefaultAnimBinder.resolve) expects
  // { entityPath, component, propertyPath } objects — exactly what
  // glb-parser builds for model clips. Cast accordingly.
  const addRotation = (chunk: SplitChunkName, angles: number[]) => {
    outputs.push(new AnimData(4, new Float32Array(angles.flatMap((a) => quatAboutX(a)))));
    curves.push(new AnimCurve(
      [{ entityPath: [rootName, chunk], component: "graph", propertyPath: ["localRotation"] }] as any,
      0,
      outputs.length - 1,
      INTERPOLATION_LINEAR,
    ));
  };
  const addPositionY = (chunk: SplitChunkName, ys: number[]) => {
    // Curves write absolute localPosition values, so X/Z must stay at the
    // chunk node's pivot translation while Y bobs.
    outputs.push(new AnimData(3, new Float32Array(ys.flatMap((y) => [CHUNK_PIVOTS[chunk][0], y, CHUNK_PIVOTS[chunk][2]]))));
    curves.push(new AnimCurve(
      [{ entityPath: [rootName, chunk], component: "graph", propertyPath: ["localPosition"] }] as any,
      0,
      outputs.length - 1,
      INTERPOLATION_LINEAR,
    ));
  };
  const addScaleY = (chunk: SplitChunkName, scales: number[]) => {
    // Stretch the chunk along its long axis (local Y, from the pivot) in
    // phase with the swing: a limb lengthens as it comes forward and
    // compresses as it trails, so the cut at the joint stays bridged
    // instead of opening a gap. X/Z stay at 1 to avoid sideways bulging.
    outputs.push(new AnimData(3, new Float32Array(scales.flatMap((s) => [1, s, 1]))));
    curves.push(new AnimCurve(
      [{ entityPath: [rootName, chunk], component: "graph", propertyPath: ["localScale"] }] as any,
      0,
      outputs.length - 1,
      INTERPOLATION_LINEAR,
    ));
  };

  // Phase A (t=0): left leg forward, right arm forward.
  addRotation("legL", [LEG_SWING, 0, -LEG_SWING, 0, LEG_SWING]);
  addRotation("legR", [-LEG_SWING, 0, LEG_SWING, 0, -LEG_SWING]);
  addRotation("armL", [-ARM_SWING, 0, ARM_SWING, 0, -ARM_SWING]);
  addRotation("armR", [ARM_SWING, 0, -ARM_SWING, 0, ARM_SWING]);
  addRotation("head", [-HEAD_SWING, 0, HEAD_SWING, 0, -HEAD_SWING]);
  addRotation("torso", [-TORSO_LEAN, 0, TORSO_LEAN, 0, -TORSO_LEAN]);
  // Torso bob: down at the two swing extremes, neutral at the crossings.
  addPositionY("torso", [-0.28 - TORSO_BOB, -0.28, -0.28 - TORSO_BOB, -0.28, -0.28 - TORSO_BOB]);
  // Limb stretch, in phase with each limb's swing (forward = stretched).
  // Kept strong on purpose: chunk cuts are hard triangle boundaries, so a
  // subtle stretch does not bridge the joint gaps when the chunk rotates.
  addScaleY("legL", [1.18, 1, 0.82, 1, 1.18]);
  addScaleY("legR", [0.82, 1, 1.18, 1, 0.82]);
  addScaleY("armL", [0.85, 1, 1.15, 1, 0.85]);
  addScaleY("armR", [1.15, 1, 0.85, 1, 1.15]);

  return new AnimTrack("walk", WALK_DURATION_SECONDS, inputs, outputs, curves);
}

/**
 * Attach the walk animation to a split-chunk model entity. Returns false
 * (no-op) when the entity does not contain all chunk nodes — i.e. it is a
 * regular single-mesh model — so callers can try it unconditionally.
 */
export function attachSplitModelAnimation(modelEntity: Entity): boolean {
  if (!modelEntity?.children) return false;
  const present = new Set(modelEntity.children.map((c: any) => c.name as string));
  if (!SPLIT_CHUNK_NAMES.every((name) => present.has(name))) return false;

  if (!modelEntity.anim) {
    modelEntity.addComponent("anim", { activate: true });
  }
  if (!modelEntity.anim) return false;
  modelEntity.anim.assignAnimation("walk", buildWalkTrack(modelEntity.name));
  modelEntity.anim.playing = true;
  modelEntity.anim.speed = 1;
  return true;
}

/** Drive walk playback rate (0 = frozen pose, 1 = authored speed). */
export function setSplitWalkSpeed(modelEntity: Entity, speed: number): void {
  if (modelEntity?.anim) {
    modelEntity.anim.speed = Math.max(0, speed);
  }
}
