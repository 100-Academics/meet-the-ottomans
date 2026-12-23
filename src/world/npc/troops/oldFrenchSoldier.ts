import type { Entity } from "playcanvas";
import { RangedTroop, type RangedTroopConfig } from "./rangedTroop";
import { TROOP_WEAPON_STATS } from "./troopWeaponStats";

const stats = TROOP_WEAPON_STATS.oldFrenchSoldier;

const OLD_FRENCH_CONFIG: RangedTroopConfig = {
    entityName: "old french soldier",
    detectionRange: 200,
    projectileName: "old french bullet",
    tracerScale: [0.085, 0.085, 0.78],
    tracerColor: [1.0, 0.55, 0.2],
    emissiveIntensity: 3.6,
    meleeRange: stats.meleeRange,
    meleeDamage: stats.meleeDamage,
    meleeCooldownSeconds: stats.meleeCooldownSeconds,
    meleeWindupSeconds: stats.meleeWindupSeconds,
    rangedRange: stats.rangedRange,
    rangedDamage: stats.rangedDamage,
    rangedCooldownSeconds: stats.rangedCooldownSeconds,
    rangedProjectileSpeed: stats.rangedProjectileSpeed,
    // Old French troops chase the player even when out of detection range.
    chasePlayerWhenUntargeted: true,
};

export class OldFrenchSoldier extends RangedTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, OLD_FRENCH_CONFIG);
    }
}
