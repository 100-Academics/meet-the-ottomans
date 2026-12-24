import { Vec3 } from "playcanvas";
import type { NpcSceneSpawnOptions, NpcSpawnOverrides, NpcSpawnPoint } from "./sceneNpcSystem";

// Central list of model asset paths used by NPC types.
// How to add a new model:
// 1) Put the .glb under src/assets (the loader resolves relative to that).
// 2) Add the path here.
// 3) Map your NPC type to it in NPC_TYPE_MODEL_PATHS below.
const NPC_MODEL_PATHS = {
  mongolTroop: "models/npc/MongolHorseman.glb",
  templarTroop: "models/npc/Crusader.glb",
  // Split-chunk variant (scripts/split-model.py): animatable via
  // util/splitModelAnimation.ts without skinning. See INVENTORY/notes.
  frenchSoldierOld: "models/npc/OldFrenchSoldier_split.glb",
  modernFrenchSoldier: "models/npc/ModernerFrenchSoldier.glb",
  huntingrifledude: "models/npc/WWISoldier.glb",
  joanofarc: "models/npc/boss/JoanOfArc.glb",
  willieconquer: "models/npc/boss/WillieConquer.glb",
  koreansldier: "models/npc/KoreanSoldier.glb",
  mamlukIthink: "models/npc/Mamluk.glb",
  modernishsoldier: "models/npc/OldFrenchSoldier.glb",
  genghisKhan: "models/npc/boss/genghis_khan.glb",
  kingGeser: "models/npc/boss/KingGeser.glb",
  christ: "models/npc/boss/Jesus10K.glb",
  georgeWashington: "models/npc/boss/GeorgeWashington.glb",
  americanRevolutionist: "models/npc/americanRevolutionist.glb",
  baybars: "models/npc/boss/Baybars.glb",
  caesar: "models/npc/boss/Caesar.glb",
  napoleon: "models/npc/boss/Napolean.glb",
  uncleSam: "models/npc/boss/UncleSam.glb",
  vietnamDragonKing: "models/npc/boss/dragon_king.glb",
  vietnameseSoldier: "models/npc/VietnamSoldier.glb",
  binLadin: "models/npc/boss/osama_bin_laden.glb",
  airLadin: "models/npc/boss/osama_bin_laden.glb",
  cainAndAbel: "models/npc/boss/onlyCains.glb",
  kingGeorgeIII: "models/npc/boss/KinGerorge.glb",
  kinGerorge: "models/npc/boss/KinGerorge.glb",
  lenin: "models/npc/boss/Lenin.glb",
  stalin: "models/npc/boss/stalin.glb",
  unionSoldier: "models/npc/UnionSoldier.glb",
  russianSoldier: "models/npc/russianSoldier.glb",
  towerBoss: "models/npc/boss/throne.glb",
  polishHussar: "models/npc/polish_hussar.glb",
  wingedHussarBoss: "models/npc/polish_hussar.glb",
  moses: "models/npc/boss/Moses.glb",
  nineTailedFox: "models/npc/boss/nine-tailed_fox.glb",
  cain: "models/npc/boss/onlyCains.glb",
  abel: "models/npc/boss/Abel.glb",
  probablyASultan: "models/npc/boss/probablyASultan.glb",
  uncleSamDollarBill: "models/npc/boss/UncleSamJunk/one_dollar_bill.glb",
  uncleSamFireworkRocket: "models/npc/boss/UncleSamJunk/firework_red_rocket.glb"
};

// Boss-specific defaults. These override size/rotation/offset for each boss model.
const KHAN_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.genghisKhan,
  modelRotation: new Vec3(-90, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const KING_GESER_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.kingGeser,
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const CHRIST_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.christ,
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const WILLIAM_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.willieconquer,
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const GEORGE_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.georgeWashington,
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const BAYBARS_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.baybars,
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const CAESAR_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.caesar,
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const NAPOLEON_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.napoleon,
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const UNCLE_SAM_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.uncleSam,
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const VIETNAM_DRAGON_KING_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.vietnamDragonKing,
  modelRotation: new Vec3(-90, 0, 0),
  modelScale: new Vec3(1, 1, 1),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const BIN_LADIN_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
 modelPath: NPC_MODEL_PATHS.binLadin,
 modelRotation: new Vec3(-90, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};
export const AIR_LADIN_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
 modelPath: NPC_MODEL_PATHS.airLadin,
 // (0,0,0) spawns him prone/face-down; (-90,0,0) stands him up, as
 // for binLadin below (same file). Verified in model-shots/.
 modelRotation: new Vec3(-90, 0, 0),
 modelScale: new Vec3(4, 4, 4),
 // Air Ladin flies at ~50 units up (half the previous 100).
 modelHeightOffset: 12.5,
 facingYawOffsetDegrees: 0,
 hitboxRadius: 2.4
};

