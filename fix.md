# Remaining Fixes & Features

Everything previously listed in `fix.md` is done. Remaining items:

1. **VFX overhaul & full coverage**
   - Go through and update all VFX to look good and ensure there is a VFX for everything (weapons, combat hits/kills/parries/headshots/reloads, projectiles, player movement/abilities, regular enemy attacks/telegraphs/deaths, boss attacks/telegraphs/deaths, environment/ambient effects, pickups/healing, etc.).

2. ~~**Killing Power Index (KPI) & time-period balancing**~~ (Done)
   - Added `getMaxDps()` on `Weapon`, heat-simulated sustained max DPS on `Gun` (`~105.3 DPS` vs `200` burst), and tap-spam max DPS on `Bow` (`210 DPS` at ~42 dmg / 0.2s vs `121.4` full charge).
   - Added `src/util/killingPowerIndex.ts` with `KPI = (enemyCount * averageEnemyHealth / maxWeaponDps) * (mapAreaM2 / 4_000_000)^0.25`, measured GLB footprints, per-period target KPIs (`11.0 → 20.0`, `28.6` secret finale), and preset health tuning (`src/world/npc/sceneNpcPresets.ts`, `src/world/npc/sceneNpcSystem.ts`, `src/world/scenes/siegeOfOrleans.ts`) so every Period 1–7 battle sits within ±0.2% of its era target.

3. ~~**Bug: hitting any enemy lights up all enemies**~~ (Fixed)
   - Root cause: PlayCanvas container instantiation shares `StandardMaterial` references across every instance of a GLB asset. Cloned materials lazily per root entity in `getOrCloneEntityStandardMaterials` (used by both `flashNpcHit` and `npc.startAttackWindup`) with cleanup on entity destroy.
