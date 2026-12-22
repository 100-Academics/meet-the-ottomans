import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildWalkTrack,
  attachSplitModelAnimation,
  CHUNK_PIVOTS,
  SPLIT_CHUNK_NAMES,
  WALK_DURATION_SECONDS,
} from '@/util/splitModelAnimation';

describe('buildWalkTrack', () => {
  const track = buildWalkTrack('world');

  it('is a looping walk clip of the authored duration', () => {
    expect(track.name).toBe('walk');
    expect(track.duration).toBe(WALK_DURATION_SECONDS);
  });

  it('has one shared input timeline and one output per curve', () => {
    expect(track.inputs).toHaveLength(1);
    expect(track.inputs[0].components).toBe(1);
    // 0, 0.2, 0.4, 0.6, 0.8 — last keyframe repeats the first for a seamless loop.
    [...track.inputs[0].data].forEach((t, i) => expect(t).toBeCloseTo(i * 0.2, 6));
    expect(track.outputs).toHaveLength(track.curves.length);
    // 6 rotation curves + 1 torso bob + 4 limb-stretch scale curves.
    expect(track.curves).toHaveLength(11);
  });

  it('targets every chunk by root-relative node path', () => {
    const targets = track.curves.flatMap((c: any) => c.paths.map((p: any) => p.entityPath.join('/')));
    for (const chunk of SPLIT_CHUNK_NAMES) {
      expect(targets).toContain(`world/${chunk}`);
    }
    expect(track.curves.every((c: any) => c.paths[0].component === 'graph')).toBe(true);
  });

  it('swings limbs about the X axis with opposite-phase arm/leg pairs', () => {
    const byChunk = new Map(
      track.curves
        .filter((c: any) => c.paths[0].propertyPath[0] === 'localRotation')
        .map((c: any) => [c.paths[0].entityPath[1], c]),
    );
    const outData = (chunk: string) => track.outputs[(byChunk.get(chunk) as any).output].data as Float32Array;
    const firstQuat = (chunk: string) => outData(chunk).slice(0, 4);
    // Quaternion about X: (sin(a/2), 0, 0, cos(a/2)) — y and z stay zero.
    for (const chunk of ['legL', 'legR', 'armL', 'armR']) {
      const q = firstQuat(chunk);
      expect(q[1]).toBe(0);
      expect(q[2]).toBe(0);
    }
    // legL forward (+angle) while legR is back (-angle) at t=0.
    expect(firstQuat('legL')[0]).toBeGreaterThan(0);
    expect(firstQuat('legR')[0]).toBeLessThan(0);
    // Final keyframe repeats the first, so the loop closes.
    const last = outData('legL').slice(-4);
    expect([...last]).toEqual([...firstQuat('legL')]);
  });

  it('limbs stretch along their long axis in phase with the swing', () => {
    const scaleCurve = (chunk: string) =>
      track.curves.find((c: any) => c.paths[0].entityPath[1] === chunk && c.paths[0].propertyPath[0] === 'localScale') as any;
    for (const chunk of ['legL', 'legR', 'armL', 'armR']) {
      const data = track.outputs[scaleCurve(chunk).output].data as Float32Array;
      for (let k = 0; k < data.length; k += 3) {
        expect(data[k]).toBe(1);
        expect(data[k + 2]).toBe(1);
      }
    }
    // legL is forward at t=0, so it stretches; legR trails, so it compresses.
    expect(track.outputs[scaleCurve('legL').output].data[1]).toBeCloseTo(1.18, 6);
    expect(track.outputs[scaleCurve('legR').output].data[1]).toBeCloseTo(0.82, 6);
    // Arms are opposite-phase to the legs on the same side.
    expect(track.outputs[scaleCurve('armL').output].data[1]).toBeCloseTo(0.85, 6);
  });

  it('torso bob preserves the chunk pivot X/Z', () => {
    const torsoPos = track.curves.find((c: any) => c.paths[0].propertyPath[0] === 'localPosition') as any;
    const data = track.outputs[torsoPos.output].data as Float32Array;
    for (let k = 0; k < data.length; k += 3) {
      expect(data[k]).toBe(CHUNK_PIVOTS.torso[0]);
      expect(data[k + 2]).toBe(CHUNK_PIVOTS.torso[2]);
    }
  });
});

describe('attachSplitModelAnimation', () => {
  it('is a no-op for entities without chunk children', () => {
    const fake = { name: 'world', children: [{ name: 'textured_mesh.obj' }] } as any;
    expect(attachSplitModelAnimation(fake)).toBe(false);
    expect(fake.addComponent).toBeUndefined();
  });

  it('adds an anim component and assigns the walk track when chunks are present', () => {
    const calls: Array<[string, any]> = [];
    const fake = {
      name: 'world',
      children: SPLIT_CHUNK_NAMES.map((name) => ({ name })),
      anim: undefined as any,
      addComponent(type: string, opts: any) {
        calls.push([type, opts]);
        fake.anim = {
          assignAnimation: vi.fn(),
          set playing(_v: boolean) {},
          set speed(_v: number) {},
        };
      },
    } as any;
    expect(attachSplitModelAnimation(fake)).toBe(true);
    expect(calls).toEqual([['anim', { activate: true }]]);
    expect(fake.anim.assignAnimation).toHaveBeenCalledTimes(1);
    expect(fake.anim.assignAnimation.mock.calls[0][0]).toBe('walk');
  });
});

describe('OldFrenchSoldier_split.glb', () => {
  function readGlbJson(path: string) {
    const buf = readFileSync(path);
    const len = buf.readUInt32LE(8);
    let offset = 12;
    while (offset < len) {
      const clen = buf.readUInt32LE(offset);
      const ctype = buf.readUInt32LE(offset + 4);
      if (ctype === 0x4E4F534A) return JSON.parse(buf.toString('utf8', offset + 8, offset + 8 + clen));
      offset += 8 + clen;
    }
    throw new Error('no JSON chunk');
  }

  it('has one chunk node per body part, pivoted at the joints', () => {
    const gltf = readGlbJson(join(process.cwd(), 'src/assets/models/npc/OldFrenchSoldier_split.glb'));
    const byName = new Map(gltf.nodes.map((n: any) => [n.name, n]));
    for (const chunk of SPLIT_CHUNK_NAMES) {
      expect(byName.get(chunk).translation).toEqual([...CHUNK_PIVOTS[chunk]]);
    }
    expect(byName.get('world').children).toHaveLength(SPLIT_CHUNK_NAMES.length);
  });

  it('contains every source triangle (plus joint-overlap duplicates)', () => {
    const countTris = (p: string) => {
      const gltf = readGlbJson(join(process.cwd(), p));
      return gltf.meshes.reduce(
        (sum: number, m: any) => sum + gltf.accessors[m.primitives[0].indices].count / 3,
        0,
      );
    };
    const split = countTris('src/assets/models/npc/OldFrenchSoldier_split.glb');
    const orig = countTris('src/assets/models/npc/OldFrenchSoldier.glb');
    expect(split).toBeGreaterThanOrEqual(orig);
    // Overlap duplication stays bounded (margin band only, not whole chunks).
    expect(split).toBeLessThan(orig * 1.4);
  });

  it('keeps the original textures and material', () => {
    const split = readGlbJson(join(process.cwd(), 'src/assets/models/npc/OldFrenchSoldier_split.glb'));
    const orig = readGlbJson(join(process.cwd(), 'src/assets/models/npc/OldFrenchSoldier.glb'));
    expect(split.images).toHaveLength(orig.images.length);
    expect(split.materials).toEqual(orig.materials);
    expect(split.textures).toEqual(orig.textures);
  });
});
