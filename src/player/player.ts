import { campaignSkills } from './skills';
import { AppBase, Entity, Color, Vec3 } from 'playcanvas';
import { FirstPersonCamera } from './FirstPersonCamera';
import { changeScene } from '../App';
import { hideDeathScreen, showDeathScreen } from '../world/scenes/deathScreen';
import { npc } from '../world/npc/npc';
import { Weapon, isHeadshotPoint } from './weapon/weapon';
import { Gun } from './weapon/gun';
import { createWeaponForSlot, DEFAULT_WEAPON_STATS, PLAYER_COMBAT_CONSTANTS } from './weapon/weaponLoadout';
import {
    getWeaponEraVariant,
    resolveWeaponEra,
    type AnyWeaponSlot,
    type ScopeOverlayStyle,
    type WeaponEraId,
} from './weapon/weaponEras';
import { Bow } from './weapon/bow';
import { Boss } from '../world/npc/bosses/boss';
import {
    applyNpcBurn,
    applyNpcKnockback,
    computeAttackerDirectionDeg,
    flashCrosshairHit,
    flashNpcHit,
    flashPlayerDamage,
    spawnFloatingCombatText,
    triggerWeaponViewmodelAction,
} from '../util/combatFeedback';
import {
    playHeadshot,
    playHeal,
    playHitConfirm,
    playPlayerHurt,
    playSwordSwing,
} from '../util/soundEffects';
import { flashScreenVfx, spawnBeamStrike, spawnDustRing, spawnImpactBurst, spawnSwordSlashArc } from '../util/vfx';

/**
 * Player — the first-person player character.
 *
 * The "player" entity is really just a camera with a FirstPersonCamera script
 * (WASD + mouse look + gravity raycasts against "ground"-tagged colliders).
 * There is no physics body on the player.
 *
 * Weapons are pre-constructed and swapped by number-key slot:
 *   1 = Melee (Sword/Saber/Knife — cleave + always heals +15 HP on kill),
 *   2 = Rapid-Fire (era-dependent, Period 4+ — hold-to-fire + heat + light ricochet; consecutive HS while holding build dmg & ROF chain with no venting; RMB: Burst Fire),
 *   3 = Bow (Recurve/Longbow/Compound — hold-to-charge arced arrow; HS pierces 4 extra foes + burn),
 *   4 = Heavy Hitscan (Hand Cannon/Musket/Shotgun/Launcher — splash blast; HS triggers massive blast),
 *   9 = Sidearm (Period 3+: Flintlock/Revolver/Pistol — kill resets reload),
 *   0 = Precision Rifle (Period 3+: Long Rifle/Sharps/Bolt-Action/Sniper — RMB: Scope).
 *
 * Death flow: takeDamage → die → showDeathScreen (with a boss taunt if a boss is
 * active) → quiz to revive or back to map. A hasDied latch prevents the screen
 * stacking twice; revive() clears it and grants a 3s damage grace period.
 *
 * Dev-console god mode and the devConsole player handle pass through globalThis
 * (__devConsoleGodMode / __devConsolePlayer) DELIBERATELY to break the circular
 * import between player.ts and util/devConsole.ts. Do not convert to an import.
 */

const MELEE_KILL_HEAL_AMOUNT = DEFAULT_WEAPON_STATS.sword.killHealAmount;
const DASH_STRIKE_MULTIPLIER = DEFAULT_WEAPON_STATS.sword.dashStrikeMultiplier;
const MIDAIR_SHOT_MULTIPLIER = PLAYER_COMBAT_CONSTANTS.midairShotMultiplier;
const HEADSHOT_MULTIPLIER = PLAYER_COMBAT_CONSTANTS.headshotMultiplier;
const HEADSHOT_HEIGHT_RATIO = PLAYER_COMBAT_CONSTANTS.headshotHeightRatio;

export class Player{
 private cameraEntity: Entity;
 private cameraController: FirstPersonCamera | undefined;
 private app: AppBase;
 private maxHealth: number = PLAYER_COMBAT_CONSTANTS.maxHealth;
 private health: number = this.maxHealth;
 private team = 'friend'; // Player is always on the 'friend' team
 public readonly skills = campaignSkills;
 private readonly flintlock = createWeaponForSlot(9);
 private readonly rifle = createWeaponForSlot(0);
 private altReadyAt = 0;
 private weaponEra: WeaponEraId | null = null;
 private readonly baseCameraFov = 90;
 private scoped = false;
 private scopeFov = 48;
 private scopeStyle: ScopeOverlayStyle = 'iron';
 private gunAutoFiring = false;
 private readonly slotAvailability: Record<AnyWeaponSlot, boolean> = {
     1: true,
     2: true,
     3: true,
     4: true,
     9: true,
     0: true,
 };
 private readonly swordWeapon = createWeaponForSlot(1);
 private readonly gunWeapon = createWeaponForSlot(2);
 private readonly bowWeapon = createWeaponForSlot(3);
 private readonly oldGunWeapon = createWeaponForSlot(4); // High-damage, slow-reload heavy shrapnel weapon
 private equippedWeapon: Weapon = this.swordWeapon;
 private deathQuizTimePeriod = -1;
 private restartBattle: (() => void) | undefined;
 private gracePeriodEnd = 0; // Timestamp (ms) until which player is invulnerable after reviving
 private hasDied = false; // Latches on death; cleared by revive() so the death screen can't stack

