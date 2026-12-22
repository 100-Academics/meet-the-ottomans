import { AppBase, Entity, Vec3 } from 'playcanvas';
import { npc } from '../../world/npc/npc';

export class Weapon {

    private name: string;
    private damage: number;
    private range: number;
    /** Minimum seconds between attacks. 0 = no fire-rate gate (Bow uses its draw time). */
    protected cooldownSeconds = 0;
    private lastAttackAtMs = -Infinity;

    constructor(name: string,
                damage: number,
                range: number) {
        this.name = name;
        this.damage = damage;
        this.range = range;
    }

    public getCooldownSeconds(): number {
        return this.cooldownSeconds;
    }

    /**
     * Fire-rate gate: returns true (and records the shot) only when at least
     * `cooldownSeconds` have elapsed since the last consumed shot.
     */
    public tryConsumeAttack(nowMs: number = Date.now()): boolean {
        if (this.cooldownSeconds <= 0) {
            return true;
        }
        if (nowMs - this.lastAttackAtMs < this.cooldownSeconds * 1000) {
            return false;
        }
        this.lastAttackAtMs = nowMs;
        return true;
    }

    public getName(): string {
        return this.name;
    }

    public getDamage(): number {
        return this.damage;
    }

    public getRange(): number {
        return this.range;
    }

    /**
     * Theoretical maximum sustained single-target DPS for this weapon.
     * Subclasses with heat/overheat (Gun) or charge-spam curves (Bow) override
     * this so the Killing Power Index reflects true optimal play.
     */
    public getMaxDps(): number {
        if (this.cooldownSeconds <= 0) {
            return this.damage;
        }
        return this.damage / this.cooldownSeconds;
    }

    private static isEntityOrDescendantOf(entity: Entity | null, root: Entity): boolean {
        let current: Entity | null = entity;
        while (current) {
            if (current === root) {
                return true;
            }
            current = (current.parent as Entity | null) ?? null;
        }
        return false;
    }

    // Raycast helper moved into Weapon so hit-checking is owned by weapons.
    public static getClickedNpcInRange(app: AppBase, cameraEntity: Entity | undefined | null, screenX: number, screenY: number, npcs: npc[], maxRange: number): npc | null {
        if (!Number.isFinite(maxRange) || maxRange <= 0) {
            return null;
        }

        const camera = cameraEntity?.camera;
        if (!camera) {
            return null;
        }

        const rigidbodySystem = (app.systems as {
            rigidbody?: {
                raycastFirst?: (start: Vec3, end: Vec3) => { entity?: Entity | null; point?: Vec3 } | null;
            };
        }).rigidbody;

        if (!rigidbodySystem || typeof rigidbodySystem.raycastFirst !== 'function') {
            return null;
        }

        const rayStart = camera.screenToWorld(screenX, screenY, camera.nearClip);
        const rayEnd = camera.screenToWorld(screenX, screenY, camera.farClip);
        const rayDirection = rayEnd.clone().sub(rayStart);
        const rayLength = rayDirection.length();
        if (rayLength <= 0.0001) {
            return null;
        }
        rayDirection.mulScalar(1 / rayLength);

        const hit = rigidbodySystem.raycastFirst(rayStart, rayEnd);

        // Occlusion-aware selection only: the raycast is authoritative.
        // If the first thing it hits is terrain / a wall / props, the shot is
        // blocked. We never fall back to "nearest NPC along the ray", which
        // used to let shots pass through walls.
        if (!hit?.entity) {
            return null;
        }

        const clickedNpc = npcs.find((currentNpc) => Weapon.isEntityOrDescendantOf(hit.entity ?? null, currentNpc.getEntity()));
        if (!clickedNpc || !clickedNpc.isAlive()) {
            return null;
        }

        const distance = hit.point
            ? cameraEntity.getPosition().distance(hit.point)
            : cameraEntity.getPosition().distance(hit.entity.getPosition());

        if (distance > maxRange) {
            return null;
        }

        return clickedNpc;
    }

    /**
     * Forward cone/sphere cleave hit detection for melee weapons.
     *
     * Returns all living hostile NPCs within `maxRange` (accounting for each
     * NPC's hitbox radius) and inside a forward horizontal cone of
     * `+/- halfConeDeg` degrees, sorted nearest-first. Point-blank foes within
     * 1.5 units are included regardless of angle so enemies hugging the player
     * never slip past a sword swing.
     */
    public static getMeleeCleaveTargets(
        cameraEntity: Entity | undefined | null,
        npcs: npc[],
        maxRange: number,
        halfConeDeg = 35,
    ): npc[] {
        if (!cameraEntity || !Number.isFinite(maxRange) || maxRange <= 0) {
            return [];
        }

        const origin = cameraEntity.getPosition();
        const fwd = cameraEntity.forward;
        let fwdX = fwd.x;
        let fwdZ = fwd.z;
        const fwdLen = Math.hypot(fwdX, fwdZ);
        if (fwdLen > 0.0001) {
            fwdX /= fwdLen;
            fwdZ /= fwdLen;
        } else {
            fwdX = 0;
            fwdZ = -1;
        }

        const minCos = Math.cos((halfConeDeg * Math.PI) / 180);
        const hits: Array<{ target: npc; dist: number }> = [];

        for (const candidate of npcs) {
            if (!candidate || !candidate.isAlive() || candidate.getTeam() !== 'foe') {
                continue;
            }
            const pos = candidate.getEntity().getPosition();
            const dx = pos.x - origin.x;
            const dy = pos.y - origin.y;
            const dz = pos.z - origin.z;

            // Allow moderate vertical slope/jump tolerance.
            if (Math.abs(dy) > 4.5) {
                continue;
            }

            const horizDist = Math.hypot(dx, dz);
            const effectiveRange = maxRange + Math.max(0.5, candidate.getHitboxRadius());
            if (horizDist > effectiveRange) {
                continue;
            }

            if (horizDist > 1.5) {
                const dot = (dx / horizDist) * fwdX + (dz / horizDist) * fwdZ;
                if (dot < minCos) {
                    continue;
                }
            }

            hits.push({ target: candidate, dist: horizDist });
        }

        hits.sort((a, b) => a.dist - b.dist);
        return hits.map((h) => h.target);
    }

}