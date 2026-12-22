# Model orientation check

NPC/boss models have repeatedly shipped lying flat, upside-down, or
facing backwards. The spawn rotation for each model lives in
`src/world/npc/sceneNpcPresets.ts` (per-type overrides and the
`DEFAULT_*_BOSS_SPAWN_OPTIONS` top-level fallbacks) with a final
fallback of `(-90, 0, 0)` / scale `(2, 2, 2)` in
`src/world/npc/sceneNpcSystem.ts`. This harness renders every model
exactly as a battle scene would spawn it, from three fixed directions,
so orientation can be judged from screenshots instead of guessing from
GLB node transforms (which do not predict what PlayCanvas does — e.g.
`genghis_khan.glb` looks Y-up in its raw JSON chunk but is spawned at
`(-90, 0, 0)` and stands upright).

## How to re-run

```sh
npm run shots          # captures model-shots/<slug>__<view>.png
npm run shots:sheets   # builds model-shots/sheets/<slug>.png + overview + REPORT.md
```

Requires Microsoft Edge (headless, SwiftShader WebGL) and Python 3
with Pillow. Useful flags for `npm run shots -- …`:
`--only=<regex>` (slug filter), `--views=front,side,back`,
`--force` (re-shoot existing PNGs), `--limit=<n>`, `--timeout=<ms>`.
Shots are skipped when the PNG already exists.

## What is shot

`src/tools/modelManifest.ts` resolves, for every NPC type, the
rotation/scale `spawnSceneNpcs` would apply (type override → boss
options top-level fallback → spawn fallback), merging entries that
differ only in scale. Files under `src/assets/models/npc/**` that no
spawn path reaches are shot at identity rotation/scale 1, marked
`source: unreferenced` — that shows the raw asset orientation.

`model-viewer.html?slug=<slug>&view=front|side|back` loads the model
with `loadModel(..., { autoCollision: false })`, grounds it on its
world AABB (feet at y=0, XZ-centred — the spawn system's min-Y snap),
and frames the AABB. Views are from the model's own axes:
**front = camera on +Z, side = +X, back = −Z**. A correct preset
entry therefore shows the face/front in `front`, a profile in `side`,
and the back in `back`, standing upright with feet on the ground.

## Fixing a bad entry

Change `modelRotation` in the relevant preset override (or the
`DEFAULT_*_BOSS_SPAWN_OPTIONS` spread source) and re-shoot with
`npm run shots -- --only=<slug> --force`. Record the verdict in
`model-shots/REPORT.md`. The first full pass is in that report.
