import { TROOP_WEAPON_STATS } from "./troopWeaponStats";
import type { Entity, RenderComponent, StandardMaterial } from "playcanvas";
import { RangedTroop } from "./rangedTroop";

export class IdfSoldier extends RangedTroop {
    constructor(id: number, model: Entity) {
        super(id, model, {
            ...TROOP_WEAPON_STATS.idfSoldier,
            entityName: "IDF rifleman",
            detectionRange: 120,
            projectileName: "rifle round",
            tracerScale: [0.05, 0.05, 0.85],
            tracerColor: [1, 0.78, 0.42],
            firstShotStaggerSeconds: 2,
        });
        model.name = "IDF rifleman";
        // Reuse the modern infantry mesh without changing other maps' materials.
        for (const render of model.findComponents("render") as RenderComponent[]) {
            for (const mesh of render.meshInstances) {
                const material = (mesh.material as StandardMaterial).clone();
                material.diffuse.set(0.75, 0.79, 0.53);
                material.update();
                mesh.material = material;
            }
        }
    }
}
