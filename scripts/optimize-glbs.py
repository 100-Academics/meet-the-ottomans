#!/usr/bin/env python3
"""Inspect and lossily compress embedded textures inside GLB files.

Safe, PlayCanvas-native optimization (no extra WASM/decoder dependencies):
- Resizes oversized embedded textures (default max 2048px, or 4096px for battlefields).
- Converts opaque PNG textures (no real transparency) to JPEG (quality 82 by default).
- Re-encodes large JPEG textures at quality 82 (and only replaces if smaller).
- Optionally keeps alpha PNGs as resized/optimized PNG (or converts with --webp).
- Rewrites only the affected image bufferViews and updates mimeTypes/offsets cleanly
  while preserving every mesh, node, skin, animation, accessor, and non-image bufferView.
"""
from __future__ import annotations

import argparse
import json
import struct
import sys
from io import BytesIO
from pathlib import Path

from PIL import Image

MB = 1048576


def align4(n: int) -> int:
    return (n + 3) & ~3


def parse_glb(data: bytes) -> tuple[dict, bytes]:
    if len(data) < 20:
        raise ValueError("GLB too small")
    magic, version, total_len = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF" or version != 2:
        raise ValueError(f"Unsupported GLB header: magic={magic!r} version={version}")
    json_len, json_type = struct.unpack_from("<II", data, 12)
    if json_type != 0x4E4F534A:  # JSON
        raise ValueError(f"Expected JSON chunk, got {json_type:#x}")
    j = json.loads(data[20 : 20 + json_len].decode("utf-8"))
    bin_header_off = 20 + json_len
    if bin_header_off + 8 <= len(data):
        bin_len, bin_type = struct.unpack_from("<II", data, bin_header_off)
        if bin_type != 0x004E4942:  # BIN
            raise ValueError(f"Expected BIN chunk, got {bin_type:#x}")
        bin_data = data[bin_header_off + 8 : bin_header_off + 8 + bin_len]
    else:
        bin_data = b""
    return j, bin_data


