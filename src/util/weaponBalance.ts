/**
 * Weapon Balance Analyzer — unified, repeatable method for balancing BOTH
 * player weapons and enemy weapons (troops + bosses) alongside battle KPIs.
 *
 * Every metric is computed directly from the single-source-of-truth configs:
 *   - Player loadout:  `src/player/weapon/weaponLoadout.ts` + live Weapon instances
 *   - Enemy troops:    `src/world/npc/troops/troopWeaponStats.ts`
 *   - Enemy bosses:    `src/world/npc/bosses/bossWeaponStats.ts`
 *   - Battle pacing:   `src/util/killingPowerIndex.ts`
 *
 * Workflow when tuning a weapon:
 *   1. Edit stats in the single-source-of-truth file above.
 *   2. Run `npm run balance` to inspect DPS, alpha strike, TTK, dominance, and KPIs.
 *   3. Run `npm run balance -- --check` (or `npm test`) to verify every target band.
 *   4. If player max DPS changed, adjust `TIME_PERIOD_TARGET_KPI` or troop/boss HP
 *      using `suggestBattleHealthScale()`.
 */
import { Bow } from '../player/weapon/bow';
import { Gun } from '../player/weapon/gun';
import {
  createWeaponForSlot,
  DEFAULT_WEAPON_STATS,
  PLAYER_COMBAT_CONSTANTS,
  type WeaponSlot,
} from '../player/weapon/weaponLoadout';
import {
  BOSS_WEAPON_STATS,
  type BossWeaponId,
} from '../world/npc/bosses/bossWeaponStats';
import {
  TROOP_WEAPON_STATS,
  type TroopWeaponId,
} from '../world/npc/troops/troopWeaponStats';
import {
  computeAllBattleKpis,
  DEFAULT_TROOP_HEALTH,
  type BattleKpiReport,
} from './killingPowerIndex';

export type BalanceStatus = 'pass' | 'fail';

export interface PlayerWeaponTargetBand {
  role: string;
  sustainedDps: [number, number];
  alphaStrike: [number, number];
  range: [number, number];
  /** True for close-range cleave weapons whose value includes AoE/sustain. */
  isCleaveSustain?: boolean;
  /** True for weapons with instant hitscan delivery. */
  isHitscan: boolean;
  /** Weapons in Periods 1-3 are compared against each other for Pareto dominance. */
  availableInEarlyEras: boolean;
}

export const PLAYER_WEAPON_TARGETS: Record<WeaponSlot, PlayerWeaponTargetBand> = {
  1: {
    role: 'melee-cleave',
    sustainedDps: [60, 95],
    alphaStrike: [25, 45],
    range: [4.5, 7.5],
    isCleaveSustain: true,
    isHitscan: true,
    availableInEarlyEras: true,
  },
  2: {
    role: 'rapid-hitscan',
    sustainedDps: [120, 155],
    alphaStrike: [10, 18],
    range: [500, 1200],
    isHitscan: true,
    availableInEarlyEras: false,
  },
  3: {
    role: 'precision-arc',
    sustainedDps: [95, 125],
    alphaStrike: [85, 125],
    range: [500, 1200],
    isHitscan: false,
    availableInEarlyEras: true,
  },
  4: {
    role: 'heavy-hitscan',
    sustainedDps: [105, 130],
    alphaStrike: [115, 165],
    range: [180, 350],
    isHitscan: true,
    availableInEarlyEras: true,
  },
};

export interface TroopRoleTargetBand {
  primaryDps: [number, number];
  maxSingleHit: number;
  minTtkPlayerSeconds: number;
  minSquad5TtkSeconds: number;
  meleeFallbackMaxDps: number;
}

