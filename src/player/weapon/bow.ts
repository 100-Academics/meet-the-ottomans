import { AppBase, Vec3 } from 'playcanvas';
import { npc } from '../../world/npc/npc';
import { Gun } from './gun';
import { spawnProjectile, type ProjectileTarget } from '../../util/projectile';
import { registerSceneCleanup } from '../../util/sceneCleanup';

export interface BowShotSource {
    origin: Vec3;
    direction: Vec3;
}

export class Bow extends Gun {
    private drawTimeMs: number;
    private isDrawing: boolean = false;
    private drawTimerId: number | undefined;

    constructor(damage: number, range: number, arrows: number, drawTimeMs: number = 800) {
        super(damage, range, arrows, "Bow");
        this.drawTimeMs = drawTimeMs;
    }

    public getArrows(): number {
        return this.getAmmo();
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
                            candidate.takeDamage(this.getDamage());
                        }
                    },
                });
            };
            // Check every living foe, not just the one raycast-picked at click time.
            for (const foe of foes ?? []) {
                addTarget(foe);
            }
            addTarget(target);

            spawnProjectile(sceneApp, {
                name: `${this.getName()} arrow`,
                origin: resolved.origin,
                direction: resolved.direction,
                speed: 35,
                maxRange: Math.max(1, this.getRange()),
                gravity: 30,
                targets,
                tracerType: 'cylinder',
                tracerScale: [0.03, 0.03, 0.9],
            });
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
            });
        } catch {
            // registerSceneCleanup is best-effort; the draw timeout still fires.
        }

        return true;
    }
}
