import { AppBase, Entity, Quat, Vec3 } from "playcanvas";
import { getOrCloneEntityStandardMaterials, pushMaterialEmissiveOverride } from "../../util/combatFeedback";
import { bindSceneListener } from "../../util/sceneCleanup";
import { spawnDeathBurst, spawnDustRing } from "../../util/vfx";
import {
    applyProceduralPose,
    evaluateProceduralClip,
    measureEntityVerticalMetrics,
    PROCEDURAL_ANIM_CLIPS,
    type ProceduralAnimClipId,
} from "./npcProceduralAnim";

/**
 * npc — base class for all non-player characters (troops and bosses).
 *
 * Core model:
 *   - team: "friend" fights alongside the player, "foe" attacks the player.
 *   - state machine: idle (wander around spawn center) → chase → attack → dead.
 *   - combat: driven by the per-frame `updateCombatAI` call from the scene's NPC
 *     loop (world/npc/sceneNpcSystem.ts). `getCombatProfile()` supplies damage,
 *     ranges and cooldowns — subclasses override it to re-theme.
 *
 * Gotchas:
 *   - `spawnCenter` is captured from the entity's position at CONSTRUCTION time and
 *     re-synced on the first update (see syncSpawnCenter). Move the entity before
 *     the first update or NPCs will wander toward the origin.
 *   - Class name is lowercase `npc` — an unhappy accident, kept for import
 *     compatibility across every troop/boss file.
 *   - Hit detection uses a radius (`hitboxRadius`), not PlayCanvas collision bodies.
 */

type NpcTeam = "friend" | "foe";
type NpcState = "idle" | "chase" | "attack" | "dead";

interface NpcAiConfig {
    idleMoveSpeed: number;
    chaseMoveSpeed: number;
    detectionRange: number;
    attackRange: number;
    attackCooldown: number;
    wanderRadius: number;
    wanderInterval: number;
}

interface NpcCombatProfile {
    attackDamage: number;
    attackRange: number;
    attackCooldown: number;
    detectionRange: number;
    /** Optional windup duration (seconds) before melee damage lands so players can react. */
    attackWindupSeconds?: number;
}

export class npc {
    private id: number;
    private team: NpcTeam;
    private maxHealth: number;
    private health: number;
    private entity: Entity;

    private aiState: NpcState = "idle";
    private lastAttackTime = -Infinity;
    private windupRemaining = 0;
    private windupDuration = 0;
    private windupProgress = 0;
    private windupEmissiveReleases: Array<() => void> = [];
    private wanderDirection = new Vec3(1, 0, 0);
    private wanderTimeRemaining = 0;
    private facingYawOffsetDegrees = 0;
    private readonly basePitchDegrees: number;
    private readonly baseRollDegrees: number;
    private spawnCenter = new Vec3(0, 0, 0);
    private spawnCenterSynced = false;
    private hitboxRadius = 1.1;
    protected useBossDeathVfx = false;

    // Procedural animation state (orientation-agnostic, composed over base transform).
    private animActive = false;
    private animPhaseSeconds = 0;
    private animCurrentClip: ProceduralAnimClipId = "idle";
    private animModelHeight: number | null = null;
    private animPivotToFeetY = 0;
    private animBaseRotation: Quat | null = null;
    private animBaseScale: Vec3 | null = null;
    private animForwardX = 0;
    private animForwardZ = 1;
    private appliedAnimOffsetX = 0;
    private appliedAnimOffsetY = 0;
    private appliedAnimOffsetZ = 0;
    private movedThisFrame = false;
    private lastMoveSpeed = 0;
    private strikeRemaining = 0;
    private recoilRemaining = 0;
    private recoilVariantSign = 1;

    protected aiConfig: NpcAiConfig = {
        idleMoveSpeed: 0.8,
        chaseMoveSpeed: 10,
        detectionRange: 14,
        attackRange: 2,
        attackCooldown: 1,
        wanderRadius: 8,
        wanderInterval: 2.5
    };

