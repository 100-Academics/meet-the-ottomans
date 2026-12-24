/**
 * Killing Power Index (KPI) — cross-battle pacing & difficulty metric.
 *
 * Formula:
 *   totalEnemyHealth = enemyCount * averageEnemyHealth
 *                    = sum(troopHealth) + sum(bossHealth)
 *   maxWeaponDps     = max(weapon.getMaxDps() for weapon in availableWeapons)
 *   areaFactor       = (mapAreaM2 / REFERENCE_MAP_AREA_M2) ** MAP_AREA_EXPONENT
 *   KPI              = (totalEnemyHealth / maxWeaponDps) * areaFactor
 *
 * Why map area uses a fractional exponent (0.25):
 *   Raw square meters vary ~19x between the smallest (0.96M m^2) and largest
 *   (18.86M m^2) battlefield GLBs, while traversal distance scales with sqrt(A)
 *   (~4.4x) and enemies cluster around spawn center. Using (A / A_ref)^0.25
 *   rewards bigger maps with meaningfully higher KPI (~2.1x across extremes)
 *   without inflating small-map HP to absurd levels.
 *
 * Why weapon strength uses max DPS:
 *   Each weapon overrides `getMaxDps()` to report true optimal sustained
 *   single-target DPS (e.g., barrel-heat simulation on Gun, full-draw/nock
 *   cycle on Bow, damage/cooldown on Sword & Musket). Measuring true max
 *   achievable DPS prevents hidden DPS outliers from skewing battle balance.
 *   Use `src/util/weaponBalance.ts` (`npm run balance`) alongside KPI to audit
 *   weapon-to-weapon balance for both players and enemies.
 */
import { createWeaponForSlot, type WeaponSlot } from '../player/weapon/weaponLoadout';
import type { NpcSpawnPoint } from '../world/npc/sceneNpcSystem';
import {
  ABIREY_HALEV_BOSS_SPAWN_POINT,
  ABIREY_HALEV_NPC_SPAWN_POINTS,
  AGINCOURT_BOSS_SPAWN_POINT,
  AGINCOURT_NPC_SPAWN_POINTS,
  AIN_JALUT_BOSS_SPAWN_POINT,
  AIN_JALUT_NPC_SPAWN_POINTS,
  ANACONDA_BOSS_SPAWN_POINT,
  ANACONDA_NPC_SPAWN_POINTS,
  ARNON_BOSS_SPAWN_POINT,
  ARNON_NPC_SPAWN_POINTS,
  CHOSIN_RESERVOIR_BOSS_SPAWN_POINT,
  CHOSIN_RESERVOIR_NPC_SPAWN_POINTS,
  CONSTANTINOPLE_BOSS_SPAWN_POINT,
  CONSTANTINOPLE_NPC_SPAWN_POINTS,
  GALLIPOLI_BOSS_SPAWN_POINT,
  GALLIPOLI_NPC_SPAWN_POINTS,
  GETTYSBURG_BOSS_SPAWN_POINT,
  GETTYSBURG_NPC_SPAWN_POINTS,
  KYIV_BOSS_SPAWN_POINT,
  KYIV_NPC_SPAWN_POINTS,
  LEGNICA_BOSS_SPAWN_POINT,
  LEGNICA_NPC_SPAWN_POINTS,
  NORTHWOOD_HIGH_AIR_LADIN_SPAWN_POINT,
  NORTHWOOD_HIGH_TOWER_SPAWN_POINT,
  ORLEANS_BOSS_MAX_HEALTH,
  ORLEANS_NPC_SPAWN_POINTS,
  PAVIA_BOSS_SPAWN_POINT,
  PAVIA_NPC_SPAWN_POINTS,
  RIDANIYA_BOSS_SPAWN_POINT,
  RIDANIYA_NPC_SPAWN_POINTS,
  SAIGON_BOSS_SPAWN_POINT,
  SAIGON_NPC_SPAWN_POINTS,
  STALINGRAD_BOSS_SPAWN_POINT,
  STALINGRAD_NPC_SPAWN_POINTS,
  THREE_EMPERORS_BOSS_SPAWN_POINT,
  THREE_EMPERORS_NPC_SPAWN_POINTS,
  VERDUN_BOSS_SPAWN_POINT,
  VERDUN_NPC_SPAWN_POINTS,
  VIENNA_BOSS_SPAWN_POINT,
  VIENNA_NPC_SPAWN_POINTS,
  YORKTOWN_BOSS_SPAWN_POINT,
  YORKTOWN_NPC_SPAWN_POINTS,
} from '../world/npc/sceneNpcPresets';