export const TROOP_ROLE_TARGETS: Record<string, TroopRoleTargetBand> = {
  'ranged-line': {
    primaryDps: [5.5, 9.0],
    maxSingleHit: 18,
    minTtkPlayerSeconds: 10.0,
    minSquad5TtkSeconds: 2.0,
    meleeFallbackMaxDps: 8.5,
  },
  'ranged-marksman': {
    primaryDps: [7.0, 10.5],
    maxSingleHit: 18,
    minTtkPlayerSeconds: 9.0,
    minSquad5TtkSeconds: 1.8,
    meleeFallbackMaxDps: 8.5,
  },
  'melee-light': {
    primaryDps: [6.5, 10.5],
    maxSingleHit: 14,
    minTtkPlayerSeconds: 9.0,
    minSquad5TtkSeconds: 1.8,
    meleeFallbackMaxDps: 10.5,
  },
  'melee-heavy': {
    primaryDps: [9.0, 13.0],
    maxSingleHit: 18,
    minTtkPlayerSeconds: 7.5,
    minSquad5TtkSeconds: 1.5,
    meleeFallbackMaxDps: 13.0,
  },
  'squad-skirmisher': {
    primaryDps: [6.0, 10.0],
    maxSingleHit: 12,
    minTtkPlayerSeconds: 10.0,
    minSquad5TtkSeconds: 10.0, // Shared group cooldown keeps squad DPS equal to 1x.
    meleeFallbackMaxDps: 10.0,
  },
  'cavalry-charger': {
    primaryDps: [6.0, 10.5],
    maxSingleHit: 18,
    minTtkPlayerSeconds: 9.0,
    minSquad5TtkSeconds: 1.8,
    meleeFallbackMaxDps: 10.5,
  },
};

export interface BossTierTargetBand {
  maxSingleHit: [number, number];
  maxAbilityDps: number;
  minPrimaryAbilityDps: number;
  minAvgAbilityDps: number;
  maxAvgAbilityDps: number;
}

export function getBossTierTarget(timePeriod: number): BossTierTargetBand {
  if (timePeriod <= 3) {
    return {
      maxSingleHit: [15, 35],
      maxAbilityDps: 12.0,
      minPrimaryAbilityDps: 4.0,
      minAvgAbilityDps: 2.2,
      maxAvgAbilityDps: 8.0,
    };
  }
  return {
    maxSingleHit: [18, 40],
    maxAbilityDps: 12.0,
    minPrimaryAbilityDps: 4.0,
    minAvgAbilityDps: 2.2,
    maxAvgAbilityDps: 8.0,
  };
}

export interface PlayerWeaponBalanceReport {
  slot: WeaponSlot;
  name: string;
  role: string;
  damage: number;
  alphaStrike: number;
  range: number;
  cycleSeconds: number;
  burstDps: number;
  sustainedDps: number;
  fullChargeDps?: number;
  shotsToKillTroop: number;
  ttkTroopSeconds: number;
  ttkBoss1000Seconds: number;
  hasHeat: boolean;
  hasCleave: boolean;
  isHitscan: boolean;
  winsOn: string[];
  dominatedBy: string[];
  status: BalanceStatus;
  issues: string[];
}

export interface EnemyTroopBalanceReport {
  id: TroopWeaponId;
  displayName: string;
  kind: string;
  role: string;
  primaryDps: number;
  rangedDps: number;
  meleeDps: number;
  maxSingleHit: number;
  range: number;
  squadSharedCooldown: boolean;
  hitsToKillPlayer: number;
  singleTtkPlayerSeconds: number;
  squad5TtkSeconds: number;
  status: BalanceStatus;
  issues: string[];
}

export interface BossAbilityReport {
  name: string;
  damage: number;
  cooldownSeconds: number;
  dps: number;
  range: number;
  hitsToKillPlayer: number;
}

export interface BossBalanceReport {
  id: BossWeaponId;
  displayName: string;
  timePeriod: number;
  abilityCount: number;
  maxSingleHit: number;
  maxAbilityDps: number;
  avgAbilityDps: number;
  hitsToKillPlayerMin: number;
  abilities: BossAbilityReport[];
  status: BalanceStatus;
  issues: string[];
}

export interface WeaponBalanceAudit {
  playerWeapons: PlayerWeaponBalanceReport[];
  enemyTroops: EnemyTroopBalanceReport[];
  bosses: BossBalanceReport[];
  battleKpis: BattleKpiReport[];
  kpiFailures: string[];
  passed: boolean;
  failCount: number;
  issues: string[];
}

const REFERENCE_BOSS_HEALTH = 1000;
const EPS = 1e-6;

function inRange(value: number, [min, max]: [number, number]): boolean {
  return value + EPS >= min && value - EPS <= max;
}

