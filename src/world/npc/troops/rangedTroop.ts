import { Entity } from "playcanvas";
import { npc } from "../npc";
import { PLAYER_MOVE_SPEED } from "../../../player/playerMovementConfig";
import { spawnProjectile } from "../../../util/projectile";
import { RANGED_TROOP_DEFAULTS } from "./troopWeaponStats";

export type DamageCallback = (damage: number) => void;

/**
 * Tuning for a ranged troop: chase the player from range, fire tracer
 * projectiles in the mid-range band, fall back to a windup-delayed melee
 * hit when the player closes distance. All eight gun troops
 * (RussianSoldier, UnionSoldier, FrenchSoldier, ...) are this class with
 * different configs — previously each was a ~200-line copy of the same AI.
 * Defaults match the original RussianSoldier values.
 */
export interface RangedTroopConfig {
    /** Default Entity name when no model entity is supplied. */
    entityName: string;
    /** Detection range applied at construction (spawn overrides may widen it). */
    detectionRange: number;
    /** Projectile entity name shown in debug / scene inspection. */
    projectileName: string;
    tracerScale: [number, number, number];
    tracerColor: [number, number, number];
    meleeRange?: number;
    meleeDamage?: number;
    meleeCooldownSeconds?: number;
    meleeWindupSeconds?: number;
    rangedRange?: number;
    rangedDamage?: number;
    rangedCooldownSeconds?: number;
    rangedProjectileSpeed?: number;
    emissiveIntensity?: number;
    /** Chase the player (melee only) even when out of detection range. French troops only. */
    chasePlayerWhenUntargeted?: boolean;
    /** Randomize the first shot so a spawned squad doesn't fire in one tick. KoreanSoldier only. */
    firstShotStaggerSeconds?: number;
}

export abstract class RangedTroop extends npc {
    private readonly config: RangedTroopConfig;
    private readonly meleeRange: number;
    private readonly meleeDamage: number;
    private readonly meleeCooldownSeconds: number;
    private readonly meleeWindupSeconds: number;
    private readonly rangedRange: number;
    private readonly rangedDamage: number;
    private readonly rangedCooldownSeconds: number;
    private readonly rangedProjectileSpeed: number;

    private lastRangedAttackTime = -Infinity;
    private meleeWindupPending = false;

    constructor(id: number, modelEntity: Entity | undefined, config: RangedTroopConfig) {
        super(id, "foe", 100, modelEntity ?? new Entity(config.entityName));
        this.config = config;
        this.meleeRange = config.meleeRange ?? RANGED_TROOP_DEFAULTS.meleeRange;
        this.meleeDamage = config.meleeDamage ?? RANGED_TROOP_DEFAULTS.meleeDamage;
        this.meleeCooldownSeconds = config.meleeCooldownSeconds ?? RANGED_TROOP_DEFAULTS.meleeCooldownSeconds;
        this.meleeWindupSeconds = config.meleeWindupSeconds ?? RANGED_TROOP_DEFAULTS.meleeWindupSeconds;
        this.rangedRange = config.rangedRange ?? RANGED_TROOP_DEFAULTS.rangedRange;
        this.rangedDamage = config.rangedDamage ?? RANGED_TROOP_DEFAULTS.rangedDamage;
        this.rangedCooldownSeconds = config.rangedCooldownSeconds ?? RANGED_TROOP_DEFAULTS.rangedCooldownSeconds;
        this.rangedProjectileSpeed = config.rangedProjectileSpeed ?? RANGED_TROOP_DEFAULTS.rangedProjectileSpeed;
        this.aiConfig.chaseMoveSpeed = PLAYER_MOVE_SPEED * 0.85;
        this.aiConfig.idleMoveSpeed = PLAYER_MOVE_SPEED * 0.7;
        this.aiConfig.detectionRange = config.detectionRange;
        if (config.firstShotStaggerSeconds) {
            this.lastRangedAttackTime = (Date.now() / 1000)
                - this.rangedCooldownSeconds
                + (Math.random() * config.firstShotStaggerSeconds);
        }
    }

    protected override getCombatProfile() {
        return {
            attackDamage: this.meleeDamage,
            attackRange: this.meleeRange,
            attackCooldown: this.meleeCooldownSeconds,
            detectionRange: this.aiConfig.detectionRange
        };
    }

