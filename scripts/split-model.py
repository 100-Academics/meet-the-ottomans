#!/usr/bin/env python3
"""Split a single-mesh, single-material glTF/GLB into chunk nodes for
node-transform animation (no skinning).

Usage: python scripts/split-model.py <input.glb> <output.glb>

Each triangle is assigned to a chunk by its centroid:

    cy >  HEAD_Y          -> head
    cy < HIP_Y            -> legL (cx >= 0) / legR (cx < 0)
    ARM_Y_MIN..HEAD_Y and |cx| > ARM_X -> armL (cx > 0) / armR (cx < 0)
    otherwise             -> torso

Chunk vertices are stored relative to a pivot (shoulder / hip / neck /
pelvis) and the chunk node is translated to that pivot, so rotating the
node swings the chunk around the joint. PlayCanvas `anim` curves can then
drive `localRotation` / `localPosition` on the named chunk nodes directly
-- no SkinInstance, no per-vertex skinning, no per-frame bone matrices.

Triangles within OVERLAP_MARGIN of a cut plane are duplicated into the
neighbouring chunk (shifted 2 mm along the cut axis so the duplicate
surfaces do not z-fight). The chunks therefore interpenetrate at joints
instead of separating into visible gaps when they swing.

Only models with one mesh, one primitive, POSITION/NORMAL/TEXCOORD_0
attributes, uint32 indices and embedded images are supported.
"""
import array
import json
import struct
import sys

CHUNKS = [
    # name, pivot (x, y, z)
    ("head",  (0.00, 0.62, 0.0)),
    ("armL",  (0.26, 0.55, 0.0)),
    ("armR",  (-0.26, 0.55, 0.0)),
    ("legL",  (0.13, -0.28, 0.0)),
    ("legR",  (-0.13, -0.28, 0.0)),
    ("torso", (0.00, -0.28, 0.0)),
]
HEAD_Y = 0.62
HIP_Y = -0.28
ARM_Y_MIN = -0.05
ARM_X = 0.26
OVERLAP_MARGIN = 0.07
OVERLAP_EPS = 0.002  # 2 mm separation for duplicated overlap triangles


def read_glb(path):
    with open(path, "rb") as f:
        magic, version, length = struct.unpack("<III", f.read(12))
        assert magic == 0x46546C67 and version == 2, "not a glTF 2.0 binary"
        chunks = []
        while f.tell() < length:
            clen, ctype = struct.unpack("<II", f.read(8))
            chunks.append((ctype, f.read(clen)))
    gltf = json.loads(next(d for ct, d in chunks if ct == 0x4E4F534A).decode())
    bin_data = next(d for ct, d in chunks if ct == 0x004E4942)
    return gltf, bin_data


def accessor_bytes(gltf, bin_data, idx):
    a = gltf["accessors"][idx]
    bv = gltf["bufferViews"][a["bufferView"]]
    return bin_data[bv.get("byteOffset", 0) + a.get("byteOffset", 0):
                    bv.get("byteOffset", 0) + a.get("byteOffset", 0) + bv["byteLength"]]


def decode_accessor(gltf, bin_data, idx):
    a = gltf["accessors"][idx]
    bv = gltf["bufferViews"][a["bufferView"]]
    assert "byteStride" not in bv, "strided accessors not supported"
    fmt = {5125: "I", 5126: "f"}[a["componentType"]]
    ncomp = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
    raw = accessor_bytes(gltf, bin_data, idx)[: a["count"] * ncomp * struct.calcsize(fmt)]
    return array.array(fmt, raw), ncomp, a


def classify(cx, cy):
    if cy > HEAD_Y:
        return "head"
    if cy < HIP_Y:
        return "legL" if cx >= 0 else "legR"
    if ARM_Y_MIN <= cy <= HEAD_Y and abs(cx) > ARM_X:
        return "armL" if cx > 0 else "armR"
    return "torso"


