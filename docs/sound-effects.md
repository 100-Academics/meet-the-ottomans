# Sound effects

The game has synthesized SFX — no audio assets. `src/util/soundEffects.ts` is a
zero-asset Web Audio synthesizer: it lazily creates an `AudioContext` on first
use, no-ops headless, and persists a mute flag in localStorage
(`ottomans-sfx-muted`, toggled from the pause menu).

## Implemented

| Function | Trigger |
| --- | --- |
| `playSwordSwing()` | Player melee swing (`player.ts`) |
| `playGunShot()` | Modern Gun fire (`weapon/gun.ts`) |
| `playMusketShot()` | Musket (slot 4) fire (`weapon/gun.ts`) |
| `playBowRelease(chargeRatio)` | Bow release, pitch scales with draw (`weapon/bow.ts`) |
| `playHitConfirm(isSpecial)` | Hit marker; brighter chime on kill/crit (`player.ts`) |
| `playPlayerHurt()` | Player takes damage (`player.ts`) |
| `playBossSpawn()` | Boss enters the battle (`util/battleSceneSetup.ts`) |
| `playHeal()` | Health restored on melee kill (`player.ts`) |
| `playDash()` | Dash (`FirstPersonCamera.ts`) |

## Still missing (wishlist)

### Player / combat
- Sword hit on enemy / flesh impact (distinct from the swing whoosh)
- Sword miss (whoosh) — swing currently plays regardless of hit
- Arrow / bullet impact
- Reload / weapon switch click

### Player state
- Player death sting
- Damage flash tick (low-health heartbeat?)
- Footsteps (grass, sand, snow variants per battle)

### NPC / boss
- NPC gunshots (Russian soldier rifle, hunting rifle, etc.)
- NPC melee swing + hit (templar, mongol, Mamluk)
- Horse gallop + neigh (mongols, hussars)
- Boss intro stinger + voice taunt
- Boss hurt, boss death sting
- Explosion (bin Laden, Uncle Sam, manna impacts)

### Boss-ability specific
- Jesus: holy ray charge-up + fire, divine light impact, spire orb hum
- Moses: plague cloud hiss, staff strike whoosh, water-wall crash (Red Sea),
  manna impact chime
- Winged Hussar: charge trumpet, ray storm zap, horde summon horn
- Genghis Khan: tether crack, horse charge
- Joan of Arc: holy beam, lightning bolt
- Napoleon: artillery blast, bolt zap
- Caesar, Washington, Lenin…: per-boss ability sounds as those get arted

### UI / flow
- Globe map marker click, battle select confirm
- Battle briefing screen text blip
- Victory fanfare
- Death sting, quiz question appear, correct / wrong answer
- Secret jar pickup chime

### Ambient
- Battlefield ambience loops per era (wind, distant artillery, birds)
- Star-field / map ambient pad
- Rain/snow where applicable (Chosin Reservoir, Stalingrad)

### Nice-to-have
- Intro music on the title screen
- Briefing narration for the AP history blurbs
- Boss "translation scramble" glitch sound for the bilingual taunts
