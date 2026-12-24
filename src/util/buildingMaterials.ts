/**
 * Procedural world-space textures for untextured BlenderGIS building meshes.
 *
 * Nine battlefield GLBs (`Agincourt`, `Austerlitz`, `Constantinople`,
 * `Gettysburg`, `Kyiv`, `Orleans`, `Saigon`, `Stalingrad`, `Vienna`) export
 * extruded OpenStreetMap footprints as `Areas:building` with NO material and
 * NO `TEXCOORD_0` UVs, causing PlayCanvas to draw every house as a flat
 * white/grey box.
 *
 * Instead of bloating 20-90 MB GLB binaries or rewriting vertex buffers for
 * up to 591k vertices (`Orleans.glb`), this module attaches a cached
 * `StandardMaterial` with a custom GLSL `diffusePS` chunk that projects
 * seamless procedural wall-facade and roof-tile CanvasTextures in world space
 * using `vPositionW` and `vNormalW`, plus smooth bilinear neighborhood tinting
 * so neighboring buildings vary naturally without vertical seams.
 */
import {
  ADDRESS_REPEAT,
  Color,
  CULLFACE_NONE,
  FILTER_LINEAR,
  FILTER_LINEAR_MIPMAP_LINEAR,
  SHADERLANGUAGE_GLSL,
  StandardMaterial,
  Texture,
  type AppBase,
  type Entity,
} from 'playcanvas';

export type BuildingStyle = 'medieval' | 'ottoman' | 'colonial' | 'concrete' | 'tropical';
export type RoofStyle = 'terracotta' | 'slate' | 'concrete';

export interface BuildingPalette {
  id: string;
  wallStyle: BuildingStyle;
  roofStyle: RoofStyle;
  /** Wall facade canvas base color (sRGB hex). */
  wallBaseHex: string;
  /** Trim / ledge / mortar accent color (sRGB hex). */
  wallAccentHex: string;
  /** Window frame / shutter accent color (sRGB hex). */
  shutterHex: string;
  /** Linear RGB multiplier A for smooth world-space house tint variation. */
  wallTintA: [number, number, number];
  /** Linear RGB multiplier B for smooth world-space house tint variation. */
  wallTintB: [number, number, number];
  /** Roof canvas base color (sRGB hex). */
  roofBaseHex: string;
  /** Roof tile seam / shadow color (sRGB hex). */
  roofDarkHex: string;
  /** Linear RGB multiplier for roofs. */
  roofTint: [number, number, number];
  /** World meters per horizontal/vertical repeat of the wall facade texture. */
  wallTileMeters: number;
  /** World meters per repeat of the roof texture. */
  roofTileMeters: number;
}