    constructor(id: number, team: NpcTeam, maxHealth: number, entity: Entity = new Entity("npc")) {
        this.validateTeam(team);
        this.entity = entity;
        this.id = id;
        this.team = team;
        this.maxHealth = maxHealth;
        this.health = maxHealth;

        const initialRotation = this.entity.getLocalEulerAngles();
        this.basePitchDegrees = initialRotation.x;
        this.baseRollDegrees = initialRotation.z;
        // Desynchronize idle/walk cycles across squads deterministically.
        this.animPhaseSeconds = ((id * 1.6180339) % 1) * 2.4;

        this.spawnCenter.copy(this.entity.getPosition());
    }

    /**
     * Wander center lags behind by at most one frame: an NPC built before
     * its scene positions it would otherwise snap-wander toward world origin
     * (0,0,0) forever. Synced exactly ONCE — re-syncing every frame would
     * make spawnCenter track the NPC, distanceFromOrigin always 0, and the
     * wanderRadius leash in updateWander() never trigger.
     */
    private syncSpawnCenter(): void {
        if (this.spawnCenterSynced) {
            return;
        }
        this.spawnCenterSynced = true;
        this.spawnCenter.copy(this.entity.getPosition());
    }

    public getId(): number {
        return this.id;
    }

    public getTeam(): NpcTeam {
        return this.team;
    }

    public getHealth(): number {
        return this.health;
    }

    public getMaxHealth(): number {
        return this.maxHealth;
    }

    /** Override max health (and refill current health) for preset-level balancing. */
    public setMaxHealth(maxHealth: number): void {
        if (Number.isFinite(maxHealth) && maxHealth > 0) {
            this.maxHealth = maxHealth;
            this.health = maxHealth;
        }
    }

    public getEntity(): Entity {
        return this.entity;
    }

    public isAlive(): boolean {
        return this.aiState !== "dead" && this.health > 0;
    }

    public getAiState(): NpcState {
        return this.aiState;
    }

    public isWindingUp(): boolean {
        return this.windupRemaining > 0;
    }

    public getProceduralAnimClip(): ProceduralAnimClipId {
        return this.animCurrentClip;
    }

    /** Trigger the snappy forward lunge pose (called on melee/ranged attacks). */
    public triggerAttackStrike(): void {
        if (!this.isAlive()) return;
        this.strikeRemaining = PROCEDURAL_ANIM_CLIPS["attack-strike"].durationSeconds;
        this.animCurrentClip = "attack-strike";
    }

    /** Trigger the sharp knock-back flinch pose (called on non-lethal damage). */
    public triggerHitRecoil(): void {
        if (!this.isAlive()) return;
        this.recoilVariantSign = this.recoilVariantSign > 0 ? -1 : 1;
        this.recoilRemaining = PROCEDURAL_ANIM_CLIPS["hit-recoil"].durationSeconds;
        this.animCurrentClip = "hit-recoil";
    }

    /**
     * Undo last frame's procedural visual offsets so AI, collision, and ground
     * raycasts operate on the NPC's pure logical transform. Preserves external
     * position edits such as knockback.
     */
    public restoreBaseTransform(): void {
        this.movedThisFrame = false;
        this.lastMoveSpeed = 0;
        if (!this.animActive) {
            return;
        }
        this.animActive = false;
        try {
            if (this.appliedAnimOffsetX !== 0 || this.appliedAnimOffsetY !== 0 || this.appliedAnimOffsetZ !== 0) {
                const pos = this.entity.getPosition();
                this.entity.setPosition(
                    pos.x - this.appliedAnimOffsetX,
                    pos.y - this.appliedAnimOffsetY,
                    pos.z - this.appliedAnimOffsetZ,
                );
                this.appliedAnimOffsetX = 0;
                this.appliedAnimOffsetY = 0;
                this.appliedAnimOffsetZ = 0;
            }
            if (this.animBaseRotation) {
                this.entity.setLocalRotation(this.animBaseRotation);
            }
            if (this.animBaseScale) {
                this.entity.setLocalScale(this.animBaseScale);
            }
        } catch {
            // Entity may already be destroyed.
        }
    }

