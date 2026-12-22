#!/usr/bin/env python3
"""Build review contact sheets from model-shots/*.png.

Per model: one sheet with its front/side/back shots side by side and a
caption bar (slug, view, preset rotation/scale). Plus an overview grid
of every front view, and a REPORT.md table whose verdict column is left
for the human reviewer (or filled in by the agent after inspecting the
sheets — never auto-filled).

Usage: python3 scripts/build-contact-sheets.py [--out=model-shots]
"""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

PANEL_W, PANEL_H, CAPTION_H = 480, 600, 34
VIEW_ORDER = ["front", "side", "back", "hero"]


def load_manifest(out_dir: Path):
    path = out_dir / "manifest.json"
    if not path.exists():
        return {}
    return {e["slug"]: e for e in json.loads(path.read_text(encoding="utf-8"))}


def fit(img: Image.Image, w: int, h: int) -> Image.Image:
    img = img.convert("RGB").resize((w, h), Image.LANCZOS)
    canvas = Image.new("RGB", (w, h), (20, 22, 28))
    canvas.paste(img, (0, 0))
    return canvas


def caption(draw: ImageDraw.ImageDraw, xy, text: str, font):
    draw.rectangle([*xy, xy[0] + PANEL_W, xy[1] + CAPTION_H], fill=(12, 12, 16))
    draw.text((xy[0] + 8, xy[1] + 8), text, fill=(240, 240, 240), font=font)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="model-shots")
    args = ap.parse_args()
    out_dir = Path(args.out)
    sheets_dir = out_dir / "sheets"
    sheets_dir.mkdir(parents=True, exist_ok=True)
    manifest = load_manifest(out_dir)
    font = ImageFont.load_default(size=16)

    shots = {}  # slug -> {view: Path}
    for png in sorted(out_dir.glob("*__*.png")):
        slug, view = png.stem.rsplit("__", 1)
        shots.setdefault(slug, {})[view] = png
    if not shots:
        raise SystemExit(f"no *__<view>.png shots found in {out_dir}")

    rows = []
    for slug in sorted(shots):
        entry = manifest.get(slug, {})
        panels = [(v, shots[slug][v]) for v in VIEW_ORDER if v in shots[slug]]
        sheet = Image.new("RGB", (PANEL_W * len(panels), PANEL_H + CAPTION_H), (20, 22, 28))
        for i, (view, png) in enumerate(panels):
            sheet.paste(fit(Image.open(png), PANEL_W, PANEL_H), (i * PANEL_W, 0))
            rot = entry.get("rotation", "?")
            caption(
                sheet and ImageDraw.Draw(sheet),
                (i * PANEL_W, PANEL_H),
                f"{slug}  [{view}]  rot=({', '.join(map(str, rot))}) scale={entry.get('scale', '?')}  {entry.get('modelPath', '')}",
                font,
            )
        sheet.save(sheets_dir / f"{slug}.png")
        rows.append((slug, entry, panels))

    # Overview: front views only, 5 columns.
    fronts = [(slug, views["front"]) for slug, views in sorted(shots.items()) if "front" in views]
    cols = 5
    tw, th = 320, 400
    grid = Image.new("RGB", (tw * cols, (th + CAPTION_H) * -(-len(fronts) // cols)), (20, 22, 28))
    draw = ImageDraw.Draw(grid)
    for i, (slug, png) in enumerate(fronts):
        x, y = (i % cols) * tw, (i // cols) * (th + CAPTION_H)
        grid.paste(fit(Image.open(png), tw, th), (x, y))
        draw.rectangle([x, y + th, x + tw, y + th + CAPTION_H], fill=(12, 12, 16))
        draw.text((x + 6, y + th + 8), slug, fill=(240, 240, 240), font=font)
    grid.save(out_dir / "overview-front.png")

    # Preserve verdicts recorded in a previous REPORT.md (by slug) so
    # re-running the sheet builder does not wipe human/agent review.
    prior_verdicts = {}
    report_path = out_dir / "REPORT.md"
    if report_path.exists():
        for line in report_path.read_text(encoding="utf-8").splitlines():
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if len(cells) == 9 and cells[0] not in ("Slug", "") and not cells[0].startswith("---"):
                prior_verdicts[cells[0]] = cells[8]

    lines = [
        "# Model orientation shots",
        "",
        f"{len(shots)} model(s) shot. Each row is one entry from the viewer manifest:",
        "the rotation/scale `spawnSceneNpcs` would apply at spawn (or identity for",
        "unreferenced files). Front = camera on +Z, side = +X, back = −Z.",
        "",
        "| Slug | Types | Rotation | Scale | Source | Front | Side | Back | Verdict |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for slug, entry, panels in rows:
        by_view = dict(panels)
        def link(view):
            return f"[{view}]({by_view[view].relative_to(out_dir).as_posix()})" if view in by_view else "—"
        lines.append(
            f"| {slug} | {', '.join(entry.get('types', [])) or '(unreferenced)'} | "
            f"({', '.join(map(str, entry.get('rotation', [])))}) | "
            f"({', '.join(map(str, entry.get('scale', [])))}) | {entry.get('source', '?')} | "
            f"{link('front')} | {link('side')} | {link('back')} | {prior_verdicts.get(slug, '')} |"
        )
    (out_dir / "REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{len(rows)} sheets -> {sheets_dir}/, overview -> {out_dir}/overview-front.png, report -> {out_dir}/REPORT.md")


if __name__ == "__main__":
    main()
