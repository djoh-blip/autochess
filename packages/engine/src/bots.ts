/**
 * Data-driven bots. Each bot seat has a Build (BuildPlan from the roster data) and a Bot Luck level.
 * Bots never see a shop and never reroll: at luck L they get up to config.bots.purchasesPerRound[L-1]
 * successful build-directed purchases per round. Each opportunity walks the plan from the top and buys one
 * copy of the first step that is valid (unit in roster, copies left, affordable after the XP reserve,
 * below the step's target level, and a free bench slot for a new recruit). Skipped steps cost nothing.
 */
import { xpPurchaseCostTo } from './economy.ts';
import { hexKey, type Hex } from './hex.ts';
import type { MatchState, PlayerState, OwnedUnit } from './match.ts';
import { benchFree, buyXp, ownedUnit, priceFor, purchaseUnit, fielded } from './match.ts';
import { parsePairingKey, type BuildPlan, type BuildStep, type PairingKey } from './types.ts';

export function buildFor(m: MatchState, p: PlayerState): BuildPlan | null {
  return m.roster.builds.find((b) => b.id === p.buildId) ?? null;
}

export function targetLevelFor(plan: BuildPlan, round: number): number {
  let lvl = 0;
  for (const [r, l] of plan.levelCurve) if (round >= r) lvl = Math.max(lvl, l);
  return lvl;
}

/** Returns a human-readable list of what the bot did. */
export function runBotPreparation(m: MatchState, p: PlayerState): string[] {
  const actions: string[] = [];
  const plan = buildFor(m, p);
  if (!plan) {
    arrangeBoard(m, p, null);
    return ['no build plan'];
  }
  const cfg = m.config;
  const targetLevel = Math.min(cfg.player.maxLevel, targetLevelFor(plan, m.round));
  const xpReserve = Math.min(xpPurchaseCostTo(p.xp, targetLevel, cfg), p.gold);
  const limit = cfg.bots.purchasesPerRound[Math.min(Math.max(p.luck, 1), cfg.bots.purchasesPerRound.length) - 1];
  const steps = [...plan.priorities, ...(plan.fallbacks ?? [])];

  let successes = 0;
  while (successes < limit) {
    const step = steps.find((s) => stepValid(m, p, s, xpReserve));
    if (!step) break;
    const before = ownedUnit(p, step.unit)?.level ?? 0;
    const cost = priceFor(p, step.unit, cfg);
    const res = purchaseUnit(m, p.idx, step.unit);
    if (!res.ok) break; // stepValid mirrors purchaseUnit; this is a safety net
    successes++;
    actions.push(`${before === 0 ? 'recruit' : 'upgrade'} ${step.unit} -> L${before + 1} (${cost}g)`);
  }
  // Planned XP purchase.
  while (p.level < targetLevel && p.gold >= cfg.economy.xpPurchaseCost) {
    if (!buyXp(m, p.idx).ok) break;
    actions.push(`buy XP (${p.xp} xp, level ${p.level})`);
  }
  arrangeBoard(m, p, plan);
  return actions;
}

function stepValid(m: MatchState, p: PlayerState, s: BuildStep, xpReserve: number): boolean {
  const cfg = m.config;
  const owned = ownedUnit(p, s.unit);
  const lvl = owned?.level ?? 0;
  if (lvl >= s.level || lvl >= cfg.unit.maxLevel) return false;
  if (!m.roster.units.some((u) => `${u.element}/${u.cls}` === s.unit)) return false;
  if (m.pool[parsePairingKey(s.unit).element] <= 0) return false;
  if (p.gold - priceFor(p, s.unit, cfg) < xpReserve) return false;
  if (!owned && benchFree(p, cfg) === null) return false;
  return true;
}

const ROW_BY_CLASS: Record<string, number> = { Tank: 5, Bruiser: 5, Slayer: 6, Assassin: 7, Caster: 8 };

/** Field the strongest legal board for the plan: plan order first, then higher level. */
export function arrangeBoard(m: MatchState, p: PlayerState, plan: BuildPlan | null): void {
  const cfg = m.config;
  const order = new Map<PairingKey, number>();
  if (plan) [...plan.priorities, ...(plan.fallbacks ?? [])].forEach((s, i) => !order.has(s.unit) && order.set(s.unit, i));
  const ranked = p.units
    .slice()
    .sort((a, b) => b.level - a.level || (order.get(a.key) ?? 999) - (order.get(b.key) ?? 999) || a.uid.localeCompare(b.uid));
  // Strength first: level dominates; plan order breaks ties.
  const chosen = ranked.slice(0, p.level);
  const rest = ranked.slice(p.level);
  // Clear placement.
  for (const u of p.units) {
    u.hex = null;
    u.bench = null;
  }
  const taken = new Set<string>();
  const place = (u: OwnedUnit, h: Hex): void => {
    u.hex = { ...h };
    taken.add(hexKey(h));
  };
  const statueTiles = new Set(p.statues.map(hexKey));
  for (const u of chosen) {
    const pref = plan?.formation?.[u.key];
    if (pref && !taken.has(hexKey(pref)) && !statueTiles.has(hexKey(pref))) place(u, pref);
  }
  for (const u of chosen) {
    if (u.hex) continue;
    const row0 = ROW_BY_CLASS[parsePairingKey(u.key).cls] ?? 6;
    const h = firstFree(cfg.board.cols, row0, cfg.board.rows, cfg.board.rows - cfg.board.deployRows, taken, statueTiles);
    if (h) place(u, h);
  }
  let slot = 0;
  for (const u of [...chosen.filter((x) => !x.hex), ...rest]) {
    u.bench = slot++;
  }
  void fielded;
}

function firstFree(cols: number, row0: number, rows: number, front: number, taken: Set<string>, statues: Set<string>): Hex | null {
  const rowOrder = [row0, ...Array.from({ length: rows - front }, (_, i) => front + i).filter((r) => r !== row0)];
  const colOrder = Array.from({ length: cols }, (_, c) => c).sort((a, b) => Math.abs(a - 4.5) - Math.abs(b - 4.5) || a - b);
  for (const row of rowOrder)
    for (const col of colOrder) {
      const k = `${col},${row}`;
      if (!taken.has(k) && !statues.has(k)) return { col, row };
    }
  return null;
}