    /**
     * Advance and apply the active procedural animation pose on top of the
     * entity's current base transform. Call once per frame after AI, hitbox
     * separation, and ground-snap passes.
     */
    public updateProceduralAnimation(deltaTime: number): void {
        if (!this.isAlive()) {
            return;
        }
        const dt = Math.max(0, Math.min(deltaTime, 0.05));
        this.animPhaseSeconds += dt;

        if (this.strikeRemaining > 0) {
            this.strikeRemaining = Math.max(0, this.strikeRemaining - dt);
        }
        if (this.recoilRemaining > 0) {
            this.recoilRemaining = Math.max(0, this.recoilRemaining - dt);
        }

        if (this.animModelHeight === null) {
            const metrics = measureEntityVerticalMetrics(this.entity, 2.0);
            this.animModelHeight = metrics.height;
            this.animPivotToFeetY = metrics.pivotToFeetY;
        }

        // Snapshot current logical rotation/scale right before overlaying the pose.
        this.animBaseRotation = this.entity.getLocalRotation().clone();
        if (!this.animBaseScale) {
            this.animBaseScale = this.entity.getLocalScale().clone();
        }
        const basePos = this.entity.getPosition().clone();

        let clipId: ProceduralAnimClipId;
        let progress: number;
        if (this.windupRemaining > 0) {
            clipId = "attack-windup";
            progress = this.windupProgress;
        } else if (this.recoilRemaining > 0) {
            clipId = "hit-recoil";
            const dur = PROCEDURAL_ANIM_CLIPS["hit-recoil"].durationSeconds;
            progress = 1 - this.recoilRemaining / dur;
        } else if (this.strikeRemaining > 0) {
            clipId = "attack-strike";
            const dur = PROCEDURAL_ANIM_CLIPS["attack-strike"].durationSeconds;
            progress = 1 - this.strikeRemaining / dur;
        } else if (this.aiConfig.chaseMoveSpeed <= 0 && this.aiConfig.idleMoveSpeed <= 0) {
            clipId = "immovable-idle";
            const dur = PROCEDURAL_ANIM_CLIPS["immovable-idle"].durationSeconds;
            progress = (this.animPhaseSeconds % dur) / dur;
        } else if (this.movedThisFrame) {
            const isFast = this.lastMoveSpeed >= Math.max(this.aiConfig.idleMoveSpeed * 1.4, 2.0);
            clipId = isFast ? "chase" : "walk";
            const dur = PROCEDURAL_ANIM_CLIPS[clipId].durationSeconds;
            progress = (this.animPhaseSeconds % dur) / dur;
        } else {
            clipId = "idle";
            const dur = PROCEDURAL_ANIM_CLIPS.idle.durationSeconds;
            progress = (this.animPhaseSeconds % dur) / dur;
        }

        this.animCurrentClip = clipId;
        const pose = evaluateProceduralClip(clipId, progress, this.animModelHeight, this.recoilVariantSign);
        try {
            applyProceduralPose(
                this.entity,
                {
                    position: basePos,
                    rotation: this.animBaseRotation,
                    scale: this.animBaseScale,
                    forwardX: this.animForwardX,
                    forwardZ: this.animForwardZ,
                },
                pose,
            );
            const appliedPos = this.entity.getPosition();
            this.appliedAnimOffsetX = appliedPos.x - basePos.x;
            this.appliedAnimOffsetY = appliedPos.y - basePos.y;
            this.appliedAnimOffsetZ = appliedPos.z - basePos.z;
            this.animActive = true;
        } catch {
            // Headless-safe.
        }
    }

