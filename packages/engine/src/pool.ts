import { ELEMENTS, type Element } from './types.ts';

/** Shared element pools: one counter per element, shared by every player and all five classes. */
export type ElementPool = Record<Element, number>;

export function createPool(copiesPerElement: number): ElementPool {
  const pool = {} as ElementPool;
  for (const e of ELEMENTS) pool[e] = copiesPerElement;
  return pool;
}

export function takeCopy(pool: ElementPool, element: Element): boolean {
  if (pool[element] <= 0) return false;
  pool[element] -= 1;
  return true;
}

export function returnCopies(pool: ElementPool, element: Element, count: number, maxPerElement: number): void {
  if (count < 0) throw new Error('negative return');
  pool[element] += count;
  if (pool[element] > maxPerElement) {
    throw new Error(`Pool overflow for ${element}: ${pool[element]} > ${maxPerElement} (double return?)`);
  }
}