const CAIN_AND_ABEL_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.cainAndAbel,
  // (-90,0,0) lays him on his back; (0,0,0) stands him up facing +Z.
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

// Abirey-Halev has no combined CainAndAbel.glb on disk; onlyCains.glb and
// Abel.glb ship individually so the scene spawns each brother separately.
const CAIN_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.cain,
  // (-90,0,0) lays him on his back; (0,0,0) stands him up facing +Z.
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const ABEL_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.abel,
  // (-90,0,0) lays him on his back; (0,0,0) stands him up facing +Z.
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const KING_GEORGE_III_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.kingGeorgeIII,
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const KIN_GERORGE_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.kinGerorge,
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const LENIN_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.lenin,
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const STALIN_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.stalin,
  // (-90,0,0) lays him on his back; (0,0,0) stands him up facing +Z.
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const TOWER_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.towerBoss,
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(500, 500, 500),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};
export { TOWER_BOSS_SPAWN_OVERRIDES };

const MOSES_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.moses,
  // (-90,0,0) lays him on his back; (0,0,0) stands him up facing +Z.
  modelRotation: new Vec3(0, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const NINE_TAILED_FOX_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.nineTailedFox,
  modelRotation: new Vec3(-90, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const WINGED_HUSSAR_BOSS_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: NPC_MODEL_PATHS.wingedHussarBoss,
  modelRotation: new Vec3(-90, 0, 0),
  modelScale: new Vec3(4, 4, 4),
  modelHeightOffset: 11,
  facingYawOffsetDegrees: 0,
  hitboxRadius: 2.4
};

const POLISH_HUSSAR_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(-90, 0, 0),
  facingYawOffsetDegrees: 0
};

// Non-boss per-type overrides (used in typeSpawnOverrides below).
const TEMPLAR_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 0),
  facingYawOffsetDegrees: 0
};

const HUNTING_RIFLE_DUDE_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 0),
  facingYawOffsetDegrees: 0
};

const FRENCH_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 0),
  facingYawOffsetDegrees: 0
};

const MODERN_FRENCH_SOLDIER_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 0),
  facingYawOffsetDegrees: 0
};

const OLD_FRENCH_SOLDIER_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 0),
  facingYawOffsetDegrees: 0
};

const JOAN_OF_ARC_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 0),
  facingYawOffsetDegrees: 0
};

const AMERICAN_REVOLUTIONIST_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 0),
  facingYawOffsetDegrees: 0
};

const UNION_SOLDIER_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 0),
  facingYawOffsetDegrees: 0
};

const RUSSIAN_SOLDIER_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelPath: "models/npc/russianSoldier.glb",
  modelRotation: new Vec3(-90, 0, 0),
  facingYawOffsetDegrees: 0,
  detectionRange: 1000
};

const KOREAN_SOLDIER_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 0),
  facingYawOffsetDegrees: 0,
  detectionRange: 1000
};

const ITALIAN_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 0),
  facingYawOffsetDegrees: 0
};

