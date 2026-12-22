import { Weapon } from './weapon';

export class Sword extends Weapon {

    constructor(range: number = 1.5, damage: number = 25) {
        super('Sword', damage, range);
        // Swing cooldown so a held/spammed click can't deal damage every frame.
        this.cooldownSeconds = 0.4;
    }

}