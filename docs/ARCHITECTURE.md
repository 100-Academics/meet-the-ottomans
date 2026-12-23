# Architecture Reference

Documents each subsystem in enough detail to make targeted fixes without
reading every file end-to-end. Paths are relative to the repo root.

## 1. Boot flow

`index.html` → `src/main.ts` → `setupApp()` in `src/App.ts` (top-level awaits
`loadAmmo()` first, so physics is ready before any scene runs) → title screen
(`scene -2`) → globe map (`scene 0`, `world/scenes/default.ts`).

## 2. Scene contract

Two shapes exist:

```ts
// Map-style (title screen, globe map)
scene(canvas, app, onClick, getSelectedTimePeriod, sceneNum): Promise<RenderFn>
// Battle-style (battleOf*, siegeOf*, operation*, fallOf* scenes)
scene(canvas, app, onClick, sceneNum, spawnPoint?): Promise<unknown>
```

Rules every scene must follow:

1. Call `unloadAll(app)` at entry (destroys prior scene's entities).
2. Call `resetXState()` for its module-level flags (e.g. `isBossSpawned`) — module
   state survives scene switches.
3. Register teardown via `registerSceneCleanup(app, fn)` for anything that survives
   the scene: DOM nodes, `setInterval`s, window listeners.
4. Use `bindSceneListener(app, 'update', fn)` for update loops — never raw
   `app.on('update', ...)` (it leaks across battle restarts).
5. The globe map calls battle scenes directly, bypassing `App.changeScene` — so
   battle scenes cannot rely on changeScene's teardown having run; that's why
   rules 1–4 exist.

Battle scenes share most of their boilerplate through
`src/util/battleSceneSetup.ts`: `enterBattleScene` (hide the map),
`ensureBattleApp`, `loadBattleEnvAtlas`, `loadBattleGround`, `addBattleLighting`,
`addStarField`, `wireBattleAttackAndPause`, `wireBattleInput`,
`createBossSpawnState`, and `spawnSceneBoss`. Most battle files are now mostly
data (ground model, spawn point, NPC/boss spawn options) plus those calls.

## 3. The globe map (world/scenes/default.ts)

- Battles are declared as a hardcoded `new Battle(period, [lat, lon], name, entity)`
  list at the top of `defaultScene` — 21 battles in periods 1–7, plus the secret
  period-8 "Northwood High School" finale. Adding a battle = add to this list +
  a briefing in `battleSummaries.ts` + a scene file + a dispatch branch in the big
  if/else chain + (optionally) add the name to `NON_SECRET_BATTLES` in
  `util/battleProgress.ts`.
- Markers are cylinder "beams" placed by lat/lon (`latLonToSpherical`,
  `pointOnSphere`). Location units are **degrees** throughout.
- Picking is done with a `Picker` at 0.5× canvas resolution, throttled to 100 ms.
- The question/test pill in the corner uses `util/question.ts` +
  `util/questionPool.ts` (period-scoped AP history questions; also used by the
  death-quiz revive flow).

## 4. Player (src/player/)

- `Player` wraps a camera entity + `FirstPersonCamera` script
  (`FirstPersonCamera.ts`: WASD, sprint, jump, gravity via down-raycast onto
  `"ground"`-tagged rigidbodies).
- Weapons (`weapon/weapon.ts` base, stats in `weapon/weaponLoadout.ts` —
  `DEFAULT_WEAPON_STATS` + `createWeaponForSlot`): slot 1 `Sword` (melee raycast),
  slot 2 `Gun` (raycast with magazine/reload), slot 3 `Bow` (projectile arcs via
  per-frame physics sim), slot 4 Musket (a `Gun` variant with its own name,
  range, and cooldown). `Player.attack()` routes by equipped weapon class.
  Each weapon reports `getMaxDps()` for the Killing Power Index (§9).
- Damage intake respects god-mode and the 3-second post-revive grace period; death
  latches once (`hasDied`) and shows the death screen, which offers a quiz revive
  (`setDeathQuizContext` wires period + restart callback per scene).

## 5. NPC system (src/world/npc/)

- `npc.ts`: base class — team, health, wander/chase/attack state machine.
  `updateCombatAI(dt, timeSec, allNpcs, onNpcAttack, playerEntity, onPlayerAttack)`
  is called once per frame per NPC by the scene loop. Shared helpers live here:
  `resolveSceneApp(targetEntity?)` (app lookup for VFX/projectile spawning) and
  `updateProceduralAnimation` / `restoreBaseTransform` (see below).
- `sceneNpcSystem.ts`:
  - `spawnSceneNpcs(app, rigidbodySystem, spawnPoints, options)` loads troop/boss
    models (via `util/loadModel.ts`), applies collision, waits for Ammo ground
    (`util/spawnHelpers.ts#waitForAmmoReady`) so nothing spawns mid-air.
  - `bindNpcCombatLoop(...)` installs the per-frame loop via `bindSceneListener`;
    it restores each NPC's base transform before AI, then applies the procedural
    animation pose last, on top of pure base transforms.
- `sceneNpcPresets.ts`: per-battle spawn coordinates and option bags
  (`*_NPC_SPAWN_POINTS`, `*_BOSS_SPAWN_POINT`, `DEFAULT_*_BOSS_SPAWN_OPTIONS`).
- Troops are shared bases plus per-type tuning configs — do not re-copy AI per
  troop: `troops/rangedTroop.ts` (`RangedTroop`: chase + windup melee + tracer
  projectiles; French troops set `chasePlayerWhenUntargeted`, KoreanSoldier sets
  `firstShotStaggerSeconds`) backs Russian/Union/American/French/OldFrench/
  Italian/Hunting/Korean soldiers; `troops/swordTroop.ts` (`SwordTroop`: melee +
  slash-arc VFX) backs Templar and Mamluk. Mongol and PolishHussar are still
  standalone.
- `bosses/boss.ts`: Boss extends npc; adds DOM health bar, taunt engine
  (phase-based pools: `highHigh`, `bossLowPlayerHigh`, `playerLowBossHigh`,
  `bothLow`, `death`, `bossDeath`), and the static registry:
  `Boss.setActiveBoss(b)`, `Boss.consumeLastBossDeathTaunt()` (used by the victory
  screen), `Boss.getActivePlayerDeathTaunt()` (used by the death screen).
  Bosses also share `Boss.createEffectMaterial(emissiveColor, diffuseColor, …)`
  (unlit additive glow material). Five bosses that historically took
  `(diffuse, emissive)` keep a one-line protected wrapper swapping the arguments.
- Troop/boss subclasses mostly override `getCombatProfile()`, model path, and taunts.
- Procedural animation: `src/world/npc/npcProceduralAnim.ts` defines the clip
  math (`PROCEDURAL_ANIM_CLIPS` / `PROCEDURAL_ANIM_CLIP_LIST`,
  `evaluateProceduralClip`, `applyProceduralPose`); `src/tools/animationRegistry.ts`
  maps those clips straight into the `npm run anims` preview harness so previews
  can't drift from runtime. Add new clips in `npcProceduralAnim.ts`, not in the
  registry.

## 6. Physics & models

- `src/ammo.js` + `src/ammo.d.ts`: loads Ammo with fallback chain
  ammojs3-wasm → ammojs3 asm.js → legacy ammo.js. Runtime name lands on
  `globalThis.__ammoRuntime`; `applyCollision.ts` branches on it.
- `util/loadModel.ts`: `loadModel(path, app, {rigidbodyType, position, rotation,
  scale, includeDescendants})`. Path resolution goes through an eager
  `import.meta.glob` index; `assets/`, `models/`, `world/` prefixes all work.
- `util/applyCollision.ts`: `applyMeshCollision` builds convex-hull / mesh
  colliders; battlefield GLBs are tagged `"ground"` and get static rigidbodies.
- Ground queries: `getHighestGroundHitY(app, x, z, 'ground', {terrainBounds?})`
  in `util/battleSceneHelpers.ts`.

## 7. UI & persistence

- All battle UI is plain DOM inside/over the canvas: `util/battleHUD.ts`
  (health/ammo), boss health bar (in `boss.ts`), secrets popup (`world/secrets.ts`),
  screens (`deathScreen`, `victoryScreen`, `endGameScreen`), briefing overlay
  (in `default.ts`).
- Persistence (localStorage):
  - `meetTheOttomans.battleProgress` — completed battle names (`battleProgress.ts`).
  - `meetTheOttomans.secretsFound` — secret count (`secrets.ts`); all 12 unlock
    period 8.
  - `ottomans-sfx-muted` — sound-effect mute flag (`util/soundEffects.ts`,
    toggled from the pause menu).

## 8. VFX & audio

- `src/util/vfx.ts`: centralized, headless-safe, scene-cleanup-safe procedural
  VFX (cached radial-glow / feathered-ring / smoke CanvasTextures; single
  per-app pause-aware update loop). Weapons, hits, projectiles, bosses, movement
  abilities, and battlefield smoke (`world/doSmoke.ts`) all spawn through it.
- `src/util/soundEffects.ts`: zero-asset Web Audio synth — `playSwordSwing`,
  `playGunShot`, `playMusketShot`, `playBowRelease`, `playHitConfirm`,
  `playPlayerHurt`, `playBossSpawn`, `playHeal`, `playDash`. Lazily creates the
  `AudioContext` on first use and no-ops headless. See `docs/sound-effects.md`
  for what is still missing.

## 9. Balancing (Killing Power Index & Weapon Balance)

- `src/util/killingPowerIndex.ts` defines `KPI = (enemyCount * averageEnemyHealth /
  maxWeaponDps) * (mapAreaM2 / 4_000_000)^0.25`, with per-period targets
  (`TIME_PERIOD_TARGET_KPI`, `19.8 → 33.2`, `47.4` secret finale) and
  `BATTLE_KPI_SPECS` for every battle. `computeAllBattleKpis()` is the audit entry
  point; keep preset health tuning in `sceneNpcPresets.ts` / `sceneNpcSystem.ts`
  within ±0.2% of era targets when changing enemy counts or health.
- `src/util/weaponBalance.ts` (+ `npm run balance`) audits player weapons
  (`weaponLoadout.ts`), enemy troops (`troops/troopWeaponStats.ts`), and bosses
  (`bosses/bossWeaponStats.ts`) against role bands, TTK floors, and Pareto
  non-dominance. See `docs/weapon-balancing.md`.

## 10. Dev console (util/devConsole.ts)

A custom in-page command line (not a browser console replacement). Toggle with
**Tab**, only in `npm run dev` or `?dev` URLs (`App.ts` gates `DevConsole.init()`
on `import.meta.env.DEV` or the `dev` query param). Register commands:
`DevConsole.register('cmd', 'description', async (args) => {...}, hint?)`.
Built-ins include god mode, killall, teleport-ish helpers; read the bottom of the
file for the authoritative list.

## 11. Build system & tests

- `scripts/ensure-node-version.cjs` (predev) enforces the pinned Node range
  (`^20.19.0 || >=22.12.0`).
- `scripts/extract-tower.cjs` (predev/prebuild/prepreview) unpacks
  `src/assets/models/Tower_00001_.7z` via 7zip-bin, cached by sha256 marker.
- `scripts/world/sphereHeightmap.js`, `sphereTexture.js` — plain-JS globe
  displacement/texture helpers with no type declarations; imported in `default.ts`
  behind `@ts-expect-error`. Keep those comments in place.
- `npm run build` = `tsc && vite build`. `tsconfig` is strict with
  `noUnusedLocals`/`noUnusedParameters` — the type check is a real gate.
- Tests: Vitest (`vitest.config.ts`, `happy-dom`), `npm test` runs the whole
  suite (`tests/unit`, `tests/integration`, `tests/regression`). There is no
  linter.

## 12. Bug-fix policy

If you spot a bug while working and can prove it is a bug, **always** fix it
(with a regression test when practical) and note the fix in the commit notes.
