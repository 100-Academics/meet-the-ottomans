import type { WeaponSlot } from './weaponLoadout';

export type AnyWeaponSlot = WeaponSlot | 9 | 0;

export type WeaponEraId =
  | 'medieval'
  | 'lateMedieval'
  | 'earlyGunpowder'
  | 'flintlock'
  | 'percussion'
  | 'worldWar'
  | 'coldWar'
  | 'modern';

export type ScopeOverlayStyle = 'iron' | 'brass' | 'optic' | 'tactical';

export type WeaponViewmodelId =
  // Default / base archetypes
  | 'sword'
  | 'gun'
  | 'bow'
  | 'musket'
  | 'flintlockPistol'
  | 'longRifle'
  // Slot 1 — melee evolution
  | 'kilij'
  | 'shamshir'
  | 'saber'
  | 'trenchKnife'
  | 'combatKnife'
  | 'tacticalKnife'
  // Slot 2 — rapid-fire evolution
  | 'volleyGun'
  | 'leverRepeater'
  | 'smg'
  | 'assaultRifle'
  | 'modernCarbine'
  // Slot 3 — bow evolution
  | 'recurveBow'
  | 'longbow'
  | 'compositeBow'
  | 'huntingBow'
  | 'steelRecurveBow'
  | 'compoundBowClassic'
  | 'compoundBowModern'
  // Slot 4 — heavy hitscan / splash evolution
  | 'handCannon'
  | 'coachGun'
  | 'trenchShotgun'
  | 'grenadeLauncherM79'
  | 'grenadeLauncherModern'
  // Slot 9 — sidearm evolution
  | 'revolver'
  | 'servicePistol'
  | 'semiAutoPistol'
  | 'tacticalPistol'
  // Slot 0 — precision rifle evolution
  | 'sharpsRifle'
  | 'boltActionRifle'
  | 'marksmanRifle'
  | 'sniperRifle';

export interface WeaponEraContext {
  timePeriod: number;
  year?: number;
}

export interface WeaponEraVariant {
  /** Display name shown on the HUD and weapon slots for this era. */
  name: string;
  /** Viewmodel artwork key resolved in weaponViewmodels.ts. */
  viewmodelId: WeaponViewmodelId;
  /** Whether the slot exists in this historical era. */
  available: boolean;
  /** Relative muzzle smoke scale (1.0 = heavy black powder, 0.18 = modern smokeless). */
  smokeScale?: number;
  /** Camera FOV while scoped (slot 0 rifles only). */
  scopeFov?: number;
  /** Scope reticle overlay style (slot 0 rifles only). */
  scopeStyle?: ScopeOverlayStyle;
}

export const DEFAULT_WEAPON_VIEWMODEL_BY_ARCHETYPE: Record<string, WeaponViewmodelId> = {
  Sword: 'sword',
  Gun: 'gun',
  Bow: 'bow',
  Musket: 'musket',
  Flintlock: 'flintlockPistol',
  'Long Rifle': 'longRifle',
};

/** Resolve a battle's time period (and optional exact year) to its weapon era. */
export function resolveWeaponEra(context: WeaponEraContext): WeaponEraId {
  const { timePeriod, year } = context;
  if (typeof year === 'number' && Number.isFinite(year)) {
    if (year < 1400) return 'medieval';
    if (year < 1500) return 'lateMedieval';
    if (year < 1700) return 'earlyGunpowder';
    if (year < 1836) return 'flintlock';
    if (year < 1900) return 'percussion';
    if (year < 1946) return 'worldWar';
    if (year < 2000) return 'coldWar';
    return 'modern';
  }
  switch (timePeriod) {
    case 1:
      return 'medieval';
    case 2:
      return 'lateMedieval';
    case 3:
      return 'earlyGunpowder';
    case 4:
      return 'flintlock';
    case 5:
      return 'worldWar';
    case 6:
      return 'coldWar';
    case 7:
    case 8:
    default:
      return 'modern';
  }
}

