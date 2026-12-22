import { describe, it, expect } from 'vitest';
import { Entity } from 'playcanvas';
import { Bow } from '@/player/weapon/bow';
import { Gun } from '@/player/weapon/gun';
import { Sword } from '@/player/weapon/sword';
import { createWeaponForSlot } from '@/player/weapon/weaponLoadout';
import {
  BATTLE_KPI_SPECS,
  TIME_PERIOD_TARGET_KPI,
  computeAllBattleKpis,
  computeKillingPowerIndex,
  computeMapAreaFactor,
} from '@/util/killingPowerIndex';
import { npc } from '@/world/npc/npc';

describe('Weapon max DPS calculations', () => {
  it('calculates Bow max DPS from close-range rapid spam instead of full charge alone', () => {
    const bow = createWeaponForSlot(3) as Bow;
    const fullChargeDps = bow.getFullChargeDps();
    const maxDps = bow.getMaxDps();

    // 50 base * 1.7 full charge / 0.7s = ~121.4 DPS, while rapid ~42 dmg / 0.2s = 210 DPS.
    expect(fullChargeDps).toBeCloseTo(85 / 0.7, 2);
    expect(maxDps).toBeGreaterThan(fullChargeDps);
    expect(maxDps).toBeCloseTo(210, 1);
  });

  it('accounts for barrel heat and overheat lockout on the modern Gun', () => {
    const gun = createWeaponForSlot(2) as Gun;
    const burstDps = gun.getBurstDps();
    const sustainedMaxDps = gun.getMaxDps();

    expect(burstDps).toBeCloseTo(200, 1);
    expect(sustainedMaxDps).toBeLessThan(burstDps);
    expect(sustainedMaxDps).toBeGreaterThan(90);
    expect(sustainedMaxDps).toBeLessThan(120);
  });

  it('computes exact single-target DPS for Sword and Musket', () => {
    const sword = createWeaponForSlot(1) as Sword;
    const musket = createWeaponForSlot(4) as Gun;

    expect(sword.getMaxDps()).toBeCloseTo(62.5, 2);
    expect(musket.getMaxDps()).toBeCloseTo(65 / 1.2, 2);
  });
});

describe('Killing Power Index formula', () => {
  it('scales linearly with enemy count * average health and inversely with max weapon DPS', () => {
    const base = computeKillingPowerIndex({
      enemyCount: 10,
      averageEnemyHealth: 100,
      maxWeaponDps: 100,
      mapAreaM2: 4_000_000,
    });
    const doubleHp = computeKillingPowerIndex({
      enemyCount: 20,
      averageEnemyHealth: 100,
      maxWeaponDps: 100,
      mapAreaM2: 4_000_000,
    });
    const doubleDps = computeKillingPowerIndex({
      enemyCount: 10,
      averageEnemyHealth: 100,
      maxWeaponDps: 200,
      mapAreaM2: 4_000_000,
    });

    expect(base.areaFactor).toBeCloseTo(1, 5);
    expect(base.kpi).toBeCloseTo(10, 5);
    expect(doubleHp.kpi).toBeCloseTo(base.kpi * 2, 5);
    expect(doubleDps.kpi).toBeCloseTo(base.kpi / 2, 5);
  });

  it('factors map square meters into KPI so larger battlefields have higher KPI', () => {
    const small = computeMapAreaFactor(1_000_000);
    const reference = computeMapAreaFactor(4_000_000);
    const large = computeMapAreaFactor(16_000_000);

    expect(small).toBeLessThan(reference);
    expect(large).toBeGreaterThan(reference);
    expect(reference).toBeCloseTo(1, 5);
  });

  it('keeps every Period 1-7 battle within 5% of its time period target KPI', () => {
    const reports = computeAllBattleKpis();
    expect(reports.length).toBe(BATTLE_KPI_SPECS.length);

    for (const report of reports) {
      const target = TIME_PERIOD_TARGET_KPI[report.timePeriod];
      expect(report.targetKpi, report.name).toBe(target);
      expect(Math.abs(report.deviationPct ?? 0), `${report.name} KPI=${report.kpi.toFixed(2)} target=${target}`).toBeLessThanOrEqual(5);
    }
  });

  it('supports overriding NPC max health for preset-driven troop balancing', () => {
    const unit = new npc(1, 'foe', 100, new Entity('troop'));
    unit.setMaxHealth(65);
    expect(unit.getMaxHealth()).toBe(65);
    expect(unit.getHealth()).toBe(65);
  });
});
