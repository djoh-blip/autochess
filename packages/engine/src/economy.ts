import type { GameConfig } from './config.ts';

/** min(cap, floor(saved / per)). */
export function interestFor(savedGold: number, cfg: GameConfig): number {
  return Math.min(cfg.economy.interestCap, Math.floor(Math.max(0, savedGold) / cfg.economy.interestPer));
}

/** Guaranteed base income paid at the start of `round` (not counting interest). */
export function baseIncomeFor(round: number, cfg: GameConfig): number {
  return round >= cfg.economy.incomeFromRound ? cfg.economy.baseIncome : 0;
}

export function freeXpFor(round: number, cfg: GameConfig): number {
  return round >= cfg.economy.freeXpFromRound ? cfg.economy.freeXp : 0;
}

/** Player Level for a total XP amount. */
export function levelForXp(xp: number, cfg: GameConfig): number {
  let level = cfg.player.startLevel;
  for (let i = 0; i < cfg.xpTable.length; i++) {
    if (xp >= cfg.xpTable[i]) level = cfg.player.startLevel + i;
  }
  return Math.min(level, cfg.player.maxLevel);
}

/** Total XP required to reach `level` (startLevel -> 0). */
export function xpForLevel(level: number, cfg: GameConfig): number {
  const idx = level - cfg.player.startLevel;
  if (idx <= 0) return 0;
  return cfg.xpTable[Math.min(idx, cfg.xpTable.length - 1)];
}

/** Gold needed in XP bundles to go from `xp` to `targetLevel`. */
export function xpPurchaseCostTo(xp: number, targetLevel: number, cfg: GameConfig): number {
  const need = xpForLevel(targetLevel, cfg) - xp;
  if (need <= 0) return 0;
  return Math.ceil(need / cfg.economy.xpPurchaseAmount) * cfg.economy.xpPurchaseCost;
}

/** Price of the purchase that brings a unit from `currentLevel` (0 = unowned) to currentLevel + 1. */
export function purchaseCost(currentLevel: number, cfg: GameConfig): number {
  return currentLevel <= 0 ? cfg.unit.recruitCost : currentLevel + 1;
}

/** Total gold paid for a unit at `level` = L(L+1)/2 (with recruit cost 1). Also its sell value. */
export function totalUnitCost(level: number): number {
  return (level * (level + 1)) / 2;
}

/** Copies a unit at `level` represents. */
export function copiesForLevel(level: number): number {
  return level;
}

/** Stat multiplier applied to level 1 Health, Attack Power and flat ability damage. */
export function levelMultiplier(level: number): number {
  return (level + 3) / 4;
}

/** Base player damage for a loss on `round`. */
export function stageBaseDamage(round: number, cfg: GameConfig): number {
  let base = cfg.stageDamage[0].base;
  for (const s of cfg.stageDamage) if (round >= s.fromRound) base = s.base;
  return base;
}

export function stageOf(round: number, cfg: GameConfig): number {
  let stage = 1;
  cfg.stageDamage.forEach((s, i) => {
    if (round >= s.fromRound) stage = i + 1;
  });
  return stage;
}

/** Player HP lost on a loss: stage base + 1 per surviving enemy fielded unit (statues/summons excluded). */
export function lossDamage(round: number, survivingEnemyUnits: number, cfg: GameConfig): number {
  return stageBaseDamage(round, cfg) + survivingEnemyUnits;
}
