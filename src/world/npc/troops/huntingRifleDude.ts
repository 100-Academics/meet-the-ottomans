import type { Entity } from "playcanvas";
import { RangedTroop, type RangedTroopConfig } from "./rangedTroop";
import { TROOP_WEAPON_STATS } from "./troopWeaponStats";

const stats = TROOP_WEAPON_STATS.huntingRifleDude;

const HUNTING_RIFLE_CONFIG: RangedTroopConfig = {
    entityName: "hunting rifle dude",
    detectionRange: 200,
    projectileName: "hunting rifle bullet",
    tracerScale: [0.07, 0.07, 0.95],
    tracerColor: [1.0, 0.78, 0.28],
    meleeRange: stats.meleeRange,
    meleeDamage: stats.meleeDamage,
    meleeCooldownSeconds: stats.meleeCooldownSeconds,
    meleeWindupSeconds: stats.meleeWindupSeconds,
    rangedRange: stats.rangedRange,
    rangedDamage: stats.rangedDamage,
    rangedCooldownSeconds: stats.rangedCooldownSeconds,
    rangedProjectileSpeed: stats.rangedProjectileSpeed,
};

export class HuntingRifleDude extends RangedTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, HUNTING_RIFLE_CONFIG);
    }
}
