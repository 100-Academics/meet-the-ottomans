import type { NpcSpawnPoint } from './sceneNpcSystem';

type Position = { x: number; z: number };

export class BossWaves {
    private readonly waves = new WeakMap<object, number>();
    private nextId = 10000;

    plan(boss: object, healthRatio: number, player: Position, origin: Position, type: string): NpcSpawnPoint[] {
        const wave = this.waves.get(boss) ?? 0;
        if (healthRatio <= 0 || wave >= 2 || healthRatio > (wave === 0 ? 0.7 : 0.35)) return [];
        this.waves.set(boss, wave + 1);

        // Approach from the boss's side, close enough to threaten a distant sniper.
        const heading = Math.atan2(origin.z - player.z, origin.x - player.x);
        const angles = wave === 0 ? [-0.65, 0.65] : [-1, 0, 1];
        return angles.map(angle => ({
            id: this.nextId++,
            team: 'foe',
            type,
            x: player.x + 20 * Math.cos(heading + angle),
            z: player.z + 20 * Math.sin(heading + angle),
            maxHealth: 80,
        }));
    }
}