function computeShotTtk(hp: number, alphaDamage: number, cycleSeconds: number): { shots: number; ttkSeconds: number } {
  const safeAlpha = Math.max(1, alphaDamage);
  const shots = Math.ceil(hp / safeAlpha);
  return {
    shots,
    ttkSeconds: (shots - 1) * cycleSeconds,
  };
}

/**
 * Evaluate all 4 player weapon slots from live instantiated Weapon objects
 * and check both target bands and Pareto non-dominance.
 */
export function evaluatePlayerWeapons(): PlayerWeaponBalanceReport[] {
  const slots: WeaponSlot[] = [1, 2, 3, 4];
  const reports: PlayerWeaponBalanceReport[] = slots.map((slot) => {
    const weapon = createWeaponForSlot(slot);
    const target = PLAYER_WEAPON_TARGETS[slot];
    const damage = weapon.getDamage();
    const range = weapon.getRange();
    const sustainedDps = weapon.getMaxDps();
    let alphaStrike = damage;
    let cycleSeconds = Math.max(0.05, weapon.getCooldownSeconds());
    let burstDps = sustainedDps;
    let fullChargeDps: number | undefined;
    let hasHeat = false;

    if (weapon instanceof Bow) {
      alphaStrike = weapon.getChargeDamage(1);
      cycleSeconds = (weapon.getMaxChargeMs() + weapon.getNockCooldownMs()) / 1000;
      fullChargeDps = weapon.getFullChargeDps();
      burstDps = Math.max(sustainedDps, fullChargeDps);
    } else if (weapon instanceof Gun) {
      burstDps = weapon.getBurstDps();
      hasHeat = weapon.getHeatPerShot() > 0;
    }

    const { shots: shotsToKillTroop, ttkSeconds: ttkTroopSeconds } = computeShotTtk(
      DEFAULT_TROOP_HEALTH,
      alphaStrike,
      cycleSeconds,
    );
    const ttkBoss1000Seconds = REFERENCE_BOSS_HEALTH / Math.max(0.0001, sustainedDps);

    const issues: string[] = [];
    if (!inRange(sustainedDps, target.sustainedDps)) {
      issues.push(
        `sustained DPS ${sustainedDps.toFixed(1)} outside [${target.sustainedDps[0]}, ${target.sustainedDps[1]}]`,
      );
    }
    if (!inRange(alphaStrike, target.alphaStrike)) {
      issues.push(
        `alpha strike ${alphaStrike} outside [${target.alphaStrike[0]}, ${target.alphaStrike[1]}]`,
      );
    }
    if (!inRange(range, target.range)) {
      issues.push(`range ${range} outside [${target.range[0]}, ${target.range[1]}]`);
    }

    return {
      slot,
      name: weapon.getName(),
      role: target.role,
      damage,
      alphaStrike,
      range,
      cycleSeconds,
      burstDps,
      sustainedDps,
      ...(fullChargeDps !== undefined ? { fullChargeDps } : {}),
      shotsToKillTroop,
      ttkTroopSeconds,
      ttkBoss1000Seconds,
      hasHeat,
      hasCleave: !!target.isCleaveSustain,
      isHitscan: target.isHitscan,
      winsOn: [],
      dominatedBy: [],
      status: 'pass' as BalanceStatus,
      issues,
    };
  });

  // Compute unique strengths & strict Pareto dominance across comparable ranged weapons
  // (cleave/heal Sword always has its unique melee sustain + AoE advantage).
  const maxSustained = Math.max(...reports.map((r) => r.sustainedDps));
  const maxBurst = Math.max(...reports.map((r) => r.burstDps));
  const maxAlpha = Math.max(...reports.map((r) => r.alphaStrike));
  const maxRange = Math.max(...reports.map((r) => r.range));

  for (const r of reports) {
    if (r.hasCleave) {
      r.winsOn.push('cleave', `heal(+${DEFAULT_WEAPON_STATS.sword.killHealAmount})`);
    }
    if (r.sustainedDps + EPS >= maxSustained) r.winsOn.push('sustainedDPS');
    if (r.burstDps + EPS >= maxBurst) r.winsOn.push('burstDPS');
    if (r.alphaStrike + EPS >= maxAlpha) r.winsOn.push('alphaStrike');
    if (r.range + EPS >= maxRange) r.winsOn.push('range');

    const rTarget = PLAYER_WEAPON_TARGETS[r.slot];
    if (!r.hasCleave) {
      for (const other of reports) {
        if (other === r) continue;
        // An early-era weapon must not be dominated by another early-era weapon,
        // and no ranged weapon may be strictly worse on every combat axis (incl. hitscan vs arc).
        const otherTarget = PLAYER_WEAPON_TARGETS[other.slot];
        if (rTarget.availableInEarlyEras && !otherTarget.availableInEarlyEras) {
          continue;
        }
        const noWorse =
          other.sustainedDps + EPS >= r.sustainedDps &&
          other.burstDps + EPS >= r.burstDps &&
          other.alphaStrike + EPS >= r.alphaStrike &&
          other.range + EPS >= r.range &&
          (other.isHitscan || !r.isHitscan);
        const strictlyBetter =
          other.sustainedDps > r.sustainedDps + EPS ||
          other.burstDps > r.burstDps + EPS ||
          other.alphaStrike > r.alphaStrike + EPS ||
          other.range > r.range + EPS ||
          (other.isHitscan && !r.isHitscan);
        if (noWorse && strictlyBetter) {
          r.dominatedBy.push(other.name);
        }
      }
      if (r.dominatedBy.length > 0) {
        r.issues.push(`strictly dominated by ${r.dominatedBy.join(', ')}`);
      }
    }

    // Ensure Bow full-draw actually rewards charging over low-charge tap-spam.
    if (r.slot === 3 && r.fullChargeDps !== undefined && r.sustainedDps > r.fullChargeDps + 0.5) {
      r.issues.push(
        `tap-spam DPS (${r.sustainedDps.toFixed(1)}) beats full-charge DPS (${r.fullChargeDps.toFixed(1)})`,
      );
    }

    r.status = r.issues.length === 0 ? 'pass' : 'fail';
  }

  return reports;
}

