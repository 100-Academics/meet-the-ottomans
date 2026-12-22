import { AppBase, Vec3 } from 'playcanvas';
import { npc } from '../../world/npc/npc';
import { Gun } from './gun';
import { spawnProjectile, type ProjectileTarget } from '../../util/projectile';
import { registerSceneCleanup } from '../../util/sceneCleanup';
import { playBowRelease } from '../../util/soundEffects';

export interface BowShotSource {
    origin: Vec3;
    direction: Vec3;
}

export interface BowReleaseOptions {
    damageMultiplier?: number;
    onHitNpc?: (hit: npc, damage: number, killed: boolean) => void;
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
    private readonly maxChargeMs = 700;

    constructor(damage: number, range: number, arrows: number, drawTimeMs: number = 800) {
        super(damage, range, arrows, "Bow");
        this.drawTimeMs = drawTimeMs;
    }

    public getArrows(): number {
        return this.getAmmo();
    }

    /**
     * Optimal sustained single-target DPS across all hold durations from
     * close-range rapid spam (`minTapIntervalSeconds`) up to a full draw.
     * Because charging scales damage only from 0.5x to 1.7x over 0.7s while
     * `releaseDraw` has no extra cooldown, short rapid shots outperform full
     * draws for close-range DPS.
     */
    public getMaxDps(minTapIntervalSeconds: number = BOW_SPAM_TAP_INTERVAL_SECONDS): number {
        const minInterval = Math.max(0.05, minTapIntervalSeconds);
        const maxChargeSec = this.maxChargeMs / 1000;
        let bestDps = 0;
        const steps = 100;
        for (let i = 0; i <= steps; i++) {
            const chargeRatio = i / steps;
            const damage = Math.max(1, Math.round(this.getDamage() * (0.5 + chargeRatio * 1.2)));
            const cycleSeconds = Math.max(minInterval, chargeRatio * maxChargeSec);
            bestDps = Math.max(bestDps, damage / cycleSeconds);
        }
        return bestDps;
    }

    /** Full-charge single-shot DPS for comparison against spam DPS. */
    public getFullChargeDps(): number {
        const damage = Math.max(1, Math.round(this.getDamage() * 1.7));
        return damage / (this.maxChargeMs / 1000);
    }

    /** Begin holding the bowstring to charge power (0..1 over 700ms). */
    public startDraw(nowMs: number = Date.now()): boolean {
        if (this.isDrawing || this.chargeStartMs !== null) {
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
        const elapsed = Math.max(0, nowMs - this.chargeStartMs);
        return Math.max(0, Math.min(1, elapsed / this.maxChargeMs));
    }

    /**
     * Release a charged bow shot. Arrow speed and damage scale with how long
     * the player held left-click (0.5x–1.7x base damage, 28–65 u/s speed).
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

        const sceneApp = app ?? (globalThis as { app?: AppBase }).app;
        if (!sceneApp?.root) {
            return false;
        }

        const resolved = shotSource?.() ?? {
            origin: new Vec3(0, 0, 0),
            direction: new Vec3(0, 0, -1),
        };

        const multiplier = options.damageMultiplier ?? 1;
        const scaledDamage = Math.max(1, Math.round(this.getDamage() * (0.5 + chargeRatio * 1.2) * multiplier));
        const arrowSpeed = 28 + chargeRatio * 37;

        playBowRelease(chargeRatio);
        this.launchArrow(sceneApp, resolved, arrowSpeed, scaledDamage, foes, target, options.onHitNpc, chargeRatio);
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
            this.launchArrow(sceneApp, resolved, 35, damage, foes, target, options.onHitNpc, 0.6);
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
        onHitNpc?: (hit: npc, damage: number, killed: boolean) => void,
        chargeRatio = 0.5,
    ): void {
        const targets: ProjectileTarget[] = [];
        const addTarget = (candidate?: npc | null) => {
            if (!candidate || !candidate.isAlive() || targets.some((t) => t.entity === candidate.getEntity())) {
                return;
            }
            targets.push({
                entity: candidate.getEntity(),
                hitRadius: Math.max(1.0, candidate.getHitboxRadius()),
                onHit: () => {
                    if (candidate.isAlive() && candidate.getTeam() === 'foe') {
                        const killed = candidate.takeDamage(damage);
                        onHitNpc?.(candidate, damage, killed);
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
        const arrowColor: [number, number, number] = [1.0, 0.78 + c * 0.16, 0.32 + c * 0.38];
        spawnProjectile(sceneApp, {
            name: `${this.getName()} arrow`,
            origin: resolved.origin,
            direction: resolved.direction,
            speed,
            maxRange: Math.max(1, this.getRange()),
            gravity: 30,
            targets,
            tracerType: 'cylinder',
            tracerScale: [0.035 + c * 0.015, 0.035 + c * 0.015, 0.95 + c * 0.25],
            color: arrowColor,
            emissiveIntensity: 2.2 + c * 2.4,
            impactColor: c >= 0.9 ? [1.0, 0.88, 0.3] : [1.0, 0.65, 0.25],
            arrowFletching: true,
        });
    }
}
