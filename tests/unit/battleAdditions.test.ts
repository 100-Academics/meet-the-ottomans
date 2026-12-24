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

it('trades reach for damage when switching from spear to axe', () => {
  const spear = createWeaponForSlot(5);
  const axe = createWeaponForSlot(6);
  expect(spear.getRange()).toBeGreaterThan(axe.getRange());
  expect(axe.getDamage()).toBeGreaterThan(spear.getDamage());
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
