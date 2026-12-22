import { Entity } from "playcanvas";
import { npc } from "../npc";
import { PLAYER_MOVE_SPEED } from "../../../player/playerMovementConfig";
import { Sword } from "../../../player/weapon/sword";
import { spawnSwordSlashArc } from "../../../util/vfx";

export interface SwordTroopConfig {
    /** Default Entity name when no model entity is supplied. */
    entityName: string;
    /** Sword range (first Sword constructor argument). */
    swordRange: number;
    /** Sword damage (second Sword constructor argument). */
    swordDamage: number;
    /** `aiConfig.attackCooldown` set at construction. */
    aiAttackCooldown: number;
    /** `attackCooldown` reported by `getCombatProfile()`. */
    profileAttackCooldown: number;
    /** Slash-arc VFX colors. */
    arcColor: [number, number, number];
    arcAccentColor: [number, number, number];
}

/**
 * Melee sword troop: base `npc` chase/attack AI plus a VFX slash arc on
 * every attack. Templar and Mamluk are this class with different configs —
 * previously two identical ~90-line files.
 */
export abstract class SwordTroop extends npc {
    private readonly config: SwordTroopConfig;
    private readonly sword: Sword;
    private readonly arcLifetimeMs = 260;
    private readonly arcDegrees = 120;

    constructor(id: number, modelEntity: Entity | undefined, config: SwordTroopConfig) {
        super(id, "foe", 100, modelEntity ?? new Entity(config.entityName));
        this.config = config;
        this.sword = new Sword(config.swordRange, config.swordDamage);
        this.aiConfig.chaseMoveSpeed = PLAYER_MOVE_SPEED * 0.85;
        this.aiConfig.idleMoveSpeed = PLAYER_MOVE_SPEED * 0.75;
        this.aiConfig.detectionRange = Number.MAX_VALUE;
        this.aiConfig.attackCooldown = config.aiAttackCooldown;
    }

    protected override getCombatProfile() {
        return {
            attackDamage: this.sword.getDamage(),
            attackRange: this.sword.getRange(),
            attackCooldown: this.config.profileAttackCooldown,
            detectionRange: this.aiConfig.detectionRange
        };
    }

    public override updateAI(
        deltaTime: number,
        targetEntity: Entity | null,
        currentTimeSeconds: number,
        onAttack?: (attacker: npc) => void,
        profileOverride?: {
            attackDamage: number;
            attackRange: number;
            attackCooldown: number;
            detectionRange: number;
        }
    ): void {
        if (!targetEntity || !onAttack) {
            super.updateAI(deltaTime, targetEntity, currentTimeSeconds, onAttack, profileOverride);
            return;
        }

        const profile = profileOverride ?? this.getCombatProfile();
        const wrappedOnAttack = (attacker: npc) => {
            this.spawnSwordArc(targetEntity, profile.attackRange);
            onAttack(attacker);
        };

        super.updateAI(deltaTime, targetEntity, currentTimeSeconds, wrappedOnAttack, profile);
    }

    private spawnSwordArc(targetEntity: Entity, range: number): void {
        const sceneApp = this.resolveSceneApp(targetEntity);
        if (!sceneApp?.root) return;

        const origin = this.getEntity().getPosition().clone();
        const targetPos = targetEntity.getPosition().clone();
        const dir = targetPos.clone().sub(origin);
        dir.y = 0;
        if (dir.lengthSq() <= 0.0001) {
            const forward = this.getEntity().forward;
            dir.set(forward.x, 0, forward.z);
        }
        if (dir.lengthSq() <= 0.0001) {
            dir.set(0, 0, 1);
        }
        dir.normalize();

        spawnSwordSlashArc(sceneApp, origin, dir, {
            color: this.config.arcColor,
            accentColor: this.config.arcAccentColor,
            radius: Math.max(1.2, range),
            arcDegrees: this.arcDegrees,
            durationSeconds: this.arcLifetimeMs / 1000,
            heightOffset: Math.max(0.6, this.getHitboxRadius() * 0.7),
        });
    }
}