    constructor(app: AppBase, initialPosition: Vec3 = new Vec3(0, 8, 8)) {
    this.app = app;

    // Register this player with the dev console (via globalThis to avoid circular import)
    (globalThis as any).__devConsolePlayer = this;

    // Create the camera entity
        this.cameraEntity = new Entity('camera');
        this.cameraEntity.addComponent('camera', {
            clearColor: new Color(0.14117647, 0.14117647, 0.14117647),  // Dark gray background
            fov: 90  // 90-degree field of view
        });
        this.cameraEntity.setPosition(initialPosition);
        this.cameraEntity.lookAt(Vec3.ZERO);

        // Add first-person camera controls (WASD movement, mouse look, gravity)
        this.cameraEntity.addComponent('script');
        this.cameraController = this.cameraEntity.script?.create(FirstPersonCamera) as FirstPersonCamera | undefined;
        if (this.cameraController) {
            this.cameraController.groundTag = 'ground';  // The camera will use raycasts to detect ground collision
        }

        // Add to app root so it renders
        this.app.root.addChild(this.cameraEntity);
    }

    public getCameraEntity(): Entity {
        return this.cameraEntity;
    }

    public getCameraController(): FirstPersonCamera | undefined {
        return this.cameraController;
    }

    public setPosition(position: Vec3): void {
        this.cameraEntity.setPosition(position);
    }

    public getPosition(): Vec3 {
        return this.cameraEntity.getPosition();
    }

    public getHealth(): number {
        return this.health;
    }

    public getMaxHealth(): number {
        return this.maxHealth;
    }

    public getTeam(): string {
        return this.team;
    }

    public setDeathQuizContext(timePeriod: number, restartBattle?: () => void): void {
        this.deathQuizTimePeriod = timePeriod;
        this.restartBattle = restartBattle;
    }

    /** Restore player health up to maxHealth; returns the actual HP restored. */
    public heal(amount: number): number {
        if (!this.isAlive() || !Number.isFinite(amount) || amount <= 0) {
            return 0;
        }
        const before = this.health;
        this.health = Math.min(this.maxHealth, Math.round(this.health + amount));
        const restored = this.health - before;
        if (restored > 0) {
            playHeal();
            flashScreenVfx('heal', 380);
            spawnFloatingCombatText(`+${restored} HP`, 'heal');
        }
        return restored;
    }

    public takeDamage(damage: number, attackerPos?: Vec3): void {
    if (!this.isAlive()) {
    return;
    }

    // Dev console god mode — skip all damage
    // Reads from globalThis to avoid circular dependency with DevConsole.
    // DevConsole.god command keeps this in sync.
    if ((globalThis as any).__devConsoleGodMode) {
    return;
    }

    // Grace period: ignore damage for 3 seconds after reviving
    if (Date.now() < this.gracePeriodEnd) {
    return;
    }

    // Dash i-frames: brief invulnerability window when dashing through attacks
    if (this.cameraController?.isDashInvulnerable?.()) {
    return;
    }

    if (this.skills.guard) damage = Math.ceil(damage * 0.85);
    this.health -= damage;
    if(!this.isAlive()) {
    this.health = 0; // prevent negative health
    }

    const dirDeg = attackerPos
        ? computeAttackerDirectionDeg(
            this.cameraEntity.getPosition(),
            this.cameraEntity.forward,
            this.cameraEntity.right,
            attackerPos,
        )
        : undefined;
    playPlayerHurt();
    flashPlayerDamage(dirDeg);
    this.cameraController?.triggerCameraKick?.(-3.2, (Math.random() - 0.5) * 3.5);

    this.die(this.isAlive()); // checks for death
    }

    public revive(position?: Vec3): void {
    this.health = this.maxHealth;
    this.hasDied = false; // clear death latch so a future death can show the screen again
    this.gracePeriodEnd = Date.now() + 3000; // 3-second grace period
    if (position) {
    this.setPosition(position);
    }
    hideDeathScreen();
    }

    private die(isAlive: boolean): void {
        // Guard: timers and overlapping combat loops can call die() more than
        // once for the same death — without this latch the death screen (and
        // its quiz) gets stacked twice. Trigger as soon as we're not alive.
        if (isAlive || this.hasDied) {
            return;
        }
        this.hasDied = true;
        this.setScoped(false);
        this.endGunAutoFire();
        console.log("You have failed to bring glory to the Ottoman Empire. Game Over.");
        const canvas = this.app.graphicsDevice.canvas as HTMLCanvasElement | undefined;
        const bossTaunt = Boss.getActivePlayerDeathTaunt();
        showDeathScreen({
            app: this.app,
            timePeriod: this.deathQuizTimePeriod,
            onRestart: this.restartBattle,
            onMainMenu: canvas ? () => void changeScene(canvas, this.app, 0) : undefined,
            message: bossTaunt ?? 'You have failed to bring glory to the Ottoman Empire. Game Over.'
        });
    }

