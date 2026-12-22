import type { Entity } from "playcanvas";
import { RangedTroop, type RangedTroopConfig } from "./rangedTroop";

const AMERICAN_REVOLUTIONIST_CONFIG: RangedTroopConfig = {
    entityName: "american revolutionist",
    detectionRange: 70,
    projectileName: "revolutionist bullet",
    tracerScale: [0.075, 0.075, 0.85],
    tracerColor: [1.0, 0.68, 0.25],
    emissiveIntensity: 3.8,
};

export class AmericanRevolutionist extends RangedTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, AMERICAN_REVOLUTIONIST_CONFIG);
    }
}