def build_glb(j: dict, bin_data: bytes) -> bytes:
    json_bytes = json.dumps(j, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "
    bin_padded = bin_data
    rem = len(bin_padded) % 4
    if rem:
        bin_padded += b"\x00" * (4 - rem)
    total = 12 + 8 + len(json_bytes) + (8 + len(bin_padded) if bin_padded else 0)
    out = bytearray()
    out += struct.pack("<4sII", b"glTF", 2, total)
    out += struct.pack("<II", len(json_bytes), 0x4E4F534A)
    out += json_bytes
    if bin_padded:
        out += struct.pack("<II", len(bin_padded), 0x004E4942)
        out += bin_padded
    return bytes(out)


def analyze_image_roles(j: dict) -> dict[int, set[str]]:
    tex_by_img: dict[int, list[int]] = {}
    for ti, t in enumerate(j.get("textures", [])):
        src = t.get("source")
        ext_webp = (t.get("extensions") or {}).get("EXT_texture_webp", {}).get("source")
        idx = src if src is not None else ext_webp
        if idx is not None:
            tex_by_img.setdefault(idx, []).append(ti)

    roles_by_tex: dict[int, set[str]] = {}
    for m in j.get("materials", []):
        am = m.get("alphaMode", "OPAQUE")
        pbr = m.get("pbrMetallicRoughness") or {}
        if "baseColorTexture" in pbr:
            roles_by_tex.setdefault(pbr["baseColorTexture"]["index"], set()).add(f"baseColor:{am}")
        if "metallicRoughnessTexture" in pbr:
            roles_by_tex.setdefault(pbr["metallicRoughnessTexture"]["index"], set()).add("mr")
        if "normalTexture" in m:
            roles_by_tex.setdefault(m["normalTexture"]["index"], set()).add("normal")
        if "occlusionTexture" in m:
            roles_by_tex.setdefault(m["occlusionTexture"]["index"], set()).add("occlusion")
        if "emissiveTexture" in m:
            roles_by_tex.setdefault(m["emissiveTexture"]["index"], set()).add("emissive")
        sg = (m.get("extensions") or {}).get("KHR_materials_pbrSpecularGlossiness") or {}
        if "diffuseTexture" in sg:
            roles_by_tex.setdefault(sg["diffuseTexture"]["index"], set()).add(f"diffuseSG:{am}")
        if "specularGlossinessTexture" in sg:
            roles_by_tex.setdefault(sg["specularGlossinessTexture"]["index"], set()).add("specGloss")

    roles_by_img: dict[int, set[str]] = {}
    for ii, tis in tex_by_img.items():
        s: set[str] = set()
        for ti in tis:
            s |= roles_by_tex.get(ti, {"other"})
        roles_by_img[ii] = s
    return roles_by_img


def image_has_real_alpha(pil: Image.Image) -> bool:
    if pil.mode in ("RGBA", "LA", "PA"):
        return pil.getextrema()[-1][0] < 255
    if pil.mode == "P" and "transparency" in pil.info:
        return pil.convert("RGBA").getextrema()[-1][0] < 255
    return False


def audit(files: list[Path]) -> None:
    total = img_total = png_total = jpg_total = geom_total = 0
    png_alpha = png_opaque = 0
    png_n = jpg_n = 0
    png_rows = []
    jpg_rows = []

    for p in files:
        data = p.read_bytes()
        j, bin_data = parse_glb(data)
        bvs = j.get("bufferViews", [])
        roles_by_img = analyze_image_roles(j)
        total += len(data)
        file_img = 0
        for ii, im in enumerate(j.get("images", [])):
            if "bufferView" not in im:
                continue
            bv = bvs[im["bufferView"]]
            off = bv.get("byteOffset", 0)
            raw = bin_data[off : off + bv["byteLength"]]
            sz = len(raw)
            file_img += sz
            mime = im.get("mimeType", "?")
            roles = sorted(roles_by_img.get(ii, set()))
            try:
                with Image.open(BytesIO(raw)) as pil:
                    w, h = pil.size
                    mode = pil.mode
                    ha = image_has_real_alpha(pil)
            except Exception as e:
                w = h = 0
                mode = f"ERR:{e}"
                ha = True
            if mime == "image/png":
                png_total += sz
                png_n += 1
                if ha:
                    png_alpha += sz
                else:
                    png_opaque += sz
                if sz >= MB:
                    png_rows.append((sz, p.as_posix(), ii, w, h, mode, ha, roles))
            elif mime == "image/jpeg":
                jpg_total += sz
                jpg_n += 1
                if sz >= 3 * MB:
                    jpg_rows.append((sz, p.as_posix(), ii, w, h, mode, ha, roles))
        img_total += file_img
        geom_total += max(0, len(bin_data) - file_img)

    print(f"Total GLBs: {len(files)} files, {total/MB:.1f} MB")
    print(f"  Images: {img_total/MB:.1f} MB")
    print(f"    PNG ({png_n}): {png_total/MB:.1f} MB (opaque={png_opaque/MB:.1f} MB, alpha={png_alpha/MB:.1f} MB)")
    print(f"    JPEG ({jpg_n}): {jpg_total/MB:.1f} MB")
    print(f"  Geom/Anim/Other: {geom_total/MB:.1f} MB")
    print("\n=== PNGs >= 1 MB ===")
    for sz, p, ii, w, h, mode, ha, roles in sorted(png_rows, reverse=True):
        print(f"  {sz/MB:6.2f} MB | {w}x{h} {mode:4s} alpha={str(ha):5s} roles={roles} | {p}#{ii}")
    print("\n=== JPEGs >= 3 MB ===")
    for sz, p, ii, w, h, mode, ha, roles in sorted(jpg_rows, reverse=True):
        print(f"  {sz/MB:6.2f} MB | {w}x{h} {mode:4s} roles={roles} | {p}#{ii}")


def verify_glb_bytes(data: bytes) -> None:
    magic, version, total_len = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF" or version != 2 or total_len != len(data):
        raise ValueError(f"Invalid GLB header after write: magic={magic!r} version={version} total_len={total_len} actual={len(data)}")
    j, bin_data = parse_glb(data)
    bvs = j.get("bufferViews", [])
    for bvi, bv in enumerate(bvs):
        off = bv.get("byteOffset", 0)
        length = bv["byteLength"]
        if off < 0 or off + length > len(bin_data):
            raise ValueError(f"bufferView {bvi} out of bounds: {off}+{length} > {len(bin_data)}")
    for ii, im in enumerate(j.get("images", [])):
        if "bufferView" not in im:
            continue
        bv = bvs[im["bufferView"]]
        off = bv.get("byteOffset", 0)
        raw = bin_data[off : off + bv["byteLength"]]
        with Image.open(BytesIO(raw)) as check_img:
            check_img.verify()


def compress_glb(
    path: Path,
    battlefield_max_dim: int,
    model_max_dim: int,
    mr_max_dim: int,
    jpeg_quality: int,
    dry_run: bool,
) -> tuple[int, int, int]:
    """Returns (old_bytes, new_bytes, images_changed)."""
    data = path.read_bytes()
    old_size = len(data)
    j, bin_data = parse_glb(data)
    bvs = j.get("bufferViews", [])
    images = j.get("images", [])
    if not images:
        return old_size, old_size, 0

    is_battlefield = "world/battlefields/" in path.as_posix()
    max_dim = battlefield_max_dim if is_battlefield else model_max_dim
    roles_by_img = analyze_image_roles(j)

    # Track bufferView replacements ONLY if uniquely owned by a single image.
    bv_ref_counts: dict[int, int] = {}
    for im in images:
        if "bufferView" in im:
            bv_ref_counts[im["bufferView"]] = bv_ref_counts.get(im["bufferView"], 0) + 1
    for acc in j.get("accessors", []):
        if "bufferView" in acc:
            bv_ref_counts[acc["bufferView"]] = bv_ref_counts.get(acc["bufferView"], 0) + 1
        sp = acc.get("sparse")
        if sp:
            for k in ("indices", "values"):
                if k in sp and "bufferView" in sp[k]:
                    bv_ref_counts[sp[k]["bufferView"]] = bv_ref_counts.get(sp[k]["bufferView"], 0) + 1
    for mesh in j.get("meshes", []):
        for prim in mesh.get("primitives", []):
            ext = (prim.get("extensions") or {}).get("KHR_draco_mesh_compression")
            if ext and "bufferView" in ext:
                bv_ref_counts[ext["bufferView"]] = bv_ref_counts.get(ext["bufferView"], 0) + 1

    replacements: dict[int, tuple[bytes, str]] = {}
    changed = 0

    for ii, im in enumerate(images):
        if "bufferView" not in im:
            continue
        bvi = im["bufferView"]
        if bv_ref_counts.get(bvi, 0) != 1:
            continue
        bv = bvs[bvi]
        off = bv.get("byteOffset", 0)
        raw = bin_data[off : off + bv["byteLength"]]
        mime = im.get("mimeType", "")
        if mime not in ("image/png", "image/jpeg"):
            continue
        roles = roles_by_img.get(ii, set())
        # Keep normal maps as PNG if they were PNG (avoid JPEG ringing on tangent normals).
        is_normal = "normal" in roles
        is_mr = "mr" in roles
        img_max_dim = mr_max_dim if (is_mr and not is_normal and "baseColor:OPAQUE" not in roles and "baseColor:MASK" not in roles and "baseColor:BLEND" not in roles) else max_dim

        try:
            with Image.open(BytesIO(raw)) as pil:
                pil.load()
                w, h = pil.size
                has_alpha = image_has_real_alpha(pil)
                resized = False
                target_pil = pil
                if max(w, h) > img_max_dim:
                    scale = img_max_dim / max(w, h)
                    nw = max(1, round(w * scale))
                    nh = max(1, round(h * scale))
                    target_pil = pil.resize((nw, nh), Image.Resampling.LANCZOS)
                    resized = True

                candidates: list[tuple[bytes, str]] = []
                # Always consider PNG if alpha, normal, or already small/non-color.
                if mime == "image/png" and (has_alpha or is_normal or is_mr):
                    buf = BytesIO()
                    save_img = target_pil
                    if not has_alpha and save_img.mode in ("RGBA", "LA"):
                        save_img = save_img.convert("RGB")
                    save_img.save(buf, format="PNG", optimize=True)
                    candidates.append((buf.getvalue(), "image/png"))
                else:
                    # Opaque color/diffuse/emissive/occlusion or existing JPEG -> JPEG.
                    buf = BytesIO()
                    rgb = target_pil.convert("RGB") if target_pil.mode != "RGB" else target_pil
                    rgb.save(buf, format="JPEG", quality=jpeg_quality, optimize=True, progressive=False)
                    candidates.append((buf.getvalue(), "image/jpeg"))
                    # Also keep resized PNG candidate if originally PNG so we never inflate it.
                    if mime == "image/png" and resized:
                        pbuf = BytesIO()
                        target_pil.save(pbuf, format="PNG", optimize=True)
                        candidates.append((pbuf.getvalue(), "image/png"))

                best_bytes, best_mime = min(candidates, key=lambda c: len(c[0]))
                # Only replace if meaningfully smaller (at least 5% or >64 KB saved)
                # or if we resized above max_dim (to save GPU VRAM too).
                savings = len(raw) - len(best_bytes)
                if (savings > max(65536, int(len(raw) * 0.05))) or (resized and savings >= 0):
                    replacements[bvi] = (best_bytes, best_mime)
                    changed += 1
        except Exception as exc:
            print(f"  WARN: skipping image {path}#{ii}: {exc}", file=sys.stderr)

    if not replacements:
        return old_size, old_size, 0

    # Rebuild BIN buffer preserving exact order & 4-byte alignment of all bufferViews.
    # For non-image bufferViews, keep any byteOffset/byteLength intact cleanly by rebuilding sequentially
    # ONLY for non-overlapping bufferViews; verify no overlaps first.
    ranges = []
    for bvi, bv in enumerate(bvs):
        s = bv.get("byteOffset", 0)
        e = s + bv["byteLength"]
        ranges.append((s, e, bvi))
    ranges.sort()
    has_overlap = any(ranges[i][1] > ranges[i + 1][0] for i in range(len(ranges) - 1))

    new_bin = bytearray()
    if not has_overlap:
        new_bvs = [dict(bv) for bv in bvs]
        for s, e, bvi in ranges:
            pad = align4(len(new_bin)) - len(new_bin)
            if pad:
                new_bin += b"\x00" * pad
            new_off = len(new_bin)
            if bvi in replacements:
                blob, _ = replacements[bvi]
            else:
                blob = bin_data[s:e]
            new_bin += blob
            new_bvs[bvi]["byteOffset"] = new_off
            new_bvs[bvi]["byteLength"] = len(blob)
        j["bufferViews"] = new_bvs
    else:
        # Fallback for overlapping bufferViews: keep original bin intact and append replaced images.
        new_bin = bytearray(bin_data)
        for bvi, (blob, _) in replacements.items():
            pad = align4(len(new_bin)) - len(new_bin)
            if pad:
                new_bin += b"\x00" * pad
            new_off = len(new_bin)
            new_bin += blob
            j["bufferViews"][bvi]["byteOffset"] = new_off
            j["bufferViews"][bvi]["byteLength"] = len(blob)

    for ii, im in enumerate(images):
        bvi = im.get("bufferView")
        if bvi in replacements:
            im["mimeType"] = replacements[bvi][1]

    if j.get("buffers"):
        j["buffers"][0]["byteLength"] = align4(len(new_bin))

    out_bytes = build_glb(j, bytes(new_bin))
    if len(out_bytes) >= old_size:
        return old_size, old_size, 0

    verify_glb_bytes(out_bytes)
    if not dry_run:
        path.write_bytes(out_bytes)
    return old_size, len(out_bytes), changed


def collect_glbs(roots: list[str]) -> list[Path]:
    found: list[Path] = []
    for r in roots:
        p = Path(r)
        if p.is_file() and p.suffix.lower() == ".glb":
            found.append(p)
        elif p.is_dir():
            found.extend(sorted(p.rglob("*.glb")))
    return found


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("paths", nargs="*", default=["src/assets", "public"])
    ap.add_argument("--audit", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--battlefield-max-dim", type=int, default=4096)
    ap.add_argument("--model-max-dim", type=int, default=2048)
    ap.add_argument("--mr-max-dim", type=int, default=1024)
    ap.add_argument("--quality", type=int, default=82)
    args = ap.parse_args()

    files = collect_glbs(args.paths)
    if args.audit:
        audit(files)
        return

    old_total = new_total = changed_files = changed_imgs = 0
    for p in files:
        old_sz, new_sz, n_chg = compress_glb(
            p,
            battlefield_max_dim=args.battlefield_max_dim,
            model_max_dim=args.model_max_dim,
            mr_max_dim=args.mr_max_dim,
            jpeg_quality=args.quality,
            dry_run=args.dry_run,
        )
        old_total += old_sz
        new_total += new_sz
        if n_chg and new_sz < old_sz:
            changed_files += 1
            changed_imgs += n_chg
            print(f"  {old_sz/MB:6.2f} -> {new_sz/MB:6.2f} MB (-{(old_sz-new_sz)/MB:5.2f} MB, {n_chg} img) | {p.as_posix()}")

    print(
        f"\n{'[DRY RUN] ' if args.dry_run else ''}"
        f"Total: {old_total/MB:.2f} -> {new_total/MB:.2f} MB "
        f"(saved {(old_total-new_total)/MB:.2f} MB across {changed_files}/{len(files)} files, {changed_imgs} images)"
    )


if __name__ == "__main__":
    main()
