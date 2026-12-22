import type { Entity } from "playcanvas";
import { RangedTroop, type RangedTroopConfig } from "./rangedTroop";

const HUNTING_RIFLE_CONFIG: RangedTroopConfig = {
    entityName: "hunting rifle dude",
    detectionRange: 200,
    projectileName: "hunting rifle bullet",
    tracerScale: [0.07, 0.07, 0.95],
    tracerColor: [1.0, 0.78, 0.28],
    rangedRange: 30,
    rangedDamage: 12,
    rangedCooldownSeconds: 0.5,
    rangedProjectileSpeed: 70,
};

export class HuntingRifleDude extends RangedTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, HUNTING_RIFLE_CONFIG);
    }
}