export const BUILDING_PALETTES: Record<string, BuildingPalette> = {
  constantinople: {
    id: 'constantinople',
    wallStyle: 'ottoman',
    roofStyle: 'terracotta',
    wallBaseHex: '#e6d8c3',
    wallAccentHex: '#c8b094',
    shutterHex: '#6c422c',
    wallTintA: [1.0, 0.92, 0.80],
    wallTintB: [0.92, 0.72, 0.56],
    roofBaseHex: '#b45a3a',
    roofDarkHex: '#73311e',
    roofTint: [1.0, 0.88, 0.78],
    wallTileMeters: 12,
    roofTileMeters: 9,
  },
  medieval: {
    id: 'medieval',
    wallStyle: 'medieval',
    roofStyle: 'terracotta',
    wallBaseHex: '#dfd5c3',
    wallAccentHex: '#b9aa92',
    shutterHex: '#4f3827',
    wallTintA: [1.0, 0.96, 0.88],
    wallTintB: [0.85, 0.78, 0.68],
    roofBaseHex: '#8d533c',
    roofDarkHex: '#522f22',
    roofTint: [0.95, 0.88, 0.84],
    wallTileMeters: 12,
    roofTileMeters: 10,
  },
  vienna: {
    id: 'vienna',
    wallStyle: 'ottoman',
    roofStyle: 'terracotta',
    wallBaseHex: '#ede1c8',
    wallAccentHex: '#cfc0a3',
    shutterHex: '#594a3c',
    wallTintA: [1.0, 0.95, 0.84],
    wallTintB: [0.96, 0.82, 0.64],
    roofBaseHex: '#aa4f33',
    roofDarkHex: '#6b2c1a',
    roofTint: [1.0, 0.88, 0.82],
    wallTileMeters: 14,
    roofTileMeters: 10,
  },
  colonial: {
    id: 'colonial',
    wallStyle: 'colonial',
    roofStyle: 'slate',
    wallBaseHex: '#b9694f',
    wallAccentHex: '#d7c8b6',
    shutterHex: '#2f3e3b',
    wallTintA: [1.0, 0.92, 0.86],
    wallTintB: [0.82, 0.82, 0.84],
    roofBaseHex: '#535b63',
    roofDarkHex: '#2f343a',
    roofTint: [0.92, 0.94, 0.98],
    wallTileMeters: 12,
    roofTileMeters: 9,
  },
  concrete: {
    id: 'concrete',
    wallStyle: 'concrete',
    roofStyle: 'concrete',
    wallBaseHex: '#c6c0b6',
    wallAccentHex: '#9d9589',
    shutterHex: '#43484f',
    wallTintA: [0.96, 0.93, 0.88],
    wallTintB: [0.78, 0.74, 0.70],
    roofBaseHex: '#585a5c',
    roofDarkHex: '#35373a',
    roofTint: [0.92, 0.92, 0.94],
    wallTileMeters: 16,
    roofTileMeters: 12,
  },
  tropical: {
    id: 'tropical',
    wallStyle: 'tropical',
    roofStyle: 'terracotta',
    wallBaseHex: '#e6d8ad',
    wallAccentHex: '#c9b487',
    shutterHex: '#395a4b',
    wallTintA: [1.0, 0.94, 0.80],
    wallTintB: [0.82, 0.88, 0.76],
    roofBaseHex: '#a55c3e',
    roofDarkHex: '#633322',
    roofTint: [0.96, 0.86, 0.78],
    wallTileMeters: 12,
    roofTileMeters: 9,
  },
};

// Keep each regional finish separately cached even when it shares a facade layout.
const finishes: Record<string, [string, string, string, string, RoofStyle]> = {
  orleans: ['medieval', '#eee0c4', '#b39879', '#565961', 'slate'],
  stalingrad: ['colonial', '#975d49', '#aa977e', '#4d4946', 'concrete'],
  austerlitz: ['vienna', '#e7d7b8', '#b29778', '#8d4633', 'terracotta'],
  ainjalut: ['constantinople', '#d6be94', '#a18461', '#b39975', 'concrete'],
  ridaniya: ['constantinople', '#e4c492', '#ab7951', '#c1a37e', 'concrete'],
  shahikot: ['constantinople', '#b99976', '#886a4e', '#a18465', 'concrete'],
  arnon: ['concrete', '#e6d8bd', '#bcae97', '#c6b8a2', 'concrete'],
  suez: ['concrete', '#dabc91', '#b59a79', '#ad997e', 'concrete'],
  gallipoli: ['constantinople', '#eee1cb', '#aca18a', '#b25939', 'terracotta'],
  pavia: ['vienna', '#e3ba8a', '#cf9764', '#b65835', 'terracotta'],
  chosin: ['medieval', '#e0dbcd', '#ab9c84', '#505461', 'slate'],
  verdun: ['colonial', '#bd9b83', '#ded2bb', '#514f52', 'slate'],
  legnica: ['medieval', '#cfbb98', '#af9271', '#805842', 'terracotta'],
  yorktown: ['colonial', '#a45d46', '#e7dfcc', '#665a4f', 'slate'],
};
for (const [id, [base, wallBaseHex, wallAccentHex, roofBaseHex, roofStyle]] of Object.entries(finishes)) {
  BUILDING_PALETTES[id] = {
    ...BUILDING_PALETTES[base], id, wallBaseHex, wallAccentHex, roofBaseHex, roofStyle,
    roofDarkHex: roofStyle === 'concrete' ? '#897c6b' : '#42342b',
    wallTileMeters: base === 'concrete' ? 13 : 11,
  };
}

