import { BossWaves } from '@/world/npc/bossWaves';
import { expect, it } from 'vitest';
import { BattleSkills } from '@/player/skills';
import { createWeaponForSlot } from '@/player/weapon/weaponLoadout';
import { ARNON_NPC_SPAWN_POINTS } from '@/world/npc/sceneNpcPresets';

it('spends one point per five kills and caps each branch at two', () => {
  const skills = new BattleSkills();
  expect(skills.train('guard')).toBe(false);
  for (let i = 0; i < 15; i++) skills.earnKill();
  expect(skills.train('guard')).toBe(true);
  expect(skills.train('guard')).toBe(true);
  expect(skills.train('guard')).toBe(false);
  expect(skills.train('assault')).toBe(true);
  expect(skills.points).toBe(0);
});

it('doubles long rifle damage while keeping its long range and slow reload', () => {
  const rifle = createWeaponForSlot(0);
  expect(rifle.getDamage()).toBe(170);
  expect(rifle.getCooldownSeconds()).toBe(1.6);
  expect(rifle.getMaxDps()).toBeCloseTo(170 / 1.6, 2);
  expect(rifle.getRange()).toBe(650);
});

it('spawns riflemen throughout Arnon', () => {
  expect(ARNON_NPC_SPAWN_POINTS).toHaveLength(65);
  expect(ARNON_NPC_SPAWN_POINTS.every(p => p.type === 'idfSoldier')).toBe(true);
});

it('restores levels, spent ranks and unspent points after reloading', () => {
  const skills = BattleSkills.load();
  for (let i = 0; i < 11; i++) skills.earnKill();
  skills.train('assault');
  const restored = BattleSkills.load();
  expect(restored.level).toBe(3);
  expect(restored.xp).toBe(220);
  expect(restored.assault).toBe(1);
  expect(restored.points).toBe(1);
  window.localStorage.removeItem('meetTheOttomans.skills.v1');
});

it('offers a fast sidearm and a slower long-range rifle', () => {
  const pistol = createWeaponForSlot(9);
  const rifle = createWeaponForSlot(0);
  expect(pistol.getName()).toBe('Flintlock');
  expect(rifle.getName()).toBe('Long Rifle');
  expect(pistol.getCooldownSeconds()).toBeLessThan(rifle.getCooldownSeconds());
  expect(pistol.getRange()).toBeLessThan(rifle.getRange());
  expect(pistol.getDamage()).toBeLessThan(rifle.getDamage());
});

it('calls two finite flank waves per boss with unique IDs and space for the player', () => {
  const waves = new BossWaves();
  const boss = {};
  const plan = (hp: number) => waves.plan(boss, hp, { x: 0, z: 0 }, { x: 100, z: 0 }, 'idfSoldier');
  expect(plan(1)).toHaveLength(0);
  const first = plan(0.7);
  expect(first).toHaveLength(2);
  expect(plan(0.6)).toHaveLength(0);
  const last = plan(0.35);
  expect(last).toHaveLength(3);
  expect(plan(0.1)).toHaveLength(0);
  const troops = [...first, ...last];
  expect(new Set(troops.map(p => p.id)).size).toBe(5);
  for (const p of troops) {
    expect(p.type).toBe('idfSoldier');
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(20);
    expect(p.x).toBeGreaterThan(0);
  }
});
