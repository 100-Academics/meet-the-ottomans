import { describe, expect, it, vi, beforeEach } from "vitest";
import { Entity, Quat, Vec3 } from "playcanvas";
import { npc } from "../../../src/world/npc/npc";
import {
  applyProceduralPose,
  evaluateProceduralClip,
  PROCEDURAL_ANIM_CLIP_LIST,
} from "../../../src/world/npc/npcProceduralAnim";

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("npcProceduralAnim clips", () => {
  it("evaluates every registered clip with finite pose values", () => {
    for (const clip of PROCEDURAL_ANIM_CLIP_LIST) {
      for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
        const pose = evaluateProceduralClip(clip.id, progress, 3.0, 1);
        for (const value of [
          pose.offsetY,
          pose.offsetForward,
          pose.pitchDeg,
          pose.rollDeg,
          pose.yawOffsetDeg,
          pose.scaleX,
          pose.scaleY,
          pose.scaleZ,
        ]) {
          expect(Number.isFinite(value)).toBe(true);
        }
        expect(pose.scaleX).toBeGreaterThan(0.5);
        expect(pose.scaleY).toBeGreaterThan(0.5);
        expect(pose.scaleZ).toBeGreaterThan(0.5);
      }
    }
  });

  it("tilts head forward (+Z) and stretches upright height (+Y) identically for (0,0,0), (-90,0,0), and (0,90,0) base rotations", () => {
    const cases: Array<{ euler: [number, number, number]; localUp: Vec3 }> = [
      // Raw Y-up model: local +Y points to world +Y.
      { euler: [0, 0, 0], localUp: new Vec3(0, 1, 0) },
      // Raw Z-up model rotated -90° around X: local +Z points to world +Y.
      { euler: [-90, 0, 0], localUp: new Vec3(0, 0, 1) },
      // Raw -X-forward model rotated +90° around Y: local +Y points to world +Y.
      { euler: [0, 90, 0], localUp: new Vec3(0, 1, 0) },
    ];

    for (const { euler, localUp } of cases) {
      const entity = new Entity("test");
      const baseRot = new Quat().setFromEulerAngles(euler[0], euler[1], euler[2]);
      const basePos = new Vec3(0, 0, 0);
      const baseScale = new Vec3(2, 2, 2);

      applyProceduralPose(
        entity,
        { position: basePos, rotation: baseRot, scale: baseScale, forwardX: 0, forwardZ: 1 },
        {
          offsetY: 0.2,
          offsetForward: 0.5,
          pitchDeg: 30,
          rollDeg: 0,
          yawOffsetDeg: 0,
          scaleX: 1,
          scaleY: 1.25,
          scaleZ: 1,
        },
      );

      // Position offset lands in world +Z and +Y regardless of base rotation.
      expect(entity.getPosition().z).toBeCloseTo(0.5, 4);
      expect(entity.getPosition().y).toBeCloseTo(0.2, 4);

      // Head vector (rotated localUp) leans forward toward world +Z (+sin 30° = 0.5).
      const worldHead = new Vec3();
      entity.getLocalRotation().transformVector(localUp, worldHead);
      expect(worldHead.z).toBeCloseTo(0.5, 3);
      expect(worldHead.y).toBeCloseTo(Math.cos((30 * Math.PI) / 180), 3);

      // Height scale multiplier (1.25) always lands on the local axis aligned with world +Y.
      const scaledLocalUp = new Vec3(
        Math.abs(localUp.x),
        Math.abs(localUp.y),
        Math.abs(localUp.z),
      );
      const localScale = entity.getLocalScale();
      const uprightAxisScale =
        scaledLocalUp.x * localScale.x +
        scaledLocalUp.y * localScale.y +
        scaledLocalUp.z * localScale.z;
      expect(uprightAxisScale).toBeCloseTo(2.5, 4);
    }
  });
});

describe("npc procedural animation integration", () => {
  it("transitions idle -> walk -> chase -> attack-strike -> hit-recoil and preserves external knockback", () => {
    const entity = new Entity("troop");
    entity.setPosition(0, 0, 0);
    entity.setLocalEulerAngles(0, 0, 0);
    entity.setLocalScale(2, 2, 2);
    const unit = new npc(1, "foe", 100, entity);

    // Idle breathing when standing still.
    unit.restoreBaseTransform();
    unit.updateProceduralAnimation(0.016);
    expect(unit.getProceduralAnimClip()).toBe("idle");

    // Walk when wandering (no target).
    unit.restoreBaseTransform();
    unit.updateAI(0.016, null, 0);
    unit.updateProceduralAnimation(0.016);
    expect(unit.getProceduralAnimClip()).toBe("walk");

    // Chase when target is inside detection range but outside attack range.
    const target = new Entity("target");
    target.setPosition(8, 0, 0);
    unit.restoreBaseTransform();
    unit.updateAI(0.016, target, 0.05);
    unit.updateProceduralAnimation(0.016);
    expect(unit.getProceduralAnimClip()).toBe("chase");

    // External knockback between frames must survive restoreBaseTransform().
    const beforeKnockbackX = entity.getPosition().x;
    entity.setPosition(beforeKnockbackX + 3.0, entity.getPosition().y, entity.getPosition().z);
    unit.restoreBaseTransform();
    expect(entity.getPosition().x).toBeGreaterThan(beforeKnockbackX + 2.5);
    expect(entity.getLocalScale().y).toBeCloseTo(2, 4);

    // Attack strike clip triggers explicitly.
    unit.triggerAttackStrike();
    unit.updateProceduralAnimation(0.016);
    expect(unit.getProceduralAnimClip()).toBe("attack-strike");

    // Non-lethal damage triggers hit recoil (outranks attack-strike).
    unit.takeDamage(10);
    unit.updateProceduralAnimation(0.016);
    expect(unit.getProceduralAnimClip()).toBe("hit-recoil");

    // Lethal damage sets death-topple and stays alive=false synchronously.
    unit.takeDamage(200);
    expect(unit.isAlive()).toBe(false);
    expect(unit.getProceduralAnimClip()).toBe("death-topple");
  });

  it("plays immovable-idle when both idleMoveSpeed and chaseMoveSpeed are 0", () => {
    class StaticBoss extends npc {
      constructor() {
        super(99, "foe", 500, new Entity("tower"));
        this.aiConfig.idleMoveSpeed = 0;
        this.aiConfig.chaseMoveSpeed = 0;
      }
    }
    const boss = new StaticBoss();
    boss.restoreBaseTransform();
    boss.updateProceduralAnimation(0.016);
    expect(boss.getProceduralAnimClip()).toBe("immovable-idle");
  });
});