export const WEAPON_ERA_VARIANTS: Record<WeaponEraId, Record<AnyWeaponSlot, WeaponEraVariant>> = {
  // Period 1 (1200-1300): Legnica 1241, Ain Jalut 1260, Constantinople 1204
  medieval: {
    1: { name: 'Kilij Sword', viewmodelId: 'kilij', available: true },
    2: { name: 'Volley Gun', viewmodelId: 'volleyGun', available: false, smokeScale: 0.9 },
    3: { name: 'Recurve Bow', viewmodelId: 'recurveBow', available: true },
    4: { name: 'Hand Cannon', viewmodelId: 'handCannon', available: true, smokeScale: 1.0 },
    9: { name: 'Flintlock', viewmodelId: 'flintlockPistol', available: false, smokeScale: 0.7 },
    0: { name: 'Long Rifle', viewmodelId: 'longRifle', available: false, smokeScale: 0.75, scopeFov: 50, scopeStyle: 'iron' },
  },
  // Period 2 (1400-1500): Agincourt 1415, Orleans 1429
  lateMedieval: {
    1: { name: 'Kilij Sword', viewmodelId: 'kilij', available: true },
    2: { name: 'Volley Gun', viewmodelId: 'volleyGun', available: false, smokeScale: 0.9 },
    3: { name: 'Longbow', viewmodelId: 'longbow', available: true },
    4: { name: 'Hand Cannon', viewmodelId: 'handCannon', available: true, smokeScale: 1.0 },
    9: { name: 'Flintlock', viewmodelId: 'flintlockPistol', available: false, smokeScale: 0.7 },
    0: { name: 'Long Rifle', viewmodelId: 'longRifle', available: false, smokeScale: 0.75, scopeFov: 50, scopeStyle: 'iron' },
  },
  // Period 3 (1500-1700): Ridaniya 1517, Pavia 1525, Vienna 1683
  earlyGunpowder: {
    1: { name: 'Shamshir Sword', viewmodelId: 'shamshir', available: true },
    2: { name: 'Volley Gun', viewmodelId: 'volleyGun', available: false, smokeScale: 0.85 },
    3: { name: 'Composite Bow', viewmodelId: 'compositeBow', available: true },
    4: { name: 'Musket', viewmodelId: 'musket', available: true, smokeScale: 1.0 },
    9: { name: 'Flintlock', viewmodelId: 'flintlockPistol', available: true, smokeScale: 0.7 },
    0: { name: 'Long Rifle', viewmodelId: 'longRifle', available: true, smokeScale: 0.75, scopeFov: 50, scopeStyle: 'iron' },
  },
  // Period 4 early (1700-1835): Yorktown 1781, Three Emperors / Austerlitz 1805
  flintlock: {
    1: { name: 'Cavalry Saber', viewmodelId: 'saber', available: true },
    2: { name: 'Volley Gun', viewmodelId: 'volleyGun', available: true, smokeScale: 0.8 },
    3: { name: 'Hunting Bow', viewmodelId: 'huntingBow', available: true },
    4: { name: 'Musket', viewmodelId: 'musket', available: true, smokeScale: 1.0 },
    9: { name: 'Flintlock', viewmodelId: 'flintlockPistol', available: true, smokeScale: 0.7 },
    0: { name: 'Long Rifle', viewmodelId: 'longRifle', available: true, smokeScale: 0.75, scopeFov: 50, scopeStyle: 'iron' },
  },
  // Period 4 late (1836-1900): Gettysburg 1863
  percussion: {
    1: { name: 'Cavalry Saber', viewmodelId: 'saber', available: true },
    2: { name: 'Lever Repeater', viewmodelId: 'leverRepeater', available: true, smokeScale: 0.55 },
    3: { name: 'Hunting Bow', viewmodelId: 'huntingBow', available: true },
    4: { name: 'Coach Gun', viewmodelId: 'coachGun', available: true, smokeScale: 0.85 },
    9: { name: 'Revolver', viewmodelId: 'revolver', available: true, smokeScale: 0.5 },
    0: { name: 'Sharps Rifle', viewmodelId: 'sharpsRifle', available: true, smokeScale: 0.6, scopeFov: 44, scopeStyle: 'brass' },
  },
  // Period 5 (1900-1945): Gallipoli 1915, Verdun 1916, Stalingrad 1942
  worldWar: {
    1: { name: 'Trench Knife', viewmodelId: 'trenchKnife', available: true },
    2: { name: 'Submachine Gun', viewmodelId: 'smg', available: true, smokeScale: 0.3 },
    3: { name: 'Recurve Bow', viewmodelId: 'steelRecurveBow', available: true },
    4: { name: 'Trench Shotgun', viewmodelId: 'trenchShotgun', available: true, smokeScale: 0.45 },
    9: { name: 'Service Pistol', viewmodelId: 'servicePistol', available: true, smokeScale: 0.28 },
    0: { name: 'Bolt-Action Rifle', viewmodelId: 'boltActionRifle', available: true, smokeScale: 0.32, scopeFov: 34, scopeStyle: 'optic' },
  },
  // Period 6 (1945-2000): Chosin Reservoir 1950, Abirey-Halev 1973, Fall of Saigon 1975
  coldWar: {
    1: { name: 'Combat Knife', viewmodelId: 'combatKnife', available: true },
    2: { name: 'Assault Rifle', viewmodelId: 'assaultRifle', available: true, smokeScale: 0.22 },
    3: { name: 'Compound Bow', viewmodelId: 'compoundBowClassic', available: true },
    4: { name: 'Grenade Launcher', viewmodelId: 'grenadeLauncherM79', available: true, smokeScale: 0.5 },
    9: { name: 'Semi-Auto Pistol', viewmodelId: 'semiAutoPistol', available: true, smokeScale: 0.22 },
    0: { name: 'Marksman Rifle', viewmodelId: 'marksmanRifle', available: true, smokeScale: 0.25, scopeFov: 32, scopeStyle: 'optic' },
  },
  // Period 7-8 (2000-2026 / secret finale): Anaconda 2002, Kyiv 2022, Arnon 2023, Northwood High 2026
  modern: {
    1: { name: 'Tactical Knife', viewmodelId: 'tacticalKnife', available: true },
    2: { name: 'Modern Carbine', viewmodelId: 'modernCarbine', available: true, smokeScale: 0.18 },
    3: { name: 'Compound Bow', viewmodelId: 'compoundBowModern', available: true },
    4: { name: 'Grenade Launcher', viewmodelId: 'grenadeLauncherModern', available: true, smokeScale: 0.4 },
    9: { name: 'Tactical Pistol', viewmodelId: 'tacticalPistol', available: true, smokeScale: 0.18 },
    0: { name: 'Sniper Rifle', viewmodelId: 'sniperRifle', available: true, smokeScale: 0.22, scopeFov: 28, scopeStyle: 'tactical' },
  },
};

export function getWeaponEraVariant(slot: AnyWeaponSlot, era: WeaponEraId): WeaponEraVariant {
  return WEAPON_ERA_VARIANTS[era][slot];
}
