import { Bow } from './bow';
import { Gun } from './gun';
import { Sword } from './sword';
import type { Weapon } from './weapon';

export type WeaponSlot = 1 | 2 | 3 | 4;

/** Shared player combat constants referenced by both Player and weaponBalance. */
export const PLAYER_COMBAT_CONSTANTS = {
  maxHealth: 100,
  midairShotMultiplier: 1.25,
} as const;

/** Single source of truth for the player's default weapon loadout stats. */
export const DEFAULT_WEAPON_STATS = {
  sword: {
    range: 5.5,
    damage: 30,
    cooldownSeconds: 0.4,
    cleaveHalfConeDeg: 35,
    dashStrikeMultiplier: 1.5,
    killHealAmount: 15,
    knockback: 2.1,
    dashKnockback: 3.4,
  },
  gun: {
    damage: 50,
    range: 1000,
    ammo: 6,
    cooldownSeconds: 0.25,
    heatPerShot: 15,
    heatDecayPerSec: 36,
    overheatLockoutMs: 1200,
    cameraKick: 1.0,
    knockback: 0.9,
  },
  bow: {
    damage: 55,
    range: 1000,
    arrows: 20,
    drawTimeMs: 250,
    maxChargeMs: 650,
    nockCooldownMs: 300,
    minChargeMultiplier: 0.4,
    maxChargeMultiplier: 1.9,
    minArrowSpeed: 28,
    maxArrowSpeed: 65,
    gravity: 30,
  },
  musket: {
    damage: 140,
    range: 250,
    ammo: 6,
    name: 'Musket',
    cooldownSeconds: 1.2,
    heatPerShot: 0,
    heatDecayPerSec: 36,
    overheatLockoutMs: 0,
    cameraKick: 2.2,
    knockback: 3.0,
  },
} as const;

export function createWeaponForSlot(slot: WeaponSlot): Weapon {
  if (slot === 1) {
    return new Sword(
      DEFAULT_WEAPON_STATS.sword.range,
      DEFAULT_WEAPON_STATS.sword.damage,
      DEFAULT_WEAPON_STATS.sword.cooldownSeconds,
    );
  }
  if (slot === 2) {
    return new Gun(
      DEFAULT_WEAPON_STATS.gun.damage,
      DEFAULT_WEAPON_STATS.gun.range,
      DEFAULT_WEAPON_STATS.gun.ammo,
      'Gun',
      DEFAULT_WEAPON_STATS.gun.cooldownSeconds,
      {
        heatPerShot: DEFAULT_WEAPON_STATS.gun.heatPerShot,
        heatDecayPerSec: DEFAULT_WEAPON_STATS.gun.heatDecayPerSec,
        overheatLockoutMs: DEFAULT_WEAPON_STATS.gun.overheatLockoutMs,
      },
    );
  }
  if (slot === 3) {
    return new Bow(
      DEFAULT_WEAPON_STATS.bow.damage,
      DEFAULT_WEAPON_STATS.bow.range,
      DEFAULT_WEAPON_STATS.bow.arrows,
      DEFAULT_WEAPON_STATS.bow.drawTimeMs,
      {
        maxChargeMs: DEFAULT_WEAPON_STATS.bow.maxChargeMs,
        nockCooldownMs: DEFAULT_WEAPON_STATS.bow.nockCooldownMs,
        minChargeMultiplier: DEFAULT_WEAPON_STATS.bow.minChargeMultiplier,
        maxChargeMultiplier: DEFAULT_WEAPON_STATS.bow.maxChargeMultiplier,
        minArrowSpeed: DEFAULT_WEAPON_STATS.bow.minArrowSpeed,
        maxArrowSpeed: DEFAULT_WEAPON_STATS.bow.maxArrowSpeed,
        gravity: DEFAULT_WEAPON_STATS.bow.gravity,
      },
    );
  }
  return new Gun(
    DEFAULT_WEAPON_STATS.musket.damage,
    DEFAULT_WEAPON_STATS.musket.range,
    DEFAULT_WEAPON_STATS.musket.ammo,
    DEFAULT_WEAPON_STATS.musket.name,
    DEFAULT_WEAPON_STATS.musket.cooldownSeconds,
    {
      heatPerShot: DEFAULT_WEAPON_STATS.musket.heatPerShot,
      heatDecayPerSec: DEFAULT_WEAPON_STATS.musket.heatDecayPerSec,
      overheatLockoutMs: DEFAULT_WEAPON_STATS.musket.overheatLockoutMs,
    },
  );
}
