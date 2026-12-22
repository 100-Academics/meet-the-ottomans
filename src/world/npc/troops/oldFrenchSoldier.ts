import type { Entity } from "playcanvas";
import { RangedTroop, type RangedTroopConfig } from "./rangedTroop";

const OLD_FRENCH_CONFIG: RangedTroopConfig = {
    entityName: "old french soldier",
    detectionRange: 200,
    projectileName: "old french bullet",
    tracerScale: [0.085, 0.085, 0.78],
    tracerColor: [1.0, 0.55, 0.2],
    emissiveIntensity: 3.6,
    // Old French troops chase the player even when out of detection range.
    chasePlayerWhenUntargeted: true,
};

export class OldFrenchSoldier extends RangedTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, OLD_FRENCH_CONFIG);
    }
}
