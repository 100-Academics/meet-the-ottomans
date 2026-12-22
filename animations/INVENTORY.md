# Meet the Ottomans — Animation Inventory

Every animation in the repo, grouped by how it is implemented. GIFs live in
`glb/`, `css/`, and `procedural/`; the gallery is `index.html`.

## Headline findings

- **There is no animation system.** No PlayCanvas `anim` component, no tween
  library, no skeletal playback anywhere in `src/`. All motion is bespoke:
  `requestAnimationFrame` closures, `setInterval`/`setTimeout`, per-frame
  `app.on('update')` handlers, or CSS keyframes.
- **68 of 71 GLBs contain zero animation clips.** Only 3 files have any:
  `dragon_king.glb` (27 clips), `armored_king.glb` (4), `throne.glb` (1).
  **None of the 32 clips is ever played by the game.** Bosses and NPCs move
  only their root entity; models have no idle/bob/hop animation.
- **12 CSS keyframes** in `src/style.css` drive all UI animation.
- Everything else is procedural effects: ~18 distinct boss effect families,
  ~13 troop/NPC patterns, and ~16 player/UI patterns. The `procedural/` GIFs
  are 2D schematics encoding the exact parameters from the source, because
  there is no capturable animation system — they are labelled SCHEMATIC.

## 1. GLB clips — 32 GIFs in `glb/`

Rendered with Three.js (headless Chromium + SwiftShader) from the actual
`.glb` files, 480×480 @ 12 fps. Clips longer than 8 s show their first 8 s.

`dragon_king.glb` clips are segments of one long source timeline (each clip's
first keyframe sits where the previous ended, e.g. `Qishilong_walk` starts at
t = 134.10 s in the file). Durations below are the true `max − min` keyframe
spans; the renderer rebases each clip to t = 0.

| Clip | True duration | Rendered |
|---|---|---|
| Qishilong_attack01 | 6.40 s | full |
| Qishilong_attack02 | 6.50 s | full |
| Qishilong_CG3_SC01_C03_DH | 5.67 s | full |
| Qishilong_die | 7.40 s | full |
| Qishilong_down | 1.80 s | full |
| Qishilong_down01 | 1.80 s | full |
| Qishilong_down_dz | 1.80 s | full |
| Qishilong_fly2 | 36.63 s | first 8 s |
| Qishilong_SC01C11_B_CG3_DH | 5.03 s | full |
| Qishilong_skill02 | 5.70 s | full |
| Qishilong_skill05 | 2.83 s | full |
| Qishilong_skill06 | 5.60 s | full |
| Qishilong_skill06_dz | 5.60 s | full |
| Qishilong_skill07 | 3.13 s | full |
| Qishilong_skill08 | 1.67 s | full |
| Qishilong_skill09 | 5.60 s | full |
| Qishilong_skill10 | 5.67 s | full |
| Qishilong_skill10_dz | 5.67 s | full |
| Qishilong_skill11 | 2.90 s | full |
| Qishilong_stand | 3.33 s | full |
| Qishilong_taitou_02_12_DH | 6.00 s | full |
| Qishilong_turnleft | 1.00 s | full |
| Qishilong_turnright | 1.00 s | full |
| Qishilong_up | 1.50 s | full |
| Qishilong_up01 | 1.50 s | full |
| Qishilong_up_dz | 1.50 s | full |
| Qishilong_walk | 1.73 s | full |

| Clip | Duration | Rendered | Used as |
|---|---|---|---|
| armored_king: FIGHTIDLE_Root | 3.25 s | full | fallback NPC model (`sceneNpcSystem`) |
| armored_king: Player_Sneak_Root | 3.33 s | full | fallback NPC model |
| armored_king: run_player_Root | 1.83 s | full | fallback NPC model |
| armored_king: WALK_player_Root | 3.00 s | full | fallback NPC model |
| throne: Take 001 | 8.29 s | first 8 s | Tower boss model |

### GLBs with zero animation clips (68)

All NPC troops (Crusader, FrenchSoldierWWI, GermanLookingSoldier,
ItalianSoldier, KoreanSoldier, Mamluk, ModernerFrenchSoldier,
MongolHorseman, OldFrenchSoldier, UnionSoldier, VietnamSoldier,
WWISoldier, afghaniSoldier, americanRevolutionist, horseWomen,
polish_hussar, russianSoldier, IsraelSoldier), all boss models
(Abel, AnotherOldDude, Baybars, Caesar, CainOrAbel, GeorgeWashington,
Jesus10K, JoanOfArc, KinGerorge, KingGeser, Lenin, Moses, Napolean,
UncleSam, WillieConquer, caeser, genghis_khan, nine-tailed_fox,
onlyCains, osama_bin_laden, probablyASultan, stalin, americanRevolutionist),
Uncle Sam junk (bomb, firework_red_rocket, one_dollar_bill),
stanford_dragon_pbr, jar, ton_3ds_barrel, Huashan, and all 21
battlefield `.glb` environments. These models are static meshes; only their
root entity is moved by code.