/** Select a historical building palette from a battlefield model URL/path. */
export function resolveBuildingPaletteKey(modelUrl: string): string {
  const lower = (modelUrl ?? '').toLowerCase();
  for (const id of Object.keys(finishes)) if (lower.includes(id)) return id;
  if (lower.includes('constantinople')) return 'constantinople';
  if (lower.includes('vienna')) return 'vienna';
  if (lower.includes('agincourt')) return 'medieval';
  if (lower.includes('gettysburg')) return 'colonial';
  if (lower.includes('kyiv')) return 'concrete';
  if (lower.includes('saigon')) return 'tropical';
  return 'medieval';
}

export function getBuildingPaletteForModel(modelUrl: string): BuildingPalette {
  return BUILDING_PALETTES[resolveBuildingPaletteKey(modelUrl)] ?? BUILDING_PALETTES.medieval;
}

/** Match BlenderGIS extruded footprint nodes (`Areas:building`, `Areas:building.001`, etc.). */
export function isBuildingNodeName(name: string | undefined | null): boolean {
  if (!name) return false;
  return /areas:building/i.test(name);
}

/** Deterministic PRNG for repeatable textures across loads. */
function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function drawWallCanvas(palette: BuildingPalette): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rand = mulberry32(palette.id.length * 9137 + 41);

  // Base plaster / brick / concrete fill.
  ctx.fillStyle = palette.wallBaseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle surface noise speckles for stucco/stone tooth.
  for (let i = 0; i < 4800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 3.5;
    const h = 1 + rand() * 3.5;
    const light = rand() > 0.5;
    ctx.fillStyle = light ? 'rgba(255,250,240,0.06)' : 'rgba(30,22,16,0.06)';
    ctx.fillRect(x, y, w, h);
  }

  if (palette.wallStyle === 'colonial') {
    // Aged brick courses.
    const brickH = 8;
    const brickW = 16;
    ctx.strokeStyle = 'rgba(220,205,190,0.38)';
    ctx.lineWidth = 1.5;
    for (let row = 0; row < size / brickH; row++) {
      const y = row * brickH;
      const offset = (row % 2) * (brickW * 0.5);
      for (let col = -1; col <= size / brickW + 1; col++) {
        const x = col * brickW + offset;
        const tint = (rand() - 0.5) * 0.14;
        ctx.fillStyle = tint > 0 ? `rgba(255,210,180,${tint})` : `rgba(40,18,12,${-tint})`;
        ctx.fillRect(x, y, brickW, brickH);
        ctx.strokeRect(x, y, brickW, brickH);
      }
    }
  } else if (palette.wallStyle === 'concrete') {
    // Precast apartment panel grid & subtle weathering streaks.
    ctx.strokeStyle = 'rgba(55,52,48,0.22)';
    ctx.lineWidth = 2;
    for (let y = 0; y < size; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    for (let x = 0; x < size; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
  } else {
    // Stone / plaster subtle horizontal courses.
    ctx.fillStyle = palette.wallAccentHex;
    for (let y = 0; y < size; y += 32) {
      ctx.globalAlpha = 0.08 + rand() * 0.06;
      ctx.fillRect(0, y, size, 2);
    }
    ctx.globalAlpha = 1;
  }

  // Story layout: 4 floors × 4 bays per 512px tile (looks natural at ~12m repeat).
  const floors = 4;
  const bays = ['shahikot', 'ainjalut', 'ridaniya'].includes(palette.id) ? 3 : 4;
  const floorH = size / floors;
  const bayW = size / bays;

  for (let f = 0; f < floors; f++) {
    const floorTop = f * floorH;

    // Subtle horizontal cornice / stringcourse ledge between stories.
    ctx.fillStyle = palette.wallAccentHex;
    ctx.fillRect(0, floorTop, size, 8);
    ctx.fillStyle = 'rgba(20,16,12,0.18)';
    ctx.fillRect(0, floorTop + 8, size, 3);

    // Medieval timber framing posts.
    if (palette.wallStyle === 'medieval') {
      ctx.fillStyle = palette.shutterHex;
      ctx.fillRect(0, floorTop, size, 5);
      for (let b = 0; b < bays; b++) {
        ctx.fillRect(b * bayW - 3, floorTop, 6, floorH);
      }
    }

    for (let b = 0; b < bays; b++) {
      const cx = (b + 0.5) * bayW;
      const winW = bays === 3 ? 29 : palette.wallStyle === 'concrete' ? 54 : 42;
      const winH = bays === 3 ? 42 : palette.wallStyle === 'concrete' ? 58 : 60;
      const wx = cx - winW * 0.5;
      const wy = floorTop + floorH * 0.3;

      // Occasional darker plaster / awning or shutter variety.
      if (palette.wallStyle === 'ottoman' || palette.wallStyle === 'tropical') {
        const sw = 12;
        ctx.fillStyle = palette.shutterHex;
        ctx.fillRect(wx - sw - 2, wy, sw, winH);
        ctx.fillRect(wx + winW + 2, wy, sw, winH);
      }

      if (palette.wallStyle === 'medieval') {
        ctx.strokeStyle = palette.shutterHex;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(cx - bayW / 2, floorTop + floorH);
        ctx.lineTo(wx, floorTop + 8);
        ctx.moveTo(cx + bayW / 2, floorTop + floorH);
        ctx.lineTo(wx + winW, floorTop + 8);
        ctx.stroke();
      }
      // Cast a narrow shadow below the projecting sill.
      ctx.fillStyle = 'rgba(49,32,21,0.18)';
      ctx.fillRect(wx - 4, wy + winH + 9, winW + 14, 5);
      // Recessed window frame + lintel + stone sill.
      ctx.fillStyle = 'rgba(25,20,16,0.45)';
      ctx.fillRect(wx - 4, wy - 6, winW + 8, winH + 10);
      ctx.fillStyle = palette.wallAccentHex;
      ctx.fillRect(wx - 6, wy - 8, winW + 12, 6);
      ctx.fillRect(wx - 7, wy + winH + 2, winW + 14, 7);

      if (palette.id === 'constantinople' || palette.id === 'vienna') {
        // Round-headed openings in masonry, triangular pediments on stucco.
        ctx.fillStyle = palette.wallAccentHex;
        ctx.beginPath();
        if (palette.id === 'constantinople') {
          ctx.arc(cx, wy, winW / 2 + 5, Math.PI, 2 * Math.PI);
          ctx.fill();
          ctx.beginPath();
          ctx.fillStyle = '#302c28';
          ctx.arc(cx, wy, winW / 2, Math.PI, 2 * Math.PI);
        } else {
          ctx.moveTo(wx - 7, wy - 8);
          ctx.lineTo(cx, wy - 24);
          ctx.lineTo(wx + winW + 7, wy - 8);
        }
        ctx.fill();
      }

      // Window glass (mostly dark sky-reflected blue-slate, occasional warm lamp glow).
      const isLit = palette.id !== 'stalingrad' && rand() < (palette.wallStyle === 'concrete' ? 0.14 : 0.22);
      const glassGrad = ctx.createLinearGradient(wx, wy, wx, wy + winH);
      if (isLit) {
        glassGrad.addColorStop(0, '#c89a56');
        glassGrad.addColorStop(1, '#785028');
      } else {
        glassGrad.addColorStop(0, '#2a3846');
        glassGrad.addColorStop(0.55, '#1b242d');
        glassGrad.addColorStop(1, '#12171e');
      }
      ctx.fillStyle = glassGrad;
      ctx.fillRect(wx, wy, winW, winH);

      if (bays === 3) {
        ctx.fillStyle = palette.shutterHex;
        for (let j = 5; j < winW; j += 6) ctx.fillRect(wx + j, wy, 2, winH);
        continue;
      }
      if (palette.id === 'tropical' || (palette.id === 'stalingrad' && rand() < 0.35)) {
        ctx.fillStyle = palette.shutterHex;
        const spacing = palette.id === 'tropical' ? 6 : 17;
        for (let j = 0; j < winH; j += spacing) ctx.fillRect(wx, wy + j, winW, spacing - 3);
        continue;
      }
      // Subtle window pane mullions.
      ctx.fillStyle = palette.wallStyle === 'concrete' ? '#8c9094' : '#e4dac8';
      ctx.fillRect(wx + winW * 0.5 - 1.5, wy, 3, winH);
      ctx.fillRect(wx, wy + winH * 0.5 - 1.5, winW, 3);
    }
  }

  return canvas;
}

function drawRoofCanvas(palette: BuildingPalette): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rand = mulberry32(palette.id.length * 4211 + 19);
  ctx.fillStyle = palette.roofBaseHex;
  ctx.fillRect(0, 0, size, size);

  if (palette.roofStyle === 'concrete') {
    // Weathered tar/gravel flat rooftop seams.
    ctx.strokeStyle = palette.roofDarkHex;
    ctx.lineWidth = 2;
    for (let i = 0; i <= size; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    for (let i = 0; i < 2400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y, 2, 2);
    }
  } else {
    // Staggered clay tiles or slate shingles.
    const rowH = palette.roofStyle === 'slate' ? 8 : 16;
    const colW = palette.roofStyle === 'slate' ? 16 : 8;
    for (let row = 0; row < size / rowH; row++) {
      const y = row * rowH;
      const offset = (row % 2) * (colW * 0.5);
      for (let col = -1; col <= size / colW + 1; col++) {
        const x = col * colW + offset;
        const delta = (rand() - 0.5) * 0.22;
        ctx.fillStyle = delta > 0 ? `rgba(255,220,190,${delta})` : `rgba(20,10,8,${-delta})`;
        ctx.fillRect(x, y, colW, rowH);
        ctx.strokeStyle = palette.roofDarkHex;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x, y, colW, rowH);
      }
      // Subtle horizontal overlap shadow under each course.
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, y + rowH - 3, size, 3);
    }
  }

  return canvas;
}

