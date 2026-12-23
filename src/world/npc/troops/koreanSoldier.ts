import type { Entity } from "playcanvas";
import { RangedTroop, type RangedTroopConfig } from "./rangedTroop";
import { TROOP_WEAPON_STATS } from "./troopWeaponStats";

const stats = TROOP_WEAPON_STATS.koreanSoldier;

// Korean soldier — bolt-action rifleman. Chases the player from range and
// fires tracer projectiles in the mid-range band, then falls back to melee
// when the player closes distance. Shares the RangedTroop AI with the other
// gun troops; only the tuning below is Korean-specific.
const KOREAN_CONFIG: RangedTroopConfig = {
    entityName: "korean soldier",
    detectionRange: Number.MAX_VALUE,
    projectileName: "korean soldier bullet",
    tracerScale: [0.07, 0.07, 0.85],
    tracerColor: [1.0, 0.42, 0.22],
    emissiveIntensity: 4.0,
    meleeRange: stats.meleeRange,
    meleeDamage: stats.meleeDamage,
    meleeCooldownSeconds: stats.meleeCooldownSeconds,
    meleeWindupSeconds: stats.meleeWindupSeconds,
    rangedRange: stats.rangedRange,
    rangedDamage: stats.rangedDamage,
    rangedCooldownSeconds: stats.rangedCooldownSeconds,
    rangedProjectileSpeed: stats.rangedProjectileSpeed,
    // Spread the opening volley so a squad clustered at spawn doesn't
    // delete the player in one frame.
    firstShotStaggerSeconds: 4.0,
};

export class KoreanSoldier extends RangedTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, KOREAN_CONFIG);
    }
}
