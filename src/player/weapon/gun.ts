import { AppBase, Entity, StandardMaterial, Vec3 } from 'playcanvas';
import { Weapon } from "./weapon";
import { playGunShot, playMusketShot } from '../../util/soundEffects';
import { createVfxMaterial, flashScreenVfx, getSmokePuffTexture } from '../../util/vfx';

export interface GunHeatTuning {
    heatPerShot?: number;
    heatDecayPerSec?: number;
    overheatLockoutMs?: number;
    headshotChainDamageStep?: number;
    headshotChainFireRateStep?: number;
    minCooldownSeconds?: number;
}

export class Gun extends Weapon {
    // Ammo mechanic removed: guns fire without consuming or tracking rounds.
    // Rapid-fire firearms instead track barrel heat so positioning and burst
    // discipline matter without breaking infinite-ammo contracts.
    private heat = 0;
    private lastHeatUpdateMs = -Infinity;
    private overheatedUntilMs = -Infinity;
    private readonly heatPerShot: number;
    private readonly heatDecayPerSec: number;
    private readonly overheatLockoutMs: number;
    private readonly headshotChainDamageStep: number;
    private readonly headshotChainFireRateStep: number;
    private readonly minCooldownSeconds: number;
    private headshotChain = 0;
    private smokeScale: number;

    constructor(
        damage: number,
        range: number,
        _ammo: number,
        name: string = "Gun",
        fireCooldownSeconds?: number,
        heatTuning: GunHeatTuning = {},
    ) {
        super(name, damage, range);
        // Fire-rate gate (ammo is intentionally still untracked). The modern
        // gun is a quick 0.25s shot; the early-era musket is a slow 1s+
        // handcannon. Callers can override via fireCooldownSeconds.
        this.cooldownSeconds = fireCooldownSeconds ?? (name === "Musket" ? 1.0 : 0.25);
        // Musket relies on its slow reload cooldown; modern Gun uses barrel heat.
        this.heatPerShot = heatTuning.heatPerShot ?? (name === "Gun" ? 18 : 0);
        this.heatDecayPerSec = heatTuning.heatDecayPerSec ?? 35;
        this.overheatLockoutMs = heatTuning.overheatLockoutMs ?? 1200;
        this.headshotChainDamageStep = Math.max(0, heatTuning.headshotChainDamageStep ?? 0);
        this.headshotChainFireRateStep = Math.max(0, heatTuning.headshotChainFireRateStep ?? 0);
        this.minCooldownSeconds = Math.max(0.01, heatTuning.minCooldownSeconds ?? 0.025);
        this.smokeScale = name === "Musket" ? 1.0 : 0.6;
    }

    public setSmokeScale(scale: number): void {
        if (Number.isFinite(scale)) {
            this.smokeScale = Math.max(0.05, Math.min(2.0, scale));
        }
    }

    public getSmokeScale(): number {
        return this.smokeScale;
    }

    public getHeatPerShot(): number {
        return this.heatPerShot;
    }

    public getHeatDecayPerSec(): number {
        return this.heatDecayPerSec;
    }

    public getOverheatLockoutMs(): number {
        return this.overheatLockoutMs;
    }

    public hasHeadshotChain(): boolean {
        return this.headshotChainDamageStep > 0 || this.headshotChainFireRateStep > 0;
    }

    public getHeadshotChain(): number {
        return this.headshotChain;
    }

    public getHeadshotChainDamageMultiplier(): number {
        return 1 + this.headshotChain * this.headshotChainDamageStep;
    }

    public getEffectiveCooldownSeconds(): number {
        if (this.headshotChain <= 0 || this.headshotChainFireRateStep <= 0) {
            return this.cooldownSeconds;
        }
        return Math.max(
            this.minCooldownSeconds,
            this.cooldownSeconds / (1 + this.headshotChain * this.headshotChainFireRateStep),
        );
    }

    public recordHeadshot(): number {
        if (!this.hasHeadshotChain()) {
            return 0;
        }
        this.headshotChain += 1;
        return this.headshotChain;
    }

    public resetHeadshotChain(): void {
        this.headshotChain = 0;
    }

