import { describe, expect, it } from 'vitest';
import rosterJson from '../../../content/roster.json';
import { CLASSES, ELEMENTS, makeConfig, pairingKey, simulateCombat, type ChampionRolls, type CombatUnitInput, type PairingKey, type Roster, type UnitDef } from '../src/index.ts';
import { Rng } from '../src/rng.ts';

// Random 7v7 fights drawn from all 60 units at random levels: none may crash, and the same seed gives the same fight.
const content = rosterJson as unknown as Roster;
const cfg = makeConfig({});
const units = new Map<PairingKey, UnitDef>(content.units.map((d) => [pairingKey(d.element, d.cls), d]));
const keys = [...units.keys()];
const champions = {} as ChampionRolls;
for (const e of ELEMENTS) champions[e] = CLASSES[ELEMENTS.indexOf(e) % CLASSES.length];

function board(seed: number): CombatUnitInput[][] {
  const rng = new Rng(seed);
  const team = (): CombatUnitInput[] => {
    const used = new Set<string>();
    const pool = keys.slice();
    const out: CombatUnitInput[] = [];
    for (let i = 0; i < 7; i++) {
      const key = pool.splice(Math.floor(rng.next() * pool.length), 1)[0];
      let hex;
      do hex = { col: Math.floor(rng.next() * 10), row: 5 + Math.floor(rng.next() * 5) };
      while (used.has(`${hex.col},${hex.row}`));
      used.add(`${hex.col},${hex.row}`);
      out.push({ key, level: 1 + Math.floor(rng.next() * 10), hex });
    }
    return out;
  };
  return [team(), team()];
}

describe('Random fights with all 60 units', () => {
  it('run to an end without errors and are deterministic', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const [a, b] = board(seed);
      const run = () =>
        simulateCombat(
          [
            { name: 'A', units: a },
            { name: 'B', units: b },
          ],
          { config: cfg, units, champions, seed, recordFrames: seed % 15 === 0 },
        );
      const r = run();
      expect(r.durationMs).toBeGreaterThan(0);
      for (const e of r.entities) expect(Number.isFinite(e.hp) && e.hp >= 0 && e.hp <= e.maxHp + 1e-6).toBe(true);
      if (seed % 15 === 0) {
        const r2 = run();
        expect(r2.winner).toBe(r.winner);
        expect(r2.durationMs).toBe(r.durationMs);
        expect(r2.fx.length).toBe(r.fx.length);
      }
    }
  });
});