/**
 * Evaluate all enemy troops directly from `TROOP_WEAPON_STATS`.
 */
export function evaluateEnemyTroops(): EnemyTroopBalanceReport[] {
  const playerHp = PLAYER_COMBAT_CONSTANTS.maxHealth;
  const entries = Object.entries(TROOP_WEAPON_STATS) as Array<
    [TroopWeaponId, (typeof TROOP_WEAPON_STATS)[TroopWeaponId]]
  >;

  return entries.map(([id, cfg]) => {
    let rangedDps = 0;
    let meleeDps = 0;
    let primaryDps = 0;
    let maxSingleHit = 0;
    let range = 0;
    let squadSharedCooldown = false;

    if (cfg.kind === 'ranged') {
      rangedDps = cfg.rangedDamage / Math.max(0.05, cfg.rangedCooldownSeconds);
      meleeDps = cfg.meleeDamage / Math.max(0.05, cfg.meleeCooldownSeconds);
      primaryDps = rangedDps;
      maxSingleHit = Math.max(cfg.rangedDamage, cfg.meleeDamage);
      range = cfg.rangedRange;
    } else if (cfg.kind === 'melee') {
      meleeDps = cfg.swordDamage / Math.max(0.05, cfg.profileAttackCooldown);
      primaryDps = meleeDps;
      maxSingleHit = cfg.swordDamage;
      range = cfg.swordRange;
    } else if (cfg.kind === 'skirmisher') {
      rangedDps = cfg.rangedAttackDamage / Math.max(0.05, cfg.rangedAttackCooldown);
      primaryDps = rangedDps;
      maxSingleHit = cfg.rangedAttackDamage;
      range = cfg.rangedAttackRange;
      squadSharedCooldown = cfg.squadSharedCooldown;
    } else {
      const chargeDps = cfg.chargeDamage / Math.max(0.05, cfg.chargeCooldownSeconds);
      meleeDps = cfg.meleeDamage / Math.max(0.05, cfg.meleeCooldownSeconds);
      rangedDps = chargeDps;
      primaryDps = Math.max(chargeDps, meleeDps);
      maxSingleHit = Math.max(cfg.chargeDamage, cfg.meleeDamage);
      range = cfg.chargeRange;
    }

    const singleTtkPlayerSeconds = playerHp / Math.max(0.0001, primaryDps);
    const squad5Dps = squadSharedCooldown ? primaryDps : primaryDps * 5;
    const squad5TtkSeconds = playerHp / Math.max(0.0001, squad5Dps);
    const hitsToKillPlayer = Math.ceil(playerHp / Math.max(1, maxSingleHit));

    const band = TROOP_ROLE_TARGETS[cfg.role];
    const issues: string[] = [];
    if (!band) {
      issues.push(`missing target band for role "${cfg.role}"`);
    } else {
      if (!inRange(primaryDps, band.primaryDps)) {
        issues.push(`primary DPS ${primaryDps.toFixed(2)} outside [${band.primaryDps[0]}, ${band.primaryDps[1]}]`);
      }
      if (maxSingleHit > band.maxSingleHit) {
        issues.push(`max hit ${maxSingleHit} exceeds cap ${band.maxSingleHit}`);
      }
      if (singleTtkPlayerSeconds + EPS < band.minTtkPlayerSeconds) {
        issues.push(`single TTK ${singleTtkPlayerSeconds.toFixed(1)}s below ${band.minTtkPlayerSeconds.toFixed(1)}s`);
      }
      if (squad5TtkSeconds + EPS < band.minSquad5TtkSeconds) {
        issues.push(`5-troop TTK ${squad5TtkSeconds.toFixed(2)}s below ${band.minSquad5TtkSeconds.toFixed(2)}s`);
      }
      if (meleeDps > band.meleeFallbackMaxDps + EPS) {
        issues.push(`melee DPS ${meleeDps.toFixed(2)} exceeds cap ${band.meleeFallbackMaxDps}`);
      }
    }

    return {
      id,
      displayName: cfg.displayName,
      kind: cfg.kind,
      role: cfg.role,
      primaryDps,
      rangedDps,
      meleeDps,
      maxSingleHit,
      range,
      squadSharedCooldown,
      hitsToKillPlayer,
      singleTtkPlayerSeconds,
      squad5TtkSeconds,
      status: issues.length === 0 ? 'pass' : 'fail',
      issues,
    };
  });
}

