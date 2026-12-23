# Weapon Balancing Guide

Use this repeatable workflow whenever adjusting player weapons, enemy troop
attacks, boss abilities, or battle health pools.

## 1. Single-source-of-truth config files

Edit stats **only** in these three files (runtime classes import directly from
them so audits never drift from gameplay):

| Surface | Config file |
|---|---|
| Player weapons (`Sword`, `Gun`, `Bow`, `Musket`) + player max HP / midair bonus | `src/player/weapon/weaponLoadout.ts` |
| Enemy troops (12 troop types: ranged, melee, Mongol, Polish Hussar) | `src/world/npc/troops/troopWeaponStats.ts` |
| Bosses (all 21 bosses' ability damage, cooldown, range) | `src/world/npc/bosses/bossWeaponStats.ts` |
| Cross-battle pacing targets (KPI) | `src/util/killingPowerIndex.ts` |

## 2. Balance analyzer & CLI

Run the balance audit after any stat change:

```sh
npm run balance            # Print player, troop, boss, and battle KPI tables
npm run balance -- --check # Exit non-zero if any entry is out of band
```

`src/util/weaponBalance.ts` checks:

1. **Player weapons** (read from live `createWeaponForSlot(1..4)` instances):
   - Role target bands (`sustainedDps`, `alphaStrike`, `range`).
   - **Pareto non-dominance**: fails if any ranged weapon is strictly worse than
     another weapon in its era pool across sustained DPS, burst DPS, alpha strike,
     range, and hitscan reliability (the check that catches weak outliers like
     the old 65-dmg / 1.2s / 90-range Musket).
   - **Bow charge incentive**: fails if low-charge tap-spam beats full-draw DPS.
2. **Enemy troops** (vs 100 HP player):
   - Per-role `primaryDps`, `maxSingleHit`, single-unit TTK floor, 5-troop squad
     TTK floor (respecting `squadSharedCooldown` for Mongols), and melee backup
     DPS cap on ranged troops.
3. **Bosses** (vs 100 HP player):
   - Era-tiered `maxSingleHit` caps (`35` for P1–P3, `40` for P4–P8),
     `maxAbilityDps <= 12.0`, `maxAbilityDps >= 4.0`, and average ability DPS
     within `[2.2, 8.0]`.
4. **Battle KPIs**:
   - Every battle within `±5%` of its `TIME_PERIOD_TARGET_KPI`.

## 3. Deterministic tuning helpers

`src/util/weaponBalance.ts` exports two pure math helpers:

- `suggestDamageForTargetDps(targetDps, cooldownSeconds)` — exact rounded hit
  damage to hit a target sustained DPS at a given cooldown.
- `suggestBattleHealthScale(currentKpi, targetKpi)` — multiplier for troop/boss
  HP when player `maxWeaponDps` shifts.

## 4. Automated test guardrail

`tests/unit/util/weaponBalance.test.ts` runs `evaluateAllWeaponBalance()` in
Vitest so unbalanced edits fail `npm test` automatically.