    public override updateCombatAI(
        deltaTime: number,
        currentTimeSeconds: number,
        allNpcs: npc[],
        onNpcAttack?: (attacker: npc, target: npc, damage: number) => void,
        playerEntity?: Entity | null,
        onPlayerAttack?: (attacker: npc, damage: number) => void
    ): void {
        if (!this.isAlive()) {
            return;
        }

        const profile = this.getCombatProfile();
        const targetInfo = this.resolveTarget(allNpcs, profile.detectionRange, playerEntity, onNpcAttack, onPlayerAttack);

        if (targetInfo) {
            const { entity: targetEntity, targetNpc, onHit } = targetInfo;
            const distance = this.getDistanceToEntity(targetEntity);

            const wrappedMeleeAttack = (_attacker: npc) => {
                this.scheduleMeleeHit(targetEntity, targetNpc, onHit, profile.attackDamage);
            };

            super.updateAI(deltaTime, targetEntity, currentTimeSeconds, wrappedMeleeAttack, profile);

            if (distance <= this.rangedRange && distance > profile.attackRange) {
                this.tryRangedAttack(targetEntity, targetNpc, onHit, currentTimeSeconds);
            }
        } else if (this.config.chasePlayerWhenUntargeted && playerEntity) {
            super.updateAI(deltaTime, playerEntity, currentTimeSeconds, (attacker) => {
                onPlayerAttack?.(attacker, profile.attackDamage);
            }, profile);
        } else {
            super.updateAI(deltaTime, null, currentTimeSeconds, undefined, profile);
        }
    }

    private resolveTarget(
        allNpcs: npc[],
        detectionRange: number,
        playerEntity?: Entity | null,
        onNpcAttack?: (attacker: npc, target: npc, damage: number) => void,
        onPlayerAttack?: (attacker: npc, damage: number) => void
    ): { entity: Entity; targetNpc?: npc; onHit?: DamageCallback } | null {
        if (this.getTeam() === "foe" && playerEntity) {
            const playerDistance = this.getDistanceToEntity(playerEntity);
            if (playerDistance <= detectionRange) {
                return {
                    entity: playerEntity,
                    onHit: (damage) => {
                        onPlayerAttack?.(this, damage);
                    }
                };
            }
        }

        const hostileNpcTarget = this.findNearestHostileNpc(allNpcs, detectionRange);
        if (hostileNpcTarget) {
            return {
                entity: hostileNpcTarget.getEntity(),
                targetNpc: hostileNpcTarget,
                onHit: (damage) => {
                    onNpcAttack?.(this, hostileNpcTarget, damage);
                }
            };
        }

        if (this.getTeam() === "foe" && playerEntity) {
            return {
                entity: playerEntity,
                onHit: (damage) => {
                    onPlayerAttack?.(this, damage);
                }
            };
        }

        return null;
    }

    private scheduleMeleeHit(
        targetEntity: Entity,
        targetNpc: npc | undefined,
        onHit: DamageCallback | undefined,
        damage: number
    ): void {
        if (this.meleeWindupPending) {
            return;
        }

        this.meleeWindupPending = true;
        window.setTimeout(() => {
            this.meleeWindupPending = false;
            if (!this.isAlive() || !onHit) {
                return;
            }

            if (targetNpc && !targetNpc.isAlive()) {
                return;
            }

            if (!targetEntity.parent) {
                return;
            }

            const distance = this.getDistanceToEntity(targetEntity);
            if (distance <= this.meleeRange + 0.4 && this.isTargetInVerticalReach(targetEntity)) {
                onHit(damage);
            }
        }, this.meleeWindupSeconds * 1000);
    }

    private tryRangedAttack(
        targetEntity: Entity,
        targetNpc: npc | undefined,
        onHit: DamageCallback | undefined,
        currentTimeSeconds: number
    ): void {
        if ((currentTimeSeconds - this.lastRangedAttackTime) < this.rangedCooldownSeconds) {
            return;
        }

        this.lastRangedAttackTime = currentTimeSeconds;
        this.fireProjectileAt(targetEntity, targetNpc, this.rangedDamage, this.rangedProjectileSpeed, onHit);
    }

    private fireProjectileAt(
        targetEntity: Entity,
        targetNpc: npc | undefined,
        damage: number,
        speed: number,
        onHit?: DamageCallback
    ): void {
        // Shared flight: occlusion raycast vs terrain/walls, death-screen
        // pause, and scene-cleanup-safe timers (see util/projectile.ts).
        const sceneApp = this.resolveSceneApp(targetEntity);
        if (!sceneApp?.root) {
            return;
        }
        const origin = this.getEntity().getPosition().clone();
        const targetPos = targetEntity.getPosition().clone();
        const dir = targetPos.clone().sub(origin);
        if (dir.lengthSq() <= 0.000001) {
            return;
        }
        spawnProjectile(sceneApp, {
            name: this.config.projectileName,
            origin,
            direction: dir,
            speed,
            maxRange: Math.max(8, this.rangedRange + 8),
            targets: [{
                entity: targetEntity,
                hitRadius: targetNpc ? Math.max(1.0, targetNpc.getHitboxRadius()) : Math.max(1.2, (targetEntity.collision?.radius as number) ?? 1.2),
                onHit: () => { if ((!targetNpc || targetNpc.isAlive()) && onHit) onHit(damage); },
            }],
            ignoreEntities: [this.getEntity()],
            tracerType: 'box',
            tracerScale: this.config.tracerScale,
            color: this.config.tracerColor,
            emissiveIntensity: this.config.emissiveIntensity ?? 4.2,
            muzzleFlash: true,
        });
    }
}