/**
 * Evaluate all bosses directly from `BOSS_WEAPON_STATS`.
 */
export function evaluateBosses(): BossBalanceReport[] {
  const playerHp = PLAYER_COMBAT_CONSTANTS.maxHealth;
  const entries = Object.entries(BOSS_WEAPON_STATS) as Array<
    [BossWeaponId, (typeof BOSS_WEAPON_STATS)[BossWeaponId]]
  >;

  return entries.map(([id, cfg]) => {
    const abilities: BossAbilityReport[] = Object.entries(cfg.abilities).map(([name, stat]) => ({
      name,
      damage: stat.damage,
      cooldownSeconds: stat.cooldownSeconds,
      dps: stat.damage / Math.max(0.05, stat.cooldownSeconds),
      range: stat.range,
      hitsToKillPlayer: Math.ceil(playerHp / Math.max(1, stat.damage)),
    }));

    const maxSingleHit = Math.max(...abilities.map((a) => a.damage));
    const maxAbilityDps = Math.max(...abilities.map((a) => a.dps));
    const avgAbilityDps = abilities.reduce((sum, a) => sum + a.dps, 0) / Math.max(1, abilities.length);
    const hitsToKillPlayerMin = Math.ceil(playerHp / Math.max(1, maxSingleHit));

    const band = getBossTierTarget(cfg.timePeriod);
    const issues: string[] = [];
    if (!inRange(maxSingleHit, band.maxSingleHit)) {
      issues.push(
        `max hit ${maxSingleHit} outside [${band.maxSingleHit[0]}, ${band.maxSingleHit[1]}]`,
      );
    }
    if (maxAbilityDps > band.maxAbilityDps + EPS) {
      issues.push(`max ability DPS ${maxAbilityDps.toFixed(2)} exceeds ${band.maxAbilityDps.toFixed(1)}`);
    }
    if (maxAbilityDps + EPS < band.minPrimaryAbilityDps) {
      issues.push(`max ability DPS ${maxAbilityDps.toFixed(2)} below ${band.minPrimaryAbilityDps.toFixed(1)}`);
    }
    if (avgAbilityDps + EPS < band.minAvgAbilityDps || avgAbilityDps > band.maxAvgAbilityDps + EPS) {
      issues.push(
        `avg ability DPS ${avgAbilityDps.toFixed(2)} outside [${band.minAvgAbilityDps}, ${band.maxAvgAbilityDps}]`,
      );
    }

    return {
      id,
      displayName: cfg.displayName,
      timePeriod: cfg.timePeriod,
      abilityCount: abilities.length,
      maxSingleHit,
      maxAbilityDps,
      avgAbilityDps,
      hitsToKillPlayerMin,
      abilities,
      status: issues.length === 0 ? 'pass' : 'fail',
      issues,
    };
  });
}