## 2. CSS keyframes — 12 GIFs in `css/`

Captured in headless Chromium using the real `src/style.css` and real class
names. Infinite loops are captured for one period, or the first half-period
where noted.

| Keyframe | Shorthand (as written) | Used by |
|---|---|---|
| intro-rise | 0.8 s ease both | `.intro-card` — `titleSceen.ts` |
| intro-line-in | 0.4 s ease both | `.intro-line--done` — `titleSceen.ts` |
| intro-caret | 0.8 s steps(2, end) infinite | `.intro-line--active::after` — `titleSceen.ts` |
| intro-glow | 6 s ease-in-out infinite | `.intro-body::after` — `titleSceen.ts` |
| intro-scan | 6 s linear infinite | `#intro-screen::after` — `titleSceen.ts` |
| title-card-fade-in | 0.8 s ease both | `#title-card` on mount — `titleCard.ts` |
| title-card-fade-out | 0.5 s ease both | `.title-card-fade-out` — `titleCard.ts` |
| title-card-pulse | 2.2 s ease-in-out infinite | `.title-card-hint` — `titleCard.ts` |
| death-scan | 6 s linear infinite | `#death-screen::after` — `deathScreen.ts` |
| death-rise | 0.8 s ease both | `.death-card` — `deathScreen.ts` |
| end-scan | 6 s linear infinite | `#end-game-screen::after` — `endGameScreen.ts` |
| end-rise | 0.8 s ease both | `.end-card` — `endGameScreen.ts` |

Notes: `intro-scan`/`death-scan`/`end-scan` are identical motion (background
0 → 12 px over 6 s over a 3 px repeating pattern, so the visual period is
1.5 s). `intro-rise`/`death-rise`/`end-rise` are the same
`opacity 0 → 1, translateY(18px) scale(0.985) → 0/1`. Also in `style.css`:
transitions only — boss health fill `width 0.12s ease-out`, secrets popup
`opacity 0.4s` (GIF 37), buttons `border-color 0.2–0.25s`, health
critical/warning is colour-only. `victoryScreen.ts` and `creditsScreen.ts`
have no keyframes at all; show/hide is instant DOM add/remove.

## 3. Procedural effects — 42 schematic GIFs in `procedural/`

Schematics encode the motion math from the source. Source files and
parameters are under each GIF in the gallery.

### Bosses (`src/world/npc/bosses/*.ts` — 22 files)

