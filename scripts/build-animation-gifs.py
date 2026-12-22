#!/usr/bin/env python3
"""Build looping GIFs, per-model keyframe filmstrips, and REPORT.md from anim-shots/_frames/.

Outputs:
  <out>/<slug>__<clipSlug>.gif      Looping animated preview per clip
  <out>/sheets/<slug>.png           Keyframe filmstrip sheet per model (5 samples/clip)
  <out>/REPORT.md                   Markdown index linking every GIF and filmstrip

Usage: python scripts/build-animation-gifs.py [--out=anim-shots]
"""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

STRIP_SAMPLES = 5
THUMB_W, THUMB_H = 192, 192
HEADER_H = 26


def load_manifest(out_dir: Path):
    manifest_path = out_dir / "manifest.json"
    if not manifest_path.exists():
        raise SystemExit(f"manifest.json not found in {out_dir}")
    return json.loads(manifest_path.read_text(encoding="utf-8"))


def quantize_global_palette(frames: list[Image.Image], colors: int = 128) -> list[Image.Image]:
    """Build one shared adaptive palette across all frames to prevent color flicker."""
    w, h = frames[0].size
    cols = min(4, len(frames))
    rows = (len(frames) + cols - 1) // cols
    # Downsample slightly for fast palette extraction while keeping full quality on output.
    sw, sh = max(1, w // 2), max(1, h // 2)
    atlas = Image.new("RGB", (sw * cols, sh * rows), (33, 37, 47))
    for i, frame in enumerate(frames):
        thumb = frame.resize((sw, sh), Image.BILINEAR)
        atlas.paste(thumb, ((i % cols) * sw, (i // cols) * sh))
    palette_img = atlas.quantize(colors=colors, method=Image.Quantize.FASTOCTREE)
    return [frame.quantize(palette=palette_img, dither=Image.Dither.FLOYDSTEINBERG) for frame in frames]


def save_gif(frame_paths: list[Path], gif_path: Path, frame_delay_ms: int) -> int:
    frames = [Image.open(p).convert("RGB") for p in frame_paths]
    quantized = quantize_global_palette(frames, colors=128)
    quantized[0].save(
        gif_path,
        format="GIF",
        save_all=True,
        append_images=quantized[1:],
        duration=frame_delay_ms,
        loop=0,
        optimize=True,
        disposal=2,
    )
    return gif_path.stat().st_size


def format_bytes(size: int) -> str:
    if size >= 1024 * 1024:
        return f"{size / (1024 * 1024):.2f} MB"
    return f"{size / 1024:.0f} KB"


def build_filmstrip_sheet(slug: str, rows: list[tuple[dict, list[Path]]], out_path: Path, font) -> None:
    width = THUMB_W * STRIP_SAMPLES
    height = (HEADER_H + THUMB_H) * len(rows)
    sheet = Image.new("RGB", (width, height), (20, 22, 28))
    draw = ImageDraw.Draw(sheet)

    for r_idx, (entry, frame_paths) in enumerate(rows):
        y = r_idx * (HEADER_H + THUMB_H)
        draw.rectangle([0, y, width, y + HEADER_H], fill=(12, 12, 16))
        header = (
            f"{slug}  |  {entry['clipName']} [{entry['source']}]  "
            f"({entry['minTime']:.2f}-{entry['maxTime']:.2f}s, span {entry['span']:.2f}s, {len(frame_paths)}f)"
        )
        draw.text((8, y + 6), header, fill=(240, 240, 240), font=font)

        count = len(frame_paths)
        for c_idx in range(STRIP_SAMPLES):
            if count == 1:
                pick = 0
            else:
                pick = round(c_idx * (count - 1) / (STRIP_SAMPLES - 1))
            thumb = Image.open(frame_paths[pick]).convert("RGB").resize((THUMB_W, THUMB_H), Image.LANCZOS)
            sheet.paste(thumb, (c_idx * THUMB_W, y + HEADER_H))

    sheet.save(out_path)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="anim-shots")
    args = ap.parse_args()
    out_dir = Path(args.out)
    frames_root = out_dir / "_frames"
    sheets_dir = out_dir / "sheets"
    sheets_dir.mkdir(parents=True, exist_ok=True)
    font = ImageFont.load_default(size=13)

    manifest = load_manifest(out_dir)

    # Preserve manual review notes across rebuilds.
    prior_notes = {}
    report_path = out_dir / "REPORT.md"
    if report_path.exists():
        for line in report_path.read_text(encoding="utf-8").splitlines():
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if len(cells) == 8 and cells[0] not in ("Slug", "") and not cells[0].startswith("---"):
                prior_notes[f"{cells[0]}__{cells[1]}"] = cells[7]

    by_slug: dict[str, list[tuple[dict, list[Path]]]] = {}
    report_rows: list[str] = []
    built_count = 0

    for entry in manifest:
        key = entry["key"]
        slug = entry["slug"]
        clip_slug = entry["clipSlug"]
        gif_path = out_dir / f"{key}.gif"
        clip_frames_dir = frames_root / slug / clip_slug
        frame_paths = sorted(clip_frames_dir.glob("frame_*.png")) if clip_frames_dir.exists() else []

        gif_size = None
        if frame_paths:
            gif_size = save_gif(frame_paths, gif_path, int(entry.get("frameDelayMs", 100)))
            built_count += 1
            by_slug.setdefault(slug, []).append((entry, frame_paths))
            print(f"gif {gif_path.name} ({len(frame_paths)}f, {format_bytes(gif_size)})")
        elif gif_path.exists():
            gif_size = gif_path.stat().st_size

        gif_cell = f"[gif]({gif_path.name})" if gif_size is not None else "—"
        sheet_cell = f"[strip](sheets/{slug}.png)" if slug in by_slug or (sheets_dir / f"{slug}.png").exists() else "—"
        size_cell = format_bytes(gif_size) if gif_size is not None else "—"
        note = prior_notes.get(f"{slug}__{entry['clipName']}", entry.get("description", ""))
        report_rows.append(
            f"| {slug} | {entry['clipName']} | {entry['source']} | "
            f"{entry['minTime']:.2f}–{entry['maxTime']:.2f}s ({entry['span']:.2f}s) | "
            f"{entry['frameCount']} | {gif_cell} ({size_cell}) | {sheet_cell} | {note} |"
        )

    for slug, rows in sorted(by_slug.items()):
        sheet_path = sheets_dir / f"{slug}.png"
        build_filmstrip_sheet(slug, rows, sheet_path, font)
        print(f"sheet {sheet_path.name} ({len(rows)} clip(s))")

    lines = [
        "# Animation preview GIFs",
        "",
        f"{len(manifest)} animation(s) discovered ({built_count} GIF(s) rebuilt from frames).",
        "Generated via `npm run anims` (embedded GLB clips + `src/tools/animationRegistry.ts`).",
        "",
        "| Slug | Clip | Source | Time span | Frames | GIF | Filmstrip | Notes |",
        "|---|---|---|---|---|---|---|---|",
        *report_rows,
    ]
    report_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"report -> {report_path}")


if __name__ == "__main__":
    main()