/** Deterministic helper to calculate damage needed to hit a target DPS. */
export function suggestDamageForTargetDps(targetDps: number, cooldownSeconds: number): number {
  return Math.max(1, Math.round(targetDps * Math.max(0.05, cooldownSeconds)));
}

/** Deterministic helper to rescale battle HP when max weapon DPS changes. */
export function suggestBattleHealthScale(currentKpi: number, targetKpi: number): number {
  if (!Number.isFinite(currentKpi) || currentKpi <= 0 || !Number.isFinite(targetKpi) || targetKpi <= 0) {
    return 1;
  }
  return targetKpi / currentKpi;
}

export function evaluateAllWeaponBalance(kpiMaxDeviationPct = 5): WeaponBalanceAudit {
  const playerWeapons = evaluatePlayerWeapons();
  const enemyTroops = evaluateEnemyTroops();
  const bosses = evaluateBosses();
  const battleKpis = computeAllBattleKpis();

  const issues: string[] = [];
  for (const w of playerWeapons) {
    for (const issue of w.issues) issues.push(`[Player:${w.name}] ${issue}`);
  }
  for (const t of enemyTroops) {
    for (const issue of t.issues) issues.push(`[Troop:${t.displayName}] ${issue}`);
  }
  for (const b of bosses) {
    for (const issue of b.issues) issues.push(`[Boss:${b.displayName}] ${issue}`);
  }

  const kpiFailures: string[] = [];
  for (const k of battleKpis) {
    const dev = Math.abs(k.deviationPct ?? 0);
    if (dev > kpiMaxDeviationPct) {
      const msg = `[KPI:${k.name}] KPI=${k.kpi.toFixed(2)} target=${k.targetKpi?.toFixed(2)} (${(k.deviationPct ?? 0).toFixed(1)}%)`;
      kpiFailures.push(msg);
      issues.push(msg);
    }
  }

  return {
    playerWeapons,
    enemyTroops,
    bosses,
    battleKpis,
    kpiFailures,
    passed: issues.length === 0,
    failCount: issues.length,
    issues,
  };
}

function pad(val: string | number, width: number, right = false): string {
  const s = String(val);
  return right ? s.padStart(width) : s.padEnd(width);
}

