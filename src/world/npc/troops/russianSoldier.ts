import type { Entity } from "playcanvas";
import { RangedTroop, type RangedTroopConfig } from "./rangedTroop";
import { TROOP_WEAPON_STATS } from "./troopWeaponStats";

const stats = TROOP_WEAPON_STATS.russianSoldier;

const RUSSIAN_CONFIG: RangedTroopConfig = {
    entityName: "russian soldier",
    detectionRange: Number.MAX_VALUE,
    projectileName: "russian bullet",
    tracerScale: [0.07, 0.07, 0.9],
    tracerColor: [1.0, 0.36, 0.22],
    meleeRange: stats.meleeRange,
    meleeDamage: stats.meleeDamage,
    meleeCooldownSeconds: stats.meleeCooldownSeconds,
    meleeWindupSeconds: stats.meleeWindupSeconds,
    rangedRange: stats.rangedRange,
    rangedDamage: stats.rangedDamage,
    rangedCooldownSeconds: stats.rangedCooldownSeconds,
    rangedProjectileSpeed: stats.rangedProjectileSpeed,
};

export class RussianSoldier extends RangedTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, RUSSIAN_CONFIG);
    }
}
