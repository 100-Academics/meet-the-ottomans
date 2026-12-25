import { AppBase, Vec3 } from 'playcanvas';
import { npc } from '../../world/npc/npc';
import { Gun } from './gun';
import { isHeadshotPoint } from './weapon';
import { spawnProjectile, type ProjectileTarget } from '../../util/projectile';
import { registerSceneCleanup } from '../../util/sceneCleanup';
import { playBowRelease } from '../../util/soundEffects';

export interface BowShotSource {
    origin: Vec3;
    direction: Vec3;
}

export interface BowHitDetails {
    hitPoint: Vec3;
    isHeadshot: boolean;
    isChargedFire: boolean;
    hitIndex: number;
    arrowSpeed: number;
}

export interface BowReleaseOptions {
    damageMultiplier?: number;
    headshotMultiplier?: number;
    headshotHeightRatio?: number;
    fireChargeThreshold?: number;
    maxPierceTargets?: number;
    pierceDamageMultiplier?: number;
    headshotExtraPierceTargets?: number;
    headshotPierceDamageMultiplier?: number;
    headshotSpeedBonus?: number;
    onHitNpc?: (hit: npc, damage: number, killed: boolean, details: BowHitDetails) => void;
}

export interface BowChargeTuning {
    maxChargeMs?: number;
    nockCooldownMs?: number;
    minChargeMultiplier?: number;
    maxChargeMultiplier?: number;
    minArrowSpeed?: number;
    maxArrowSpeed?: number;
    gravity?: number;
}

/**
 * Realistic human rapid click-release interval (5 shots/sec) when spamming
 * low-charge bow shots at close range.
 */
export const BOW_SPAM_TAP_INTERVAL_SECONDS = 0.2;

export class Bow extends Gun {
    private drawTimeMs: number;
    private isDrawing: boolean = false;
    private drawTimerId: number | undefined;
    private chargeStartMs: number | null = null;
    private lastReleaseMs = -Infinity;
    private instantChargeReady = false;
    private readonly maxChargeMs: number;
    private readonly nockCooldownMs: number;
    private readonly minChargeMultiplier: number;
    private readonly maxChargeMultiplier: number;
    private readonly minArrowSpeed: number;
    private readonly maxArrowSpeed: number;
    private readonly arrowGravity: number;

    constructor(
        damage: number,
        range: number,
        arrows: number,
        drawTimeMs: number = 800,
        chargeTuning: BowChargeTuning = {},
    ) {
        super(damage, range, arrows, "Bow");
        this.drawTimeMs = drawTimeMs;
        this.maxChargeMs = chargeTuning.maxChargeMs ?? 700;
        this.nockCooldownMs = Math.max(0, chargeTuning.nockCooldownMs ?? 0);
        this.minChargeMultiplier = chargeTuning.minChargeMultiplier ?? 0.5;
        this.maxChargeMultiplier = chargeTuning.maxChargeMultiplier ?? 1.7;
        this.minArrowSpeed = chargeTuning.minArrowSpeed ?? 28;
        this.maxArrowSpeed = chargeTuning.maxArrowSpeed ?? 65;
        this.arrowGravity = chargeTuning.gravity ?? 30;
    }

    public getArrows(): number {
        return this.getAmmo();
    }

    public getMaxChargeMs(): number {
        return this.maxChargeMs;
    }

    public getNockCooldownMs(): number {
        return this.nockCooldownMs;
    }

    public getChargeDamage(chargeRatio: number, damageMultiplier: number = 1): number {
        const clamped = Math.max(0, Math.min(1, chargeRatio));
        const chargeScale = this.minChargeMultiplier + clamped * (this.maxChargeMultiplier - this.minChargeMultiplier);
        return Math.max(1, Math.round(this.getDamage() * chargeScale * damageMultiplier));
    }

    /**
     * Optimal sustained single-target DPS across all hold durations from
     * close-range rapid spam (`minTapIntervalSeconds`) up to a full draw,
     * factoring in any `nockCooldownMs` recovery between shots.
     */
    public getMaxDps(minTapIntervalSeconds: number = BOW_SPAM_TAP_INTERVAL_SECONDS): number {
        const minInterval = Math.max(0.05, minTapIntervalSeconds);
        const maxChargeSec = this.maxChargeMs / 1000;
        const nockSec = this.nockCooldownMs / 1000;
        let bestDps = 0;
        const steps = 100;
        for (let i = 0; i <= steps; i++) {
            const chargeRatio = i / steps;
            const damage = this.getChargeDamage(chargeRatio);
            const cycleSeconds = Math.max(minInterval, nockSec + chargeRatio * maxChargeSec);
            bestDps = Math.max(bestDps, damage / cycleSeconds);
        }
        return bestDps;
    }

