/**
 * All balance values live here as plain data so they can be tuned without touching rules code.
 * Arrays are indexed by tier (0 = first active tier) unless stated otherwise.
 */
import type { UnitClass } from './types.ts';

export interface StageDamage {
  fromRound: number;
  base: number;
}

export interface GameConfig {
  seats: { default: number; allowed: number[] };
  player: { startHp: number; startGold: number; startLevel: number; maxLevel: number; benchSlots: number };
  /** Total XP required to *be* at level index+2: [L2, L3, ... L10]. */
  xpTable: number[];
  economy: {
    baseIncome: number;
    incomeFromRound: number;
    interestPer: number;
    interestCap: number;
    refreshCost: number;
    freeXp: number;
    freeXpFromRound: number;
    xpPurchaseAmount: number;
    xpPurchaseCost: number;
  };
  pool: { copiesPerElement: number };
  shop: { offers: number };
  unit: { maxLevel: number; recruitCost: number };
  board: { cols: number; rows: number; deployRows: number };
  rounds: { neutralRounds: number; neutralLineups: UnitClass[][] };
  stageDamage: StageDamage[];
  combat: {
    timeoutMs: number;
    tickMs: number;
    frameEveryMs: number;
    /** Time to walk one hex for ranged units (basic attack range 2+). */
    moveMsPerHex: number;
    /** Time to walk one hex for melee units (range 1). */
    meleeMoveMsPerHex: number;
    /** How long a unit keeps chasing a target that left its attack range before picking a new one. */
    retargetGraceMs: number;
  };
  bots: {
    defaultLuck: number;
    /** Index = luck level - 1. Successful build-directed purchases allowed per round. */
    purchasesPerRound: number[];
  };
  shortlist: { fraction: number; min: number };
  traits: TraitConfig;
  champion: { hpBase: number; hpPerLevel: number; ampBase: number; ampPerLevel: number };
}

export interface TraitConfig {
  /** Class / Arcane points per Unit Level band, index = level-1. */
  levelPoints: number[];
  classTargetPriority: Record<UnitClass, number>;
  Assassin: { thresholds: number[]; amp: number[]; belowHp: number[] };
  Bruiser: {
    thresholds: number[];
    maxHp: number[];
    lifesteal: number[];
    allyLifesteal: number[];
    lowHpLifestealBonusAtTier: number; // tier index where the below-half bonus applies
    lowHpLifestealMult: number;
  };
  Caster: { thresholds: number[]; repeatCdr: number[]; startCdr: number[] };
  Slayer: { thresholds: number[]; pctMaxHp: number[]; shieldedPctAtTop: number };
  Tank: { thresholds: number[]; dr: number[]; adjacentDr: number[] };
  Fire: {
    thresholds: number[];
    bonusPointAtLevel: number;
    durationMs: number;
    dps: number[];
    maxStacks: number[];
    tickMs: number;
    spreadStacks: number[]; // 0 = no spread
    spreadRange: number;
  };
  Electric: { thresholds: number[]; strikeAtMs: number[]; pctMaxHp: number; stunMs: number[] };
  Wind: {
    thresholds: number[];
    attackSpeedPerStack: number[];
    cdrPerStack: number[];
    otherAllyShare: number;
    maxStacks: number[];
    intervalMs: number[];
  };
  Ice: {
    thresholds: number[];
    chillMs: number[];
    attackSpeedSlow: number[];
    physicalReduction: number[];
    damageAppliesChillAtTier: number;
  };
  Water: { thresholds: number[]; effectiveness: number[] };
  Nature: {
    thresholds: number[];
    maxHpPct: number;
    regenPctPerSec: number;
    lowHpRegenMult: number;
    healingReceived: number;
    powerFlat: number;
    resistFlat: number;
    natureUnitMult: number;
  };
  Earth: {
    thresholds: number[];
    statues: number[];
    health: number[];
    tauntMs: number;
    tauntRange: number[];
    deathDamage: number[];
  };
  Magma: { exact: number[]; soloBase: number; soloPerLevel: number; trioBase: number; trioPerLevel: number };
  Metal: {
    unitsToActivate: number;
    pointThresholds: number[];
    magicResist: number[];
    preventionPctMaxHp: number;
    cooldownRefundMs: number[];
  };
  Arcane: { thresholds: number[]; magicPowerPerPoint: number[]; shieldPctPerPoint: number[]; shieldMs: number };
  Light: { thresholds: number[]; healShieldBonus: number[]; amp: number[]; ampMs: number };
  Dark: {
    thresholds: number[];
    lifesteal: number;
    markBelowHp: number;
    markMs: number;
    markedLifestealBonus: number;
    execute: number[]; // [at tier 4, at tier 8]
    cdRefund: number[]; // [at tier 5, at tier 9]
    surviveHpPct: number;
  };
}