    public isAlive(): boolean {
        return this.health > 0;
    }

    private get headshotMultiplier() {
        return HEADSHOT_MULTIPLIER + (this.skills.assault === 2 ? 0.5 : 0);
    }

    private getDamageAmount(): number {
        return this.equippedWeapon.getDamage();
    }

    public getAttackRange(): number {
        return this.equippedWeapon.getRange();
    }

    public getEquippedWeaponName(): string {
        return this.equippedWeapon.getName();
    }

    public getEquippedWeapon(): Weapon {
        return this.equippedWeapon;
    }

    public getDebugState(): {
        position: { x: number; y: number; z: number };
        rotation: { x: number; y: number; z: number };
        forward: { x: number; y: number; z: number };
        velocity: { x: number; y: number; z: number };
        groundHeight: number;
        playerHeight: number;
        health: number;
        maxHealth: number;
        weapon: string;
    } {
        const cameraController = this.cameraController;
        const position = this.cameraEntity.getPosition();
        const rotation = this.cameraEntity.getLocalEulerAngles();
        const forward = this.cameraEntity.forward;

        return {
            position: { x: position.x, y: position.y, z: position.z },
            rotation: { x: rotation.x, y: rotation.y, z: rotation.z },
            forward: { x: forward.x, y: forward.y, z: forward.z },
            velocity: cameraController
                ? { x: cameraController.velocity.x, y: cameraController.velocity.y, z: cameraController.velocity.z }
                : { x: 0, y: 0, z: 0 },
            groundHeight: cameraController?.groundHeight ?? position.y - 2,
            playerHeight: cameraController?.playerHeight ?? 2,
            health: this.health,
            maxHealth: this.maxHealth,
            weapon: this.getEquippedWeaponName(),
        };
    }

    private getWeaponForSlot(slot: AnyWeaponSlot): Weapon {
        if (slot === 1) return this.swordWeapon;
        if (slot === 2) return this.gunWeapon;
        if (slot === 3) return this.bowWeapon;
        if (slot === 4) return this.oldGunWeapon;
        if (slot === 9) return this.flintlock;
        return this.rifle;
    }

    /** Configure weapon names, viewmodel designs, smoke profiles, and slot availability for a battle era. */
    public setWeaponEra(timePeriod: number, year?: number): WeaponEraId {
        const era = resolveWeaponEra({ timePeriod, year });
        this.weaponEra = era;
        const slots: AnyWeaponSlot[] = [1, 2, 3, 4, 9, 0];
        for (const slot of slots) {
            const variant = getWeaponEraVariant(slot, era);
            const weapon = this.getWeaponForSlot(slot);
            weapon.setDisplayName(variant.name);
            weapon.setViewmodelId(variant.viewmodelId);
            if (weapon instanceof Gun && variant.smokeScale !== undefined) {
                weapon.setSmokeScale(variant.smokeScale);
            }
            this.slotAvailability[slot] = variant.available;
        }
        const rifleVariant = getWeaponEraVariant(0, era);
        this.scopeFov = rifleVariant.scopeFov ?? 48;
        this.scopeStyle = rifleVariant.scopeStyle ?? 'iron';
        this.setScoped(false);

        const equippedSlot = slots.find((s) => this.getWeaponForSlot(s) === this.equippedWeapon);
        if (equippedSlot !== undefined && !this.slotAvailability[equippedSlot]) {
            this.equippedWeapon = this.swordWeapon;
        }
        return era;
    }

    public getWeaponEra(): WeaponEraId | null {
        return this.weaponEra;
    }

    public isWeaponSlotAvailable(slot: AnyWeaponSlot): boolean {
        return this.slotAvailability[slot];
    }

    public getWeaponSlotName(slot: AnyWeaponSlot): string {
        return this.getWeaponForSlot(slot).getName();
    }

    public isScopeWeaponEquipped(): boolean {
        return this.equippedWeapon === this.rifle;
    }

    public isScoped(): boolean {
        return this.scoped;
    }

    public getScopeStyle(): ScopeOverlayStyle {
        return this.scopeStyle;
    }

    /** Enter or exit ADS zoom (slot-0 long/sniper rifles only). */
    public setScoped(scoped: boolean): void {
        const next = Boolean(scoped && this.isAlive() && this.isScopeWeaponEquipped());
        this.scoped = next;
        const cam = this.cameraEntity?.camera;
        if (cam) {
            cam.fov = next ? this.scopeFov : this.baseCameraFov;
        }
    }

