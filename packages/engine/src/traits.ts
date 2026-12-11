import type { GameConfig } from './config.ts';
import { hexDistance, type Hex } from './hex.ts';
import { CLASSES, ELEMENTS, parsePairingKey, type Element, type PairingKey, type UnitClass } from './types.ts';

export type TraitName = UnitClass | Element;

export interface FieldedUnitRef {
  key: PairingKey;
  level: number;
  hex: Hex;
}

export interface TraitStatus {
  name: TraitName;
  /** Points (or unit count) feeding the meter. */
  points: number;
  /** Index into thresholds of the highest active tier, -1 if inactive. */
  tier: number;
  thresholds: number[];
  /** Next threshold to reach, or null at max. */
  next: number | null;
  /** Human-readable note (e.g. "Exactly 1 or 3", "needs N chilled enemies"). */
  note?: string;
  /** True when the tier can change during combat. */
  dynamic?: boolean;
}

export function tierFor(points: number, thresholds: readonly number[]): number {
  let tier = -1;
  for (let i = 0; i < thresholds.length; i++) if (points >= thresholds[i]) tier = i;
  return tier;
}

export function classPointsForLevel(level: number, cfg: GameConfig): number {
  const lp = cfg.traits.levelPoints;
  return lp[Math.min(Math.max(level, 1), lp.length) - 1];
}

/** Max number of disjoint adjacent pairs among the given hexes (maximum matching, tiny graphs). */
export function maxDisjointAdjacentPairs(hexes: readonly Hex[]): number {
  const n = hexes.length;
  const adj: number[][] = hexes.map((a, i) =>
    hexes.map((b, j) => (i !== j && hexDistance(a, b) === 1 ? j : -1)).filter((j) => j >= 0),
  );
  const used = new Array<boolean>(n).fill(false);
  let best = 0;
  const go = (i: number, pairs: number): void => {
    while (i < n && used[i]) i++;
    if (i >= n) {
      best = Math.max(best, pairs);
      return;
    }
    // Upper bound prune.
    const free = used.filter((u) => !u).length;
    if (pairs + Math.floor(free / 2) <= best) return;
    used[i] = true;
    for (const j of adj[i]) {
      if (!used[j]) {
        used[j] = true;
        go(i + 1, pairs + 1);
        used[j] = false;
      }
    }
    go(i + 1, pairs); // leave i unpaired
    used[i] = false;
  };
  go(0, 0);
  return best;
}

export interface TeamTraits {
  byName: Record<TraitName, TraitStatus>;
  counts: Record<TraitName, number>;
}

/** Static (pre-combat) trait computation for a fielded formation. Bench units never count. */
export function computeTraits(units: readonly FieldedUnitRef[], cfg: GameConfig): TeamTraits {
  const t = cfg.traits;
  const counts = {} as Record<TraitName, number>;
  for (const n of [...CLASSES, ...ELEMENTS]) counts[n] = 0;
  const classPoints = {} as Record<UnitClass, number>;
  for (const c of CLASSES) classPoints[c] = 0;
  let arcanePoints = 0;
  let firePoints = 0;
  const electricHexes: Hex[] = [];
  const elementsPresent = new Set<Element>();

  for (const u of units) {
    const { element, cls } = parsePairingKey(u.key);
    counts[element] += 1;
    counts[cls] += 1;
    classPoints[cls] += classPointsForLevel(u.level, cfg);
    elementsPresent.add(element);
    if (element === 'Arcane') arcanePoints += classPointsForLevel(u.level, cfg);
    if (element === 'Fire') firePoints += 1 + (u.level >= t.Fire.bonusPointAtLevel ? 1 : 0);
    if (element === 'Electric') electricHexes.push(u.hex);
  }

  const byName = {} as Record<TraitName, TraitStatus>;
  const mk = (name: TraitName, points: number, thresholds: number[], extra: Partial<TraitStatus> = {}): void => {
    const tier = tierFor(points, thresholds);
    byName[name] = {
      name,
      points,
      tier,
      thresholds,
      next: tier + 1 < thresholds.length ? thresholds[tier + 1] : null,
      ...extra,
    };
  };

  for (const c of CLASSES) mk(c, classPoints[c], t[c].thresholds);

  mk('Fire', firePoints, t.Fire.thresholds);
  const electricPairs = maxDisjointAdjacentPairs(electricHexes);
  mk('Electric', counts.Electric + electricPairs, t.Electric.thresholds, {
    note: `${counts.Electric} units + ${electricPairs} adjacent pairs`,
  });
  mk('Wind', counts.Wind, t.Wind.thresholds);
  // Ice: tier 1 with one unit; higher tiers need units AND chilled enemies (resolved in combat).
  mk('Ice', Math.min(counts.Ice, 1), t.Ice.thresholds, {
    dynamic: true,
    note: counts.Ice > 1 ? `up to tier ${Math.min(counts.Ice, t.Ice.thresholds.length)} with that many enemies Chilled` : undefined,
  });
  mk('Water', counts.Water, t.Water.thresholds);
  const nonNatureElements = [...elementsPresent].filter((e) => e !== 'Nature').length;
  const naturePoints = counts.Nature > 0 ? counts.Nature + Math.min(nonNatureElements, counts.Nature) : 0;
  mk('Nature', naturePoints, t.Nature.thresholds, { note: 'cumulative' });
  mk('Earth', counts.Earth, t.Earth.thresholds);
  // Magma: exact counts only.
  const magmaTier = t.Magma.exact.indexOf(counts.Magma);
  byName.Magma = {
    name: 'Magma',
    points: counts.Magma,
    tier: magmaTier,
    thresholds: t.Magma.exact,
    next: counts.Magma < 1 ? 1 : counts.Magma < 3 ? 3 : null,
    note: 'Exactly 1 or 3',
  };
  // Metal: activates at 3 units; combat points then drive the tier.
  const metalActive = counts.Metal >= t.Metal.unitsToActivate;
  byName.Metal = {
    name: 'Metal',
    points: counts.Metal,
    tier: metalActive ? 0 : -1,
    thresholds: t.Metal.pointThresholds,
    next: metalActive ? t.Metal.pointThresholds[1] : t.Metal.unitsToActivate,
    note: metalActive ? 'combat points from prevented magic damage' : `needs ${t.Metal.unitsToActivate} units`,
    dynamic: true,
  };
  mk('Arcane', arcanePoints, t.Arcane.thresholds);
  mk('Light', Math.min(counts.Light, 1), t.Light.thresholds, {
    dynamic: true,
    note: counts.Light > 0 ? 'higher tiers: distinct Light units healed/shielded this fight' : undefined,
  });
  mk('Dark', counts.Dark, t.Dark.thresholds, { dynamic: true, note: '+1 per Dark unit first kill; cumulative' });

  return { byName, counts };
}

/** Earth statues granted by a trait snapshot. */
export function statueCount(traits: TeamTraits, cfg: GameConfig): number {
  const tier = traits.byName.Earth.tier;
  return tier >= 0 ? cfg.traits.Earth.statues[tier] : 0;
}
