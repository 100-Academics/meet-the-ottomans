import type { Entity } from "playcanvas";
import { RangedTroop, type RangedTroopConfig } from "./rangedTroop";

const UNION_CONFIG: RangedTroopConfig = {
    entityName: "union soldier",
    detectionRange: 70,
    projectileName: "union bullet",
    tracerScale: [0.08, 0.08, 0.85],
    tracerColor: [1.0, 0.72, 0.32],
    emissiveIntensity: 3.8,
};

export class UnionSoldier extends RangedTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, UNION_CONFIG);
    }
}