export const DEFAULT_TROOP_HEALTH = 100;
export const DEFAULT_BOSS_HEALTH = 500;

/** Median battlefield footprint (2000m x 2000m = 4,000,000 m^2). */
export const REFERENCE_MAP_AREA_M2 = 4_000_000;

/** Exponent applied to (mapAreaM2 / REFERENCE_MAP_AREA_M2). */
export const MAP_AREA_EXPONENT = 0.25;

/**
 * Target KPI per time period so all battles within an era share pacing/difficulty.
 * Calibrated to the balanced player weapon DPS curve (Musket 116.7 DPS in P1-P3,
 * heat-simulated Gun ~126.7 DPS in P4-P8; no Bow tap-spam exploit).
 */
export const TIME_PERIOD_TARGET_KPI: Record<number, number> = {
  1: 47.8, // 1200-1300 (50-60 spread troops + scaled bosses)
  2: 58.0, // 1400-1500 (70 spread troops + scaled bosses)
  3: 63.5, // 1500-1700 (55-65 spread troops + scaled bosses)
  4: 69.6, // 1700-1900 (65-70 spread troops + scaled bosses)
  5: 71.6, // 1900-1945 (55-75 spread troops + scaled bosses)
  6: 79.6, // 1945-2000 (55-70 spread troops + scaled bosses)
  7: 92.1, // 2000-2026 (65-80 spread troops + scaled bosses)
  8: 120.7, // ∞ (Northwood High School secret boss rush)
};

export interface BattleKpiSpec {
  name: string;
  timePeriod: number;
  /** Battlefield GLB path relative to `src/assets`, or null for procedural arenas. */
  groundGlbPath: string | null;
  /** Measured horizontal footprint in square meters (dx * dz). */
  mapAreaM2: number;
  /** Weapon slots reachable in this battle. */
  availableWeaponSlots: WeaponSlot[];
  troopSpawns: NpcSpawnPoint[];
  bossSpawns: Array<{ maxHealth?: number }>;
}

export interface KpiInput {
  enemyCount: number;
  averageEnemyHealth: number;
  maxWeaponDps: number;
  mapAreaM2: number;
  targetKpi?: number;
  areaExponent?: number;
  referenceAreaM2?: number;
}

export interface KpiResult {
  enemyCount: number;
  averageEnemyHealth: number;
  totalEnemyHealth: number;
  maxWeaponDps: number;
  rawCombatSeconds: number;
  mapAreaM2: number;
  areaFactor: number;
  kpi: number;
  targetKpi?: number;
  deviationPct?: number;
}

export interface BattleKpiReport extends KpiResult {
  name: string;
  timePeriod: number;
  troopCount: number;
  bossCount: number;
  bestWeaponName: string;
  weaponDpsByName: Record<string, number>;
}

export function computeMapAreaFactor(
  mapAreaM2: number,
  referenceAreaM2: number = REFERENCE_MAP_AREA_M2,
  exponent: number = MAP_AREA_EXPONENT,
): number {
  const safeArea = Math.max(1, mapAreaM2);
  const safeRef = Math.max(1, referenceAreaM2);
  return Math.pow(safeArea / safeRef, exponent);
}

