import type { Entity } from "playcanvas";
import { SwordTroop, type SwordTroopConfig } from "./swordTroop";

const TEMPLAR_CONFIG: SwordTroopConfig = {
    entityName: "templar",
    swordRange: 4,
    swordDamage: 18,
    aiAttackCooldown: 3,
    profileAttackCooldown: 0.9,
    arcColor: [0.82, 0.92, 1.0],
    arcAccentColor: [0.32, 0.62, 1.0],
};

export class Templar extends SwordTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, TEMPLAR_CONFIG);
    }
}
