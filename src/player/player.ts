import { AppBase, Entity, Color, Vec3 } from 'playcanvas';
import { FirstPersonCamera } from './FirstPersonCamera';
import { changeScene } from '../App';
import { hideDeathScreen, showDeathScreen } from '../world/scenes/deathScreen';
import { npc } from '../world/npc/npc';
import { Weapon } from './weapon/weapon';
import { Gun } from './weapon/gun';
import { createWeaponForSlot, DEFAULT_WEAPON_STATS, PLAYER_COMBAT_CONSTANTS } from './weapon/weaponLoadout';
import { Bow } from './weapon/bow';
import { Boss } from '../world/npc/bosses/boss';
import {
    applyNpcKnockback,
    computeAttackerDirectionDeg,
    flashCrosshairHit,
    flashNpcHit,
    flashPlayerDamage,
    spawnFloatingCombatText,
    triggerWeaponViewmodelAction,
} from '../util/combatFeedback';
import {
    playHeal,
    playHitConfirm,
    playPlayerHurt,
    playSwordSwing,
} from '../util/soundEffects';
import { flashScreenVfx, spawnImpactBurst, spawnSwordSlashArc } from '../util/vfx';

/**
 * Player — the first-person player character.
 *
 * The "player" entity is really just a camera with a FirstPersonCamera script
 * (WASD + mouse look + gravity raycasts against "ground"-tagged colliders).
 * There is no physics body on the player.
 *
 * Weapons are pre-constructed and swapped by number-key slot:
 *   1 = Sword (cleave + melee-kill heal), 2 = Gun (rapid + heat),
 *   3 = Bow (hold-to-charge arced arrow), 4 = Musket (high-damage handcannon).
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

export class Player{
 private cameraEntity: Entity;
 private cameraController: FirstPersonCamera | undefined;
 private app: AppBase;
 private maxHealth: number = PLAYER_COMBAT_CONSTANTS.maxHealth;
 private health: number = this.maxHealth;
 private team = 'friend'; // Player is always on the 'friend' team
 private readonly swordWeapon = createWeaponForSlot(1);
 private readonly gunWeapon = createWeaponForSlot(2);
 private readonly bowWeapon = createWeaponForSlot(3);
 private readonly oldGunWeapon = createWeaponForSlot(4); // High-damage, slow-reload early handcannon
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

    public equipWeapon(slot: 1 | 2 | 3 | 4): void {
        if (this.equippedWeapon instanceof Bow) {
            this.equippedWeapon.cancelDraw();
        }
        if (slot === 1) {
            this.equippedWeapon = this.swordWeapon;
        } else if (slot === 2) {
            this.equippedWeapon = this.gunWeapon;
        } else if (slot === 3) {
            this.equippedWeapon = this.bowWeapon;
        } else if (slot === 4) {
            this.equippedWeapon = this.oldGunWeapon;
        }
        flashScreenVfx('weaponSwap', 180);
        console.log(`Equipped ${this.equippedWeapon.getName()}`);
    }

    public isBowEquipped(): boolean {
        return this.equippedWeapon instanceof Bow;
    }

    public isBowCharging(): boolean {
        return this.equippedWeapon instanceof Bow && this.equippedWeapon.isCharging();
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
                onHitNpc: (hit, dmg, killed) => {
                    this.handleNpcHitFeedback(hit, dmg, killed, isAirborne, false);
                },
            },
        );
        if (fired) {
            triggerWeaponViewmodelAction('release');
        }
        return fired;
    }

    private handleNpcHitFeedback(
        hit: npc,
        damage: number,
        killed: boolean,
        isBonus: boolean,
        applyMeleeHeal: boolean,
    ): void {
        flashNpcHit(hit.getEntity());
        flashCrosshairHit(killed || isBonus);
        playHitConfirm(killed || isBonus);
        try {
            const hitPos = hit.getEntity().getPosition();
            spawnImpactBurst(this.app, new Vec3(hitPos.x, hitPos.y + 1.0, hitPos.z), {
                color: killed ? [1.0, 0.25, 0.18] : isBonus ? [1.0, 0.88, 0.25] : [1.0, 0.72, 0.3],
                secondaryColor: killed ? [1.0, 0.65, 0.2] : [1.0, 0.35, 0.12],
                scale: killed ? 1.35 : isBonus ? 1.25 : 0.9,
                sparkCount: killed ? 10 : isBonus ? 9 : 6,
            });
        } catch {
            // Headless-safe.
        }
        spawnFloatingCombatText(
            isBonus ? `-${damage}!` : `-${damage}`,
            isBonus ? 'bonus' : 'damage',
        );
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

    public attack(target?: npc | null, foes?: npc[]): void {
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
                    onHitNpc: (hit, dmg, killed) => {
                        this.handleNpcHitFeedback(hit, dmg, killed, isAirborne, false);
                    },
                },
            );
            triggerWeaponViewmodelAction('release');
            return;
        }

        if (this.equippedWeapon instanceof Gun) {
            // Gun.shoot owns its fire-rate gate and heat lockout.
            const fired = this.equippedWeapon.shoot(this.app, this.cameraEntity.getPosition(), this.cameraEntity.forward);
            if (!fired) {
                return;
            }
            triggerWeaponViewmodelAction('recoil');
            const isMusket = this.equippedWeapon.getName() === 'Musket';
            const kick = isMusket ? DEFAULT_WEAPON_STATS.musket.cameraKick : DEFAULT_WEAPON_STATS.gun.cameraKick;
            const knockback = isMusket ? DEFAULT_WEAPON_STATS.musket.knockback : DEFAULT_WEAPON_STATS.gun.knockback;
            this.cameraController?.triggerCameraKick?.(kick, 0);

            if (!target) {
                return;
            }
            if (target.getTeam() !== 'foe') {
                console.log('Attempted to deal damage to a friendly NPC. No damage applied.');
                return;
            }
            const isAirborne = !!this.cameraController?.isAirborne?.();
            const damage = Math.round(this.getDamageAmount() * (isAirborne ? MIDAIR_SHOT_MULTIPLIER : 1));
            const killed = target.takeDamage(damage);
            if (!killed) {
                applyNpcKnockback(target, this.cameraEntity.getPosition(), knockback);
            }
            this.handleNpcHitFeedback(target, damage, killed, isAirborne, false);
            return;
        }

        // Sword (and any other melee Weapon): swing cooldown gate + forward cleave.
        if (!this.equippedWeapon.tryConsumeAttack()) {
            return;
        }
        playSwordSwing();
        triggerWeaponViewmodelAction('swing');
        const isDashStrike = !!this.cameraController?.isDashStrikeActive?.();
        spawnSwordSlashArc(this.app, this.cameraEntity.getPosition(), this.cameraEntity.forward, {
            color: isDashStrike ? [1.0, 0.95, 0.62] : [0.95, 0.96, 1.0],
            accentColor: isDashStrike ? [1.0, 0.28, 0.12] : [1.0, 0.62, 0.2],
            radius: Math.min(4.8, this.equippedWeapon.getRange() * 0.75),
            arcDegrees: isDashStrike ? 130 : 105,
            heavy: isDashStrike,
        });

        const candidates = foes && foes.length > 0 ? foes : (target ? [target] : []);
        const cleaveTargets = Weapon.getMeleeCleaveTargets(
            this.cameraEntity,
            candidates,
            this.equippedWeapon.getRange(),
            DEFAULT_WEAPON_STATS.sword.cleaveHalfConeDeg,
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

        const damage = Math.round(this.getDamageAmount() * (isDashStrike ? DASH_STRIKE_MULTIPLIER : 1));
        const playerPos = this.cameraEntity.getPosition();

        for (const foe of cleaveTargets) {
            const killed = foe.takeDamage(damage);
            if (!killed) {
                applyNpcKnockback(
                    foe,
                    playerPos,
                    isDashStrike ? DEFAULT_WEAPON_STATS.sword.dashKnockback : DEFAULT_WEAPON_STATS.sword.knockback,
                );
            }
            this.handleNpcHitFeedback(foe, damage, killed, isDashStrike, true);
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