// NPC type -> model path. The spawn system picks the model from this map
// based on the `type` field in each spawn point.
export const NPC_TYPE_MODEL_PATHS: Record<string, string> = {
  mongol: NPC_MODEL_PATHS.mongolTroop,
  templar: NPC_MODEL_PATHS.templarTroop,
  french: NPC_MODEL_PATHS.frenchSoldierOld,
  frenchSoldierOld: NPC_MODEL_PATHS.frenchSoldierOld,
  modernFrenchSoldier: NPC_MODEL_PATHS.modernFrenchSoldier,
  huntingrifledude: NPC_MODEL_PATHS.frenchSoldierOld,
  joanofarc: NPC_MODEL_PATHS.joanofarc,
  willieconquer: NPC_MODEL_PATHS.willieconquer,
  koreansldier: NPC_MODEL_PATHS.koreansldier,
  mamlukIthink: NPC_MODEL_PATHS.mamlukIthink,
  modernishsoldier: NPC_MODEL_PATHS.modernishsoldier,
  genghisKhan: NPC_MODEL_PATHS.genghisKhan,
  kingGeser: NPC_MODEL_PATHS.kingGeser,
  christ: NPC_MODEL_PATHS.christ,
  williamTheConquerer: NPC_MODEL_PATHS.willieconquer,
  georgeWashington: NPC_MODEL_PATHS.georgeWashington,
  americanRevolutionist: NPC_MODEL_PATHS.americanRevolutionist,
  baybars: NPC_MODEL_PATHS.baybars,
  caesar: NPC_MODEL_PATHS.caesar,
  napoleon: NPC_MODEL_PATHS.napoleon,
  uncleSam: NPC_MODEL_PATHS.uncleSam,
  vietnamDragonKing: NPC_MODEL_PATHS.vietnamDragonKing,
  vietnameseSoldier: NPC_MODEL_PATHS.vietnameseSoldier,
  binLadin: NPC_MODEL_PATHS.binLadin,
  cainAndAbel: NPC_MODEL_PATHS.cainAndAbel,
  cain: "models/npc/boss/onlyCains.glb",
  abel: "models/npc/boss/Abel.glb",
  kingGeorgeIII: NPC_MODEL_PATHS.kingGeorgeIII,
  kinGerorge: NPC_MODEL_PATHS.kinGerorge,
  lenin: NPC_MODEL_PATHS.lenin,
  stalin: NPC_MODEL_PATHS.stalin,
  unionSoldier: NPC_MODEL_PATHS.unionSoldier,
  idfSoldier: NPC_MODEL_PATHS.russianSoldier,
  russianSoldier: NPC_MODEL_PATHS.russianSoldier,
  towerBoss: NPC_MODEL_PATHS.towerBoss,
  airLadin: NPC_MODEL_PATHS.airLadin,
  italian: "models/npc/ItalianSoldier.glb",
  polishHussar: NPC_MODEL_PATHS.polishHussar,
  wingedHussarBoss: NPC_MODEL_PATHS.wingedHussarBoss,
  nineTailedFox: "models/npc/boss/nine-tailed_fox.glb",
  probablyASultan: NPC_MODEL_PATHS.probablyASultan,
  uncleSamDollarBill: NPC_MODEL_PATHS.uncleSamDollarBill,
  uncleSamFireworkRocket: NPC_MODEL_PATHS.uncleSamFireworkRocket
};

const MONGOL_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  // The raw model faces +X, so at yaw 0 it gallops sideways. (0,-90,0)
  // turns the horse (and rider) to face +Z. Verified in model-shots/.
  modelRotation: new Vec3(0, -90, 0),
  facingYawOffsetDegrees: 0
};

// modernishsoldier reuses OldFrenchSoldier.glb (AnotherOldDude.glb was a
// byte-identical duplicate). Without an override it fell back to (-90,0,0)
// and spawned lying on its back; it is Y-up like the other (0,0,0) soldiers.
const MODERNISH_SOLDIER_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 0),
  facingYawOffsetDegrees: 0
};

// Raw probablyASultan.glb faces -X (looking left in the +Z front view).
// (0,90,0) rotates him to face +Z. Verified in model-shots/.
const PROBABLY_A_SULTAN_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 90, 0),
  facingYawOffsetDegrees: 0
};

// Raw one_dollar_bill.glb is upside down in the X/Y plane on both faces.
// (0,0,180) turns it right-side up while keeping front facing +Z.
const UNCLE_SAM_DOLLAR_BILL_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 180),
  facingYawOffsetDegrees: 0
};

// Raw firework_red_rocket.glb lies horizontally with its nose pointing +Z.
// (-90,0,0) stands it upright with the nose pointing +Y.
const UNCLE_SAM_FIREWORK_ROCKET_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(-90, 0, 0),
  facingYawOffsetDegrees: 0
};

const MAMLUK_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 0),
  facingYawOffsetDegrees: 0,
  detectionRange: 1000
};

const VIETNAMESE_SOLDIER_SPAWN_OVERRIDES: NpcSpawnOverrides = {
  modelRotation: new Vec3(0, 0, 0),
  facingYawOffsetDegrees: 0,
  detectionRange: 1000
};

