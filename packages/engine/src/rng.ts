/**
 * Seeded, deterministic random number generator (mulberry32 with a string-hash seeder).
 * Every random decision in the game goes through an Rng so a fixed seed replays exactly.
 * Use `fork(label)` to derive an independent stream for a sub-system (shop, pairings, combat...)
 * so adding a random call in one system never shifts the results of another.
 */
export class Rng {
  private state: number;

  constructor(seed: number | string) {
    this.state = typeof seed === 'number' ? seed >>> 0 : hashString(seed);
    if (this.state === 0) this.state = 0x9e3779b9;
  }

  /** Float in [0, 1). */
  next(): number {
    let t = (this.state = (this.state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Rng.pick on empty list');
    return items[this.int(items.length)];
  }

  shuffle<T>(items: readonly T[]): T[] {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /** Index chosen with probability proportional to weights (weights <= 0 are never chosen). Returns -1 if all zero. */
  weightedIndex(weights: readonly number[]): number {
    let total = 0;
    for (const w of weights) if (w > 0) total += w;
    if (total <= 0) return -1;
    let r = this.next() * total;
    for (let i = 0; i < weights.length; i++) {
      const w = weights[i];
      if (w <= 0) continue;
      if (r < w) return i;
      r -= w;
    }
    // Floating point guard: return the last positive weight.
    for (let i = weights.length - 1; i >= 0; i--) if (weights[i] > 0) return i;
    return -1;
  }

  /** Independent child stream, deterministic for (current seed state, label). */
  fork(label: string): Rng {
    return new Rng((hashString(label) ^ Math.imul(this.state, 0x85ebca6b)) >>> 0);
  }
}

export function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

/** Derive a seed for a named sub-system from a base seed without consuming randomness. */
export function deriveSeed(base: number | string, ...labels: (string | number)[]): number {
  let h = typeof base === 'number' ? base >>> 0 : hashString(base);
  for (const l of labels) h = hashString(`${h}:${l}`);
  return h;
}
