# Fixes & Features — all done

Everything previously listed in `fix.md` is done. Completed items:

1. ~~**VFX overhaul & full coverage**~~ (Done)
   - Added centralized, headless-safe, scene-cleanup-safe procedural VFX engine `src/util/vfx.ts` (cached radial glow, feathered ring, and organic smoke CanvasTextures; single per-app pause-aware update loop).
   - Covered every weapon, hit/kill, projectile, troop, boss, movement ability, status, and smoke system: Sword crescent arcs (+ heavy dash-strike wave), Gun/Musket glowing tracers + muzzle flash stars + black-powder smoke puffs + overheat pulse, Bow charge-scaled glowing arrows + fletching/tips + full-charge flash, enemy ranged glowing muzzle flashes/tracers + Mongol arrow migration + Templar/Mamluk blade arcs + Polish Hussar independent beam strikes, NPC windup telegraph rings + death bursts, Boss arrival sky pillars + multi-ring boss death explosions, unlit `useLighting = false` fix across 13 boss effect material factories, soft textured fading battlefield smoke (`doSmoke.ts`), and player heal/dash/slide/double-jump/weapon-swap screen & dust-ring VFX.

2. ~~**Killing Power Index (KPI) & time-period balancing**~~ (Done)
   - Added `getMaxDps()` on `Weapon`, heat-simulated sustained max DPS on `Gun` (`~105.3 DPS` vs `200` burst), and tap-spam max DPS on `Bow` (`210 DPS` at ~42 dmg / 0.2s vs `121.4` full charge).
   - Added `src/util/killingPowerIndex.ts` with `KPI = (enemyCount * averageEnemyHealth / maxWeaponDps) * (mapAreaM2 / 4_000_000)^0.25`, measured GLB footprints, per-period target KPIs (`11.0 → 20.0`, `28.6` secret finale), and preset health tuning (`src/world/npc/sceneNpcPresets.ts`, `src/world/npc/sceneNpcSystem.ts`, `src/world/scenes/siegeOfOrleans.ts`) so every Period 1–7 battle sits within ±0.2% of its era target.

3. ~~**Bug: hitting any enemy lights up all enemies**~~ (Fixed)
   - Root cause: PlayCanvas container instantiation shares `StandardMaterial` references across every instance of a GLB asset. Cloned materials lazily per root entity in `getOrCloneEntityStandardMaterials` (used by both `flashNpcHit` and `npc.startAttackWindup`) with cleanup on entity destroy.
