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
    damage: 12,
    range: 1000,
    ammo: 6,
    cooldownSeconds: 0.06,
    heatPerShot: 8,
    heatDecayPerSec: 82,
    overheatLockoutMs: 1200,
    headshotChainDamageStep: 0.15,
    headshotChainFireRateStep: 0.12,
    minCooldownSeconds: 0.03,
    cameraKick: 0.45,
    knockback: 0.3,
    ricochetRange: 10,
    ricochetDamageMultiplier: 0.3,
    headshotRicochetRange: 16,
    headshotRicochetDamageMultiplier: 0.5,
    specialLabel: 'Headshot Chain',
    specialDesc: 'Hold LMB · HS: +dmg & ROF (no vent)',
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
    headshotSpeedBonus: 20,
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
  flintlock: {
    damage: 75,
    range: 55,
    ammo: 1,
    name: 'Flintlock',
    cooldownSeconds: 0.65,
  },
  longRifle: {
    damage: 170,
    range: 650,
    ammo: 1,
    name: 'Long Rifle',
    cooldownSeconds: 1.6,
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
      return { label: 'Marksman', description: 'Long range, high damage, slow reload' };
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

export function createWeaponForSlot(slot: WeaponSlot | 9 | 0): Weapon {
  if (slot === 9) {
    return new Gun(
      DEFAULT_WEAPON_STATS.flintlock.damage,
      DEFAULT_WEAPON_STATS.flintlock.range,
      DEFAULT_WEAPON_STATS.flintlock.ammo,
      DEFAULT_WEAPON_STATS.flintlock.name,
      DEFAULT_WEAPON_STATS.flintlock.cooldownSeconds,
    );
  }
  if (slot === 0) {
    return new Gun(
      DEFAULT_WEAPON_STATS.longRifle.damage,
      DEFAULT_WEAPON_STATS.longRifle.range,
      DEFAULT_WEAPON_STATS.longRifle.ammo,
      DEFAULT_WEAPON_STATS.longRifle.name,
      DEFAULT_WEAPON_STATS.longRifle.cooldownSeconds,
    );
  }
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
        headshotChainDamageStep: DEFAULT_WEAPON_STATS.gun.headshotChainDamageStep,
        headshotChainFireRateStep: DEFAULT_WEAPON_STATS.gun.headshotChainFireRateStep,
        minCooldownSeconds: DEFAULT_WEAPON_STATS.gun.minCooldownSeconds,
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