// NPC type -> spawn overrides. Allows the spawn system to accept a type->overrides map.
export const NPC_TYPE_SPAWN_OVERRIDES: Record<string, NpcSpawnOverrides> = {
  mongol: MONGOL_SPAWN_OVERRIDES,
  modernishsoldier: MODERNISH_SOLDIER_SPAWN_OVERRIDES,
  templar: TEMPLAR_SPAWN_OVERRIDES,
  french: FRENCH_SPAWN_OVERRIDES,
  frenchSoldierOld: OLD_FRENCH_SOLDIER_SPAWN_OVERRIDES,
  modernFrenchSoldier: MODERN_FRENCH_SOLDIER_SPAWN_OVERRIDES,
  joanofarc: JOAN_OF_ARC_SPAWN_OVERRIDES,
  americanRevolutionist: AMERICAN_REVOLUTIONIST_SPAWN_OVERRIDES,
  unionSoldier: UNION_SOLDIER_SPAWN_OVERRIDES,
  idfSoldier: RUSSIAN_SOLDIER_SPAWN_OVERRIDES,
  russianSoldier: RUSSIAN_SOLDIER_SPAWN_OVERRIDES,
  italian: ITALIAN_SPAWN_OVERRIDES,
  huntingrifledude: HUNTING_RIFLE_DUDE_SPAWN_OVERRIDES,
  mamlukIthink: MAMLUK_SPAWN_OVERRIDES,
  koreansldier: KOREAN_SOLDIER_SPAWN_OVERRIDES,
  baybars: BAYBARS_BOSS_SPAWN_OVERRIDES,
  caesar: CAESAR_BOSS_SPAWN_OVERRIDES,
  napoleon: NAPOLEON_BOSS_SPAWN_OVERRIDES,
  uncleSam: UNCLE_SAM_BOSS_SPAWN_OVERRIDES,
  vietnamDragonKing: VIETNAM_DRAGON_KING_BOSS_SPAWN_OVERRIDES,
  vietnameseSoldier: VIETNAMESE_SOLDIER_SPAWN_OVERRIDES,
  binLadin: BIN_LADIN_BOSS_SPAWN_OVERRIDES,
  cainAndAbel: CAIN_AND_ABEL_BOSS_SPAWN_OVERRIDES,
  cain: CAIN_BOSS_SPAWN_OVERRIDES,
  abel: ABEL_BOSS_SPAWN_OVERRIDES,
  kingGeorgeIII: KING_GEORGE_III_BOSS_SPAWN_OVERRIDES,
  kinGerorge: KIN_GERORGE_BOSS_SPAWN_OVERRIDES,
  lenin: LENIN_BOSS_SPAWN_OVERRIDES,
  stalin: STALIN_BOSS_SPAWN_OVERRIDES,
  towerBoss: TOWER_BOSS_SPAWN_OVERRIDES,
  airLadin: AIR_LADIN_BOSS_SPAWN_OVERRIDES,
  polishHussar: POLISH_HUSSAR_SPAWN_OVERRIDES,
  wingedHussarBoss: WINGED_HUSSAR_BOSS_SPAWN_OVERRIDES,
  nineTailedFox: NINE_TAILED_FOX_BOSS_SPAWN_OVERRIDES,
  moses: MOSES_BOSS_SPAWN_OVERRIDES,
  probablyASultan: PROBABLY_A_SULTAN_SPAWN_OVERRIDES,
  uncleSamDollarBill: UNCLE_SAM_DOLLAR_BILL_SPAWN_OVERRIDES,
  uncleSamFireworkRocket: UNCLE_SAM_FIREWORK_ROCKET_SPAWN_OVERRIDES
};

// Shared battle options applied in scenes.
export const DEFAULT_BATTLE_NPC_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES,
  groundProbeHeight: 5000,
  groundProbeDepth: 5000
};

