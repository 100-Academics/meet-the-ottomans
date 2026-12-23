import type { Entity } from "playcanvas";
import { SwordTroop, type SwordTroopConfig } from "./swordTroop";
import { TROOP_WEAPON_STATS } from "./troopWeaponStats";

const stats = TROOP_WEAPON_STATS.mamluk;

const MAMLUK_CONFIG: SwordTroopConfig = {
    entityName: "mamluk",
    swordRange: stats.swordRange,
    swordDamage: stats.swordDamage,
    aiAttackCooldown: stats.aiAttackCooldown,
    profileAttackCooldown: stats.profileAttackCooldown,
    arcColor: [1.0, 0.88, 0.42],
    arcAccentColor: [0.95, 0.48, 0.12],
};

export class Mamluk extends SwordTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, MAMLUK_CONFIG);
    }
}
