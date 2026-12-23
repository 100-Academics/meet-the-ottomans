import { Weapon } from './weapon';

export class Sword extends Weapon {

    constructor(range: number = 1.5, damage: number = 25, cooldownSeconds: number = 0.4) {
        super('Sword', damage, range);
        // Swing cooldown so a held/spammed click can't deal damage every frame.
        this.cooldownSeconds = cooldownSeconds;
    }

}