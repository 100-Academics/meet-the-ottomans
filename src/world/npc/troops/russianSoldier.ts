import type { Entity } from "playcanvas";
import { RangedTroop, type RangedTroopConfig } from "./rangedTroop";

const RUSSIAN_CONFIG: RangedTroopConfig = {
    entityName: "russian soldier",
    detectionRange: Number.MAX_VALUE,
    projectileName: "russian bullet",
    tracerScale: [0.07, 0.07, 0.9],
    tracerColor: [1.0, 0.36, 0.22],
};

export class RussianSoldier extends RangedTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, RUSSIAN_CONFIG);
    }
}