const BUILDING_DIFFUSE_PS = `
uniform vec3 material_diffuse;
uniform sampler2D uBuildingWallTex;
uniform sampler2D uBuildingRoofTex;
uniform vec3 uBuildingRoofTint;
uniform vec3 uBuildingWallTintA;
uniform vec3 uBuildingWallTintB;
uniform float uBuildingWallScale;
uniform float uBuildingRoofScale;

float buildingHash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
}

float buildingValueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = buildingHash21(i);
    float b = buildingHash21(i + vec2(1.0, 0.0));
    float c = buildingHash21(i + vec2(0.0, 1.0));
    float d = buildingHash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void getAlbedo() {
#if defined(SHADOW_PASS) || defined(PICK_PASS) || defined(PREPASS_PASS)
    dAlbedo = material_diffuse.rgb;
#else
    vec3 n = normalize(vNormalW);
    float isRoof = smoothstep(0.6, 0.85, n.y);

    // Project along the facade tangent so diagonal walls keep full-width windows.
    vec2 tangent = vec2(n.z, -n.x) / max(length(n.xz), 0.0001);
    vec2 wallUV = vec2(dot(vPositionW.xz, tangent), -vPositionW.y) * uBuildingWallScale;
    vec3 wallTex = pow(texture2D(uBuildingWallTex, wallUV).rgb, vec3(2.2));

    vec2 uvRoof = vPositionW.xz * uBuildingRoofScale;
    vec3 roofTex = pow(max(texture2D(uBuildingRoofTex, uvRoof).rgb, vec3(0.0)), vec3(2.2));

    float nA = buildingValueNoise(vPositionW.xz * 0.032);
    float nB = buildingValueNoise(vPositionW.xz * 0.068 + vec2(11.3, 7.1));
    vec3 wallTint = mix(uBuildingWallTintA, uBuildingWallTintB, nA) * (0.86 + nB * 0.24);
    vec3 roofTint = uBuildingRoofTint * (0.84 + nA * 0.28);

    vec3 wallCol = wallTex * wallTint;
    vec3 roofCol = roofTex * roofTint;
    dAlbedo = material_diffuse.rgb * mix(wallCol, roofCol, isRoof);
#endif
}
`;