    /** Label for the active weapon's genuine alternate fire, or null when it has none. */
    public getAltFireLabel(): string | null {
        if (this.equippedWeapon === this.gunWeapon) return 'Burst Fire';
        if (this.equippedWeapon === this.rifle) return 'Scope';
        return null;
    }

    public equipWeapon(slot: AnyWeaponSlot): void {
        if (!this.isWeaponSlotAvailable(slot)) {
            return;
        }
        if (this.equippedWeapon instanceof Bow) {
            this.equippedWeapon.cancelDraw();
        }
        this.endGunAutoFire();
        this.setScoped(false);
        this.equippedWeapon = this.getWeaponForSlot(slot);
        flashScreenVfx('weaponSwap', 180);
        console.log(`Equipped ${this.equippedWeapon.getName()}`);
    }

    public isAutoFireWeaponEquipped(): boolean {
        return this.equippedWeapon === this.gunWeapon;
    }

    public isGunAutoFiring(): boolean {
        return this.gunAutoFiring;
    }

    public canAutoFireNow(nowMs: number = Date.now()): boolean {
        if (!this.isAlive() || !this.gunAutoFiring || !this.isAutoFireWeaponEquipped()) {
            return false;
        }
        return (this.gunWeapon as Gun).canShoot(nowMs);
    }

    /** Begin holding fire on the slot-2 rapid-fire gun (starts a fresh headshot chain). */
    public beginGunAutoFire(): boolean {
        if (!this.isAlive() || !this.isAutoFireWeaponEquipped()) {
            return false;
        }
        (this.gunWeapon as Gun).resetHeadshotChain();
        this.gunAutoFiring = true;
        return true;
    }

    /** Release fire on the slot-2 rapid-fire gun and break any active headshot chain. */
    public endGunAutoFire(): void {
        this.gunAutoFiring = false;
        (this.gunWeapon as Gun).resetHeadshotChain();
    }

    public isBowEquipped(): boolean {
        return this.equippedWeapon instanceof Bow;
    }

    public isBowCharging(): boolean {
        return this.equippedWeapon instanceof Bow && this.equippedWeapon.isCharging();
    }

    public isBowInstantChargeReady(): boolean {
        return this.equippedWeapon instanceof Bow && this.equippedWeapon.hasInstantCharge();
    }

    public getBowChargeRatio(): number {
        return this.equippedWeapon instanceof Bow ? this.equippedWeapon.getChargeRatio() : 0;
    }

    /** Start charging a bow shot on mousedown. */
    public beginBowCharge(): boolean {
        if (!(this.equippedWeapon instanceof Bow)) {
            return false;
        }
        return this.equippedWeapon.startDraw();
    }

    /** Cancel an in-progress bow draw (e.g. if paused or killed mid-draw). */
    public cancelBowCharge(): void {
        if (this.equippedWeapon instanceof Bow) {
            this.equippedWeapon.cancelDraw();
        }
    }

    /** Release a charged bow shot on mouseup. */
    public releaseBowCharge(target?: npc | null, foes?: npc[]): boolean {
        if (!(this.equippedWeapon instanceof Bow)) {
            return false;
        }
        const isAirborne = !!this.cameraController?.isAirborne?.();
        const multiplier = isAirborne ? MIDAIR_SHOT_MULTIPLIER : 1;
        const fired = this.equippedWeapon.releaseDraw(
            this.app,
            () => ({
                origin: this.cameraEntity.getPosition().clone(),
                direction: this.cameraEntity.forward.clone(),
            }),
            foes,
            target ?? null,
            Date.now(),
            {
                damageMultiplier: multiplier,
                headshotMultiplier: this.headshotMultiplier,
                headshotHeightRatio: HEADSHOT_HEIGHT_RATIO,
                fireChargeThreshold: DEFAULT_WEAPON_STATS.bow.fireChargeThreshold,
                maxPierceTargets: DEFAULT_WEAPON_STATS.bow.maxPierceTargets,
                pierceDamageMultiplier: DEFAULT_WEAPON_STATS.bow.pierceDamageMultiplier,
                headshotExtraPierceTargets: DEFAULT_WEAPON_STATS.bow.headshotExtraPierceTargets,
                headshotPierceDamageMultiplier: DEFAULT_WEAPON_STATS.bow.headshotPierceDamageMultiplier,
                headshotSpeedBonus: DEFAULT_WEAPON_STATS.bow.headshotSpeedBonus,
                onHitNpc: (hit, dmg, killed, details) => {
                    this.handleNpcHitFeedback(hit, dmg, killed, isAirborne, false, {
                        isHeadshot: details.isHeadshot,
                        hitPoint: details.hitPoint,
                        specialTag: details.hitIndex > 0 ? 'PIERCE!' : details.isHeadshot ? 'SUPER PIERCE!' : undefined,
                    });
                    if (details.isChargedFire && !killed && hit.isAlive()) {
                        this.igniteNpc(hit, details.isHeadshot);
                    }
                },
            },
        );
        if (fired) {
            triggerWeaponViewmodelAction('release');
        }
        return fired;
    }

