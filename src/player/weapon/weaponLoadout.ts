import { Bow } from './bow';
import { Gun } from './gun';
import { Sword } from './sword';
import type { Weapon } from './weapon';

export type WeaponSlot = 1 | 2 | 3 | 4;

/** Single source of truth for the player's default weapon loadout stats. */
export const DEFAULT_WEAPON_STATS = {
  sword: { range: 5.5, damage: 25 },
  gun: { damage: 50, range: 1000, ammo: 6 },
  bow: { damage: 50, range: 1000, arrows: 20, drawTimeMs: 250 },
  musket: { damage: 65, range: 90, ammo: 6, name: 'Musket', cooldownSeconds: 1.2 },
} as const;

export function createWeaponForSlot(slot: WeaponSlot): Weapon {
  if (slot === 1) {
    return new Sword(DEFAULT_WEAPON_STATS.sword.range, DEFAULT_WEAPON_STATS.sword.damage);
  }
  if (slot === 2) {
    return new Gun(
      DEFAULT_WEAPON_STATS.gun.damage,
      DEFAULT_WEAPON_STATS.gun.range,
      DEFAULT_WEAPON_STATS.gun.ammo,
    );
  }
  if (slot === 3) {
    return new Bow(
      DEFAULT_WEAPON_STATS.bow.damage,
      DEFAULT_WEAPON_STATS.bow.range,
      DEFAULT_WEAPON_STATS.bow.arrows,
      DEFAULT_WEAPON_STATS.bow.drawTimeMs,
    );
  }
  return new Gun(
    DEFAULT_WEAPON_STATS.musket.damage,
    DEFAULT_WEAPON_STATS.musket.range,
    DEFAULT_WEAPON_STATS.musket.ammo,
    DEFAULT_WEAPON_STATS.musket.name,
    DEFAULT_WEAPON_STATS.musket.cooldownSeconds,
  );
}
