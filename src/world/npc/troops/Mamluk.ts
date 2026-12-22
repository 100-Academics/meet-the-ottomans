import { AppBase, Entity } from "playcanvas";
import { npc } from "../npc";
import { PLAYER_MOVE_SPEED } from "../../../player/playerMovementConfig";
import { Sword } from "../../../player/weapon/sword";
import { spawnSwordSlashArc } from "../../../util/vfx";

export class Mamluk extends npc {
    private readonly sword = new Sword(4, 6);
    private readonly arcLifetimeMs = 260;
    private readonly arcDegrees = 120;

    constructor(id: number, modelEntity: Entity = new Entity("mamluk")) {
        super(id, "foe", 100, modelEntity);
        this.aiConfig.chaseMoveSpeed = PLAYER_MOVE_SPEED * 0.85;
        this.aiConfig.idleMoveSpeed = PLAYER_MOVE_SPEED * 0.75;
        this.aiConfig.detectionRange = Number.MAX_VALUE;
        this.aiConfig.attackCooldown = 1.5;
    }

    protected override getCombatProfile() {
        return {
            attackDamage: this.sword.getDamage(),
            attackRange: this.sword.getRange(),
            attackCooldown: 1.2,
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

    private resolveSceneApp(targetEntity?: Entity | null): AppBase | undefined {
        const selfEntity = this.getEntity() as any;
        const selfApp = (selfEntity?.app ?? selfEntity?._app) as AppBase | undefined;
        if (selfApp?.root) return selfApp;
        const targetAny = targetEntity as any;
        const targetApp = (targetAny?.app ?? targetAny?._app) as AppBase | undefined;
        if (targetApp?.root) return targetApp;
        const globalApp = (globalThis as any)?.app as AppBase | undefined;
        if (globalApp?.root) return globalApp;
        return undefined;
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
            color: [1.0, 0.88, 0.42],
            accentColor: [0.95, 0.48, 0.12],
            radius: Math.max(1.2, range),
            arcDegrees: this.arcDegrees,
            durationSeconds: this.arcLifetimeMs / 1000,
            heightOffset: Math.max(0.6, this.getHitboxRadius() * 0.7),
        });
    }
}
