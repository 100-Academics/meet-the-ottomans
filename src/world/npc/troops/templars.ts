import type { Entity } from "playcanvas";
import { SwordTroop, type SwordTroopConfig } from "./swordTroop";
import { TROOP_WEAPON_STATS } from "./troopWeaponStats";

const stats = TROOP_WEAPON_STATS.templar;

const TEMPLAR_CONFIG: SwordTroopConfig = {
    entityName: "templar",
    swordRange: stats.swordRange,
    swordDamage: stats.swordDamage,
    aiAttackCooldown: stats.aiAttackCooldown,
    profileAttackCooldown: stats.profileAttackCooldown,
    arcColor: [0.82, 0.92, 1.0],
    arcAccentColor: [0.32, 0.62, 1.0],
};

export class Templar extends SwordTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, TEMPLAR_CONFIG);
    }
}
