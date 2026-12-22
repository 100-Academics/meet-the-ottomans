import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Entity, LAYERID_IMMEDIATE, StandardMaterial } from 'playcanvas';
import { runSceneCleanupHandlers, bumpSceneGeneration } from '../../../src/util/sceneCleanup';
import { unloadAll } from '../../../src/util/unloadall';

const outlineState = vi.hoisted(() => ({
  instances: [] as Array<{
    layer: any;
    added: Entity[];
    removed: Entity[];
    removeAllCalls: number;
    destroyCalls: number;
    frameUpdateCalls: number;
  }>,
}));

vi.mock('playcanvas', async () => {
  const actual = await vi.importActual<typeof import('playcanvas')>('playcanvas');
  class MockOutlineRenderer {
    renderingLayer: any;
    added: Entity[] = [];
    removed: Entity[] = [];
    removeAllCalls = 0;
    destroyCalls = 0;
    frameUpdateCalls = 0;
    constructor(_app: any, renderingLayer: any) {
      this.renderingLayer = renderingLayer;
      outlineState.instances.push(this);
    }
    addEntity(entity: Entity) {
      this.added.push(entity);
      const meshes: any[] = [];
      const renders = entity.findComponents('render') as Array<{ meshInstances?: any[] }>;
      for (const r of renders) {
        if (r?.meshInstances) meshes.push(...r.meshInstances);
      }
      this.renderingLayer.addMeshInstances(meshes, true);
    }
    removeEntity(entity: Entity) {
      this.removed.push(entity);
      const meshes: any[] = [];
      const renders = entity.findComponents('render') as Array<{ meshInstances?: any[] }>;
      for (const r of renders) {
        if (r?.meshInstances) meshes.push(...r.meshInstances);
      }
      this.renderingLayer.removeMeshInstances(meshes);
    }
    removeAllEntities() {
      this.removeAllCalls += 1;
      this.renderingLayer.clearMeshInstances();
    }
    frameUpdate() {
      this.frameUpdateCalls += 1;
    }
    destroy() {
      // Mirrors PlayCanvas 2.17 OutlineRenderer.destroy(): does NOT clear renderingLayer.
      this.destroyCalls += 1;
    }
  }
  return {
    ...actual,
    OutlineRenderer: MockOutlineRenderer,
  };
});

const { bindNpcCombatLoop } = await import('../../../src/world/npc/sceneNpcSystem');
const { npc } = await import('../../../src/world/npc/npc');

function makeImmediateLayer() {
  const meshInstances: any[] = [];
  const meshInstancesSet = new Set<any>();
  return {
    id: LAYERID_IMMEDIATE,
    name: 'Immediate',
    meshInstances,
    addMeshInstances(instances: any[]) {
      for (const mi of instances) {
        if (!meshInstancesSet.has(mi)) {
          meshInstancesSet.add(mi);
          meshInstances.push(mi);
        }
      }
    },
    removeMeshInstances(instances: any[]) {
      for (const mi of instances) {
        if (meshInstancesSet.delete(mi)) {
          const idx = meshInstances.indexOf(mi);
          if (idx >= 0) meshInstances.splice(idx, 1);
        }
      }
    },
    clearMeshInstances() {
      meshInstances.length = 0;
      meshInstancesSet.clear();
    },
  };
}

function makeApp(immediateLayer: ReturnType<typeof makeImmediateLayer>) {
  const listeners = new Map<string, Set<(dt: number) => void>>();
  const root = new Entity('root');
  return {
    root,
    systems: {},
    scene: {
      layers: {
        getLayerById: (id: number) => (id === LAYERID_IMMEDIATE ? immediateLayer : null),
        getLayerByName: (name: string) => (name === 'Immediate' ? immediateLayer : null),
      },
    },
    on(event: string, fn: (dt: number) => void) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(fn);
    },
    off(event: string, fn?: (dt: number) => void) {
      if (!fn) {
        listeners.delete(event);
        return;
      }
      listeners.get(event)?.delete(fn);
    },
    fire(event: string, dt = 0.016) {
      for (const fn of Array.from(listeners.get(event) ?? [])) fn(dt);
    },
  } as any;
}

function attachFakeRenderMesh(entity: Entity, meshId: string) {
  const meshInstance: any = {
    mesh: { id: meshId, _aabbVer: 1 },
    material: new StandardMaterial(),
    node: entity,
    destroy() {
      this.mesh = null;
    },
  };
  (entity as any).render = { meshInstances: [meshInstance] };
  const origFindComponents = entity.findComponents.bind(entity);
  vi.spyOn(entity, 'findComponents').mockImplementation((type: string) => {
    if (type !== 'render') return origFindComponents(type);
    const out: any[] = [];
    const visit = (node: Entity) => {
      if ((node as any).render) out.push((node as any).render);
      for (const child of node.children) visit(child as Entity);
    };
    visit(entity);
    return out;
  });
  const origDestroy = entity.destroy.bind(entity);
  vi.spyOn(entity, 'destroy').mockImplementation(() => {
    // Mirror PlayCanvas Entity.destroy(): clear render meshInstances before firing 'destroy'.
    const visit = (node: Entity) => {
      for (const child of node.children) visit(child as Entity);
      const mis = (node as any).render?.meshInstances;
      if (Array.isArray(mis)) {
        for (const mi of mis) mi.destroy();
        delete (node as any).render;
      }
    };
    visit(entity);
    origDestroy();
  });
  return meshInstance;
}

