import { Weapon } from './weapon';

export class Sword extends Weapon {

    readonly halfCone: number;

    constructor(range: number = 1.5, damage: number = 25, cooldownSeconds: number = 0.4, name = 'Sword', halfCone = 35) {
        super(name, damage, range);
        this.halfCone = halfCone;
        // Swing cooldown so a held/spammed click can't deal damage every frame.
        this.cooldownSeconds = cooldownSeconds;
    }

}