const deviceMaterialCache = new WeakMap<object, Map<string, StandardMaterial>>();

function hasUsableGraphicsDevice(device: AppBase['graphicsDevice'] | undefined): boolean {
  const dev = device as unknown as { gl?: unknown; canvas?: unknown } | undefined;
  return Boolean(dev && (dev.gl || dev.canvas));
}

function getOrCreateBuildingMaterial(
  device: NonNullable<AppBase['graphicsDevice']>,
  palette: BuildingPalette,
): StandardMaterial | null {
  let cache = deviceMaterialCache.get(device);
  if (!cache) {
    cache = new Map();
    deviceMaterialCache.set(device, cache);
  }
  const cached = cache.get(palette.id);
  if (cached) return cached;

  const wallCanvas = drawWallCanvas(palette);
  const roofCanvas = drawRoofCanvas(palette);
  if (!wallCanvas || !roofCanvas) return null;

  const wallTex = new Texture(device, {
    mipmaps: true,
    addressU: ADDRESS_REPEAT,
    addressV: ADDRESS_REPEAT,
    minFilter: FILTER_LINEAR_MIPMAP_LINEAR,
    magFilter: FILTER_LINEAR,
    flipY: false,
    anisotropy: 4,
    name: `building-wall-${palette.id}`,
  });
  wallTex.setSource(wallCanvas);

  const roofTex = new Texture(device, {
    mipmaps: true,
    addressU: ADDRESS_REPEAT,
    addressV: ADDRESS_REPEAT,
    minFilter: FILTER_LINEAR_MIPMAP_LINEAR,
    magFilter: FILTER_LINEAR,
    name: `building-roof-${palette.id}`,
  });
  roofTex.setSource(roofCanvas);

  const mat = new StandardMaterial();
  mat.name = `procedural-building-${palette.id}`;
  mat.diffuse = new Color(1, 1, 1);
  mat.useMetalness = true;
  mat.metalness = 0.0;
  mat.gloss = 0.2;
  mat.cull = CULLFACE_NONE;
  mat.getShaderChunks(SHADERLANGUAGE_GLSL).set('diffusePS', BUILDING_DIFFUSE_PS);
  mat.setParameter('uBuildingWallTex', wallTex);
  mat.setParameter('uBuildingRoofTex', roofTex);
  mat.setParameter('uBuildingWallTintA', new Float32Array(palette.wallTintA));
  mat.setParameter('uBuildingWallTintB', new Float32Array(palette.wallTintB));
  mat.setParameter('uBuildingRoofTint', new Float32Array(palette.roofTint));
  mat.setParameter('uBuildingWallScale', 1 / palette.wallTileMeters);
  mat.setParameter('uBuildingRoofScale', 1 / palette.roofTileMeters);
  mat.update();

  cache.set(palette.id, mat);
  return mat;
}