    /** Full-charge single-shot DPS for comparison against spam DPS. */
    public getFullChargeDps(): number {
        const damage = this.getChargeDamage(1);
        const cycleSeconds = (this.nockCooldownMs + this.maxChargeMs) / 1000;
        return damage / Math.max(0.05, cycleSeconds);
    }

    /** Reward a headshot with an instant full-charge next arrow (clears nock cooldown too). */
    public grantInstantCharge(): void {
        this.instantChargeReady = true;
        this.lastReleaseMs = -Infinity;
        this.resetCooldown();
    }

    public hasInstantCharge(): boolean {
        return this.instantChargeReady;
    }

    /** Begin holding the bowstring to charge power (0..1 over maxChargeMs). */
    public startDraw(nowMs: number = Date.now()): boolean {
        if (this.isDrawing || this.chargeStartMs !== null) {
            return false;
        }
        if (!this.instantChargeReady && this.nockCooldownMs > 0 && nowMs - this.lastReleaseMs < this.nockCooldownMs) {
            return false;
        }
        this.chargeStartMs = nowMs;
        return true;
    }

    public isCharging(): boolean {
        return this.chargeStartMs !== null;
    }

    public cancelDraw(): void {
        this.chargeStartMs = null;
    }

    public getChargeRatio(nowMs: number = Date.now()): number {
        if (this.chargeStartMs === null) {
            return 0;
        }
        if (this.instantChargeReady) {
            return 1;
        }
        const elapsed = Math.max(0, nowMs - this.chargeStartMs);
        return Math.max(0, Math.min(1, elapsed / this.maxChargeMs));
    }

    /**
     * Release a charged bow shot. Arrow speed and damage scale with how long
     * the player held left-click.
     */
    public releaseDraw(
        app?: AppBase,
        shotSource?: () => BowShotSource,
        foes?: npc[],
        target?: npc | null,
        nowMs: number = Date.now(),
        options: BowReleaseOptions = {},
    ): boolean {
        if (this.chargeStartMs === null) {
            return false;
        }
        const chargeRatio = this.getChargeRatio(nowMs);
        this.chargeStartMs = null;
        this.instantChargeReady = false;
        this.lastReleaseMs = nowMs;

        const sceneApp = app ?? (globalThis as { app?: AppBase }).app;
        if (!sceneApp?.root) {
            return false;
        }

        const resolved = shotSource?.() ?? {
            origin: new Vec3(0, 0, 0),
            direction: new Vec3(0, 0, -1),
        };

        const multiplier = options.damageMultiplier ?? 1;
        const scaledDamage = this.getChargeDamage(chargeRatio, multiplier);
        const arrowSpeed = this.minArrowSpeed + chargeRatio * (this.maxArrowSpeed - this.minArrowSpeed);

        playBowRelease(chargeRatio);
        this.launchArrow(sceneApp, resolved, arrowSpeed, scaledDamage, foes, target, options, chargeRatio);
        return true;
    }

    public draw(app?: AppBase, origin?: Vec3, direction?: Vec3, target?: npc | null, foes?: npc[], shotSource?: () => BowShotSource): boolean {
        return this.shoot(app, origin, direction, target, foes, shotSource);
    }

    public shoot(
        app?: AppBase,
        origin?: Vec3,
        direction?: Vec3,
        target?: npc | null,
        foes?: npc[],
        shotSource?: () => BowShotSource,
        options: BowReleaseOptions = {},
    ): boolean {
        if (this.isDrawing) {
            return false;
        }

        this.isDrawing = true;
        this.drawTimerId = window.setTimeout(() => {
            this.drawTimerId = undefined;
            this.isDrawing = false;

            // Resolve the shot at fire time, not click time: the player may
            // have moved/turned during the draw. Fall back to the captured
            // origin/direction when no live source is supplied.
            const resolved = shotSource?.() ?? {
                origin: origin?.clone() ?? new Vec3(0, 0, 0),
                direction: direction?.clone() ?? new Vec3(0, 0, -1),
            };

            const sceneApp = app ?? (globalThis as { app?: AppBase }).app;
            if (!sceneApp?.root) {
                return;
            }

            const multiplier = options.damageMultiplier ?? 1;
            const damage = Math.max(1, Math.round(this.getDamage() * multiplier));
            playBowRelease(0.6);
            this.launchArrow(sceneApp, resolved, 35, damage, foes, target, options, 0.6);
        }, this.drawTimeMs);

        // A scene change mid-draw must not leave the bow stuck "drawing"
        // or fire an arrow into the next scene.
        try {
            registerSceneCleanup(app ?? (globalThis as { app?: AppBase }).app as AppBase, () => {
                if (this.drawTimerId !== undefined) {
                    window.clearTimeout(this.drawTimerId);
                    this.drawTimerId = undefined;
                    this.isDrawing = false;
                }
                this.chargeStartMs = null;
                this.lastReleaseMs = -Infinity;
                this.instantChargeReady = false;
            });
        } catch {
            // registerSceneCleanup is best-effort; the draw timeout still fires.
        }

        return true;
    }

