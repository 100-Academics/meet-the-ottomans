import { describe, it, expect, vi, afterEach } from 'vitest';
import { BoundingBox, Entity, Vec3 } from 'playcanvas';
import { applyMeshCollision } from '@/util/applyCollision';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCENES_DIR = path.resolve(HERE, '../../../src/world/scenes');

describe('applyMeshCollision Ammo OOM guards', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('skips decorative foliage trimesh colliders while keeping terrain and buildings', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const addedComponents: Array<{ entityName: string; type: string; data: any }> = [];
    vi.spyOn(Entity.prototype, 'addComponent').mockImplementation(function (this: Entity, type: string, data?: any) {
      addedComponents.push({ entityName: this.name, type, data });
      if (type === 'rigidbody') {
        (this as any).rigidbody = { type: data?.type ?? 'static', mass: data?.mass };
      } else if (type === 'collision') {
        (this as any).collision = { type: data?.type };
      }
      return (this as any)[type];
    });

    const root = new Entity('ground');
    const makeMeshChild = (name: string, verts = 100) => {
      const child = new Entity(name);
      (child as any).render = {
        meshInstances: [{ mesh: { vertexBuffer: { numVertices: verts } }, node: child }],
      };
      root.addChild(child);
      return child;
    };

    makeMeshChild('EXPORT_GOOGLE_SAT_WM', 4225);
    makeMeshChild('Areas:building', 13080);
    makeMeshChild('leaves', 412498);
    makeMeshChild('tree', 141624);

    const created = applyMeshCollision(root, { rigidbodyType: 'static', includeDescendants: true });
    expect(created).toBe(2);

    const meshColliders = addedComponents.filter((c) => c.type === 'collision' && c.data?.type === 'mesh');
    expect(meshColliders.map((c) => c.entityName)).toEqual([
      'EXPORT_GOOGLE_SAT_WM-mesh-collider',
      'Areas:building-mesh-collider',
    ]);
  });

  it('uses an upright cylinder child collider for high-poly kinematic NPC meshes', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const addedComponents: Array<{ entityName: string; type: string; data: any }> = [];
    vi.spyOn(Entity.prototype, 'addComponent').mockImplementation(function (this: Entity, type: string, data?: any) {
      addedComponents.push({ entityName: this.name, type, data });
      if (type === 'rigidbody') {
        (this as any).rigidbody = { type: data?.type ?? 'static', mass: data?.mass };
      } else if (type === 'collision') {
        (this as any).collision = { type: data?.type };
      }
      return (this as any)[type];
    });

    const npcEntity = new Entity('ModernerFrenchSoldier');
    npcEntity.setLocalEulerAngles(-90, 0, 0);
    (npcEntity as any).render = {
      meshInstances: [
        {
          mesh: { vertexBuffer: { getNumVertices: () => 26229 } },
          node: npcEntity,
          aabb: new BoundingBox(new Vec3(0, 1.0, 0), new Vec3(0.6, 1.0, 0.4)),
        },
      ],
    };

    const created = applyMeshCollision(npcEntity, { rigidbodyType: 'kinematic', includeDescendants: true });
    expect(created).toBe(1);

    const meshColliders = addedComponents.filter((c) => c.type === 'collision' && c.data?.type === 'mesh');
    expect(meshColliders).toHaveLength(0);

    const cylColliders = addedComponents.filter((c) => c.type === 'collision' && c.data?.type === 'cylinder');
    expect(cylColliders).toHaveLength(1);
    expect(cylColliders[0].data.height).toBeCloseTo(2.0);
    expect(cylColliders[0].data.radius).toBeCloseTo(0.6);
    expect(cylColliders[0].data.axis).toBe(1);
  });

  it('does not duplicate musket slot 4 onto key 2 in Pavia, Constantinople, Orleans, or Vienna', () => {
    const vienna = readFileSync(path.join(SCENES_DIR, 'siegeOfVienna.ts'), 'utf8');
    expect(vienna).toMatch(/key2Weapon:\s*2\b/);
    expect(vienna).not.toMatch(/key2Weapon:\s*4\b/);

    for (const file of ['battleOfPavia.ts', 'siegeOfOrleans.ts']) {
      const src = readFileSync(path.join(SCENES_DIR, file), 'utf8');
      expect(src).toMatch(/else if \(isKey2\) \{\s*player\.equipWeapon\(2\);/);
    }

    const constantinople = readFileSync(path.join(SCENES_DIR, 'siegeOfConstantinople.ts'), 'utf8');
    expect(constantinople).toMatch(/else if \(event\.key === KEY_2\) \{\s*player\.equipWeapon\(2\);/);
  });
});