    private igniteNpc(target: npc, isHeadshotBoost = false): void {
        spawnFloatingCombatText(isHeadshotBoost ? 'INFERNO!' : 'BURN!', 'burn');
        applyNpcBurn(this.app, target, {
            tickDamage: isHeadshotBoost
                ? DEFAULT_WEAPON_STATS.bow.headshotBurnTickDamage
                : DEFAULT_WEAPON_STATS.bow.burnTickDamage,
            ticks: isHeadshotBoost
                ? DEFAULT_WEAPON_STATS.bow.headshotBurnTicks
                : DEFAULT_WEAPON_STATS.bow.burnTicks,
            intervalMs: DEFAULT_WEAPON_STATS.bow.burnIntervalMs,
            onTick: (burned, _dmg, killed) => {
                try {
                    if (burned instanceof Boss) {
                        burned.updateHealthBar();
                    }
                } catch {
                    // ignore
                }
                if (killed) {
                    this.rewardKill();
                    flashCrosshairHit(true);
                    playHitConfirm(true);
                }
            },
        });
    }

    private rewardKill(): void {
        this.skills.earnKill();
        if (this.skills.guard === 2) this.heal(5);
    }

    private handleNpcHitFeedback(
        hit: npc,
        damage: number,
        killed: boolean,
        isBonus: boolean,
        applyMeleeHeal: boolean,
        extras: { isHeadshot?: boolean; hitPoint?: Vec3 | null; specialTag?: string } = {},
    ): void {
        const isHeadshot = !!extras.isHeadshot;
        flashNpcHit(hit.getEntity());
        if (killed) this.rewardKill();
        flashCrosshairHit(killed || isBonus, isHeadshot);
        if (isHeadshot) {
            playHeadshot();
        } else {
            playHitConfirm(killed || isBonus);
        }
        try {
            const hitPos = extras.hitPoint ?? (() => {
                const p = hit.getEntity().getPosition();
                return new Vec3(p.x, p.y + 1.0, p.z);
            })();
            spawnImpactBurst(this.app, hitPos, {
                color: isHeadshot ? [1.0, 0.96, 0.45] : killed ? [1.0, 0.25, 0.18] : isBonus ? [1.0, 0.88, 0.25] : [1.0, 0.72, 0.3],
                secondaryColor: isHeadshot ? [0.45, 0.92, 1.0] : killed ? [1.0, 0.65, 0.2] : [1.0, 0.35, 0.12],
                scale: isHeadshot ? 1.45 : killed ? 1.35 : isBonus ? 1.25 : 0.9,
                sparkCount: isHeadshot ? 12 : killed ? 10 : isBonus ? 9 : 6,
            });
        } catch {
            // Headless-safe.
        }
        if (isHeadshot) {
            spawnFloatingCombatText(`HEADSHOT -${damage}!`, 'headshot');
        } else {
            spawnFloatingCombatText(
                isBonus ? `-${damage}!` : `-${damage}`,
                isBonus ? 'bonus' : 'damage',
            );
        }
        if (extras.specialTag) {
            spawnFloatingCombatText(extras.specialTag, 'special');
        }
        try {
            if (hit instanceof Boss) {
                hit.updateHealthBar();
            }
        } catch {
            // ignore
        }
        if (killed && applyMeleeHeal) {
            this.heal(MELEE_KILL_HEAL_AMOUNT);
        }
    }

    private triggerGunRicochet(
        primaryTarget: npc,
        primaryOrigin: Vec3,
        primaryDamage: number,
        foes: npc[] | undefined,
        isHeadshot: boolean,
    ): void {
        if (!foes || foes.length === 0) return;
        const maxDist: number = isHeadshot
            ? DEFAULT_WEAPON_STATS.gun.headshotRicochetRange
            : DEFAULT_WEAPON_STATS.gun.ricochetRange;
        const damageMult: number = isHeadshot
            ? DEFAULT_WEAPON_STATS.gun.headshotRicochetDamageMultiplier
            : DEFAULT_WEAPON_STATS.gun.ricochetDamageMultiplier;
        let nearest: npc | null = null;
        let nearestDist: number = maxDist;

        for (const candidate of foes) {
            if (!candidate || candidate === primaryTarget || !candidate.isAlive() || candidate.getTeam() !== 'foe') {
                continue;
            }
            const cPos = candidate.getEntity().getPosition();
            const d = primaryOrigin.distance(cPos);
            if (d <= nearestDist) {
                nearestDist = d;
                nearest = candidate;
            }
        }

        if (!nearest) return;
        const bounceDamage = Math.max(1, Math.round(primaryDamage * damageMult));
        const nearestPos = nearest.getEntity().getPosition();
        const killed = nearest.takeDamage(bounceDamage);
        if (!killed) {
            applyNpcKnockback(nearest, primaryOrigin, isHeadshot ? 1.2 : 0.6);
        }
        try {
            spawnBeamStrike(
                this.app,
                new Vec3(primaryOrigin.x, primaryOrigin.y + 1.1, primaryOrigin.z),
                new Vec3(nearestPos.x, nearestPos.y + 1.1, nearestPos.z),
                { color: isHeadshot ? [0.45, 0.92, 1.0] : [1.0, 0.86, 0.3], width: isHeadshot ? 0.2 : 0.12, durationSeconds: 0.22 },
            );
        } catch {
            // Headless-safe.
        }
        this.handleNpcHitFeedback(nearest, bounceDamage, killed, isHeadshot, false, {
            specialTag: 'RICOCHET!',
        });
    }

