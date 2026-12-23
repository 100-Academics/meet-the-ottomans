import { describe, it, expect } from 'vitest';
import { Entity } from 'playcanvas';
import { RussianSoldier } from '../../../src/world/npc/troops/russianSoldier';
import { ItalianSoldier } from '../../../src/world/npc/troops/italianSoldier';
import { KoreanSoldier } from '../../../src/world/npc/troops/koreanSoldier';
import { FrenchSoldier } from '../../../src/world/npc/troops/frenchSoldier';
import { HuntingRifleDude } from '../../../src/world/npc/troops/huntingRifleDude';
import { Templar } from '../../../src/world/npc/troops/templars';
import { Mamluk } from '../../../src/world/npc/troops/Mamluk';

// Expose the protected combat profile for assertion.
class ProfileProbe<T extends { getCombatProfile(): unknown }> {
  static profileOf(instance: T): Record<string, number> {
    return (instance as unknown as { getCombatProfile(): Record<string, number> }).getCombatProfile();
  }
}

describe('ranged troops (RangedTroop configs)', () => {
  it('RussianSoldier keeps its original tuning', () => {
    const soldier = new RussianSoldier(1, new Entity('test'));
    expect(soldier.getAttackDamage()).toBe(18);
    expect(ProfileProbe.profileOf(soldier)).toEqual({
      attackDamage: 18,
      attackRange: 2.3,
      attackCooldown: 5,
      detectionRange: Number.MAX_VALUE,
    });
  });

  it('ItalianSoldier keeps its distinct tuning', () => {
    const soldier = new ItalianSoldier(2, new Entity('test'));
    expect(ProfileProbe.profileOf(soldier)).toEqual({
      attackDamage: 16,
      attackRange: 2.3,
      attackCooldown: 4.5,
      detectionRange: 40,
    });
  });

  it('KoreanSoldier keeps balanced melee tuning and unbounded detection', () => {
    const soldier = new KoreanSoldier(3, new Entity('test'));
    expect(ProfileProbe.profileOf(soldier)).toEqual({
      attackDamage: 12,
      attackRange: 2.3,
      attackCooldown: 1.8,
      detectionRange: Number.MAX_VALUE,
    });
  });

  it('FrenchSoldier and HuntingRifleDude use their detection ranges', () => {
    expect(ProfileProbe.profileOf(new FrenchSoldier(4, new Entity('test'))).detectionRange).toBe(200);
    expect(ProfileProbe.profileOf(new HuntingRifleDude(5, new Entity('test'))).detectionRange).toBe(200);
  });

  it('defaults the entity name from config when no model entity is supplied', () => {
    expect(new RussianSoldier(6).getEntity().name).toBe('russian soldier');
    expect(new FrenchSoldier(7).getEntity().name).toBe('french soldier');
  });
});

describe('sword troops (SwordTroop configs)', () => {
  it('Templar keeps its balanced heavy sword stats and profile cooldown', () => {
    const templar = new Templar(1, new Entity('test'));
    expect(templar.getAttackDamage()).toBe(14);
    expect(ProfileProbe.profileOf(templar)).toEqual({
      attackDamage: 14,
      attackRange: 4,
      attackCooldown: 1.2,
      detectionRange: Number.MAX_VALUE,
    });
  });

  it('Mamluk keeps its balanced lighter sword and faster profile cooldown', () => {
    const mamluk = new Mamluk(2, new Entity('test'));
    expect(ProfileProbe.profileOf(mamluk)).toEqual({
      attackDamage: 9,
      attackRange: 4,
      attackCooldown: 1.1,
      detectionRange: Number.MAX_VALUE,
    });
  });
});