export function computeKillingPowerIndex(input: KpiInput): KpiResult {
  const enemyCount = Math.max(0, input.enemyCount);
  const averageEnemyHealth = Math.max(0, input.averageEnemyHealth);
  const totalEnemyHealth = enemyCount * averageEnemyHealth;
  const maxWeaponDps = Math.max(0.0001, input.maxWeaponDps);
  const rawCombatSeconds = totalEnemyHealth / maxWeaponDps;
  const areaFactor = computeMapAreaFactor(
    input.mapAreaM2,
    input.referenceAreaM2,
    input.areaExponent,
  );
  const kpi = rawCombatSeconds * areaFactor;
  const targetKpi = input.targetKpi;
  const deviationPct =
    targetKpi !== undefined && targetKpi > 0
      ? ((kpi - targetKpi) / targetKpi) * 100
      : undefined;

  return {
    enemyCount,
    averageEnemyHealth,
    totalEnemyHealth,
    maxWeaponDps,
    rawCombatSeconds,
    mapAreaM2: input.mapAreaM2,
    areaFactor,
    kpi,
    targetKpi,
    deviationPct,
  };
}

/**
 * Battlefield footprints measured directly from the GLB scene-graph bounds
 * (`dx * dz` in world meters at scene scale 1). Northwood High uses a custom
 * 400x400 floor expanding to 800x800 in Phase 2 (640,000 m^2).
 */