export const DEFAULT_CONFIG: GameConfig = {
  seats: { default: 8, allowed: [6, 8] },
  player: { startHp: 100, startGold: 6, startLevel: 2, maxLevel: 10, benchSlots: 10 },
  xpTable: [0, 4, 10, 18, 28, 40, 54, 70, 88],
  economy: {
    baseIncome: 5,
    incomeFromRound: 2,
    interestPer: 8,
    interestCap: 8,
    refreshCost: 2,
    freeXp: 2,
    freeXpFromRound: 2,
    xpPurchaseAmount: 4,
    xpPurchaseCost: 4,
  },
  pool: { copiesPerElement: 120 },
  shop: { offers: 5 },
  unit: { maxLevel: 10, recruitCost: 1 },
  board: { cols: 10, rows: 10, deployRows: 5 },
  rounds: {
    neutralRounds: 3,
    neutralLineups: [['Bruiser'], ['Tank', 'Tank'], ['Tank', 'Tank', 'Slayer']],
  },
  stageDamage: [
    { fromRound: 1, base: 2 },
    { fromRound: 5, base: 3 },
    { fromRound: 9, base: 5 },
    { fromRound: 13, base: 7 },
    { fromRound: 17, base: 10 },
  ],
  combat: { timeoutMs: 30_000, tickMs: 10, frameEveryMs: 100, moveMsPerHex: 600, meleeMoveMsPerHex: 500, retargetGraceMs: 1000 },
  bots: { defaultLuck: 3, purchasesPerRound: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  shortlist: { fraction: 0.25, min: 2 },
  champion: { hpBase: 6, hpPerLevel: 2, ampBase: 7, ampPerLevel: 3 },
  traits: {
    levelPoints: [1, 1, 1, 2, 2, 2, 3, 3, 3, 4],
    classTargetPriority: { Tank: 0, Bruiser: 1, Caster: 2, Slayer: 2, Assassin: 3 },
    Assassin: { thresholds: [1, 3, 6, 9], amp: [0.2, 0.25, 0.35, 0.4], belowHp: [0.35, 0.45, 0.6, 0.7] },
    Bruiser: {
      thresholds: [2, 4, 7, 10],
      maxHp: [0.15, 0.25, 0.35, 0.45],
      lifesteal: [0.05, 0.08, 0.12, 0.15],
      allyLifesteal: [0, 0, 0.04, 0.08],
      lowHpLifestealBonusAtTier: 3,
      lowHpLifestealMult: 1.5,
    },
    Caster: { thresholds: [2, 4, 7, 10], repeatCdr: [0.15, 0.25, 0.3, 0.35], startCdr: [0, 0.15, 0.25, 0.4] },
    Slayer: { thresholds: [1, 3, 6, 9], pctMaxHp: [0.02, 0.03, 0.04, 0.05], shieldedPctAtTop: 0.07 },
    Tank: { thresholds: [1, 3, 6, 10], dr: [0.15, 0.25, 0.35, 0.4], adjacentDr: [0, 0.08, 0.14, 0.2] },
    Fire: {
      thresholds: [1, 2, 4, 6, 8, 10],
      bonusPointAtLevel: 5,
      durationMs: 4000,
      dps: [8, 8, 8, 9, 9, 9],
      maxStacks: [5, 6, 8, 9, 10, 12],
      tickMs: 1000,
      spreadStacks: [0, 0, 0, 0, 3, 5],
      spreadRange: 2,
    },
    Electric: {
      thresholds: [2, 3, 4, 5, 6, 7],
      strikeAtMs: [8000, 7000, 6000, 5000, 4000, 4000],
      pctMaxHp: 0.05,
      stunMs: [750, 750, 750, 750, 750, 1250],
    },
    Wind: {
      thresholds: [1, 2, 3, 4, 5],
      attackSpeedPerStack: [0.06, 0.08, 0.1, 0.1, 0.1],
      cdrPerStack: [0.02, 0.03, 0.04, 0.04, 0.04],
      otherAllyShare: 0.25,
      maxStacks: [5, 7, 8, 9, 10],
      intervalMs: [2000, 2000, 2000, 1800, 1600],
    },
    Ice: {
      thresholds: [1, 2, 3, 4, 5],
      chillMs: [3000, 4000, 4000, 4000, 4000],
      attackSpeedSlow: [0.15, 0.2, 0.25, 0.3, 0.35],
      physicalReduction: [0.1, 0.12, 0.15, 0.2, 0.25],
      damageAppliesChillAtTier: 4,
    },
    Water: { thresholds: [3, 4, 5], effectiveness: [0.7, 0.8, 0.9] },
    Nature: {
      thresholds: [1, 3, 4, 5, 7, 9],
      maxHpPct: 0.12,
      regenPctPerSec: 0.012,
      lowHpRegenMult: 2,
      healingReceived: 0.15,
      powerFlat: 20,
      resistFlat: 20,
      natureUnitMult: 1.5,
    },
    Earth: {
      thresholds: [2, 3, 4, 5],
      statues: [1, 2, 2, 3],
      health: [500, 600, 700, 700],
      tauntMs: 2000,
      tauntRange: [1, 1, 1, 2],
      deathDamage: [80, 100, 125, 125],
    },
    Magma: { exact: [1, 3], soloBase: 0.24, soloPerLevel: 0.06, trioBase: 0.16, trioPerLevel: 0.02 },
    Metal: {
      unitsToActivate: 3,
      pointThresholds: [0, 2, 4, 6, 8],
      magicResist: [30, 35, 40, 45, 50],
      preventionPctMaxHp: 0.1,
      cooldownRefundMs: [1000, 1000, 1250, 1500, 2000],
    },
    Arcane: {
      thresholds: [2, 4, 6, 8, 10, 12, 14, 16],
      magicPowerPerPoint: [12, 14, 16, 18, 20, 22, 24, 26],
      shieldPctPerPoint: [0.03, 0.04, 0.04, 0.05, 0.05, 0.06, 0.06, 0.07],
      shieldMs: 6000,
    },
    Light: {
      thresholds: [1, 2, 3, 4, 5],
      healShieldBonus: [0.15, 0.22, 0.3, 0.38, 0.45],
      amp: [0.1, 0.15, 0.2, 0.28, 0.35],
      ampMs: 4000,
    },
    Dark: {
      thresholds: [1, 2, 3, 4, 5, 6, 8, 9],
      lifesteal: 0.1,
      markBelowHp: 0.5,
      markMs: 4000,
      markedLifestealBonus: 0.05,
      execute: [0.08, 0.1],
      cdRefund: [0.25, 0.5],
      surviveHpPct: 0.25,
    },
  },
};

/** Deep-merge partial overrides into the default config (arrays are replaced, not merged). */
export function makeConfig(overrides: DeepPartial<GameConfig> = {}): GameConfig {
  return deepMerge(JSON.parse(JSON.stringify(DEFAULT_CONFIG)), overrides) as GameConfig;
}

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends (infer _U)[] ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K] };

function deepMerge(target: any, src: any): any {
  for (const k of Object.keys(src ?? {})) {
    const v = src[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object') {
      deepMerge(target[k], v);
    } else {
      target[k] = v;
    }
  }
  return target;
}
