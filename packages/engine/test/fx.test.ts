import { describe, expect, it } from 'vitest';
import rosterJson from '../../../content/roster.json';
import { completeRoster, indexRoster, rollChampions, simulateCombat, DEFAULT_CONFIG, type CombatTeamInput, type Roster } from '../src/index.ts';

const roster = completeRoster(rosterJson as unknown as Roster);
const teams: [CombatTeamInput, CombatTeamInput] = [
  {
    name: 'A',
    units: [
      { key: 'Fire/Tank', level: 3, hex: { col: 4, row: 6 } },
      { key: 'Fire/Bruiser', level: 3, hex: { col: 5, row: 6 } },
      { key: 'Fire/Caster', level: 3, hex: { col: 4, row: 8 } },
      { key: 'Fire/Slayer', level: 3, hex: { col: 6, row: 8 } },
      { key: 'Fire/Assassin', level: 3, hex: { col: 2, row: 7 } },
    ],
  },
  {
    name: 'B',
    units: [
      { key: 'Fire/Tank', level: 2, hex: { col: 4, row: 6 } },
      { key: 'Fire/Caster', level: 2, hex: { col: 3, row: 8 } },
      { key: 'Water/Bruiser', level: 2, hex: { col: 5, row: 6 } },
    ],
  },
];
const run = (recordFrames: boolean) =>
  simulateCombat(teams, { config: DEFAULT_CONFIG, units: indexRoster(roster), champions: rollChampions(3), seed: 42, recordFrames });

describe('visual fx events', () => {
  it('are recorded only for replays and never change the fight', () => {
    const plain = run(false);
    const replay = run(true);
    expect(plain.fx).toEqual([]);
    expect(replay.fx.length).toBeGreaterThan(0);
    expect(replay.winner).toBe(plain.winner);
    expect(replay.durationMs).toBe(plain.durationMs);
    expect(replay.entities.map((e) => e.hp)).toEqual(plain.entities.map((e) => e.hp));
  });

  it('describe attacks, casts, hits, Ignite and deaths in time order', () => {
    const { fx } = run(true);
    const kinds = new Set(fx.map((e) => e.kind));
    for (const k of ['attack', 'cast', 'hit', 'ignite', 'zone', 'dash', 'shield', 'buff', 'proc', 'death']) expect(kinds.has(k as never), k).toBe(true);
    for (let i = 1; i < fx.length; i++) expect(fx[i].t).toBeGreaterThanOrEqual(fx[i - 1].t);
  });
});
