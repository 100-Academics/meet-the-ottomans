/**
 * Single source of truth for boss attack damage, cooldown, and range tuning.
 *
 * Every boss class reads its ability numbers from here so runtime behavior
 * and `src/util/weaponBalance.ts` stay strictly in sync.
 */

export interface BossAbilityStat {
  damage: number;
  cooldownSeconds: number;
  range: number;
}

export interface BossWeaponEntry {
  displayName: string;
  timePeriod: number;
  abilities: Record<string, BossAbilityStat>;
}

export const BOSS_WEAPON_STATS = {
  genghisKhan: {
    displayName: 'Genghis Khan',
    timePeriod: 1,
    abilities: {
      charge: { damage: 22, cooldownSeconds: 5.0, range: 26 },
      groundPound: { damage: 20, cooldownSeconds: 6.5, range: 6.5 },
      bow: { damage: 18, cooldownSeconds: 4.0, range: 100 },
      melee: { damage: 24, cooldownSeconds: 4.0, range: 3.8 },
    },
  },
  kingGeser: {
    displayName: 'King Geser',
    timePeriod: 1,
    abilities: {
      dash: { damage: 20, cooldownSeconds: 4.5, range: 30 },
      spear: { damage: 24, cooldownSeconds: 6.0, range: 120 },
      spearWave: { damage: 18, cooldownSeconds: 6.0, range: 120 },
      lightning: { damage: 18, cooldownSeconds: 8.5, range: 160 },
    },
  },
  jesus: {
    displayName: 'Jesus Christ',
    timePeriod: 1,
    abilities: {
      holySpire: { damage: 28, cooldownSeconds: 4.1, range: 180 },
      holyRay: { damage: 24, cooldownSeconds: 5.6, range: 240 },
      divineLight: { damage: 34, cooldownSeconds: 7.2, range: 220 },
    },
  },
  williamTheConquerer: {
    displayName: 'William the Conqueror',
    timePeriod: 2,
    abilities: {
      charge: { damage: 28, cooldownSeconds: 3.5, range: 35 },
      shieldBash: { damage: 14, cooldownSeconds: 3.5, range: 5 },
      shockwave: { damage: 22, cooldownSeconds: 8.0, range: 8 },
    },
  },
  joanOfArc: {
    displayName: 'Joan of Arc',
    timePeriod: 2,
    abilities: {
      fireDash: { damage: 20, cooldownSeconds: 4.5, range: 28 },
      fireStrike: { damage: 22, cooldownSeconds: 6.0, range: 120 },
      fireRain: { damage: 18, cooldownSeconds: 8.0, range: 160 },
    },
  },
  baybars: {
    displayName: 'Sultan Baybars',
    timePeriod: 3,
    abilities: {
      dash: { damage: 20, cooldownSeconds: 4.5, range: 40 },
      arrow: { damage: 12, cooldownSeconds: 3.5, range: 30 },
      dustStorm: { damage: 10, cooldownSeconds: 9.0, range: 15 },
      spike: { damage: 16, cooldownSeconds: 6.0, range: 40 },
    },
  },
  caesar: {
    displayName: 'Julius Caesar',
    timePeriod: 3,
    abilities: {
      fireDash: { damage: 20, cooldownSeconds: 4.5, range: 20 },
      build: { damage: 25, cooldownSeconds: 6.0, range: 30 },
    },
  },
  wingedHussarBoss: {
    displayName: 'Winged Hussar Hoard',
    timePeriod: 3,
    abilities: {
      hoardCharge: { damage: 25, cooldownSeconds: 6.0, range: 45 },
      rayStorm: { damage: 18, cooldownSeconds: 8.0, range: 45 },
    },
  },
  georgeWashington: {
    displayName: 'George Washington',
    timePeriod: 4,
    abilities: {
      // Rebalanced down from 50/45/40/35/30 so no single shot deletes half the player bar.
      libertyStrike: { damage: 36, cooldownSeconds: 6.0, range: 40 },
      monument: { damage: 30, cooldownSeconds: 7.5, range: 60 },
      charge: { damage: 26, cooldownSeconds: 6.0, range: 50 },
      valleyForge: { damage: 32, cooldownSeconds: 9.0, range: 55 },
      cannon: { damage: 38, cooldownSeconds: 8.0, range: 80 },
    },
  },
  napoleon: {
    displayName: 'Napoleon Bonaparte',
    timePeriod: 4,
    abilities: {
      cannonade: { damage: 26, cooldownSeconds: 5.5, range: 120 },
      cavalry: { damage: 20, cooldownSeconds: 4.5, range: 28 },
      decree: { damage: 22, cooldownSeconds: 7.0, range: 160 },
    },
  },
  uncleSam: {
    displayName: 'Uncle Sam',
    timePeriod: 4,
    abilities: {
      // Rebalanced down from 20 dmg / 1.0s (20 DPS) and 30 dmg / 2.0s (15 DPS).
      dash: { damage: 22, cooldownSeconds: 2.8, range: 35 },
      fireball: { damage: 18, cooldownSeconds: 3.2, range: 100 },
      groundSlam: { damage: 30, cooldownSeconds: 4.0, range: 100 },
    },
  },
  kingGeorgeIII: {
    displayName: 'King George III',
    timePeriod: 5,
    abilities: {
      volley: { damage: 25, cooldownSeconds: 5.0, range: 55 },
      strike: { damage: 30, cooldownSeconds: 7.0, range: 50 },
      dash: { damage: 35, cooldownSeconds: 3.5, range: 30 },
    },
  },
  lenin: {
    displayName: 'Lenin',
    timePeriod: 5,
    abilities: {
      hammer: { damage: 18, cooldownSeconds: 3.8, range: 20 },
      sickle: { damage: 15, cooldownSeconds: 3.8, range: 20 },
      redSoldier: { damage: 12, cooldownSeconds: 7.0, range: 25 },
    },
  },
  nineTailedFox: {
    displayName: 'Nine Tailed Fox',
    timePeriod: 6,
    abilities: {
      foxFire: { damage: 14, cooldownSeconds: 4.0, range: 20 },
      tailSwipe: { damage: 18, cooldownSeconds: 3.0, range: 5.5 },
      spiritDash: { damage: 12, cooldownSeconds: 5.0, range: 20 },
      illusion: { damage: 10, cooldownSeconds: 7.0, range: 20 },
    },
  },
  vietnamDragonKing: {
    displayName: 'Vietnam Dragon King',
    timePeriod: 6,
    abilities: {
      waterBeam: { damage: 22, cooldownSeconds: 4.5, range: 30 },
      dash: { damage: 18, cooldownSeconds: 4.0, range: 22 },
      thunder: { damage: 20, cooldownSeconds: 6.0, range: 28 },
    },
  },
  cainAndAbel: {
    displayName: 'Cain & Abel',
    timePeriod: 6,
    abilities: {
      cleave: { damage: 20, cooldownSeconds: 3.5, range: 4.5 },
      jump: { damage: 16, cooldownSeconds: 8.0, range: 20 },
      shadowDash: { damage: 10, cooldownSeconds: 8.0, range: 20 },
      lightning: { damage: 18, cooldownSeconds: 5.0, range: 25 },
      aerial: { damage: 8, cooldownSeconds: 4.0, range: 20 },
    },
  },
  binLadin: {
    displayName: 'Bin Ladin',
    timePeriod: 7,
    abilities: {
      ambush: { damage: 10, cooldownSeconds: 8.0, range: 25 },
      ied: { damage: 20, cooldownSeconds: 6.5, range: 18 },
      ak: { damage: 18, cooldownSeconds: 3.0, range: 35 },
      bomber: { damage: 28, cooldownSeconds: 11.0, range: 30 },
    },
  },
  stalin: {
    displayName: 'Stalin',
    timePeriod: 7,
    abilities: {
      // Rebalanced up from 10 dmg / 9s (1.1 DPS) and 8 dmg / 7s (1.14 DPS).
      surge: { damage: 22, cooldownSeconds: 5.0, range: 25 },
      curtain: { damage: 18, cooldownSeconds: 4.5, range: 18 },
    },
  },
  moses: {
    displayName: 'Moses',
    timePeriod: 7,
    abilities: {
      plague: { damage: 18, cooldownSeconds: 7.0, range: 18 },
      partingWave: { damage: 28, cooldownSeconds: 6.0, range: 30 },
      staffStrike: { damage: 22, cooldownSeconds: 4.0, range: 28 },
      manna: { damage: 14, cooldownSeconds: 5.5, range: 25 },
    },
  },
  airLaden: {
    displayName: 'Air Ladin',
    timePeriod: 8,
    abilities: {
      // ambush.damage kept at 5 to preserve existing AirLadin unit contract; other abilities lifted.
      ambush: { damage: 5, cooldownSeconds: 10.0, range: 50 },
      ied: { damage: 20, cooldownSeconds: 6.5, range: 36 },
      ak: { damage: 18, cooldownSeconds: 3.0, range: 70 },
      bomber: { damage: 28, cooldownSeconds: 11.0, range: 60 },
    },
  },
  towerBoss: {
    displayName: 'Mrs. Bond-Lamberty',
    timePeriod: 8,
    abilities: {
      shockwave: { damage: 24, cooldownSeconds: 5.5, range: 115 },
      pillar: { damage: 30, cooldownSeconds: 7.5, range: 130 },
      gaze: { damage: 20, cooldownSeconds: 9.0, range: 170 },
      resonance: { damage: 16, cooldownSeconds: 13.0, range: 115 },
      meteor: { damage: 28, cooldownSeconds: 11.0, range: 160 },
      beam: { damage: 32, cooldownSeconds: 12.0, range: 180 },
      rift: { damage: 18, cooldownSeconds: 10.5, range: 130 },
    },
  },
} as const satisfies Record<string, BossWeaponEntry>;

export type BossWeaponId = keyof typeof BOSS_WEAPON_STATS;