// Boss spawn options used by scenes that include the named boss.
export const DEFAULT_KHAN_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...KHAN_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_KING_GESER_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...KING_GESER_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_CHRIST_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...CHRIST_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_WILLIAM_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...WILLIAM_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_GEORGE_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...GEORGE_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_BAYBARS_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...BAYBARS_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_CAESAR_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...CAESAR_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_NAPOLEON_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...NAPOLEON_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_UNCLE_SAM_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...UNCLE_SAM_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_WINGED_HUSSAR_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...WINGED_HUSSAR_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_VIETNAM_DRAGON_KING_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...VIETNAM_DRAGON_KING_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_BIN_LADIN_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...BIN_LADIN_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_CAIN_AND_ABEL_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...CAIN_AND_ABEL_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_KING_GEORGE_III_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...KING_GEORGE_III_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_KIN_GERORGE_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...KIN_GERORGE_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_LENIN_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...LENIN_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_STALIN_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...STALIN_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_TOWER_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...TOWER_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_NINE_TAILED_FOX_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...NINE_TAILED_FOX_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

export const DEFAULT_MOSES_BOSS_SPAWN_OPTIONS: NpcSceneSpawnOptions = {
  ...MOSES_BOSS_SPAWN_OVERRIDES,
  typeModelPaths: NPC_TYPE_MODEL_PATHS,
  typeSpawnOverrides: NPC_TYPE_SPAWN_OVERRIDES
};

// ── Spawn points for each scene ──
// Set `type` to pick a model and NPC class.
// How to add a new spawn: add a new entry with id/team/x/z/type.

// Per-battle enemy type. Change this const to switch out every FOE unit in that battle.
const LEGNICA_ENEMY_TYPE = "mongol";
const AIN_JALUT_ENEMY_TYPE = "mongol";
const CONSTANTINOPLE_ENEMY_TYPE = "templar";
const ORLEANS_ENEMY_TYPE = "french";
const CHOSIN_RESERVOIR_ENEMY_TYPE = "koreansldier";
const GALLIPOLI_ENEMY_TYPE = "frenchSoldierOld";
const RIDANIYA_ENEMY_TYPE = "mamlukIthink";
const GETTYSBURG_ENEMY_TYPE = "unionSoldier";
const KYIV_ENEMY_TYPE = "russianSoldier";
const STALINGRAD_ENEMY_TYPE = "russianSoldier";
const THREE_EMPERORS_ENEMY_TYPE = "french";
const ABIREY_HALEV_ENEMY_TYPE = "huntingrifledude";
const VERDUN_ENEMY_TYPE = "modernFrenchSoldier";
const YORKTOWN_ENEMY_TYPE = "americanRevolutionist";
const SAIGON_ENEMY_TYPE = "vietnameseSoldier";
const ANACONDA_ENEMY_TYPE = "huntingrifledude";
const ARNON_ENEMY_TYPE = "idfSoldier";
const AGINCOURT_ENEMY_TYPE = "french";
const VIENNA_ENEMY_TYPE = "polishHussar";
const PAVIA_ENEMY_TYPE = "italian";

/**
 * Deterministically scatter `count` enemies across an elliptical battlefield
 * band around `(0, 0)` using a golden-angle spiral so squads spread widely
 * across the map with zero overlap and a safe player-spawn buffer.
 */
function generateSpreadSpawnPoints(
  count: number,
  type: string,
  opts: {
    minRadius?: number;
    maxX: number;
    maxZ: number;
    maxHealth?: number;
    seed?: number;
    centerX?: number;
    centerZ?: number;
  },
): NpcSpawnPoint[] {
  const minRadius = opts.minRadius ?? 26;
  const maxX = Math.max(minRadius + 10, opts.maxX);
  const maxZ = Math.max(minRadius + 10, opts.maxZ);
  const cx = opts.centerX ?? 0;
  const cz = opts.centerZ ?? 0;
  const seed = opts.seed ?? 1;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const used = new Set<string>();
  const points: NpcSpawnPoint[] = [];

  for (let i = 0; i < count; i++) {
    // Spread uniformly in area from inner ring out to outer edge.
    const t = Math.sqrt((i + 0.5) / Math.max(1, count));
    const angle = i * goldenAngle + seed * 1.13;
    const jitter = 0.88 + (((i * 37 + seed * 19) % 25) / 100);
    const rx = Math.min(maxX, (minRadius + t * (maxX - minRadius)) * jitter);
    const rz = Math.min(maxZ, (minRadius + t * (maxZ - minRadius)) * jitter);

    let x = Math.round((cx + Math.cos(angle) * rx) * 10) / 10;
    let z = Math.round((cz + Math.sin(angle) * rz) * 10) / 10;

    // Guarantee safe standoff from player spawn (0, 0) and strictly unique coords.
    const distFromOrigin = Math.hypot(x, z);
    if (distFromOrigin < minRadius) {
      const scale = minRadius / Math.max(0.01, distFromOrigin || 1);
      x = Math.round(x * scale * 10) / 10;
      z = Math.round(z * scale * 10) / 10;
    }
    let key = `${x},${z}`;
    let bump = 1;
    while (used.has(key)) {
      x = Math.round((x + 4.5 * bump) * 10) / 10;
      z = Math.round((z + 3.2 * bump) * 10) / 10;
      key = `${x},${z}`;
      bump += 1;
    }
    used.add(key);

    points.push({
      id: i + 1,
      team: "foe",
      x,
      z,
      type,
      ...(opts.maxHealth !== undefined ? { maxHealth: opts.maxHealth } : {}),
    });
  }
  return points;
}