export const BATTLE_KPI_SPECS: BattleKpiSpec[] = [
  // Period 1 (1200-1300)
  {
    name: 'Battle of Legnica',
    timePeriod: 1,
    groundGlbPath: 'world/battlefields/legnica.glb',
    mapAreaM2: 964_032,
    availableWeaponSlots: [1, 3, 4],
    troopSpawns: LEGNICA_NPC_SPAWN_POINTS,
    bossSpawns: LEGNICA_BOSS_SPAWN_POINT,
  },
  {
    name: 'Battle of Ain Jalut',
    timePeriod: 1,
    groundGlbPath: 'world/battlefields/AinJalut.glb',
    mapAreaM2: 3_972_982,
    availableWeaponSlots: [1, 3, 4],
    troopSpawns: AIN_JALUT_NPC_SPAWN_POINTS,
    bossSpawns: AIN_JALUT_BOSS_SPAWN_POINT,
  },
  {
    name: 'Siege of Constantinople',
    timePeriod: 1,
    groundGlbPath: 'world/battlefields/Constantinople.glb',
    mapAreaM2: 18_859_859,
    availableWeaponSlots: [1, 3, 4],
    troopSpawns: CONSTANTINOPLE_NPC_SPAWN_POINTS,
    bossSpawns: CONSTANTINOPLE_BOSS_SPAWN_POINT,
  },
  // Period 2 (1400-1500)
  {
    name: 'Battle of Agincourt',
    timePeriod: 2,
    groundGlbPath: 'world/battlefields/Agincourt.glb',
    mapAreaM2: 16_826_749,
    availableWeaponSlots: [1, 3, 4],
    troopSpawns: AGINCOURT_NPC_SPAWN_POINTS,
    bossSpawns: AGINCOURT_BOSS_SPAWN_POINT,
  },
  {
    name: 'Siege of Orléans',
    timePeriod: 2,
    groundGlbPath: 'world/battlefields/Orleans.glb',
    mapAreaM2: 16_609_074,
    availableWeaponSlots: [1, 3, 4],
    troopSpawns: ORLEANS_NPC_SPAWN_POINTS,
    bossSpawns: [{ maxHealth: ORLEANS_BOSS_MAX_HEALTH }],
  },
  // Period 3 (1500-1700)
  {
    name: 'Battle of Ridaniya',
    timePeriod: 3,
    groundGlbPath: 'world/battlefields/Ridaniya.glb',
    mapAreaM2: 3_972_982,
    availableWeaponSlots: [1, 3, 4],
    troopSpawns: RIDANIYA_NPC_SPAWN_POINTS,
    bossSpawns: RIDANIYA_BOSS_SPAWN_POINT,
  },
  {
    name: 'Battle of Pavia (Italian Wars)',
    timePeriod: 3,
    groundGlbPath: 'world/battlefields/Pavia.glb',
    mapAreaM2: 993_246,
    availableWeaponSlots: [1, 3, 4],
    troopSpawns: PAVIA_NPC_SPAWN_POINTS,
    bossSpawns: PAVIA_BOSS_SPAWN_POINT,
  },
  {
    name: 'Siege of Vienna',
    timePeriod: 3,
    groundGlbPath: 'world/battlefields/Vienna.glb',
    mapAreaM2: 1_026_121,
    availableWeaponSlots: [1, 3, 4],
    troopSpawns: VIENNA_NPC_SPAWN_POINTS,
    bossSpawns: VIENNA_BOSS_SPAWN_POINT,
  },
  // Period 4 (1700-1900)
  {
    name: 'Battle of Yorktown',
    timePeriod: 4,
    groundGlbPath: 'world/battlefields/Yorktown.glb',
    mapAreaM2: 3_972_983,
    availableWeaponSlots: [1, 2, 3, 4],
    troopSpawns: YORKTOWN_NPC_SPAWN_POINTS,
    bossSpawns: YORKTOWN_BOSS_SPAWN_POINT,
  },
  {
    name: 'Battle of Three Emperors',
    timePeriod: 4,
    groundGlbPath: 'world/battlefields/Austerlitz.glb',
    mapAreaM2: 16_165_774,
    availableWeaponSlots: [1, 2, 3, 4],
    troopSpawns: THREE_EMPERORS_NPC_SPAWN_POINTS,
    bossSpawns: THREE_EMPERORS_BOSS_SPAWN_POINT,
  },
  {
    name: 'Battle of Gettysburg',
    timePeriod: 4,
    groundGlbPath: 'world/battlefields/Gettysburg.glb',
    mapAreaM2: 3_972_982,
    availableWeaponSlots: [1, 2, 3, 4],
    troopSpawns: GETTYSBURG_NPC_SPAWN_POINTS,
    bossSpawns: GETTYSBURG_BOSS_SPAWN_POINT,
  },
  // Period 5 (1900-1945)
  {
    name: 'Battle of Verdun',
    timePeriod: 5,
    groundGlbPath: 'world/battlefields/Verdun.glb',
    mapAreaM2: 2_278_622,
    availableWeaponSlots: [1, 2, 3, 4],
    troopSpawns: VERDUN_NPC_SPAWN_POINTS,
    bossSpawns: VERDUN_BOSS_SPAWN_POINT,
  },
  {
    name: 'Battle of Gallipoli',
    timePeriod: 5,
    groundGlbPath: 'world/battlefields/Gallipoli.glb',
    mapAreaM2: 993_246,
    availableWeaponSlots: [1, 2, 3, 4],
    troopSpawns: GALLIPOLI_NPC_SPAWN_POINTS,
    bossSpawns: GALLIPOLI_BOSS_SPAWN_POINT,
  },
  {
    name: 'Battle of Stalingrad',
    timePeriod: 5,
    groundGlbPath: 'world/battlefields/Stalingrad.glb',
    mapAreaM2: 18_264_776,
    availableWeaponSlots: [1, 2, 3, 4],
    troopSpawns: STALINGRAD_NPC_SPAWN_POINTS,
    bossSpawns: STALINGRAD_BOSS_SPAWN_POINT,
  },
  // Period 6 (1945-2000)
  {
    name: 'Battle of Chosin Reservoir',
    timePeriod: 6,
    groundGlbPath: 'world/battlefields/ChosinResevoir.glb',
    mapAreaM2: 3_774_333,
    availableWeaponSlots: [1, 2, 3, 4],
    troopSpawns: CHOSIN_RESERVOIR_NPC_SPAWN_POINTS,
    bossSpawns: CHOSIN_RESERVOIR_BOSS_SPAWN_POINT,
  },
  {
    name: 'Fall of Saigon',
    timePeriod: 6,
    groundGlbPath: 'world/battlefields/Saigon.glb',
    mapAreaM2: 1_262_046,
    availableWeaponSlots: [1, 2, 3, 4],
    troopSpawns: SAIGON_NPC_SPAWN_POINTS,
    bossSpawns: SAIGON_BOSS_SPAWN_POINT,
  },
  {
    name: 'Operation Abirey-Halev',
    timePeriod: 6,
    groundGlbPath: 'world/battlefields/Suez.glb',
    mapAreaM2: 1_156_839,
    availableWeaponSlots: [1, 2, 3, 4],
    troopSpawns: ABIREY_HALEV_NPC_SPAWN_POINTS,
    bossSpawns: ABIREY_HALEV_BOSS_SPAWN_POINT,
  },
  // Period 7 (2000-2026)
  {
    name: 'Operation Anaconda',
    timePeriod: 7,
    groundGlbPath: 'world/battlefields/Shahikot.glb',
    mapAreaM2: 3_972_983,
    availableWeaponSlots: [1, 2, 3, 4],
    troopSpawns: ANACONDA_NPC_SPAWN_POINTS,
    bossSpawns: ANACONDA_BOSS_SPAWN_POINT,
  },
  {
    name: 'Battle of Kyiv',
    timePeriod: 7,
    groundGlbPath: 'world/battlefields/Kyiv.glb',
    mapAreaM2: 18_437_372,
    availableWeaponSlots: [1, 2, 3, 4],
    troopSpawns: KYIV_NPC_SPAWN_POINTS,
    bossSpawns: KYIV_BOSS_SPAWN_POINT,
  },
  {
    name: 'Operation Arnon',
    timePeriod: 7,
    groundGlbPath: 'world/battlefields/Arnon.glb',
    mapAreaM2: 4_089_835,
    availableWeaponSlots: [1, 2, 3, 4],
    troopSpawns: ARNON_NPC_SPAWN_POINTS,
    bossSpawns: ARNON_BOSS_SPAWN_POINT,
  },
  // Period 8 (∞ secret boss rush)
  {
    name: 'Northwood High School',
    timePeriod: 8,
    groundGlbPath: null,
    mapAreaM2: 640_000,
    availableWeaponSlots: [1, 2, 3, 4],
    troopSpawns: [],
    bossSpawns: [...NORTHWOOD_HIGH_AIR_LADIN_SPAWN_POINT, ...NORTHWOOD_HIGH_TOWER_SPAWN_POINT],
  },
];