/**
 * Walk a loaded model hierarchy and assign a cached procedural world-space
 * building material to every untextured `Areas:building` mesh instance.
 * Returns the number of mesh instances updated (0 in headless environments).
 */
export function applyProceduralBuildingMaterials(
  modelEntity: Entity | null | undefined,
  modelUrl: string,
  device: AppBase['graphicsDevice'] | undefined,
): number {
  if (!modelEntity || !device || !hasUsableGraphicsDevice(device) || typeof document === 'undefined') {
    return 0;
  }

  let buildingMat: StandardMaterial | null = null;
  let updated = 0;

  const visit = (node: Entity, inBuildingSubtree: boolean) => {
    const isBuilding = inBuildingSubtree || isBuildingNodeName(node.name);
    if (isBuilding) {
      const renderLike = node as unknown as {
        render?: { meshInstances?: Array<{ material?: unknown }> };
        model?: { meshInstances?: Array<{ material?: unknown }> };
      };
      const meshInstances = renderLike.render?.meshInstances ?? renderLike.model?.meshInstances;
      if (Array.isArray(meshInstances) && meshInstances.length > 0) {
        for (const mi of meshInstances) {
          const existing = mi?.material as StandardMaterial | undefined;
          // Only replace untextured / missing materials so authored textures stay untouched.
          if (existing && (existing.diffuseMap || existing.emissiveMap)) {
            continue;
          }
          if (!buildingMat) {
            buildingMat = getOrCreateBuildingMaterial(device, getBuildingPaletteForModel(modelUrl));
          }
          if (buildingMat) {
            mi.material = buildingMat;
            updated += 1;
          }
        }
      }
    }
    for (const child of (node.children as Entity[]) ?? []) {
      visit(child, isBuilding);
    }
  };

  visit(modelEntity, false);
  return updated;
}