export const ORLEANS_BOSS_MAX_HEALTH = 1950;

// Legnica (1260x760m) — Period 1
export const LEGNICA_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(50, LEGNICA_ENEMY_TYPE, {
  minRadius: 28, maxX: 240, maxZ: 170, maxHealth: 110, seed: 1,
});
export const LEGNICA_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 65, maxHealth: 2400, type: "genghisKhan" }];

// Ain Jalut (2600x1530m) — Period 1
export const AIN_JALUT_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(60, AIN_JALUT_ENEMY_TYPE, {
  minRadius: 30, maxX: 340, maxZ: 240, maxHealth: 60, seed: 2,
});
export const AIN_JALUT_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 70, maxHealth: 2000, type: "kingGeser" }];

// Constantinople (5200x3360m) — Period 1
export const CONSTANTINOPLE_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(60, CONSTANTINOPLE_ENEMY_TYPE, {
  minRadius: 35, maxX: 400, maxZ: 290, maxHealth: 45, seed: 3,
});
export const CONSTANTINOPLE_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: -178, z: 77, maxHealth: 1100, type: "christ" }];

// Orléans (5200x2900m) — Period 2
export const ORLEANS_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(70, ORLEANS_ENEMY_TYPE, {
  minRadius: 34, maxX: 410, maxZ: 290, maxHealth: 40, seed: 4,
});

// Chosin Reservoir (2600x1450m) — Period 6
export const CHOSIN_RESERVOIR_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(70, CHOSIN_RESERVOIR_ENEMY_TYPE, {
  minRadius: 30, maxX: 340, maxZ: 240, maxHealth: 85, seed: 5,
});
export const CHOSIN_RESERVOIR_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 75, maxHealth: 4200, type: "nineTailedFox" }];

// Gallipoli (1300x760m) — Period 5
export const GALLIPOLI_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(55, GALLIPOLI_ENEMY_TYPE, {
  minRadius: 28, maxX: 250, maxZ: 175, maxHealth: 140, seed: 6,
});
export const GALLIPOLI_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 65, maxHealth: 5200, type: "kinGerorge" }];

// Ridaniya (2600x1530m) — Period 3
export const RIDANIYA_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(65, RIDANIYA_ENEMY_TYPE, {
  minRadius: 35, maxX: 360, maxZ: 260, maxHealth: 75, seed: 7,
});
export const RIDANIYA_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 75, maxHealth: 2600, type: "baybars" }];

// Gettysburg (2600x1530m) — Period 4
export const GETTYSBURG_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(70, GETTYSBURG_ENEMY_TYPE, {
  minRadius: 34, maxX: 360, maxZ: 260, maxHealth: 80, seed: 8,
});
export const GETTYSBURG_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 85, maxHealth: 3200, type: "uncleSam" }];

// Kyiv (5200x3060m) — Period 7
export const KYIV_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(80, KYIV_ENEMY_TYPE, {
  minRadius: 36, maxX: 430, maxZ: 300, maxHealth: 70, seed: 9,
});
export const KYIV_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 75, maxHealth: 2400, type: "stalin" }];

// Stalingrad (5200x3060m) — Period 5
export const STALINGRAD_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(75, STALINGRAD_ENEMY_TYPE, {
  minRadius: 36, maxX: 430, maxZ: 300, maxHealth: 50, seed: 10,
});
export const STALINGRAD_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 75, maxHealth: 2450, type: "lenin" }];

