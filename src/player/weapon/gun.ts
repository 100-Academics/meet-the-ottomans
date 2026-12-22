import { AppBase, Entity, Vec3 } from 'playcanvas';
import { Weapon } from "./weapon";
import { playGunShot, playMusketShot } from '../../util/soundEffects';

export class Gun extends Weapon {
    // Ammo mechanic removed: guns fire without consuming or tracking rounds.
    // Rapid-fire firearms instead track barrel heat so positioning and burst
    // discipline matter without breaking infinite-ammo contracts.
    private heat = 0;
    private lastHeatUpdateMs = -Infinity;
    private overheatedUntilMs = -Infinity;
    private readonly heatPerShot: number;
    private readonly heatDecayPerSec = 35;
    private readonly overheatLockoutMs = 1200;

    constructor(damage: number, range: number, _ammo: number, name: string = "Gun", fireCooldownSeconds?: number) {
        super(name, damage, range);
        // Fire-rate gate (ammo is intentionally still untracked). The modern
        // gun is a quick 0.25s shot; the early-era musket is a slow 1s+
        // handcannon. Callers can override via fireCooldownSeconds.
        this.cooldownSeconds = fireCooldownSeconds ?? (name === "Musket" ? 1.0 : 0.25);
        // Musket relies on its slow reload cooldown; modern Gun uses barrel heat.
        this.heatPerShot = name === "Gun" ? 18 : 0;
    }

    public getAmmo(): number {
        return Infinity;
    }

    /** Instantaneous burst DPS ignoring barrel heat / overheat lockout. */
    public getBurstDps(): number {
        return super.getMaxDps();
    }

    /**
     * Sustained maximum single-target DPS accounting for barrel heat, decay,
     * and overheat lockout. Evaluates candidate cadences from full-auto spam
     * through feathering (staying just under 100 heat) and returns the best.
     */
    public getMaxDps(simulationSeconds = 120): number {
        const cooldown = Math.max(0.01, this.cooldownSeconds);
        if (this.heatPerShot <= 0) {
            return this.getDamage() / cooldown;
        }

        const simulate = (shotInterval: number): number => {
            let t = 0;
            let heat = 0;
            let lastShot = -Infinity;
            let overheatEnd = -Infinity;
            let totalDamage = 0;
            const lockoutSec = this.overheatLockoutMs / 1000;

            while (t < simulationSeconds) {
                const nextReady = Math.max(lastShot + shotInterval, overheatEnd, 0);
                if (nextReady >= simulationSeconds) break;
                const dt = Math.max(0, nextReady - t);
                heat = Math.max(0, heat - this.heatDecayPerSec * dt);
                t = nextReady;
                totalDamage += this.getDamage();
                lastShot = t;
                heat = Math.min(100, heat + this.heatPerShot);
                if (heat >= 100) {
                    overheatEnd = t + lockoutSec;
                }
            }
            return totalDamage / simulationSeconds;
        };

        // Test full-auto spam, intermediate bursts, and heat-neutral feathering.
        const featherInterval = this.heatPerShot / this.heatDecayPerSec;
        const candidates = [cooldown, cooldown * 1.2, cooldown * 1.4, cooldown * 1.6, featherInterval];
        let best = 0;
        for (const interval of candidates) {
            best = Math.max(best, simulate(Math.max(cooldown, interval)));
        }
        return best;
    }

    private decayHeat(nowMs: number): void {
        if (!Number.isFinite(this.lastHeatUpdateMs)) {
            this.lastHeatUpdateMs = nowMs;
            return;
        }
        const elapsedSec = Math.max(0, (nowMs - this.lastHeatUpdateMs) / 1000);
        this.heat = Math.max(0, this.heat - elapsedSec * this.heatDecayPerSec);
        this.lastHeatUpdateMs = nowMs;
    }

    public getHeat(nowMs: number = Date.now()): number {
        this.decayHeat(nowMs);
        return this.heat;
    }

    public isOverheated(nowMs: number = Date.now()): boolean {
        this.decayHeat(nowMs);
        return nowMs < this.overheatedUntilMs;
    }

    public shoot(app?: AppBase, origin?: Vec3, direction?: Vec3): boolean {
        const sceneApp = app ?? (globalThis as { app?: AppBase }).app;
        if (!sceneApp?.root) {
            return false;
        }
        const nowMs = Date.now();
        this.decayHeat(nowMs);
        if (nowMs < this.overheatedUntilMs) {
            return false;
        }
        // Fire-rate gate: left-click spam no longer deletes bosses.
        if (!this.tryConsumeAttack(nowMs)) {
            return false;
        }

        if (this.heatPerShot > 0) {
            this.heat = Math.min(100, this.heat + this.heatPerShot);
            if (this.heat >= 100) {
                this.overheatedUntilMs = nowMs + this.overheatLockoutMs;
            }
        }

        if (this.getName() === "Musket") {
            playMusketShot();
        } else {
            playGunShot();
        }

        const shotOrigin = origin?.clone() ?? new Vec3(0, 0, 0);
        const shotDirection = direction?.clone() ?? new Vec3(0, 0, -1);
        if (shotDirection.lengthSq() <= 0.0001) {
            shotDirection.set(0, 0, -1);
        }
        shotDirection.normalize();

        // Tracer is just a visual effect — don't stretch it to the full
        // weapon range (1000+ units), that makes it look like a solid wall of
        // geometry floating in front of the camera. A short streak is enough
        // to sell the shot without obstructing the view.
        const tracerLength = Math.min(this.getRange(), 12);
        const shotMidpoint = shotOrigin.clone().add(shotDirection.clone().mulScalar(tracerLength * 0.5));
        const shotEntity = new Entity(`${this.getName()} shot`);
        shotEntity.setPosition(shotMidpoint);
        shotEntity.lookAt(shotMidpoint.clone().add(shotDirection));

        const tracer = new Entity(`${this.getName()} shot tracer`);
        tracer.addComponent('render', { type: 'box' } as any);
        tracer.setLocalScale(0.08, 0.08, tracerLength);

        shotEntity.addChild(tracer);
        sceneApp.root.addChild(shotEntity);

        window.setTimeout(() => {
            shotEntity.destroy();
        }, 150);

        return true;
    }
}