    public setFacingYawOffsetDegrees(offsetDegrees: number): void {
        this.facingYawOffsetDegrees = offsetDegrees;
    }

    public setHitboxRadius(radius: number): void {
        if (Number.isFinite(radius) && radius > 0) {
            this.hitboxRadius = radius;
        }
    }

    public setDetectionRange(range: number): void {
        if (Number.isFinite(range) && range > 0) {
            this.aiConfig.detectionRange = range;
        }
    }

    /**
     * Resolve the PlayCanvas app backing this NPC (falling back to the
     * target's app, then `globalThis.app`) for VFX / projectile spawning.
     * Shared by every troop and boss — previously copy-pasted per subclass.
     */
    protected resolveSceneApp(targetEntity?: Entity | null): AppBase | undefined {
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

    public getHitboxRadius(): number {
        return this.hitboxRadius;
    }

    public getAttackDamage(): number {
        return this.getCombatProfile().attackDamage;
    }

    public updateCombatAI(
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
        const hostileNpcTarget = this.findNearestHostileNpc(allNpcs, profile.detectionRange);

        if (this.team === "foe" && playerEntity) {
            const playerDistance = this.getDistanceToEntity(playerEntity);
            const playerInRange = playerDistance <= profile.detectionRange;

            if (playerInRange) {
                this.updateAI(deltaTime, playerEntity, currentTimeSeconds, () => {
                    if (onPlayerAttack) {
                        onPlayerAttack(this, profile.attackDamage);
                    }
                }, profile);
                return;
            }
        }

        if (hostileNpcTarget) {
            this.updateAI(deltaTime, hostileNpcTarget.getEntity(), currentTimeSeconds, () => {
                if (onNpcAttack) {
                    onNpcAttack(this, hostileNpcTarget, profile.attackDamage);
                }
            }, profile);
            return;
        }

        if (this.team === "foe" && playerEntity) {
            this.updateAI(deltaTime, playerEntity, currentTimeSeconds, () => {
                if (onPlayerAttack) {
                    onPlayerAttack(this, profile.attackDamage);
                }
            }, profile);
            return;
        }

        this.updateAI(deltaTime, null, currentTimeSeconds, undefined, profile);
    }

    public takeDamage(damage: number): boolean {
        this.health = Math.max(0, this.health - damage);
        console.log(`NPC ${this.id} took ${damage} damage, health now ${this.health}`);
        if (this.kill()) {
            return true;
        }
        if (damage > 0 && this.isAlive()) {
            this.triggerHitRecoil();
        }
        return false;
    }

    private playDeathToppleAndDestroy(sceneApp: any): void {
        const entity = this.entity;
        const dur = PROCEDURAL_ANIM_CLIPS["death-topple"].durationSeconds;
        const basePos = entity.getPosition().clone();
        const baseRot = (this.animBaseRotation ?? entity.getLocalRotation()).clone();
        const baseScale = (this.animBaseScale ?? entity.getLocalScale()).clone();
        const fallbackMetrics = this.animModelHeight === null
            ? measureEntityVerticalMetrics(entity, 2.0)
            : { height: this.animModelHeight, pivotToFeetY: this.animPivotToFeetY };
        const modelHeight = fallbackMetrics.height;
        const pivotToFeetY = fallbackMetrics.pivotToFeetY;
        const forwardX = this.animForwardX;
        const forwardZ = this.animForwardZ;
        const variantSign = this.id % 2 === 0 ? 1 : -1;

        // Disable physics while toppling so the falling corpse never blocks shots/movement.
        try {
            if (entity.collision) entity.collision.enabled = false;
            if (entity.rigidbody) entity.rigidbody.enabled = false;
        } catch {
            // Ignore missing/mock components.
        }

        let elapsed = 0;
        let finished = false;
        let detach = () => {};
        const finish = () => {
            if (finished) return;
            finished = true;
            detach();
            try {
                if (!(entity as unknown as { _destroying?: boolean })._destroying) {
                    entity.destroy();
                }
            } catch {
                // Already destroyed by scene teardown.
            }
        };

        detach = bindSceneListener(sceneApp, "update", (dt: number) => {
            if (finished || (entity as unknown as { _destroying?: boolean })._destroying || !entity.parent) {
                finish();
                return;
            }
            elapsed += Math.max(0, Math.min(dt, 0.05));
            const progress = Math.min(1, elapsed / dur);
            try {
                const pose = evaluateProceduralClip("death-topple", progress, modelHeight, variantSign, pivotToFeetY);
                applyProceduralPose(
                    entity,
                    { position: basePos, rotation: baseRot, scale: baseScale, forwardX, forwardZ },
                    pose,
                );
            } catch {
                finish();
                return;
            }
            if (progress >= 1) {
                finish();
            }
        });
    }

    public kill(): boolean {
        if (this.health <= 0 && this.aiState !== "dead") {
            this.restoreBaseTransform();
            this.aiState = "dead";
            this.animCurrentClip = "death-topple";
            this.clearAttackWindupVisual();
            let sceneApp: any;
            try {
                const entityAny = this.entity as unknown as { app?: any; _app?: any };
                sceneApp = entityAny?.app ?? entityAny?._app ?? (globalThis as any)?.app;
                if (sceneApp?.root && !this.useBossDeathVfx) {
                    const pos = this.entity.getPosition();
                    spawnDeathBurst(sceneApp, new Vec3(pos.x, pos.y + 0.8, pos.z), { isBoss: false });
                }
            } catch {
                // Headless-safe.
            }

            // In a live WebGL browser scene, play the short death-topple animation
            // before destroying the entity. In headless unit tests (no graphicsDevice),
            // preserve microtask destruction so existing cleanup tests stay exact.
            if (sceneApp?.root && sceneApp?.graphicsDevice && typeof sceneApp?.on === "function") {
                this.playDeathToppleAndDestroy(sceneApp);
                return true;
            }

            queueMicrotask(() => {
                try {
                    this.entity.destroy();
                } catch {
                    // Best-effort; already destroyed by scene teardown
                }
            });
            return true;
        }
        return false;
    }

    public updateAI(
        deltaTime: number,
        targetEntity: Entity | null,
        currentTimeSeconds: number,
        onAttack?: (attacker: npc) => void,
        profileOverride?: NpcCombatProfile
    ): void {
        if (!this.isAlive()) {
            return;
        }

        const profile = profileOverride ?? this.getCombatProfile();

        // Clamp frame time so occasional frame spikes do not cause giant movement jumps.
        const clampedDeltaTime = Math.max(0, Math.min(deltaTime, 0.05));

        // No target in range yet: keep moving with lightweight wandering behavior.
        if (!targetEntity) {
            this.updateWander(clampedDeltaTime);
            this.aiState = "idle";
            return;
        }

        const myPos = this.entity.getPosition();
        const targetPos = targetEntity.getPosition();
        const dx = targetPos.x - myPos.x;
        const dz = targetPos.z - myPos.z;
        const distance = Math.sqrt((dx * dx) + (dz * dz));
        const inVerticalReach = this.isTargetInVerticalReach(targetEntity);

        // AI state machine: idle (too far), chase (close enough to detect), attack (within attack range).
        if (distance > profile.detectionRange) {
            this.clearAttackWindupVisual();
            this.aiState = "idle";
            this.updateWander(clampedDeltaTime);
            return;
        }

        const windupSec = profile.attackWindupSeconds ?? 0;

        // If already mid-windup, continue telegraphing until the swing resolves.
        if (this.windupRemaining > 0) {
            this.aiState = "attack";
            this.windupRemaining = Math.max(0, this.windupRemaining - clampedDeltaTime);
            const progress = this.windupDuration > 0
                ? 1 - (this.windupRemaining / this.windupDuration)
                : 1;
            this.updateAttackWindupVisual(progress);

            if (this.windupRemaining <= 1e-6) {
                this.clearAttackWindupVisual();
                this.lastAttackTime = currentTimeSeconds;
                // Target can dodge horizontally or jump clear during the telegraph window.
                if (distance <= profile.attackRange * 1.35 && inVerticalReach && onAttack) {
                    this.triggerAttackStrike();
                    onAttack(this);
                }
            }
            return;
        }

        if (distance > profile.attackRange || !inVerticalReach) {
            this.aiState = "chase";
            this.moveToward(dx, dz, this.aiConfig.chaseMoveSpeed, clampedDeltaTime);
            return;
        }

        this.aiState = "attack";
        if ((currentTimeSeconds - this.lastAttackTime) >= profile.attackCooldown) {
            if (windupSec > 0) {
                this.startAttackWindup(windupSec);
            } else {
                this.lastAttackTime = currentTimeSeconds;
                this.triggerAttackStrike();
                if (onAttack) {
                    onAttack(this);
                }
            }
        }
    }

    private startAttackWindup(durationSeconds: number): void {
        this.windupDuration = durationSeconds;
        this.windupRemaining = durationSeconds;
        this.windupProgress = 0;
        this.windupEmissiveReleases = [];

        try {
            const materials = getOrCloneEntityStandardMaterials(this.entity);
            for (const mat of materials) {
                this.windupEmissiveReleases.push(
                    pushMaterialEmissiveOverride(mat, [1, 0.45, 0.08], 1.3),
                );
            }
            const entityAny = this.entity as unknown as { app?: any; _app?: any };
            const sceneApp = entityAny?.app ?? entityAny?._app ?? (globalThis as any)?.app;
            if (sceneApp?.root) {
                const pos = this.entity.getPosition();
                spawnDustRing(sceneApp, new Vec3(pos.x, pos.y + 0.15, pos.z), {
                    color: [1, 0.42, 0.08],
                    scale: 0.9,
                    durationSeconds: Math.max(0.2, durationSeconds),
                });
            }
        } catch {
            // Ignore material traversal errors on headless entities.
        }
    }

    private updateAttackWindupVisual(progress: number): void {
        this.windupProgress = Math.max(0, Math.min(1, progress));
    }

    private clearAttackWindupVisual(): void {
        this.windupRemaining = 0;
        this.windupDuration = 0;
        this.windupProgress = 0;
        if (this.windupEmissiveReleases.length > 0) {
            for (const release of this.windupEmissiveReleases) {
                release();
            }
            this.windupEmissiveReleases = [];
        }
    }

    private validateTeam(team: string): void {
        if (team !== "friend" && team !== "foe") {
            throw new Error("Team must be either 'friend' or 'foe'");
        }
    }

    private updateWander(deltaTime: number): void {
        this.wanderTimeRemaining -= deltaTime;

        // Capture spawn center lazily so NPCs constructed before their scene
        // positioned them still wander around their actual spawn point.
        this.syncSpawnCenter();

        // Pick a new random horizontal direction every few seconds.
        if (this.wanderTimeRemaining <= 0) {
            const angle = Math.random() * Math.PI * 2;
            this.wanderDirection.set(Math.cos(angle), 0, Math.sin(angle));
            this.wanderTimeRemaining = this.aiConfig.wanderInterval;
        }

        const myPos = this.entity.getPosition();
        const dx = myPos.x - this.spawnCenter.x;
        const dz = myPos.z - this.spawnCenter.z;
        const distanceFromOrigin = Math.sqrt((dx * dx) + (dz * dz));

        // Keep wandering around spawn area instead of drifting forever.
        if (distanceFromOrigin > this.aiConfig.wanderRadius) {
            this.wanderDirection.set(this.spawnCenter.x - myPos.x, 0, this.spawnCenter.z - myPos.z).normalize();
        }

        this.moveToward(this.wanderDirection.x, this.wanderDirection.z, this.aiConfig.idleMoveSpeed, deltaTime);
    }

    protected moveToward(dirX: number, dirZ: number, speed: number, deltaTime: number): void {
        const magnitude = Math.sqrt((dirX * dirX) + (dirZ * dirZ));
        if (magnitude <= 0.0001) {
            return;
        }

        // Normalize direction so movement speed stays constant regardless of vector length.
        const nx = dirX / magnitude;
        const nz = dirZ / magnitude;
        this.animForwardX = nx;
        this.animForwardZ = nz;
        if (speed > 0.0001) {
            this.movedThisFrame = true;
            this.lastMoveSpeed = speed;
        }
        const currentPos = this.entity.getPosition();
        const nextPos = new Vec3(
            currentPos.x + (nx * speed * deltaTime),
            currentPos.y,
            currentPos.z + (nz * speed * deltaTime)
        );
        this.entity.setPosition(nextPos);

        // Keep imported model pitch/roll while steering yaw toward travel direction.
        const yawDegrees = (Math.atan2(nx, nz) * 180 / Math.PI) + this.facingYawOffsetDegrees;
        this.entity.setLocalEulerAngles(this.basePitchDegrees, yawDegrees, this.baseRollDegrees);
    }

    protected getCombatProfile(): NpcCombatProfile {
        if (this.team === "friend") {
            return {
                attackDamage: 8,
                attackRange: 2.2,
                attackCooldown: 0.8,
                detectionRange: 16
            };
        }

        return {
            attackDamage: 12,
            attackRange: 2,
            attackCooldown: 1.1,
            detectionRange: 14,
            attackWindupSeconds: 0.4,
        };
    }

    private cachedHostileTarget: npc | null = null;
    private lastHostileScanTime = -Infinity;

    protected findNearestHostileNpc(allNpcs: npc[], maxRange: number): npc | null {
        // Throttle the O(n) rescan to ~4 Hz per NPC. Previously this ran on
        // every frame for every NPC, which is O(n^2) and hammers the frame
        // budget in battles with hundreds of troops.
        const nowMs = performance.now();
        if (this.cachedHostileTarget && nowMs - this.lastHostileScanTime < 250) {
            if (this.cachedHostileTarget.isAlive()) {
                const d = this.getDistanceToEntity(this.cachedHostileTarget.getEntity());
                if (d <= maxRange) {
                    return this.cachedHostileTarget;
                }
            }
            this.cachedHostileTarget = null;
        }

        this.lastHostileScanTime = nowMs;

        const myPos = this.entity.getPosition();
        let bestTarget: npc | null = null;
        let bestDistance = Number.POSITIVE_INFINITY;

        for (const candidate of allNpcs) {
            if (candidate === this || !candidate.isAlive()) {
                continue;
            }

            if (candidate.getTeam() === this.team) {
                continue;
            }

            const candidatePos = candidate.getEntity().getPosition();
            const dx = candidatePos.x - myPos.x;
            const dz = candidatePos.z - myPos.z;
            const distance = Math.sqrt((dx * dx) + (dz * dz));

            if (distance > maxRange) {
                continue;
            }

            if (distance < bestDistance) {
                bestDistance = distance;
                bestTarget = candidate;
            }
        }

        this.cachedHostileTarget = bestTarget;
        return bestTarget;
    }

    protected getDistanceToEntity(otherEntity: Entity): number {
        const myPos = this.entity.getPosition();
        const otherPos = otherEntity.getPosition();
        const dx = otherPos.x - myPos.x;
        const dz = otherPos.z - myPos.z;
        return Math.sqrt((dx * dx) + (dz * dz));
    }

    /** World Y of this NPC's feet using mesh bounds (falls back to pivot Y in headless tests). */
    protected getEntityFeetY(): number {
        const metrics = measureEntityVerticalMetrics(this.entity, 2.0);
        return this.entity.getPosition().y - metrics.pivotToFeetY;
    }

    private getTargetVerticalBounds(targetEntity: Entity): { minY: number; maxY: number } {
        const targetPos = targetEntity.getPosition();
        const controller = (targetEntity as any)?.script?.FirstPersonCamera
            ?? (targetEntity as any)?.script?.firstPersonCamera;
        if (controller) {
            const playerHeight = Number.isFinite(controller.playerHeight) && controller.playerHeight > 0
                ? controller.playerHeight
                : 2.0;
            return {
                minY: targetPos.y - playerHeight,
                maxY: targetPos.y + 0.2,
            };
        }
        const metrics = measureEntityVerticalMetrics(targetEntity, 2.0);
        const minY = targetPos.y - metrics.pivotToFeetY;
        return {
            minY,
            maxY: minY + metrics.height,
        };
    }

    /**
     * Check vertical overlap between this NPC's body and targetEntity so
     * grounded enemies cannot hit players jumping cleanly overhead.
     */
    protected isTargetInVerticalReach(
        targetEntity: Entity,
        extraReachAbove = 0.25,
        extraReachBelow = 0.5,
    ): boolean {
        const myPos = this.entity.getPosition();
        const selfMetrics = measureEntityVerticalMetrics(this.entity, 2.0);
        const selfMinY = myPos.y - selfMetrics.pivotToFeetY;
        const selfMaxY = selfMinY + selfMetrics.height;
        const targetBounds = this.getTargetVerticalBounds(targetEntity);
        return targetBounds.minY <= selfMaxY + extraReachAbove
            && targetBounds.maxY >= selfMinY - extraReachBelow;
    }

    /**
     * Check whether targetEntity overlaps a vertical band `[baseY - belowTolerance, baseY + height]`.
     * Useful for ground-level shockwaves, spikes, fire patches, and slams.
     */
    protected isTargetInVerticalBand(
        targetEntity: Entity,
        baseY: number,
        height: number,
        belowTolerance = 0.5,
    ): boolean {
        const targetBounds = this.getTargetVerticalBounds(targetEntity);
        return targetBounds.minY <= baseY + height
            && targetBounds.maxY >= baseY - belowTolerance;
    }

    protected getEntityFacing(entity: Entity): Vec3 {
        var facingDir = entity.forward;
        console.log(`Entity ${entity.name} facing direction: (${facingDir.x.toFixed(2)}, ${facingDir.y.toFixed(2)}, ${facingDir.z.toFixed(2)})`);
        return new Vec3(facingDir.x, facingDir.y, facingDir.z);
    }

    public static resolveHitboxCollisions(allNpcs: npc[]): void {
        for (let i = 0; i < allNpcs.length; i++) {
            const a = allNpcs[i];
            if (!a.isAlive()) {
                continue;
            }

            for (let j = i + 1; j < allNpcs.length; j++) {
                const b = allNpcs[j];
                if (!b.isAlive()) {
                    continue;
                }

                const aPos = a.getEntity().getPosition();
                const bPos = b.getEntity().getPosition();
                const dx = bPos.x - aPos.x;
                const dz = bPos.z - aPos.z;
                const distance = Math.sqrt((dx * dx) + (dz * dz));
                const minDistance = a.hitboxRadius + b.hitboxRadius;

                if (distance >= minDistance) {
                    continue;
                }

                const overlap = minDistance - distance;
                const nx = distance > 0.0001 ? dx / distance : 1;
                const nz = distance > 0.0001 ? dz / distance : 0;
                const push = overlap * 0.5;

                const correctedA = new Vec3(aPos.x - (nx * push), aPos.y, aPos.z - (nz * push));
                const correctedB = new Vec3(bPos.x + (nx * push), bPos.y, bPos.z + (nz * push));
                a.getEntity().setPosition(correctedA);
                b.getEntity().setPosition(correctedB);
            }
        }
    }
}