export function evaluateWeaponMaxDps(slots: WeaponSlot[]): {
  maxWeaponDps: number;
  bestWeaponName: string;
  weaponDpsByName: Record<string, number>;
} {
  let maxWeaponDps = 0;
  let bestWeaponName = 'None';
  const weaponDpsByName: Record<string, number> = {};

  for (const slot of slots) {
    const weapon = createWeaponForSlot(slot);
    const dps = weapon.getMaxDps();
    weaponDpsByName[weapon.getName()] = dps;
    if (dps > maxWeaponDps) {
      maxWeaponDps = dps;
      bestWeaponName = weapon.getName();
    }
  }

  return { maxWeaponDps, bestWeaponName, weaponDpsByName };
}

export function computeBattleKpi(spec: BattleKpiSpec): BattleKpiReport {
  const troopHp = spec.troopSpawns.reduce(
    (sum, spawn) => sum + (spawn.maxHealth ?? DEFAULT_TROOP_HEALTH),
    0,
  );
  const bossHp = spec.bossSpawns.reduce(
    (sum, spawn) => sum + (spawn.maxHealth ?? DEFAULT_BOSS_HEALTH),
    0,
  );
  const enemyCount = spec.troopSpawns.length + spec.bossSpawns.length;
  const averageEnemyHealth = enemyCount > 0 ? (troopHp + bossHp) / enemyCount : 0;
  const { maxWeaponDps, bestWeaponName, weaponDpsByName } = evaluateWeaponMaxDps(
    spec.availableWeaponSlots,
  );
  const targetKpi = TIME_PERIOD_TARGET_KPI[spec.timePeriod];
  const result = computeKillingPowerIndex({
    enemyCount,
    averageEnemyHealth,
    maxWeaponDps,
    mapAreaM2: spec.mapAreaM2,
    targetKpi,
  });

  return {
    ...result,
    name: spec.name,
    timePeriod: spec.timePeriod,
    troopCount: spec.troopSpawns.length,
    bossCount: spec.bossSpawns.length,
    bestWeaponName,
    weaponDpsByName,
  };
}

export function computeAllBattleKpis(): BattleKpiReport[] {
  return BATTLE_KPI_SPECS.map((spec) => computeBattleKpi(spec));
}
