/**
 * Single source of truth for enemy troop weapon & attack stats.
 *
 * Every troop subclass imports its tuning from here so runtime behavior and
 * `src/util/weaponBalance.ts` can never drift apart.
 */

export interface RangedTroopWeaponStats {
  meleeRange: number;
  meleeDamage: number;
  meleeCooldownSeconds: number;
  meleeWindupSeconds: number;
  rangedRange: number;
  rangedDamage: number;
  rangedCooldownSeconds: number;
  rangedProjectileSpeed: number;
}

export interface SwordTroopWeaponStats {
  swordRange: number;
  swordDamage: number;
  aiAttackCooldown: number;
  profileAttackCooldown: number;
}

export interface MongolWeaponStats {
  rangedAttackRange: number;
  rangedAttackDamage: number;
  rangedAttackCooldown: number;
  projectileSpeed: number;
  /** True because all living Mongols share one group shot cooldown. */
  squadSharedCooldown: boolean;
}

export interface PolishHussarWeaponStats {
  chargeRange: number;
  chargeDamage: number;
  chargeCooldownSeconds: number;
  chargeDurationSeconds: number;
  chargeHitRadius: number;
  meleeRange: number;
  meleeDamage: number;
  meleeCooldownSeconds: number;
}

/** Shared defaults for RangedTroop subclasses that do not override a field. */
export const RANGED_TROOP_DEFAULTS: RangedTroopWeaponStats = {
  meleeRange: 2.3,
  meleeDamage: 18,
  meleeCooldownSeconds: 5.0,
  meleeWindupSeconds: 0.5,
  rangedRange: 28,
  rangedDamage: 10,
  rangedCooldownSeconds: 1.4,
  rangedProjectileSpeed: 65,
};

export const TROOP_WEAPON_STATS = {
  americanRevolutionist: {
    kind: 'ranged',
    displayName: 'American Revolutionist',
    role: 'ranged-line',
    ...RANGED_TROOP_DEFAULTS,
  },
  frenchSoldier: {
    kind: 'ranged',
    displayName: 'French Soldier',
    role: 'ranged-line',
    ...RANGED_TROOP_DEFAULTS,
  },
  oldFrenchSoldier: {
    kind: 'ranged',
    displayName: 'Old French Soldier',
    role: 'ranged-line',
    ...RANGED_TROOP_DEFAULTS,
  },
  idfSoldier: {
    kind: 'ranged',
    displayName: 'IDF Rifleman',
    role: 'ranged-line',
    ...RANGED_TROOP_DEFAULTS,
  },
  russianSoldier: {
    kind: 'ranged',
    displayName: 'Russian Soldier',
    role: 'ranged-line',
    ...RANGED_TROOP_DEFAULTS,
  },
  unionSoldier: {
    kind: 'ranged',
    displayName: 'Union Soldier',
    role: 'ranged-line',
    ...RANGED_TROOP_DEFAULTS,
  },
  italianSoldier: {
    kind: 'ranged',
    displayName: 'Italian Soldier',
    role: 'ranged-line',
    ...RANGED_TROOP_DEFAULTS,
    meleeDamage: 16,
    meleeCooldownSeconds: 4.5,
    meleeWindupSeconds: 0.45,
    rangedRange: 30,
    rangedDamage: 12,
    rangedCooldownSeconds: 1.6,
    rangedProjectileSpeed: 70,
  },
  huntingRifleDude: {
    kind: 'ranged',
    displayName: 'Hunting Rifle Dude',
    role: 'ranged-marksman',
    ...RANGED_TROOP_DEFAULTS,
    // Rebalanced from 12 dmg / 0.5s (24 DPS, melted player in 0.8s per squad of 5)
    // to crisp marksman tuning inside the ranged band (8.8 DPS).
    rangedRange: 32,
    rangedDamage: 11,
    rangedCooldownSeconds: 1.25,
    rangedProjectileSpeed: 72,
  },
  koreanSoldier: {
    kind: 'ranged',
    displayName: 'Korean Soldier',
    role: 'ranged-line',
    ...RANGED_TROOP_DEFAULTS,
    // Rebalanced from 7 dmg / 1.5s (4.67 DPS) up into the ranged line band (6.43 DPS)
    // and eased melee spike from 15 / 1.6s (9.38 DPS) to 12 / 1.8s (6.67 DPS).
    meleeDamage: 12,
    meleeCooldownSeconds: 1.8,
    rangedDamage: 9,
    rangedCooldownSeconds: 1.4,
    rangedProjectileSpeed: 60,
  },
  templar: {
    kind: 'melee',
    displayName: 'Templar',
    role: 'melee-heavy',
    // Rebalanced from 18 dmg / 0.9s (20 DPS, 4x stronger than Mamluk) to 11.67 DPS.
    swordRange: 4,
    swordDamage: 14,
    aiAttackCooldown: 3,
    profileAttackCooldown: 1.2,
  },
  mamluk: {
    kind: 'melee',
    displayName: 'Mamluk',
    role: 'melee-light',
    // Rebalanced from 6 dmg / 1.2s (5 DPS) up to 8.18 DPS so sword troops stay comparable.
    swordRange: 4,
    swordDamage: 9,
    aiAttackCooldown: 1.5,
    profileAttackCooldown: 1.1,
  },
  mongol: {
    kind: 'skirmisher',
    displayName: 'Mongol Horseman',
    role: 'squad-skirmisher',
    // Shared group cooldown means the whole Mongol pack fires 1 arrow/sec total.
    // Rebalanced from 5 dmg/s to 8 dmg/s so the horde poses real pressure.
    rangedAttackRange: 30,
    rangedAttackDamage: 8,
    rangedAttackCooldown: 1.0,
    projectileSpeed: 25,
    squadSharedCooldown: true,
  },
  polishHussar: {
    kind: 'cavalry',
    displayName: 'Polish Hussar',
    role: 'cavalry-charger',
    chargeRange: 15,
    chargeDamage: 14,
    chargeCooldownSeconds: 3.0,
    chargeDurationSeconds: 0.6,
    chargeHitRadius: 2.5,
    meleeRange: 3.5,
    meleeDamage: 10,
    meleeCooldownSeconds: 1.4,
  },
} as const satisfies Record<
  string,
  | ({ kind: 'ranged'; displayName: string; role: string } & RangedTroopWeaponStats)
  | ({ kind: 'melee'; displayName: string; role: string } & SwordTroopWeaponStats)
  | ({ kind: 'skirmisher'; displayName: string; role: string } & MongolWeaponStats)
  | ({ kind: 'cavalry'; displayName: string; role: string } & PolishHussarWeaponStats)
>;

export type TroopWeaponId = keyof typeof TROOP_WEAPON_STATS;
