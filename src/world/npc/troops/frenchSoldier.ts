import type { Entity } from "playcanvas";
import { RangedTroop, type RangedTroopConfig } from "./rangedTroop";

const FRENCH_CONFIG: RangedTroopConfig = {
    entityName: "french soldier",
    detectionRange: 200,
    projectileName: "french bullet",
    tracerScale: [0.075, 0.075, 0.85],
    tracerColor: [1.0, 0.62, 0.22],
    emissiveIntensity: 3.8,
    // French troops chase the player even when out of detection range.
    chasePlayerWhenUntargeted: true,
};

export class FrenchSoldier extends RangedTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, FRENCH_CONFIG);
    }
}
