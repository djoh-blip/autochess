import type { Rng } from './rng.ts';
import { ELEMENTS, type Element } from './types.ts';
import type { ElementPool } from './pool.ts';

/**
 * Roll up to `count` distinct elements. Each draw is weighted by remaining shared copies,
 * then the chosen element is excluded from later draws in the same roll. Rolling never changes the pool.
 * `allowed` optionally restricts elements (e.g. to those the roster has units for).
 */
export function rollOffers(pool: ElementPool, rng: Rng, count: number, allowed?: ReadonlySet<Element>): Element[] {
  const eligible = ELEMENTS.filter((e) => pool[e] > 0 && (!allowed || allowed.has(e)));
  const offers: Element[] = [];
  const remaining = eligible.slice();
  while (offers.length < count && remaining.length > 0) {
    const idx = rng.weightedIndex(remaining.map((e) => pool[e]));
    if (idx < 0) break;
    offers.push(remaining[idx]);
    remaining.splice(idx, 1);
  }
  return offers;
}

/** Probability that each element appears as the FIRST draw of a roll (for UI/verification). */
export function firstDrawOdds(pool: ElementPool, allowed?: ReadonlySet<Element>): Record<Element, number> {
  const out = {} as Record<Element, number>;
  let total = 0;
  for (const e of ELEMENTS) if (!allowed || allowed.has(e)) total += Math.max(0, pool[e]);
  for (const e of ELEMENTS) out[e] = total > 0 && (!allowed || allowed.has(e)) ? Math.max(0, pool[e]) / total : 0;
  return out;
}