    private triggerMusketBlast(
        primaryTarget: npc,
        originPos: Vec3,
        primaryDamage: number,
        hitPoint: Vec3 | null | undefined,
        foes: npc[] | undefined,
        isHeadshot: boolean,
    ): void {
        const blastPos = hitPoint ? hitPoint.clone() : new Vec3(originPos.x, originPos.y + 1.0, originPos.z);
        const radius: number = isHeadshot
            ? DEFAULT_WEAPON_STATS.musket.headshotBlastRadius
            : DEFAULT_WEAPON_STATS.musket.blastRadius;
        const damageMult: number = isHeadshot
            ? DEFAULT_WEAPON_STATS.musket.headshotBlastDamageMultiplier
            : DEFAULT_WEAPON_STATS.musket.blastDamageMultiplier;
        const blastKnockback: number = isHeadshot
            ? DEFAULT_WEAPON_STATS.musket.headshotBlastKnockback
            : DEFAULT_WEAPON_STATS.musket.blastKnockback;

        try {
            spawnDustRing(this.app, new Vec3(blastPos.x, Math.max(originPos.y + 0.2, blastPos.y - 0.6), blastPos.z), {
                color: isHeadshot ? [1.0, 0.42, 0.12] : [1.0, 0.62, 0.22],
                scale: radius * (isHeadshot ? 0.52 : 0.42),
                durationSeconds: isHeadshot ? 0.55 : 0.4,
            });
            spawnImpactBurst(this.app, blastPos, {
                color: isHeadshot ? [1.0, 0.85, 0.3] : [1.0, 0.72, 0.26],
                secondaryColor: [1.0, 0.28, 0.08],
                scale: isHeadshot ? 2.6 : 1.7,
                sparkCount: isHeadshot ? 20 : 12,
                durationSeconds: isHeadshot ? 0.52 : 0.38,
            });
        } catch {
            // Headless-safe.
        }

        if (!foes || foes.length === 0) return;
        const splashDamage = Math.max(1, Math.round(primaryDamage * damageMult));
        let splashedAny = false;

        for (const candidate of foes) {
            if (!candidate || candidate === primaryTarget || !candidate.isAlive() || candidate.getTeam() !== 'foe') {
                continue;
            }
            const cPos = candidate.getEntity().getPosition();
            if (originPos.distance(cPos) > radius) {
                continue;
            }
            splashedAny = true;
            const killed = candidate.takeDamage(splashDamage);
            if (!killed) {
                applyNpcKnockback(candidate, originPos, blastKnockback);
            }
            this.handleNpcHitFeedback(candidate, splashDamage, killed, isHeadshot, false);
        }

        if (splashedAny) {
            spawnFloatingCombatText(isHeadshot ? 'MEGA BLAST!' : 'BLAST!', 'special');
        }
    }

    public getAltCooldown(): number {
        if (this.equippedWeapon !== this.gunWeapon) {
            return 0;
        }
        return Math.max(0, (this.altReadyAt - Date.now()) / 1000);
    }