| Family | GIF | Files / parameters |
|---|---|---|
| Dash / charge | 09 | 14 files, 2.2–4.0× speed, 0.45–0.8 s + 0.35–0.5 s lock. Trail box behind or ghost sphere/box spawned every frame (NineTailedFox, CainAndAbel, KingGeorgeIII). Caesar/Washington/Continental charge leaves a start-position sphere (scale 1.5→3.0, fade 0.85→0, 600–800 ms). |
| Telegraph → strike | 03 | JoanOfArc, Napoleon, KingGeser, Jesus, TowerBoss, CainAndAbel, Baybars, KingGeorgeIII. Pulsing disc `0.7+0.3·sin(elapsed·0.012–0.015)` for 350–700 ms, then bolt (h 18, flicker `0.7+0.3·sin(elapsed·0.08)`, 320 ms), pillar, spike fall, or spike rise. Jesus variants: holy ray grows over 430 ms after 450 ms windup; divine light disc radius `12·(0.8+0.35p)·(0.9+0.1·sin(now·0.02))` over 900 ms, then sky beam 700 ms. |
| Expanding cylinder ring | 04 | JoanOfArc, Napoleon, KingGeser, GenghisKhan, WilliamTheConquerer, Baybars, TowerBoss. Radius linear 0.1→max; most have no opacity change. Tower: shockwave 0.2→170 over 1300 ms, resonance 0.5→92 over 900 ms, rift 0.2→110 over 900 ms. |
| Fade-only torus ring | 05 | WilliamTheConquerer, VietnamDragonKing, Stalin, Lenin, NineTailedFox, Moses, CainAndAbel, KingGeorgeIII, BinLaden, AirLaden. Fixed scale, opacity fades only. |
| Ground spike / block rise | 06 | Baybars (rise 180 ms ease-out cubic to 2.8–4.3, hold 600 ms, shrink/fade 350 ms), Caesar (20 blocks, rise 50 ms, hold/fade 100 ms), Washington monument (25 blocks, rise 60 ms to 12, hold/fade 150 ms), Tower pillar (rise 0.1→8 over 520 ms, stays), Stalin curtain (see 34), AirLaden craters (rise 300 ms, fade 700 ms). |
| Charge-up orb → beam | 07 | JoanOfArc, Napoleon, KingGeser: orb scale `(0.7+progress·0.6)·(0.85+0.15·sin(now·0.02))` over 0.8 s windup; beam radius 0.75, length 160, smoothstep over 260–280 ms. Genghis bow glow pulses `0.8+0.2·sin((now−start)/140)` over 0.55 s. |
| Segmented ground wave | 08 | GenghisKhan (36 segments, 220°, speed 52, 1.4–4.8 s), WilliamTheConquerer (42, 300°, 44, 1.6–5.5 s), KingGeser (34, 160°, 58, 1.5–5.2 s). Jump-clearance ~1.05–1.3. |
| Smoke / cloud / snow wobble | 10, 23, 24, 25 | BinLaden/AirLaden smoke puffs (scale 0.5→3.0, rise +2, fade 0.6→0, 800 ms); Baybars dust clouds (wobble `sin/cos(phase·0.8/0.6)·0.5`, scale `4+sin(phase·0.5)·1.5+progress·3`, fade ≤0.45 over 2.5 s) + camera blind plane wobble 2.0 s; Stalin/Lenin snowflakes orbit (angle + elapsed·k, `y += 1.5·sin`, no fade, 3–4 s); Washington snowflakes fall inward −4t over 1200 ms (GIF 35); Moses plague cloud follows boss statically 2.2 s (no motion). |
| Invisibility toggle | 23 | BinLaden, AirLaden: instant binary visibility toggle (no fade) for 3.0 s, chase ×1.3 while hidden. |
| Homing / summoned minions | 12 | Stalin (3 soldiers, lerp over 1000 ms), Lenin (3, 1200 ms), WingedHussarBoss (4 hussars summoned, GIF 39), BinLaden/AirLaden suicide bombers (chase 2.0×, bomb pulse, GIF 29). KingGeorgeIII redcoat (GIF 33). |
| Explosion | 28 | BinLaden/AirLaden: core 0.5→7.5 + ring 1→8, fade 600 ms. Washington cannon explosion: sphere 0.5→6.5, fade 600 ms. |
| Straight projectile | 01, 40 | UncleSam fireball (speed 35, fade 0.9→0, 1500 ms), BinLaden/AirLaden bullets (speed 50, spread ±5°, fade 1000 ms), Baybars arrow (speed 40, y wobble `0.3·sin(t·2π)`, fade 1500 ms), Lenin hammer (GIF 30). |
| Arcing / falling projectile | 02, 26, 31 | Washington cannonball (`y += 8·sin(tπ)`, 1200 ms), KingGeorge volley (GIF 31), Tower meteor (GIF 26), Moses manna (fall y+20→ground over 800 ms, scale 1.2→2.0), Genghis melee arc (GIF 02). |
| Fire patch / glow hazard | 11 | JoanOfArc, Napoleon: patches scale 1.8 + halo 2.16, lifetime 4.0 s, linear fade 0.8/0.6, damage every 0.5 s. UncleSam: static glow cylinder radius 25, pulse `0.7+0.3·sin(elapsed/1000·2π)`, 10.0 s. |
| Beam / sweep | 07, 27 | JoanOfArc/Napoleon/KingGeser charge beams; Jesus holy ray; VietnamDragonKing water beam (length 0.5→15.5 over 0.6 s); Tower gaze/beam sweep (GIF 27); WingedHussarBoss rays (GIF 15); Washington liberty strike (cylinder 0.5→2.5, 800 ms). |
| Player pull / knockback | 16 | GenghisKhan: rAF pulls player at 48 u/s toward boss, tether radius `0.22·(1+0.08·sin(now·0.02))`, max 2.4 s. WilliamTheConquerer: knockback velocity 42 (y max 14.7), movement locked 1.2 s. |
| Orbit / clone | 13 | NineTailedFox illusion clone: radius 3, `(3·sin(now·2), +1, 3·cos(now·2))`, 4.0 s. |
| Tower boss (immovable) | 04, 26, 27, 06 | Only boss-model animation in the set: smooth yaw via `lerpAngle` at `dt·2.5`. Attacks: shockwave rings every 320 ms (GIF 04), pillars (GIF 06), gaze sweep (GIF 27), resonance pulses every 2.35 s, meteor shower (GIF 26), rift bursts (GIF 04). |
| No-motion attacks | — | VietnamDragonKing dash and UncleSam dash (no VFX); CainAndAbel aerial (instant teleport), shield (static sphere, no fade); WingedHussarBoss hoard charge (boss stationary, members move — see troops). Most attacks also apply damage instantly on hit-test, not after the strike animation. |