    private launchArrow(
        sceneApp: AppBase,
        resolved: BowShotSource,
        speed: number,
        damage: number,
        foes?: npc[],
        target?: npc | null,
        options: BowReleaseOptions = {},
        chargeRatio = 0.5,
    ): void {
        const fireThreshold = options.fireChargeThreshold ?? 0.85;
        const isChargedFire = chargeRatio >= fireThreshold;
        const maxPierceTargets = Math.max(0, options.maxPierceTargets ?? 1);
        const pierceMult = options.pierceDamageMultiplier ?? 0.7;
        const hsExtraPierce = Math.max(0, options.headshotExtraPierceTargets ?? 4);
        const hsPierceMult = options.headshotPierceDamageMultiplier ?? 0.9;
        const hsSpeedBonus = Math.max(0, options.headshotSpeedBonus ?? 20);
        const headshotMult = options.headshotMultiplier ?? 2.0;
        const headshotRatio = options.headshotHeightRatio ?? 0.66;
        const baseMaxHits = isChargedFire ? 1 + maxPierceTargets : 1;
        let hitIndex = 0;
        let headshotBoosted = false;

        const targets: ProjectileTarget[] = [];
        const addTarget = (candidate?: npc | null) => {
            if (!candidate || !candidate.isAlive() || targets.some((t) => t.entity === candidate.getEntity())) {
                return;
            }
            targets.push({
                entity: candidate.getEntity(),
                hitRadius: Math.max(1.0, candidate.getHitboxRadius()),
                onHit: (hitPoint: Vec3, controls) => {
                    if (candidate.isAlive() && candidate.getTeam() === 'foe') {
                        const currentHitIndex = hitIndex++;
                        const isHeadshot = isHeadshotPoint(candidate, hitPoint, headshotRatio);
                        if (isHeadshot) {
                            headshotBoosted = true;
                            controls.setMinMaxHits(1 + hsExtraPierce);
                            controls.addSpeed(hsSpeedBonus);
                        }
                        const activePierceMult = headshotBoosted ? hsPierceMult : pierceMult;
                        const pierceScale = currentHitIndex > 0 ? activePierceMult : 1;
                        const finalDamage = Math.max(
                            1,
                            Math.round(damage * pierceScale * (isHeadshot ? headshotMult : 1)),
                        );
                        const killed = candidate.takeDamage(finalDamage);
                        options.onHitNpc?.(candidate, finalDamage, killed, {
                            hitPoint,
                            isHeadshot,
                            isChargedFire: isChargedFire || headshotBoosted,
                            hitIndex: currentHitIndex,
                            arrowSpeed: controls.getSpeed(),
                        });
                    }
                },
            });
        };
        // Check every living foe, not just the one raycast-picked at click time.
        for (const foe of foes ?? []) {
            addTarget(foe);
        }
        addTarget(target);

        const c = Math.max(0, Math.min(1, chargeRatio));
        const arrowColor: [number, number, number] = isChargedFire
            ? [1.0, 0.45, 0.12]
            : [1.0, 0.78 + c * 0.16, 0.32 + c * 0.38];
        spawnProjectile(sceneApp, {
            name: `${this.getName()} arrow`,
            origin: resolved.origin,
            direction: resolved.direction,
            speed,
            maxRange: Math.max(1, this.getRange()),
            gravity: this.arrowGravity,
            targets,
            maxHits: baseMaxHits,
            tracerType: 'cylinder',
            tracerScale: [0.035 + c * 0.015, 0.035 + c * 0.015, 0.95 + c * 0.25],
            color: arrowColor,
            emissiveIntensity: isChargedFire ? 5.2 : 2.2 + c * 2.4,
            impactColor: isChargedFire ? [1.0, 0.42, 0.08] : [1.0, 0.65, 0.25],
            arrowFletching: true,
        });
    }
}