    public canShoot(nowMs: number = Date.now()): boolean {
        this.decayHeat(nowMs);
        if (nowMs < this.overheatedUntilMs) {
            return false;
        }
        return this.isCooldownReady(nowMs, this.getEffectiveCooldownSeconds());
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
        const candidates = [
            cooldown,
            cooldown * 1.15,
            cooldown * 1.3,
            cooldown * 1.5,
            cooldown * 1.75,
            cooldown * 2.0,
            featherInterval,
        ];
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

    /**
     * Vent barrel heat (rewarded on Gun headshots and kills). If heat drops
     * below the overheat threshold, any active overheat lockout is cleared.
     */
    public coolHeat(amount: number, nowMs: number = Date.now()): number {
        if (!Number.isFinite(amount) || amount <= 0) {
            return 0;
        }
        this.decayHeat(nowMs);
        const before = this.heat;
        this.heat = Math.max(0, this.heat - amount);
        if (this.heat < 100 && nowMs < this.overheatedUntilMs) {
            this.overheatedUntilMs = -Infinity;
        }
        return before - this.heat;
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
        // Fire-rate gate: uses headshot-chain sped-up cooldown when chaining.
        if (!this.tryConsumeAttack(nowMs, this.getEffectiveCooldownSeconds())) {
            return false;
        }

        if (this.heatPerShot > 0) {
            this.heat = Math.min(100, this.heat + this.heatPerShot);
            if (this.heat >= 100) {
                this.overheatedUntilMs = nowMs + this.overheatLockoutMs;
                this.resetHeadshotChain();
                flashScreenVfx('overheat', 650);
            }
        }

        const isMusket = this.getArchetype() === "Musket";
        if (isMusket) {
            playMusketShot();
        } else {
            playGunShot();
        }

        this.spawnShotVfx(sceneApp, origin, direction, isMusket, 1);
        return true;
    }

    /**
     * Fire a tight multi-round burst (alt fire on slot-2 rapid-fire guns).
     * Consumes heat for every round in the burst and may trigger overheat.
     */
    public shootBurst(rounds: number, app?: AppBase, origin?: Vec3, direction?: Vec3): boolean {
        const sceneApp = app ?? (globalThis as { app?: AppBase }).app;
        if (!sceneApp?.root || !Number.isFinite(rounds) || rounds < 1) {
            return false;
        }
        const count = Math.floor(rounds);
        const nowMs = Date.now();
        this.decayHeat(nowMs);
        if (nowMs < this.overheatedUntilMs) {
            return false;
        }

        this.markAttackUsed(nowMs);
        if (this.heatPerShot > 0) {
            this.heat = Math.min(100, this.heat + this.heatPerShot * count);
            if (this.heat >= 100) {
                this.overheatedUntilMs = nowMs + this.overheatLockoutMs;
                this.resetHeadshotChain();
                flashScreenVfx('overheat', 650);
            }
        }

        const isMusket = this.getArchetype() === "Musket";
        for (let i = 0; i < count; i++) {
            if (i === 0) {
                if (isMusket) playMusketShot();
                else playGunShot();
            } else if (typeof window !== 'undefined') {
                window.setTimeout(() => {
                    if (isMusket) playMusketShot();
                    else playGunShot();
                }, i * 65);
            }
        }

        this.spawnShotVfx(sceneApp, origin, direction, isMusket, count);
        return true;
    }

    private spawnShotVfx(
        sceneApp: AppBase,
        origin: Vec3 | undefined,
        direction: Vec3 | undefined,
        isMusket: boolean,
        burstCount: number,
    ): void {
        const shotOrigin = origin?.clone() ?? new Vec3(0, 0, 0);
        const shotDirection = direction?.clone() ?? new Vec3(0, 0, -1);
        if (shotDirection.lengthSq() <= 0.0001) {
            shotDirection.set(0, 0, -1);
        }
        shotDirection.normalize();

        // Single root entity keeps hierarchy compact (and matches tracer lifetime contract).
        // Contains glowing tracer streak + cross-star muzzle flash + smoke puff wisps.
        const tracerLength = Math.min(this.getRange(), 12);
        const shotMidpoint = shotOrigin.clone().add(shotDirection.clone().mulScalar(tracerLength * 0.5));
        const shotEntity = new Entity(`${this.getName()} shot`);
        shotEntity.setPosition(shotMidpoint);
        shotEntity.lookAt(shotMidpoint.clone().add(shotDirection));

        const tracerColor: [number, number, number] = isMusket ? [1.0, 0.62, 0.2] : [1.0, 0.88, 0.38];
        const flashColor: [number, number, number] = isMusket ? [1.0, 0.52, 0.14] : [1.0, 0.9, 0.48];
        const ownedMats: StandardMaterial[] = [];

        const makeMat = (rgb: [number, number, number], intensity: number, opacity: number, additive = true, useSmokeTex = false) => {
            try {
                const tex = useSmokeTex ? getSmokePuffTexture(sceneApp.graphicsDevice) : undefined;
                const mat = createVfxMaterial(rgb, { emissiveIntensity: intensity, opacity, additive, texture: tex });
                ownedMats.push(mat);
                return mat;
            } catch {
                return undefined;
            }
        };

        const tracerMat = makeMat(tracerColor, isMusket ? 4.8 : 4.2, 0.95);
        const haloMat = makeMat(flashColor, 2.8, 0.42);
        const flashMat = makeMat(flashColor, 5.2, 0.95);
        const smokeOpacity = (isMusket ? 0.55 : 0.32) * Math.min(1.2, Math.max(0.25, this.smokeScale));
        const smokeMat = makeMat([0.78, 0.74, 0.68], 0.55, smokeOpacity, false, true);

        const tracerWidth = (isMusket ? 0.11 : 0.065) * (burstCount > 1 ? 1.35 : 1);
        const tracer = new Entity(`${this.getName()} shot tracer`);
        tracer.addComponent('render', { type: 'box', ...(tracerMat ? { material: tracerMat } : {}) } as any);
        tracer.setLocalScale(tracerWidth, tracerWidth, tracerLength);
        shotEntity.addChild(tracer);

        const tracerHalo = new Entity(`${this.getName()} shot halo`);
        tracerHalo.addComponent('render', { type: 'box', ...(haloMat ? { material: haloMat } : {}) } as any);
        tracerHalo.setLocalScale(tracerWidth * 2.8, tracerWidth * 2.8, tracerLength * 0.96);
        shotEntity.addChild(tracerHalo);

        // Muzzle flash star + core anchored near the barrel end of the tracer.
        const muzzleZ = tracerLength * 0.5 - 0.85;
        const flashScale = (isMusket ? 1.35 : 0.85) * (burstCount > 1 ? 1.25 : 1);
        const flashCore = new Entity(`${this.getName()} muzzle core`);
        flashCore.addComponent('render', { type: 'sphere', ...(flashMat ? { material: flashMat } : {}) } as any);
        flashCore.setLocalPosition(0, 0, muzzleZ);
        flashCore.setLocalScale(0.28 * flashScale, 0.28 * flashScale, 0.52 * flashScale);
        shotEntity.addChild(flashCore);

        const starH = new Entity(`${this.getName()} muzzle star h`);
        starH.addComponent('render', { type: 'box', ...(flashMat ? { material: flashMat } : {}) } as any);
        starH.setLocalPosition(0, 0, muzzleZ);
        starH.setLocalScale(0.75 * flashScale, 0.06 * flashScale, 0.08 * flashScale);
        shotEntity.addChild(starH);

        const starV = new Entity(`${this.getName()} muzzle star v`);
        starV.addComponent('render', { type: 'box', ...(flashMat ? { material: flashMat } : {}) } as any);
        starV.setLocalPosition(0, 0, muzzleZ);
        starV.setLocalScale(0.06 * flashScale, 0.75 * flashScale, 0.08 * flashScale);
        shotEntity.addChild(starV);

        const puffCount = this.smokeScale >= 0.75 ? (isMusket ? 3 : 2) : 1;
        for (let i = 0; i < puffCount; i++) {
            const puff = new Entity(`${this.getName()} muzzle smoke ${i}`);
            puff.addComponent('render', { type: 'sphere', ...(smokeMat ? { material: smokeMat } : {}) } as any);
            const ps = ((isMusket ? 0.55 : 0.28) + i * 0.2) * Math.max(0.45, Math.min(1.2, this.smokeScale));
            puff.setLocalPosition((i - (puffCount - 1) * 0.5) * 0.35, 0.12 + i * 0.12, muzzleZ - i * 0.45);
            puff.setLocalScale(ps, ps, ps);
            shotEntity.addChild(puff);
        }

        sceneApp.root.addChild(shotEntity);

        window.setTimeout(() => {
            shotEntity.destroy();
            for (const mat of ownedMats) {
                try {
                    mat.destroy?.();
                } catch {
                    // Already destroyed.
                }
            }
        }, 150);
    }
}