### Troops & NPCs (`src/world/npc/*.ts`, `troops/*.ts`)

| Family | GIF | Files / parameters |
|---|---|---|
| Root locomotion | 38 | `npc.ts moveToward`: linear XZ at chase/idle speed + instant yaw snap (`atan2`). Defaults chase 10, idle 0.8, detection 14, attack range 2, cooldown 1.0 s. Troops use chase 31.5–49.5, idle 31.5–36. |
| Wander / idle | 38 | `updateWander`: heading re-picked every 2.5 s, radius 8, flip back toward spawn centre beyond it. No bob/hop/strafe anywhere. |
| Straight projectile + tracer | 01 | 8 rifle clones (French, OldFrench, American, Union, Russian, Italian, HuntingRifle, Korean) + Mongol arrow: `setInterval` 16 ms, fixed direction, hit-tested each tick. Rifle speeds 60–70, Mongol arrow 25. |
| Delayed melee hit (no visual) | — | 8 rifle clones: `setTimeout` windup 0.45–0.5 s, then instant damage if still in range. No swing animation. |
| Sword-arc burst | 14 | Templars, Mamluk: static sphere fan, 120°, lifetime 260 ms, damage instant. |
| Group orbit | 13 | Mongol: shared `groupAngleDeg` advances 30°/s once per frame; each seeks its angular slot; arrival deceleration `min(chase, distance·4)`. Retreat at 1.5× chase, then horde of 6 respawns (`sceneNpcSystem`). |
| Charge + ray beam | 09, 15 | PolishHussar: charge 112.5 u/s for 0.6 s (trigger ≤15, cooldown 3.0 s); `spawnRayBeam` opacity 0.9→0 over 400 ms (only `requestAnimationFrame` in troops). |
| Death | — | `npc.kill()`: health clamps at 0, `queueMicrotask` destroy. No fall/fade/scale. |
| Spawn / ground snap | — | `spawnSceneNpcs`: one-shot position/yaw snap. Per-frame ground snapping and hitbox push-apart are hard `setPosition` corrections, not animation. |
| Outline highlight | — | `syncBattleStatus`: instant add/remove + `OutlineRenderer.frameUpdate`. No fade. |
| Dead code | — | Mongol `performMeleeArcAttack` (sine-arc sphere, 0.9 s) is never called. |

### Player & UI (`src/player`, `src/util`, `src/world/scenes`)