export function formatWeaponBalanceReport(audit: WeaponBalanceAudit): string {
  const lines: string[] = [];

  lines.push('=== PLAYER WEAPONS ===');
  lines.push(
    [
      pad('Slot', 4),
      pad('Name', 8),
      pad('Role', 15),
      pad('Alpha', 6, true),
      pad('Range', 6, true),
      pad('Cycle', 6, true),
      pad('Burst', 6, true),
      pad('Sust.', 6, true),
      pad('TTK100', 7, true),
      pad('TTK1k', 6, true),
      pad('Status', 6),
      'Wins / Notes',
    ].join('  '),
  );
  for (const w of audit.playerWeapons) {
    const note = w.issues.length > 0 ? w.issues.join('; ') : w.winsOn.join(', ');
    lines.push(
      [
        pad(w.slot, 4),
        pad(w.name, 8),
        pad(w.role, 15),
        pad(w.alphaStrike, 6, true),
        pad(w.range, 6, true),
        pad(`${w.cycleSeconds.toFixed(2)}s`, 6, true),
        pad(w.burstDps.toFixed(1), 6, true),
        pad(w.sustainedDps.toFixed(1), 6, true),
        pad(w.ttkTroopSeconds === 0 ? '1-shot' : `${w.ttkTroopSeconds.toFixed(2)}s`, 7, true),
        pad(`${w.ttkBoss1000Seconds.toFixed(1)}s`, 6, true),
        pad(w.status.toUpperCase(), 6),
        note,
      ].join('  '),
    );
  }

  lines.push('');
  lines.push('=== ENEMY TROOPS (vs 100 HP player) ===');
  lines.push(
    [
      pad('Troop', 24),
      pad('Role', 17),
      pad('MaxHit', 6, true),
      pad('PriDPS', 6, true),
      pad('MelDPS', 6, true),
      pad('Range', 5, true),
      pad('1xTTK', 6, true),
      pad('5xTTK', 6, true),
      pad('Status', 6),
      'Notes',
    ].join('  '),
  );
  for (const t of audit.enemyTroops) {
    const note = t.issues.length > 0
      ? t.issues.join('; ')
      : t.squadSharedCooldown ? 'shared squad CD' : '';
    lines.push(
      [
        pad(t.displayName, 24),
        pad(t.role, 17),
        pad(t.maxSingleHit, 6, true),
        pad(t.primaryDps.toFixed(2), 6, true),
        pad(t.meleeDps.toFixed(2), 6, true),
        pad(t.range, 5, true),
        pad(`${t.singleTtkPlayerSeconds.toFixed(1)}s`, 6, true),
        pad(`${t.squad5TtkSeconds.toFixed(2)}s`, 6, true),
        pad(t.status.toUpperCase(), 6),
        note,
      ].join('  '),
    );
  }

  lines.push('');
  lines.push('=== BOSSES (vs 100 HP player) ===');
  lines.push(
    [
      pad('Boss', 22),
      pad('P', 2),
      pad('Abil', 4, true),
      pad('MaxHit', 6, true),
      pad('MaxDPS', 6, true),
      pad('AvgDPS', 6, true),
      pad('MinHTK', 6, true),
      pad('Status', 6),
      'Notes',
    ].join('  '),
  );
  for (const b of audit.bosses) {
    lines.push(
      [
        pad(b.displayName, 22),
        pad(b.timePeriod, 2),
        pad(b.abilityCount, 4, true),
        pad(b.maxSingleHit, 6, true),
        pad(b.maxAbilityDps.toFixed(2), 6, true),
        pad(b.avgAbilityDps.toFixed(2), 6, true),
        pad(b.hitsToKillPlayerMin, 6, true),
        pad(b.status.toUpperCase(), 6),
        b.issues.join('; '),
      ].join('  '),
    );
  }

  lines.push('');
  lines.push('=== BATTLE KPIs ===');
  lines.push(
    [
      pad('Battle', 32),
      pad('P', 2),
      pad('BestWpn', 8),
      pad('MaxDPS', 6, true),
      pad('KPI', 6, true),
      pad('Target', 6, true),
      pad('Dev%', 7, true),
      pad('Status', 6),
    ].join('  '),
  );
  for (const k of audit.battleKpis) {
    const dev = k.deviationPct ?? 0;
    const status = Math.abs(dev) <= 5 ? 'PASS' : 'FAIL';
    lines.push(
      [
        pad(k.name, 32),
        pad(k.timePeriod, 2),
        pad(k.bestWeaponName, 8),
        pad(k.maxWeaponDps.toFixed(1), 6, true),
        pad(k.kpi.toFixed(2), 6, true),
        pad((k.targetKpi ?? 0).toFixed(2), 6, true),
        pad(`${dev >= 0 ? '+' : ''}${dev.toFixed(1)}%`, 7, true),
        pad(status, 6),
      ].join('  '),
    );
  }

  lines.push('');
  if (audit.passed) {
    lines.push('RESULT: PASS — All player weapons, enemy troops, bosses, and battle KPIs are within target bands.');
  } else {
    lines.push(`RESULT: FAIL — ${audit.failCount} issue(s) found:`);
    for (const issue of audit.issues) {
      lines.push(`  - ${issue}`);
    }
  }

  return lines.join('\n');
}