def build_chunk(gltf, bin_data, chunk_name, pivot, tris, attrs):
    """tris: list of ((i0, i1, i2), offset) — original vertex indices plus a
    small POSITION offset for duplicated overlap triangles (zero otherwise).
    Vertices are deduplicated per (original index, offset) so the same
    source vertex can appear both as a primary and as an overlap copy."""
    remap = {}
    verts = []  # (original index, offset)
    new_indices = []
    for tri, offset in tris:
        for vi in tri:
            key = (vi, offset)
            if key not in remap:
                remap[key] = len(verts)
                verts.append(key)
            new_indices.append(remap[key])
    out = {}
    for attr_name, (arr, ncomp, _a) in attrs.items():
        values = []
        for vi, offset in verts:
            row = arr[vi * ncomp:(vi + 1) * ncomp]
            if attr_name == "POSITION":
                values.extend([row[0] - pivot[0] + offset[0],
                               row[1] - pivot[1] + offset[1],
                               row[2] - pivot[2] + offset[2]])
            else:
                values.extend(row)
        out[attr_name] = array.array("f", values)
    return out, new_indices


def main(src, dst):
    gltf, bin_data = read_glb(src)
    assert len(gltf["meshes"]) == 1, "expected exactly one mesh"
    prim = gltf["meshes"][0]["primitives"][0]
    assert prim.get("mode", 4) == 4, "expected triangles"
    assert set(prim["attributes"]) == {"POSITION", "TEXCOORD_0", "NORMAL"}, prim["attributes"]
    assert gltf["accessors"][prim["indices"]]["componentType"] == 5125, "expected uint32 indices"
    assert len(gltf["nodes"]) == 2, f"expected 2 nodes, got {len(gltf['nodes'])}"

    attrs = {name: decode_accessor(gltf, bin_data, idx) for name, idx in prim["attributes"].items()}
    pos = attrs["POSITION"][0]
    indices = decode_accessor(gltf, bin_data, prim["indices"])[0]
    assert len(indices) % 3 == 0

    by_chunk = {name: [] for name, _ in CHUNKS}
    for t in range(0, len(indices), 3):
        tri = (indices[t], indices[t + 1], indices[t + 2])
        cx = sum(pos[3 * v] for v in tri) / 3
        cy = sum(pos[3 * v + 1] for v in tri) / 3
        primary = classify(cx, cy)
        # (chunk, offset) pairs for this triangle: always the primary chunk
        # at zero offset, plus any overlapping neighbour within the margin.
        targets = {primary: (0.0, 0.0, 0.0)}
        if primary in ("head", "torso") and HEAD_Y - OVERLAP_MARGIN <= cy <= HEAD_Y + OVERLAP_MARGIN:
            targets["torso" if primary == "head" else "head"] = (0.0, -OVERLAP_EPS if primary == "head" else OVERLAP_EPS, 0.0)
        if primary in ("legL", "legR", "torso") and HIP_Y - OVERLAP_MARGIN <= cy <= HIP_Y + OVERLAP_MARGIN:
            leg = "legL" if cx >= 0 else "legR"
            targets["torso" if primary != "torso" else leg] = (0.0, -OVERLAP_EPS if primary != "torso" else OVERLAP_EPS, 0.0)
        if primary in ("armL", "armR", "torso") and ARM_Y_MIN <= cy <= HEAD_Y and ARM_X - OVERLAP_MARGIN <= abs(cx) <= ARM_X + OVERLAP_MARGIN:
            arm = "armL" if cx > 0 else "armR"
            targets["torso" if primary != "torso" else arm] = (-OVERLAP_EPS * (1 if cx > 0 else -1) if primary != "torso" else OVERLAP_EPS * (1 if cx > 0 else -1), 0.0, 0.0)
        for chunk, offset in targets.items():
            by_chunk[chunk].append((tri, offset))
    total = sum(len(v) for v in by_chunk.values())
    assert total >= len(indices) // 3, f"triangle loss: {total} < {len(indices) // 3}"
    for name, tris in by_chunk.items():
        assert tris, f"chunk {name} is empty -- thresholds need tuning for this model"
        print(f"  {name}: {len(tris)} tris")

    # Rebuild BIN: new chunk attribute/index data first, then the original
    # image byte ranges verbatim (images keep their bytes, bufferViews remapped).
    new_bin = bytearray()
    new_accessors, new_buffer_views, new_meshes, new_nodes = [], [], [], []
    for chunk_name, pivot in CHUNKS:
        data, new_indices = build_chunk(gltf, bin_data, chunk_name, pivot, by_chunk[chunk_name], attrs)
        attr_accessors = {}
        for attr_name in ("POSITION", "TEXCOORD_0", "NORMAL"):
            arr = data[attr_name]
            ncomp = {"POSITION": 3, "TEXCOORD_0": 2, "NORMAL": 3}[attr_name]
            off = len(new_bin)
            new_bin.extend(arr.tobytes())
            new_buffer_views.append({"buffer": 0, "byteOffset": off, "byteLength": len(arr.tobytes())})
            vals = [arr[i] for i in range(len(arr))]
            new_accessors.append({
                "bufferView": len(new_buffer_views) - 1,
                "componentType": 5126,
                "count": len(arr) // ncomp,
                "type": {3: "VEC3", 2: "VEC2"}[ncomp],
                "min": [min(vals[i::ncomp]) for i in range(ncomp)],
                "max": [max(vals[i::ncomp]) for i in range(ncomp)],
            })
            attr_accessors[attr_name] = len(new_accessors) - 1
        idx_arr = array.array("I", new_indices)
        off = len(new_bin)
        new_bin.extend(idx_arr.tobytes())
        new_buffer_views.append({"buffer": 0, "byteOffset": off, "byteLength": len(idx_arr.tobytes())})
        new_accessors.append({
            "bufferView": len(new_buffer_views) - 1,
            "componentType": 5125,
            "count": len(idx_arr),
            "type": "SCALAR",
            "min": [0],
            "max": [len(idx_arr) and max(new_indices) or 0],
        })
        new_meshes.append({"name": chunk_name, "primitives": [{
            "attributes": attr_accessors, "indices": len(new_accessors) - 1,
            "material": prim.get("material", 0), "mode": 4,
        }]})
        new_nodes.append({"name": chunk_name, "mesh": len(new_meshes) - 1, "translation": list(pivot)})

    # Copy images/textures/materials; remap image bufferViews into the new BIN.
    new_images = []
    for img in gltf.get("images", []):
        src_bv = gltf["bufferViews"][img["bufferView"]]
        start = src_bv.get("byteOffset", 0)
        blob = bin_data[start:start + src_bv["byteLength"]]
        off = len(new_bin)
        new_bin.extend(blob)
        new_buffer_views.append({"buffer": 0, "byteOffset": off, "byteLength": len(blob)})
        new_images.append({"bufferView": len(new_buffer_views) - 1, "mimeType": img["mimeType"]})

    out = {
        "asset": gltf.get("asset", {"version": "2.0"}),
        "scene": 0,
        "scenes": [{"name": gltf.get("scenes", [{}])[0].get("name", "Scene 0"), "nodes": [0]}],
        "nodes": [{"name": gltf["nodes"][0].get("name", "world"),
                   "children": list(range(1, len(CHUNKS) + 1))}] + new_nodes,
        "meshes": new_meshes,
        "accessors": new_accessors,
        "bufferViews": new_buffer_views,
        "buffers": [{"byteLength": len(new_bin)}],
    }
    if new_images:
        out["images"] = new_images
        out["textures"] = gltf.get("textures", [])
    if "materials" in gltf:
        out["materials"] = gltf["materials"]
    if "samplers" in gltf:
        out["samplers"] = gltf["samplers"]

    js = json.dumps(out, separators=(",", ":")).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    bin_bytes = bytes(new_bin)
    bin_bytes += b"\x00" * ((4 - len(bin_bytes) % 4) % 4)
    with open(dst, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_bytes)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(bin_bytes), 0x004E4942)); f.write(bin_bytes)
    print(f"wrote {dst} ({len(bin_bytes) / 1024:.0f} KB BIN, {len(new_accessors)} accessors)")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: python scripts/split-model.py <input.glb> <output.glb>")
    main(sys.argv[1], sys.argv[2])
