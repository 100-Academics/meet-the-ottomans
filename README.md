# meet-the-ottomans

An APWH game. You play as Bob Jefferson, the last descendant of Sultan Suleiman the Magnificent. You go back in time in order to change the past to bring about a better future for the Ottoman Empire.

Featuring 21 historical battles across 7 time periods, 21 historical bosses, enemies (controlled via rudimentary AI), as well as combat. Find all 12 secrets to unlock a secret 8th period.

Featuring battles such as:
- The Siege of Constantinople
- The Fall of Constantinople
- The Siege of Orléans
- The Siege of Vienna
- The Battle of Yorktown
- The Battle of Three Emperors
- The Battle of Verdun
- The Battle of Stalingrad
- The Fall of Saigon
- Operation Anaconda

Every battle contains a boss.

There are secrets in this timeline too, but those are for you to find.

## Running

Requires Node `^20.19.0 || >=22.12.0` (enforced by `scripts/ensure-node-version.cjs` on `predev`).

```sh
npm install
npm run dev      # Vite dev server
npm run build    # tsc && vite build
npm test         # Vitest suite
```

`predev`/`prebuild`/`prepreview` unpack `src/assets/models/Tower_00001_.7z` via `scripts/extract-tower.cjs` (cached by sha256 marker).

Dev-only tooling: `?dev` (or `npm run dev`) enables the in-page dev console (Tab); `npm run shots` / `npm run anims` capture model-orientation and animation previews — see `docs/model-orientation.md` and `docs/model-animations.md`. Architecture notes live in `docs/ARCHITECTURE.md`.
