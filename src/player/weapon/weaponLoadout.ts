import { Bow } from './bow';
import { Gun } from './gun';
import { Sword } from './sword';
import type { Weapon } from './weapon';

export type WeaponSlot = 1 | 2 | 3 | 4;

/** Shared player combat constants referenced by both Player and weaponBalance. */
export const PLAYER_COMBAT_CONSTANTS = {
  maxHealth: 100,
  midairShotMultiplier: 1.25,
  headshotMultiplier: 2.0,
  /** Fraction of an NPC's vertical bounding box where headshot zone begins (0 = feet, 1 = crown). */
  headshotHeightRatio: 0.66,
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
    specialLabel: 'Lifesteal',
    specialDesc: '+15 HP on kill',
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
    ricochetRange: 10,
    ricochetDamageMultiplier: 0.3,
    headshotRicochetRange: 16,
    headshotRicochetDamageMultiplier: 0.5,
    killHeatVent: 18,
    headshotHeatVent: 22,
    specialLabel: 'Rapid Headshot',
    specialDesc: 'HS: instant next shot + vent',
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
    fireChargeThreshold: 0.85,
    maxPierceTargets: 1,
    pierceDamageMultiplier: 0.7,
    headshotExtraPierceTargets: 4,
    headshotPierceDamageMultiplier: 0.9,
    burnTickDamage: 6,
    burnTicks: 2,
    headshotBurnTickDamage: 10,
    headshotBurnTicks: 4,
    burnIntervalMs: 700,
    specialLabel: 'Piercing',
    specialDesc: 'HS: pierces 4 foes + burn',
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
    knockback: 4.5,
    blastRadius: 6.0,
    blastDamageMultiplier: 0.35,
    blastKnockback: 3.0,
    headshotBlastRadius: 14.0,
    headshotBlastDamageMultiplier: 0.8,
    headshotBlastKnockback: 6.0,
    specialLabel: 'Shrapnel',
    specialDesc: 'Splash; HS: massive blast',
  },
} as const;

export interface WeaponSpecialInfo {
  label: string;
  description: string;
}

/** Return the HUD display label/description for a weapon's special effect. */
export function getWeaponSpecialInfo(weaponName: string): WeaponSpecialInfo {
  switch (weaponName) {
    case 'Flintlock':
      return { label: 'Quickdraw', description: 'Kill resets reload' };
    case 'Long Rifle':
      return { label: 'Marksman', description: '+50% headshot damage' };
    case 'Mizrak':
      return { label: 'Spear', description: 'Long reach / narrow thrust' };
    case 'Teber':
      return { label: 'Axe', description: 'Heavy / wide sweep' };
    case 'Gun':
      return {
        label: DEFAULT_WEAPON_STATS.gun.specialLabel,
        description: DEFAULT_WEAPON_STATS.gun.specialDesc,
      };
    case 'Bow':
      return {
        label: DEFAULT_WEAPON_STATS.bow.specialLabel,
        description: DEFAULT_WEAPON_STATS.bow.specialDesc,
      };
    case 'Musket':
      return {
        label: DEFAULT_WEAPON_STATS.musket.specialLabel,
        description: DEFAULT_WEAPON_STATS.musket.specialDesc,
      };
    case 'Sword':
    default:
      return {
        label: DEFAULT_WEAPON_STATS.sword.specialLabel,
        description: DEFAULT_WEAPON_STATS.sword.specialDesc,
      };
  }
}

export function createWeaponForSlot(slot: WeaponSlot | 5 | 6 | 9 | 0): Weapon {
  if (slot === 9) return new Gun(75, 55, 1, 'Flintlock', 0.65);
  if (slot === 0) return new Gun(110, 650, 1, 'Long Rifle', 1.05);
  if (slot === 5) return new Sword(8.5, 46, 0.55, 'Mizrak', 13);
  if (slot === 6) return new Sword(4.5, 72, 0.9, 'Teber', 62);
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
