import type { Entity } from "playcanvas";
import { RangedTroop, type RangedTroopConfig } from "./rangedTroop";
import { TROOP_WEAPON_STATS } from "./troopWeaponStats";

const stats = TROOP_WEAPON_STATS.italianSoldier;

const ITALIAN_CONFIG: RangedTroopConfig = {
    entityName: "italian soldier",
    detectionRange: 40,
    projectileName: "italian bullet",
    tracerScale: [0.075, 0.075, 0.85],
    tracerColor: [1.0, 0.56, 0.18],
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

export class ItalianSoldier extends RangedTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, ITALIAN_CONFIG);
    }
}