// Three Emperors / Austerlitz (5200x3060m) — Period 4
export const THREE_EMPERORS_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(70, THREE_EMPERORS_ENEMY_TYPE, {
  minRadius: 36, maxX: 420, maxZ: 295, maxHealth: 55, seed: 11,
});
export const THREE_EMPERORS_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 75, maxHealth: 2400, type: "napoleon" }];

// Verdun (1990x1150m) — Period 5
export const VERDUN_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(65, VERDUN_ENEMY_TYPE, {
  minRadius: 32, maxX: 320, maxZ: 220, maxHealth: 105, seed: 12,
});
export const VERDUN_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 70, maxHealth: 3600, type: "napoleon" }];

// Yorktown (2600x1530m) — Period 4
export const YORKTOWN_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(65, YORKTOWN_ENEMY_TYPE, {
  minRadius: 28, maxX: 350, maxZ: 250, maxHealth: 85, seed: 13,
});
export const YORKTOWN_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 80, maxHealth: 3300, type: "georgeWashington" }];

// Saigon (1300x760m) — Period 6
export const SAIGON_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(55, SAIGON_ENEMY_TYPE, {
  minRadius: 28, maxX: 240, maxZ: 170, maxHealth: 125, seed: 14,
});
export const SAIGON_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 65, maxHealth: 6600, type: "vietnamDragonKing" }];

// Abirey-Halev / Suez (1376x840m) — Period 6
export const ABIREY_HALEV_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(55, ABIREY_HALEV_ENEMY_TYPE, {
  minRadius: 28, maxX: 250, maxZ: 180, maxHealth: 115, seed: 15,
});
export const ABIREY_HALEV_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [
  { id: 99, team: "foe", x: -12, z: 55, maxHealth: 3750, type: "cain" },
  { id: 100, team: "foe", x: 12, z: 55, maxHealth: 3750, type: "abel" },
];

// Anaconda / Shahikot (2600x1530m) — Period 7
export const ANACONDA_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(65, ANACONDA_ENEMY_TYPE, {
  minRadius: 32, maxX: 350, maxZ: 250, maxHealth: 90, seed: 16,
});
export const ANACONDA_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: -20, z: 75, maxHealth: 5800, type: "binLadin" }];

// Arnon (2675x1530m) — Period 7
export const ARNON_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(65, ARNON_ENEMY_TYPE, {
  minRadius: 32, maxX: 350, maxZ: 250, maxHealth: 90, seed: 17,
});
export const ARNON_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 70, maxHealth: 5750, type: "moses" }];

// Agincourt (5500x3060m) — Period 2
export const AGINCOURT_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(70, AGINCOURT_ENEMY_TYPE, {
  minRadius: 35, maxX: 410, maxZ: 290, maxHealth: 40, seed: 18,
});
export const AGINCOURT_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 75, maxHealth: 1920, type: "williamTheConquerer" }];

// Vienna (1300x760m) — Period 3
export const VIENNA_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(55, VIENNA_ENEMY_TYPE, {
  minRadius: 28, maxX: 240, maxZ: 170, maxHealth: 110, seed: 19,
});
export const VIENNA_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 65, maxHealth: 4300, type: "wingedHussarBoss" }];

// Pavia (1300x760m) — Period 3
export const PAVIA_NPC_SPAWN_POINTS: NpcSpawnPoint[] = generateSpreadSpawnPoints(55, PAVIA_ENEMY_TYPE, {
  minRadius: 28, maxX: 240, maxZ: 170, maxHealth: 110, seed: 20,
});
export const PAVIA_BOSS_SPAWN_POINT: NpcSpawnPoint[] = [{ id: 99, team: "foe", x: 0, z: 80, maxHealth: 4400, type: "caesar" }];

// Northwood High School — secret boss rush
export const NORTHWOOD_HIGH_AIR_LADIN_SPAWN_POINT: NpcSpawnPoint[] = [
  { id: 98, team: "foe", x: 0, z: 0, maxHealth: 3200, type: "AirLadin" }
];
export const NORTHWOOD_HIGH_TOWER_SPAWN_POINT: NpcSpawnPoint[] = [
  { id: 99, team: "foe", x: 0, z: 0, maxHealth: 21000, type: "towerBoss" }
];