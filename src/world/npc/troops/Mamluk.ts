import type { Entity } from "playcanvas";
import { SwordTroop, type SwordTroopConfig } from "./swordTroop";

const MAMLUK_CONFIG: SwordTroopConfig = {
    entityName: "mamluk",
    swordRange: 4,
    swordDamage: 6,
    aiAttackCooldown: 1.5,
    profileAttackCooldown: 1.2,
    arcColor: [1.0, 0.88, 0.42],
    arcAccentColor: [0.95, 0.48, 0.12],
};

export class Mamluk extends SwordTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, MAMLUK_CONFIG);
    }
}