| Family | GIF | Files / parameters |
|---|---|---|
| Mouse look | — | `FirstPersonCamera.onMouseMove`: pitch/yaw `±0.2`/px, clamped ±40 px/event, pitch ±90°, spike filter >250 px. |
| Locomotion / jump | 17 | moveSpeed 45, gravity 170, playerHeight 2; jumpPower 65 → apex ~12.4 u, airtime ~0.76 s; one air jump; coyote 0.15 s. |
| Dash | 18 | Shift: dashSpeed 700, duration 0.05 s (~35 u, sub-stepped); max 2 charges, 0.6 s recharge each. |
| Wall-run / wall-jump | 20 | Speed 56.25 (1.25×), gravity ×0.35 after 2 s no-grav, wall-jump velocity y 58 / normal 22, camera roll lerps to ±12° at `clamp(dt·12)`, offset +0.35 along wall normal. |
| Slide | 19 | C + moving + grounded: initial 72 u/s decaying to 45 over 0.65 s; camera drops `1.5·blend`, pulls back `0.42·blend`. |
| Gun tracer | 41 | `gun.ts`: box `0.08 × 0.08 × min(range, 12)`, centred at origin+dir·6, destroyed after 150 ms. No recoil/muzzle flash/cooldown. |
| Bow draw + arrow | 42 | `bow.ts`: drawTimeMs 250 in-game (default 800 overridden); arrow speed 35 on 16 ms `setInterval`, proximity hit check each tick. No draw animation. |
| Sword | — | `sword.ts`: no visual effect at all; damage applied instantly. |
| Volumetric smoke | 10 | `doSmoke.ts`: initial burst of 4 puffs, then 1 every 0.28 s, cap 30; rise 1.3–2.5 + life·2.2 u/s; scale `base·(1.1+life·1.45)·(1−age·0.12)·pulse`; blobs bob/wobble with `sin/cos(t·1.1–1.8)`, billboarded via `lookAt(camera)`. |
| Night smoke plumes | 36 | `operationAnaconda` / `siegeOfConstantinople`: up to 24 anchors × 10 spheres, rise 0.65–1.10 u/s, teleport back at maxRise 14–22; no growth/fade (shared material, opacity 0.22). |
| Star / night dome camera lock | — | `battleSceneSetup.addStarField` (radius 220), Northwood (500), night domes (260): repositioned exactly onto the camera every frame — no lag/lerp. |
| Globe drag / beacon | 22 | `default.ts`: drag rotate `dx·0.2`, no inertia; battle beams highlight instantly (emissive 2.2→2.8); Legnica beacon pulse `0.5+0.5·sin(elapsed·4.5)` (period ~1.40 s), ring scale `1+0.35·pulse`, badge rises `pulse·6` px. |
| Typewriter | 21 | `titleSceen.ts`: 22 ms/char, 44 ms for `,;:`, 140 ms for `. ! ?`, 220 ms line pause; active line gets `intro-line--active` (caret CSS), done lines get `intro-line--done` (CSS). |
| Secret popup | 37 | `secrets.ts`: `.visible` opacity 0→1 (0.4 s CSS transition), auto-hide after 1500 ms. Secret models themselves have no idle bob/spin. |
| HUD / tutorial | — | HUD text rewrites only; health colour classes are instant. Legnica `battleTutorial` swaps cards instantly; complete message shows 4000 ms then removes. Boss health fill: CSS `width 0.12s ease-out`. |
| Instant UI | — | Weapon equip (keys 1–4), briefing overlay, death quiz state, victory/credits screens, Northwood phase-2 floor rescale (400→800 instantly). No fades. |

## 4. Effects with no GIF

Static or instant by design, so there is no motion to capture:

- CainAndAbel shield (static sphere, 1.5 s), NineTailedFox fire orb
  (pinned to boss, 2.5 s), Moses plague cloud (static follow, 2.2 s),
  UncleSam ground-slam glow disc is static apart from its pulse (GIF 11).
- Star/night dome camera lock (exact copy each frame).
- Boss health-bar width (0.12 s CSS transition), HUD colour classes,
  mouse look, weapon equip, death (`queueMicrotask` destroy), spawn
  placement, outline highlight, all quiz/briefing/tutorial card swaps.
- Player sword attack (no visual at all).

## 5. Split-chunk animation pilot

`OldFrenchSoldier_split.glb` (generated by `scripts/split-model.py`) splits
the single-mesh `OldFrenchSoldier.glb` into six pivot-based chunk nodes
(head, armL, armR, legL, legR, torso) with no skinning. `src/util/splitModelAnimation.ts`
builds a looping walk `AnimTrack` in code and drives `localRotation` /
`localPosition` on the chunk nodes — no `SkinInstance`, no per-vertex
skinning. `AnimComponentSystem` is registered in `battleSceneSetup.ts` and
`default.ts`; the walk is attached on `frenchSoldierOld` spawns in
`sceneNpcSystem.ts`. Verified headlessly in PlayCanvas 2.17.2: chunk
rotations swing opposite-phase (arm ±13°, leg ±17°) and the pose changes
across frames. Walk speed is constant in the pilot (`setSplitWalkSpeed`
exists for movement-state wiring).

## 6. Method notes / caveats

- GLB GIFs: first 1–2 frames of each clip may be a blank lead-in (SwiftShader
  first-frame quirk, verified against the render loop); the animation
  itself is complete from frame 2 onward.
- CSS GIFs: `intro-glow` shows only the first 3.2 s of its 6 s loop
  (the rising half); scan effects are captured for 2.0 s, which covers the
  1.5 s visual period.
- Procedural GIFs are schematics, not game captures: geometry is
  simplified to the shape named in the code (cone, torus, cylinder, sphere,
  box), but durations, speeds, easing curves, and scale/opacity ranges are
  taken from the source.
- Many boss fade helpers mutate a shared `StandardMaterial` instance, so
  concurrent effects of the same type can fight over opacity in the real
  game; schematics show the intended per-effect behaviour.
