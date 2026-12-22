# Model animation previews

Parallel to `docs/model-orientation.md`, this harness generates looping
animated GIF previews (plus per-model keyframe filmstrips and a
`REPORT.md` index) for **all current and future animations**:

1. **Embedded GLB animations** — automatically discovered by scanning the
   JSON chunk header of every `.glb` under:
   - `src/assets/models/npc/**`
   - `src/assets/test/**`
   - `public/models/**`
   When a new animated GLB or new clip is added, no manifest edit is
   needed. PlayCanvas does not shift concatenated glTF timelines to `t=0`
   (e.g. `dragon_king.glb`'s `Qishilong_walk` lives at `134.10–135.83s`),
   so both the scanner and the viewer measure each clip's actual
   `[minTime, maxTime]` keyframe span.
2. **Code-driven (procedural) animations** — defined once in
   `src/world/npc/npcProceduralAnim.ts` (`PROCEDURAL_ANIM_CLIPS`, exported as
   the ordered `PROCEDURAL_ANIM_CLIP_LIST`). `src/tools/animationRegistry.ts`
   maps those clips straight into `PROCEDURAL_ANIMATIONS`, so the captured GIFs
   use the exact runtime math (`evaluateProceduralClip` /
   `applyProceduralPose`) and cannot drift from gameplay. Add a new clip to
   `PROCEDURAL_ANIM_CLIPS` (idle breathing, walk bob/waddle, attack lunge, hit
   recoil, death topple, etc.) and it will automatically be captured alongside
   embedded clips — do not hand-mirror clip math in the registry.

## How to run

```sh
npm run anims          # captures frames + encodes GIFs + filmstrips + REPORT.md
npm run anims:gifs     # re-encodes GIFs + filmstrips + REPORT.md from existing frames
```

Requires Microsoft Edge (headless, SwiftShader WebGL) and Python with
Pillow (`pip install pillow`).

Useful flags for `npm run anims -- ...`:

- `--only=<regex>` — filter by `<slug>`, `<clipName>`, or `<slug>__<clipSlug>`
- `--source=all|glb|procedural` — capture only embedded or procedural animations
- `--view=hero|front|side|back` — camera angle (default: `hero`)
- `--frames=<n>` — fixed frame count per clip (default: auto 10–24 based on span)
- `--fps=<n>` — target playback FPS (default: 10; ultra-long clips are capped to ~4s)
- `--size=<w>x<h>` — viewport/GIF size (default: `480x480`)
- `--force` — re-capture GIFs that already exist
- `--limit=<n>` — cap the number of clips captured
- `--clean-frames` — delete intermediate PNG frames after building GIFs

## Live interactive preview

Open `animation-viewer.html` while `npm run dev` is running:

- `animation-viewer.html?slug=npc-boss-dragon-king&clip=0&play=1`
- `animation-viewer.html?procedural=attack-windup&slug=npc-crusader&play=1`
