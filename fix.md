Your codebase actually has a surprisingly solid skeleton underneath—especially the boss system (e.g. Napoleon's telegraphed cannonade, cavalry fire trails, and sky strikes)—but a handful of gnarly bugs and a huge disconnect between movement speed, hit detection, and feedback make it feel broken in play.

## Critical Bugs to Fix First

1. Pointer lock traps the cursor on Death/Victory screens (src/player/FirstPersonCamera.ts:304–308, src/world/scenes/deathScreen.ts)
   - exitPointerLock / disablePointerLock is never called anywhere in src/.
   - Even worse, FirstPersonCamera binds mousedown on document.body and unconditionally calls app.mouse?.enablePointerLock() without checking isDeathScreenVisible(). Trying to click an answer on the death quiz immediately re-locks your mouse.
   - Fix: Call document.exitPointerLock?.() when showing death/victory/endgame screens, and guard onMouseDownBound with if (isDeathScreenVisible()) return; plus only lock when clicking the <canvas>.
2. Sliding physically rubber-bands you in place (src/player/FirstPersonCamera.ts:1133–1162)
   - During a slide, finalPos.y is lowered by slideCameraDrop (1.5). Five lines later, lines 1156–1162 check finalGroundHeight + this.playerHeight > finalPos.y + 0.1 against the already-lowered camera position, think you clipped into the floor, and snap finalPos.x/z back to lastCommittedPos.
   - Fix: Run the ground-support / clip check on pos before applying visual camera offsets (slideCameraDrop, slideCameraPullback, wallRunCameraOffset).
3. Weapon Slot 3 (Bow) is unreachable and miswired (src/player/player.ts:39–42, 209–220, src/util/battleSceneSetup.ts:469–506)
   - Player maps 1 = Sword, 2 = Gun, 3 = Bow, 4 = Musket (15 dmg, 60 range).
   - wireBattleInput only binds KEY_1 and KEY_2, and early-era scenes (battleOfLegnica.ts:147, battleOfAgincourt.ts:120, etc.) pass key2Weapon: 4 thinking slot 4 is the Bow. As a result, early battles give you a weak musket and Bow is never equippable anywhere.
4. Zero attack cooldown on Sword and Gun (src/player/player.ts:222–244, src/player/weapon/gun.ts:15–50)
   - Gun.getAmmo() returns Infinity, and neither Sword nor Gun has a fire-rate gate. Left-click spamming deals 50 damage per click with the Gun (500+ DPS), deleting 500 HP bosses in under a second.
5. Bow arrows ignore physics, walls, and other enemies (src/player/weapon/bow.ts:21–100)
   - Bow.shoot captures the camera origin, direction, and a single pre-raycasted target on click, waits 250ms, then spawns the arrow at the stale origin and flies in a straight line (no gravity arc), only checking distance to that one target. It also uses raw setInterval/setTimeout with no scene cleanup.
6. Per-frame console.log + physics spam tanking FPS (src/world/npc/sceneNpcSystem.ts:155, 1032–1060, src/util/battleSceneSetup.ts:417–431)
   - getGroundYAt() calls console.log('\[GroundProbe\] ...') on every call, and the combat loop calls getGroundYAt() (which runs raycastAll) for every living NPC every frame—hundreds of console logs and full-height raycasts per second.
   - attachCollisionContactLogger() attaches a raw rigidbodySystem.on("contact", ...) listener that is never detached, stacking duplicate contact loggers every time you enter a battle.
7. Scene cleanup bypassed on Globe → Battle (src/util/battleSceneSetup.ts:146–168)
   - enterBattleScene() calls unloadAll(app) and detaches mouse/keyboard, but never calls runSceneCleanupHandlers(app) or bumpSceneGeneration() (only App.changeScene does). Any window listeners (FirstPersonCamera key handlers) or bindSceneListener loops from a prior scene leak across direct scene switches.
8. Idle NPCs wander off the map forever (src/world/npc/npc.ts:89–91, 282–307)
   - updateWander() calls this.syncSpawnCenter() every frame, overwriting spawnCenter with the NPC's current position. distanceFromOrigin is always 0, so the wanderRadius leash never triggers. (It should only sync once via a boolean flag.)
9. Enemy projectiles shoot through walls and ignore pause (src/world/npc/troops/frenchSoldier.ts:214–244)
   - Troop bullets run on raw window.setInterval(16ms) with no terrain/wall raycast and no isDeathScreenVisible() check, so bullets keep flying and damaging you through cover or during the death quiz.

## Gameplay Improvements (Why It Feels Rough & How to Fix It)

### 1. Add Combat Feedback & Juice (Biggest Perceived Upgrade)

Right now, clicking an enemy gives almost zero confirmation that anything happened—no animation, no hit flash, no knockback, no damage feedback, and zero audio (docs/sound-effects.md confirms there is no sound code yet).

- Hit confirmation: Flash the crosshair red/gold for 100ms on hit, briefly tint the hit NPC emissive red/white, and spawn a lightweight floating damage number or knockback impulse.
- Player damage feedback: Add a red screen-edge vignette flash + subtle camera kick when player.takeDamage() fires, plus a directional indicator of where you were hit from.
- Zero-asset Web Audio SFX: Before hunting down audio files, a small \~100-line Web Audio synthesizer (white-noise burst for gunshot/musket, pitch-swept whoosh for sword, short thud on hit, low bass sting on player hurt/boss spawn) will immediately make combat feel 5x more responsive.
- First-person weapon viewmodel or swing HUD: Even a simple 3D primitive or animated 2D HUD weapon sprite that recoils/swings on click makes attacks readable instead of feeling like clicking a webpage.

### 2. Fix Hit Detection for Melee vs. Ranged

- Sword (Weapon.getClickedNpcInRange): Currently uses a razor-thin center-screen physics raycast with a 4-unit range while you move at 45 units/sec. Hitting anything with a sword feels awful. Switch melee to a forward cone/sphere cleave (e.g., 5–6 unit range, 60° cone) that hits all enemies in front of you, applies knockback, and has a \~0.4s swing cooldown.
- Gun / Musket: Give the Gun a crisp cooldown (\~0.25s) and magazine/reload (or heat bar) so positioning matters, and make the Musket a high-damage, slow-reload (\~1.2s) handcannon instead of a pea-shooter (15 dmg feels terrible when enemies have 100+ HP).
- Bow: Make holding left-click charge draw power (scaling damage + arrow speed) and release fire an actual arced projectile that raycasts each frame against both terrain and all living foes.

### 3. Resolve the Movement vs. Enemy Scale Mismatch

playerMovementConfig.ts is tuned like a hyper-speed arena shooter (PLAYER_MOVE_SPEED = 45, PLAYER_DASH_SPEED = 700 = 35-unit instant teleport, PLAYER_GRAVITY = 170, wall-running, double-jumping), while enemies are slow, unanimated pawns that walk in a straight line and deal instant untelegraphed contact damage.

- Pick one lane and commit:
  - Arena-shooter lane (probably more fun for this game's chaotic tone): Keep fast movement, fix the slide bug, show dash charges on the HUD, add a brief i-frame window during dash, and reward movement (e.g., bonus damage on dash-strikes or mid-air shots).
  - Grounded historical lane: Cut moveSpeed to \~14–18, gravity to \~35–45, jumpPower to \~14–16, and dashSpeed to \~60–80 so terrain and formations feel human-scale.

### 4. Make Combat Loops & Pacing Fairer

- Add a way to heal in battle: Currently there is no healing outside of dying and doing the quiz. Restoring 10–15 HP on melee kills (or dropping health pickups from dead troops) rewards aggressive play instead of kiting backward forever.
- Telegraph regular enemy attacks: Base npc.ts applies instant damage the millisecond an enemy enters attackRange. Add a 0.35–0.5s visible windup (glow/scale pulse) before damage lands so players can react with a dash or jump.
- Add a Pause / Escape menu & enemy compass: There's currently no way to check controls, adjust mouse sensitivity, or leave a battle cleanly without dying or winning. And when only a few enemies are left on large maps, a subtle edge-of-screen arrow or HUD compass pointing toward the nearest foe prevents tedious hide-and-seek.