import type { Entity } from "playcanvas";
import { RangedTroop, type RangedTroopConfig } from "./rangedTroop";

const ITALIAN_CONFIG: RangedTroopConfig = {
    entityName: "italian soldier",
    detectionRange: 40,
    projectileName: "italian bullet",
    tracerScale: [0.075, 0.075, 0.85],
    tracerColor: [1.0, 0.56, 0.18],
    emissiveIntensity: 3.8,
    meleeDamage: 16,
    meleeCooldownSeconds: 4.5,
    meleeWindupSeconds: 0.45,
    rangedRange: 30,
    rangedDamage: 12,
    rangedCooldownSeconds: 1.6,
    rangedProjectileSpeed: 70,
};

export class ItalianSoldier extends RangedTroop {
    constructor(id: number, modelEntity?: Entity) {
        super(id, modelEntity, ITALIAN_CONFIG);
    }
}
