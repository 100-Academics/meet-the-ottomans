# Remaining Fixes & Features

Everything previously listed in `fix.md` is done. Remaining items:

1. **VFX overhaul & full coverage**
   - Go through and update all VFX to look good and ensure there is a VFX for everything (weapons, combat hits/kills/parries/headshots/reloads, projectiles, player movement/abilities, regular enemy attacks/telegraphs/deaths, boss attacks/telegraphs/deaths, environment/ambient effects, pickups/healing, etc.).

2. **Killing Power Index (KPI) & time-period balancing**
   - Define a Killing Power Index based on `(enemyCount * enemyHealth) / maxWeaponDps`, with map area (square meters) factored into the formula so all levels inside a given time period sit around a target value (theoretically similar length/difficulty).
   - Calculate weapon strength using **max DPS** (e.g. for the bow, charging only gives ~2x damage, so close-range rapid spamming ~40 damage repeatedly is its true max DPS).

3. ~~**Bug: hitting any enemy lights up all enemies**~~ (Fixed)
   - Root cause: PlayCanvas container instantiation shares `StandardMaterial` references across every instance of a GLB asset. Cloned materials lazily per root entity in `getOrCloneEntityStandardMaterials` (used by both `flashNpcHit` and `npc.startAttackWindup`) with cleanup on entity destroy.