describe('bindNpcCombatLoop outline cleanup', () => {
  beforeEach(() => {
    outlineState.instances.length = 0;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    bumpSceneGeneration();
  });

  it('registers cleanup with runSceneCleanupHandlers and clears Immediate layer before unloadAll', () => {
    const immediateLayer = makeImmediateLayer();
    const app = makeApp(immediateLayer);
    const camera = new Entity('camera');
    (camera as any).camera = {};
    app.root.addChild(camera);

    const bossRoot = new Entity('Jesus Christ');
    const bossMeshChild = new Entity('jesus-mesh');
    const bossMi = attachFakeRenderMesh(bossMeshChild, 'jesus-mesh');
    bossRoot.addChild(bossMeshChild);
    vi.spyOn(bossRoot, 'findComponents').mockImplementation((type: string) =>
      type === 'render' ? [(bossMeshChild as any).render].filter(Boolean) : [],
    );
    app.root.addChild(bossRoot);

    const bossNpc = new npc(99, 'foe', 440, bossRoot);
    bindNpcCombatLoop(app, [bossNpc], () => camera, {
      updateKey: '__testConstantinopleNpcUpdate',
      battleStatus: {
        getCameraEntity: () => camera,
        initialTotal: 1,
        alwaysOutline: true,
        outlineTargets: 'all',
      },
    });

    expect(outlineState.instances).toHaveLength(1);
    expect(immediateLayer.meshInstances).toContain(bossMi);

    // Mirror App.changeScene(canvas, app, 0)
    runSceneCleanupHandlers(app);
    unloadAll(app);
    bumpSceneGeneration();

    expect(outlineState.instances[0].destroyCalls).toBe(1);
    expect(outlineState.instances[0].removeAllCalls).toBeGreaterThanOrEqual(1);
    expect(immediateLayer.meshInstances).toHaveLength(0);
    expect(app.root.children).toHaveLength(0);
  });

  it('removes destroyed NPC mesh instances from Immediate layer immediately even if update loop is paused', async () => {
    const immediateLayer = makeImmediateLayer();
    const app = makeApp(immediateLayer);
    const camera = new Entity('camera');
    (camera as any).camera = {};
    app.root.addChild(camera);

    const templarEntity = new Entity('templar-1');
    const templarMi = attachFakeRenderMesh(templarEntity, 'templar-mesh');
    app.root.addChild(templarEntity);

    const templarNpc = new npc(1, 'foe', 45, templarEntity);
    bindNpcCombatLoop(app, [templarNpc], () => camera, {
      updateKey: '__testPausedKillUpdate',
      battleStatus: {
        getCameraEntity: () => camera,
        initialTotal: 1,
        alwaysOutline: true,
        outlineTargets: 'all',
      },
    });

    expect(immediateLayer.meshInstances).toContain(templarMi);

    // Simulate killall while death screen pauses updateHandler (no syncBattleStatus call runs).
    templarNpc.takeDamage(45);
    await Promise.resolve();

    expect(templarMi.mesh).toBeNull();
    expect(immediateLayer.meshInstances).toHaveLength(0);
  });

  it('cleans up previous OutlineRenderer when rebinding the same updateKey', () => {
    const immediateLayer = makeImmediateLayer();
    const app = makeApp(immediateLayer);
    const camera = new Entity('camera');
    (camera as any).camera = {};
    app.root.addChild(camera);

    const npcEntity = new Entity('templar-rebind');
    attachFakeRenderMesh(npcEntity, 'templar-rebind-mesh');
    app.root.addChild(npcEntity);
    const foe = new npc(2, 'foe', 45, npcEntity);

    bindNpcCombatLoop(app, [foe], () => camera, {
      updateKey: '__testRebindKey',
      battleStatus: {
        getCameraEntity: () => camera,
        initialTotal: 1,
        alwaysOutline: true,
        outlineTargets: 'all',
      },
    });
    expect(outlineState.instances).toHaveLength(1);

    bindNpcCombatLoop(app, [foe], () => camera, {
      updateKey: '__testRebindKey',
      battleStatus: {
        getCameraEntity: () => camera,
        initialTotal: 1,
        alwaysOutline: true,
        outlineTargets: 'all',
      },
    });
    expect(outlineState.instances).toHaveLength(2);
    expect(outlineState.instances[0].destroyCalls).toBe(1);

    runSceneCleanupHandlers(app);
    expect(outlineState.instances[1].destroyCalls).toBe(1);
    expect(immediateLayer.meshInstances).toHaveLength(0);
  });
});
