import type { Entity } from "playcanvas";
import { RangedTroop, type RangedTroopConfig } from "./rangedTroop";
import { TROOP_WEAPON_STATS } from "./troopWeaponStats";

const stats = TROOP_WEAPON_STATS.americanRevolutionist;

const AMERICAN_REVOLUTIONIST_CONFIG: RangedTroopConfig = {
    entityName: "american revolutionist",
    detectionRange: 70,
    projectileName: "revolutionist bullet",
    tracerScale: [0.075, 0.075, 0.85],
    tracerColor: [1.0, 0.68, 0.25],
    emissiveIntensity: 3.8,
    meleeRange: stats.meleeRange,
    meleeDamage: stats.meleeDamage,
    meleeCooldownSeconds: stats.meleeCooldownSeconds,
    meleeWindupSeconds: stats.meleeWindupSeconds,
    rangedRange: stats.rangedRange,
    rangedDamage: stats.rangedDamage,
    rangedCooldownSeconds: stats.rangedCooldownSeconds,
    rangedProjectileSpeed: stats.rangedProjectileSpeed,
};

export class AmericanRevolutionist extends RangedTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, AMERICAN_REVOLUTIONIST_CONFIG);
    }
}