    public attack(target?: npc | null, foes?: npc[], hitPoint?: Vec3 | null, alternate = false): void {
        if (alternate) {
            if (!this.isAlive()) {
                return;
            }
            if (this.equippedWeapon === this.rifle) {
                this.setScoped(!this.scoped);
                return;
            }
            if (this.equippedWeapon !== this.gunWeapon || this.getAltCooldown() > 0) {
                return;
            }
            const gun = this.gunWeapon as Gun;
            const burstRounds = 3;
            const fired = gun.shootBurst(burstRounds, this.app, this.cameraEntity.getPosition(), this.cameraEntity.forward);
            if (!fired) {
                return;
            }
            this.altReadyAt = Date.now() + 3000;
            triggerWeaponViewmodelAction('recoil');
            this.cameraController?.triggerCameraKick?.(DEFAULT_WEAPON_STATS.gun.cameraKick * 1.5, 0);
            if (!target) {
                return;
            }
            if (target.getTeam() !== 'foe') {
                console.log('Attempted to deal damage to a friendly NPC. No damage applied.');
                return;
            }
            const isAirborne = !!this.cameraController?.isAirborne?.();
            const isHeadshot = isHeadshotPoint(target, hitPoint, HEADSHOT_HEIGHT_RATIO);
            const perRoundDamage = Math.round(
                this.getDamageAmount()
                * (isAirborne ? MIDAIR_SHOT_MULTIPLIER : 1)
                * (isHeadshot ? this.headshotMultiplier : 1),
            );
            const impactOrigin = target.getEntity().getPosition().clone();
            let totalDamage = 0;
            let killed = false;
            for (let i = 0; i < burstRounds; i++) {
                if (!target.isAlive()) {
                    break;
                }
                totalDamage += perRoundDamage;
                killed = target.takeDamage(perRoundDamage);
                if (killed) {
                    break;
                }
            }
            if (!killed) {
                applyNpcKnockback(target, this.cameraEntity.getPosition(), DEFAULT_WEAPON_STATS.gun.knockback * 1.5);
            }
            this.handleNpcHitFeedback(target, totalDamage, killed, isAirborne, false, {
                isHeadshot,
                hitPoint,
                specialTag: 'BURST!',
            });
            this.triggerGunRicochet(target, impactOrigin, totalDamage, foes, isHeadshot);
            return;
        }
        if (this.equippedWeapon instanceof Bow) {
            const isAirborne = !!this.cameraController?.isAirborne?.();
            const multiplier = isAirborne ? MIDAIR_SHOT_MULTIPLIER : 1;
            // Resolve origin/direction at fire time (after the draw delay),
            // not at click time, so the arrow leaves from where the player
            // actually is when it releases.
            this.equippedWeapon.shoot(
                this.app,
                undefined,
                undefined,
                target ?? null,
                foes,
                () => ({
                    origin: this.cameraEntity.getPosition().clone(),
                    direction: this.cameraEntity.forward.clone(),
                }),
                {
                    damageMultiplier: multiplier,
                    headshotMultiplier: this.headshotMultiplier,
                    headshotHeightRatio: HEADSHOT_HEIGHT_RATIO,
                    fireChargeThreshold: DEFAULT_WEAPON_STATS.bow.fireChargeThreshold,
                    maxPierceTargets: DEFAULT_WEAPON_STATS.bow.maxPierceTargets,
                    pierceDamageMultiplier: DEFAULT_WEAPON_STATS.bow.pierceDamageMultiplier,
                    headshotExtraPierceTargets: DEFAULT_WEAPON_STATS.bow.headshotExtraPierceTargets,
                    headshotPierceDamageMultiplier: DEFAULT_WEAPON_STATS.bow.headshotPierceDamageMultiplier,
                    headshotSpeedBonus: DEFAULT_WEAPON_STATS.bow.headshotSpeedBonus,
                    onHitNpc: (hit, dmg, killed, details) => {
                        this.handleNpcHitFeedback(hit, dmg, killed, isAirborne, false, {
                            isHeadshot: details.isHeadshot,
                            hitPoint: details.hitPoint,
                            specialTag: details.hitIndex > 0 ? 'PIERCE!' : details.isHeadshot ? 'SUPER PIERCE!' : undefined,
                        });
                        if (details.isChargedFire && !killed && hit.isAlive()) {
                            this.igniteNpc(hit, details.isHeadshot);
                        }
                    },
                },
            );
            triggerWeaponViewmodelAction('release');
            return;
        }

        if (this.equippedWeapon instanceof Gun) {
            const isSlot2Gun = this.equippedWeapon === this.gunWeapon;
            // Snapshot chain multiplier before shoot() so a shot that triggers overheat
            // still deals its earned damage while overheat immediately breaks the chain.
            const chainMult = isSlot2Gun && this.gunAutoFiring
                ? this.equippedWeapon.getHeadshotChainDamageMultiplier()
                : 1;
            // Gun.shoot owns its fire-rate gate and heat lockout.
            const fired = this.equippedWeapon.shoot(this.app, this.cameraEntity.getPosition(), this.cameraEntity.forward);
            if (!fired) {
                return;
            }
            triggerWeaponViewmodelAction('recoil');
            const isMusket = this.equippedWeapon === this.oldGunWeapon;
            const kick = this.equippedWeapon === this.rifle ? 1.6 : isMusket ? DEFAULT_WEAPON_STATS.musket.cameraKick : DEFAULT_WEAPON_STATS.gun.cameraKick;
            const knockback = isMusket ? DEFAULT_WEAPON_STATS.musket.knockback : DEFAULT_WEAPON_STATS.gun.knockback;
            this.cameraController?.triggerCameraKick?.(kick, 0);

            if (!target) {
                if (isSlot2Gun) {
                    this.equippedWeapon.resetHeadshotChain();
                }
                return;
            }
            if (target.getTeam() !== 'foe') {
                if (isSlot2Gun) {
                    this.equippedWeapon.resetHeadshotChain();
                }
                console.log('Attempted to deal damage to a friendly NPC. No damage applied.');
                return;
            }
            const isAirborne = !!this.cameraController?.isAirborne?.();
            const isHeadshot = isHeadshotPoint(target, hitPoint, HEADSHOT_HEIGHT_RATIO);
            const appliedChainMult = isSlot2Gun && !isHeadshot ? 1 : chainMult;
            const damage = Math.round(
                this.getDamageAmount()
                * (isAirborne ? MIDAIR_SHOT_MULTIPLIER : 1)
                * (isHeadshot ? this.headshotMultiplier : 1)
                * appliedChainMult,
            );
            const impactOrigin = target.getEntity().getPosition().clone();
            const killed = target.takeDamage(damage);
            if (!killed) {
                applyNpcKnockback(target, this.cameraEntity.getPosition(), knockback);
            }
            this.handleNpcHitFeedback(target, damage, killed, isAirborne, false, {
                isHeadshot,
                hitPoint,
            });
            if (isMusket) {
                this.triggerMusketBlast(target, impactOrigin, damage, hitPoint, foes, isHeadshot);
            } else if (this.equippedWeapon === this.flintlock && killed) {
                this.equippedWeapon.resetCooldown();
                spawnFloatingCombatText('QUICKDRAW!', 'special');
            } else if (isSlot2Gun) {
                // Gun/SMG special: holding fire chains consecutive headshots for ramping
                // damage and faster fire rate. No venting or instant reload — letting go,
                // missing, hitting a body shot, or overheating breaks the chain.
                if (isHeadshot && this.gunAutoFiring && !this.equippedWeapon.isOverheated()) {
                    const chain = this.equippedWeapon.recordHeadshot();
                    const nextMult = this.equippedWeapon.getHeadshotChainDamageMultiplier();
                    spawnFloatingCombatText(`CHAIN x${chain}! ${nextMult.toFixed(2)}x`, 'special');
                } else {
                    this.equippedWeapon.resetHeadshotChain();
                }
                this.triggerGunRicochet(target, impactOrigin, damage, foes, isHeadshot);
            }
            return;
        }

        // Sword (and any other melee Weapon): swing cooldown gate + forward cleave.
        if (!this.equippedWeapon.tryConsumeAttack()) {
            return;
        }
        const cone = DEFAULT_WEAPON_STATS.sword.cleaveHalfConeDeg;
        playSwordSwing();
        triggerWeaponViewmodelAction('swing');
        const isDashStrike = !!this.cameraController?.isDashStrikeActive?.();
        spawnSwordSlashArc(this.app, this.cameraEntity.getPosition(), this.cameraEntity.forward, {
            color: isDashStrike ? [1.0, 0.95, 0.62] : [0.95, 0.96, 1.0],
            accentColor: isDashStrike ? [1.0, 0.28, 0.12] : [1.0, 0.62, 0.2],
            radius: Math.min(4.8, this.equippedWeapon.getRange() * 0.75),
            arcDegrees: cone * 2,
            heavy: isDashStrike,
        });

        const candidates = foes && foes.length > 0 ? foes : (target ? [target] : []);
        const cleaveTargets = Weapon.getMeleeCleaveTargets(
            this.cameraEntity,
            candidates,
            this.equippedWeapon.getRange(),
            cone,
        );
        // Ensure a direct raycast-clicked foe is always included.
        if (target && target.isAlive() && target.getTeam() === 'foe' && !cleaveTargets.includes(target)) {
            cleaveTargets.unshift(target);
        }

        if (cleaveTargets.length === 0) {
            if (target && target.getTeam() !== 'foe') {
                console.log('Attempted to deal damage to a friendly NPC. No damage applied.');
            }
            return;
        }

        const baseDamage = Math.round(this.getDamageAmount() * (this.skills.assault ? 1.2 : 1) * (isDashStrike ? DASH_STRIKE_MULTIPLIER : 1));
        const playerPos = this.cameraEntity.getPosition();

        for (const foe of cleaveTargets) {
            const isHeadshot = foe === target && isHeadshotPoint(foe, hitPoint, HEADSHOT_HEIGHT_RATIO);
            const damage = isHeadshot ? Math.round(baseDamage * this.headshotMultiplier) : baseDamage;
            const killed = foe.takeDamage(damage);
            if (!killed) {
                applyNpcKnockback(
                    foe,
                    playerPos,
                    isDashStrike ? DEFAULT_WEAPON_STATS.sword.dashKnockback : DEFAULT_WEAPON_STATS.sword.knockback,
                );
            }
            this.handleNpcHitFeedback(foe, damage, killed, isDashStrike, true, {
                isHeadshot,
                hitPoint: isHeadshot ? hitPoint : undefined,
            });
        }
    }

    public dealDamage(npc: npc): void {
        if (npc.getTeam() === 'foe') {
            npc.takeDamage(this.getDamageAmount());
        }
        else {
            console.log("Attempted to deal damage to a friendly NPC. No damage applied.");
        }
    }
}
