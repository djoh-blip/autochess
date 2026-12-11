import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG,
  ELEMENTS,
  buyFromShop,
  buyXp,
  createMatch,
  fixtureRoster,
  makeConfig,
  moveUnit,
  opponentOf,
  parsePairingKey,
  playOut,
  purchaseUnit,
  refreshShop,
  resolveRound,
  sellUnit,
  shortlistSize,
  firstDrawOdds,
  type MatchState,
  type PairingKey,
  type SeatSetup,
} from '../src/index.ts';

const roster = fixtureRoster();
const human: SeatSetup = { kind: 'human' };
const bots = (n: number, buildId?: string, luck?: number): SeatSetup[] =>
  Array.from({ length: n }, (_, i) => ({ kind: 'bot', buildId: buildId ?? roster.builds[i % roster.builds.length].id, luck }));
const totalCopies = (m: MatchState) => {
  const inPool = ELEMENTS.reduce((s, e) => s + m.pool[e], 0);
  const owned = m.players.reduce((s, p) => s + p.units.reduce((a, u) => a + u.level, 0), 0);
  return inPool + owned;
};

function soloMatch(seed = 1): MatchState {
  // Bots with luck 1 and an unrelated build so the human's tests are isolated.
  return createMatch({ seed, roster, seats: [human, ...bots(7)] });
}

describe('match setup', () => {
  it('starts every player with 100 HP, 6 gold, level 2; human has a free shop roll on round 1', () => {
    const m = createMatch({ seed: 5, roster, seats: [human, ...bots(7, 'none-such')] });
    for (const p of m.players) {
      expect(p.hp).toBe(100);
      expect(p.level).toBe(2);
    }
    expect(m.players[0].gold).toBe(6);
    expect(m.players[0].offers.length).toBe(5);
  });

  it('supports 8 and 6 seats only', () => {
    expect(() => createMatch({ seed: 1, roster, seats: [human, ...bots(5)] })).not.toThrow();
    expect(() => createMatch({ seed: 1, roster, seats: [human, ...bots(4)] })).toThrow();
  });
});

describe('purchases, bench and pools', () => {
  it('recruit costs 1, upgrade costs level+1 in place on bench or board, each draws one copy', () => {
    const m = soloMatch();
    const p = m.players[0];
    p.gold = 100;
    const before = m.pool.Fire;
    expect(purchaseUnit(m, 0, 'Fire/Tank').ok).toBe(true);
    expect(p.gold).toBe(99);
    expect(m.pool.Fire).toBe(before - 1);
    expect(purchaseUnit(m, 0, 'Fire/Tank').ok).toBe(true); // bench upgrade -> L2 costs 2
    expect(p.gold).toBe(97);
    const u = p.units[0];
    expect(moveUnit(m, 0, u.uid, { hex: { col: 4, row: 5 } }).ok).toBe(true);
    expect(purchaseUnit(m, 0, 'Fire/Tank').ok).toBe(true); // board upgrade -> L3 costs 3
    expect(p.gold).toBe(94);
    expect(p.units.length).toBe(1);
    expect(u.level).toBe(3);
    expect(m.pool.Fire).toBe(before - 3);
    // Another class of the same element still costs 1.
    expect(purchaseUnit(m, 0, 'Fire/Caster').ok).toBe(true);
    expect(p.gold).toBe(93);
  });

  it('a full bench blocks recruits but allows upgrades', () => {
    const m = soloMatch();
    const p = m.players[0];
    p.gold = 1000;
    const keys = ['Fire', 'Ice', 'Wind', 'Water', 'Dark', 'Light', 'Metal', 'Earth', 'Magma', 'Arcane'].map((e) => `${e}/Tank` as PairingKey);
    for (const k of keys) expect(purchaseUnit(m, 0, k).ok).toBe(true);
    const r = purchaseUnit(m, 0, 'Nature/Tank');
    expect(r).toEqual({ ok: false, error: 'Bench is full' });
    expect(purchaseUnit(m, 0, 'Fire/Tank').ok).toBe(true);
  });

  it('level 10 cap: 9->10 costs 10 gold and one copy, level 10 sells for 55 and returns 10 copies', () => {
    const m = soloMatch();
    const p = m.players[0];
    p.gold = 1000;
    for (let i = 0; i < 9; i++) purchaseUnit(m, 0, 'Dark/Slayer');
    const gold = p.gold;
    const pool = m.pool.Dark;
    expect(purchaseUnit(m, 0, 'Dark/Slayer').ok).toBe(true);
    expect(gold - p.gold).toBe(10);
    expect(pool - m.pool.Dark).toBe(1);
    expect(purchaseUnit(m, 0, 'Dark/Slayer').ok).toBe(false);
    const g2 = p.gold;
    expect(sellUnit(m, 0, p.units[0].uid).ok).toBe(true);
    expect(p.gold - g2).toBe(55);
    expect(m.pool.Dark).toBe(120 - countOthers(m, 'Dark'));
    expect(sellUnit(m, 0, 'p0u1').ok).toBe(false); // no double return
  });

  it('cancel, failed purchase and refresh do not consume copies; offers are consumed by a purchase', () => {
    const m = soloMatch(9);
    const p = m.players[0];
    const snapshot = { ...m.pool };
    p.gold = 0;
    expect(buyFromShop(m, 0, 0, 'Tank').ok).toBe(false); // failed: no gold
    expect(m.pool).toEqual(snapshot);
    p.gold = 10;
    expect(refreshShop(m, 0).ok).toBe(true);
    expect(p.gold).toBe(8);
    expect(m.pool).toEqual(snapshot);
    const el = p.offers[1].element;
    expect(buyFromShop(m, 0, 1, 'Caster').ok).toBe(true);
    expect(m.pool[el]).toBe(snapshot[el] - 1);
    expect(p.offers[1].used).toBe(true);
    expect(buyFromShop(m, 0, 1, 'Tank').ok).toBe(false);
    expect(p.offers.filter((o) => !o.used).length).toBe(4);
  });

  it('competing purchases of the last available copy: exactly one succeeds', () => {
    const m = soloMatch();
    m.pool.Ice = 1;
    m.players[0].gold = 10;
    m.players[1].gold = 10;
    const a = purchaseUnit(m, 0, 'Ice/Tank');
    const b = purchaseUnit(m, 1, 'Ice/Caster');
    expect([a.ok, b.ok]).toEqual([true, false]);
    expect(m.pool.Ice).toBe(0);
    // The shop no longer offers an empty element.
    refreshShop(m, 0);
    expect(m.players[0].offers.some((o) => o.element === 'Ice')).toBe(false);
    expect(firstDrawOdds(m.pool).Ice).toBe(0);
  });

  it('field limit equals Player Level', () => {
    const m = soloMatch();
    const p = m.players[0];
    p.gold = 100;
    for (const k of ['Fire/Tank', 'Ice/Tank', 'Wind/Tank'] as const) purchaseUnit(m, 0, k);
    expect(moveUnit(m, 0, p.units[0].uid, { hex: { col: 0, row: 5 } }).ok).toBe(true);
    expect(moveUnit(m, 0, p.units[1].uid, { hex: { col: 1, row: 5 } }).ok).toBe(true);
    expect(moveUnit(m, 0, p.units[2].uid, { hex: { col: 2, row: 5 } }).ok).toBe(false);
    // Swapping bench <-> board is allowed at the limit.
    expect(moveUnit(m, 0, p.units[2].uid, { hex: { col: 1, row: 5 } }).ok).toBe(true);
    expect(moveUnit(m, 0, p.units[2].uid, { hex: { col: 1, row: 3 } }).ok).toBe(false); // enemy half
    expect(buyXp(m, 0).ok).toBe(true);
    expect(p.level).toBe(3);
  });

  it('elimination returns all owned copies exactly once', () => {
    const m = soloMatch();
    const p = m.players[0];
    p.gold = 100;
    for (let i = 0; i < 5; i++) purchaseUnit(m, 0, 'Metal/Tank');
    purchaseUnit(m, 0, 'Metal/Caster');
    p.hp = 1;
    expect(totalCopies(m)).toBe(12 * 120);
    resolveRound(m);
    expect(p.alive).toBe(false);
    expect(p.units.length).toBe(0);
    expect(totalCopies(m)).toBe(12 * 120);
  });
});

function countOthers(m: MatchState, el: string): number {
  return m.players.reduce((s, p) => s + p.units.filter((u) => parsePairingKey(u.key).element === el).reduce((a, u) => a + u.level, 0), 0);
}

describe('rounds, income, neutrals, pairings', () => {
  it('pays base income + interest snapshot and free XP from round 2', () => {
    const m = createMatch({ seed: 3, roster, seats: [human, ...bots(7, 'none')] });
    const p = m.players[0];
    p.gold = 40; // snapshot at lock -> 5 interest
    resolveRound(m);
    expect(m.round).toBe(2);
    expect(p.gold).toBe(40 + 5 + 5);
    expect(p.xp).toBe(2);
  });

  it('rounds 1-3 are neutral with the stated lineups and distinct elements; PvP from round 4', () => {
    const m = createMatch({ seed: 11, roster, seats: [human, ...bots(7)] });
    const lineups: string[][] = [];
    for (let r = 1; r <= 3; r++) {
      expect(m.pairings.every((p) => p.b.kind === 'neutral')).toBe(true);
      lineups.push(m.neutralLineup!.slice());
      const els = m.neutralLineup!.map((k) => parsePairingKey(k).element);
      expect(new Set(els).size).toBe(els.length);
      resolveRound(m);
    }
    expect(lineups.map((l) => l.map((k) => parsePairingKey(k).cls))).toEqual([['Bruiser'], ['Tank', 'Tank'], ['Tank', 'Tank', 'Slayer']]);
    expect(m.round).toBe(4);
    expect(m.pairings.every((p) => p.b.kind === 'player')).toBe(true);
  });

  it('a neutral loss with an empty board costs base damage + surviving neutrals', () => {
    const m = createMatch({ seed: 4, roster, seats: [human, ...bots(7)] });
    resolveRound(m); // human fields nothing -> loses to 1 Bruiser
    const log = m.history[0].players.find((p) => p.player === 0)!;
    expect(log.damageTaken).toBe(2 + 1);
    resolveRound(m);
    resolveRound(m);
    expect(m.history[2].players.find((p) => p.player === 0)!.damageTaken).toBe(2 + 3);
  });

  it('odd player counts get a copied board; shortlist contains the actual opponent', () => {
    const m = createMatch({ seed: 21, roster, seats: [human, ...bots(5)] });
    for (let r = 1; r <= 3; r++) resolveRound(m);
    m.players[3].alive = false; // 6 seats -> 5 active
    m.pairings = [];
    // Re-run pairing logic via a fresh round transition.
    resolveRound(m);
    const ghosts = m.pairings.filter((p) => p.b.kind === 'ghost');
    expect(ghosts.length).toBe(1);
    for (const pl of m.players.filter((p) => p.alive)) {
      const opp = opponentOf(m, pl.idx)!;
      const actual = opp.kind === 'player' ? opp.idx : opp.kind === 'ghost' ? opp.copyOf : -1;
      const sl = m.shortlists[pl.idx];
      expect(sl.candidates).toContain(actual);
      expect(sl.candidates.length).toBe(shortlistSize(4, m.config));
      expect(sl.ghost).toBe(opp.kind === 'ghost');
    }
  });

  it('shortlist size: 25% rounded up, min 2, single opponent shown alone', () => {
    expect([1, 2, 3, 5, 7, 9].map((n) => shortlistSize(n, DEFAULT_CONFIG))).toEqual([1, 2, 2, 2, 2, 3]);
  });

  it('avoids immediate rematches when possible', () => {
    const m = createMatch({ seed: 8, roster, seats: [human, ...bots(7)] });
    for (let r = 1; r < 12; r++) {
      if (m.round > 4) {
        for (const p of m.pairings) {
          if (p.b.kind === 'player') expect(m.players[p.a].lastOpponent).not.toBe(p.b.idx);
        }
      }
      resolveRound(m);
    }
  });
});

describe('determinism and full matches', () => {
  const run = (seats: SeatSetup[], seed: number) => {
    const m = createMatch({ seed, roster, seats });
    playOut(m, 80);
    return m;
  };

  it('same seed -> identical match (8 and 6 seats)', () => {
    for (const n of [8, 6]) {
      const seats: SeatSetup[] = bots(n).map((s, i) => ({ ...s, luck: (i % 10) + 1 }));
      const a = run(seats, 77);
      const b = run(seats, 77);
      expect(JSON.stringify(a.history)).toBe(JSON.stringify(b.history));
      expect(a.champions).toEqual(b.champions);
      expect(a.winner).toBe(b.winner);
    }
  });

  it('bot-only matches finish with a winner and conserve copies every round', () => {
    const m = createMatch({ seed: 99, roster, seats: bots(8).map((s, i) => ({ ...s, luck: 1 + i })) });
    while (m.phase === 'prep' && m.round < 100) {
      resolveRound(m);
      expect(totalCopies(m)).toBe(12 * 120);
    }
    expect(m.phase).toBe('done');
    expect(m.winner).not.toBeNull();
    const placements = m.players.map((p) => p.placement).sort();
    expect(placements).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('logs bot build and luck with each round', () => {
    const m = createMatch({ seed: 2, roster, seats: [human, ...bots(7, roster.builds[1].id, 7)] });
    resolveRound(m);
    const bl = m.history[0].players.find((p) => p.player === 3)!;
    expect(bl.build).toBe(roster.builds[1].id);
    expect(bl.luck).toBe(7);
    expect(bl.botPurchases!.length).toBeGreaterThan(0);
  });
});

describe('bot luck', () => {
  const plan = {
    id: 'wide',
    label: 'wide',
    priorities: ELEMENTS.map((e) => ({ unit: `${e}/Caster` as const, level: 1 })),
    levelCurve: [[1, 2]] as [number, number][],
  };
  const r2 = { ...roster, builds: [...roster.builds, plan] };
  const cfg = makeConfig({ player: { startGold: 100 } as never });

  it('luck L allows exactly L successful purchases per round when targets are valid and affordable', () => {
    for (const luck of [1, 3, 10]) {
      const m = createMatch({ seed: 1, roster: r2, config: cfg, seats: [human, { kind: 'bot', buildId: 'wide', luck }, ...bots(6, 'none')] });
      expect(m.botPurchases[1].length).toBe(luck);
      expect(m.players[1].gold).toBe(100 - luck);
    }
  });

  it('two bots on the same build compete for a depleted pool; higher luck gets more access', () => {
    const plan2 = { id: 'fire', label: 'fire', priorities: [{ unit: 'Fire/Tank' as const, level: 10 }], levelCurve: [[1, 2]] as [number, number][] };
    const r3 = { ...roster, builds: [plan2] };
    const m = createMatch({
      seed: 5,
      roster: r3,
      config: makeConfig({ player: { startGold: 200 } as never, pool: { copiesPerElement: 6 } }),
      seats: [human, { kind: 'bot', buildId: 'fire', luck: 2 }, { kind: 'bot', buildId: 'fire', luck: 10 }, ...bots(5, 'none')],
    });
    const lvl = (i: number) => m.players[i].units[0]?.level ?? 0;
    expect(lvl(1) + lvl(2)).toBe(6);
    expect(m.pool.Fire).toBe(0);
    expect(lvl(1)).toBeLessThanOrEqual(2);
    // Costs respected: gold spent equals total unit value.
    for (const i of [1, 2]) expect(200 - m.players[i].gold).toBe((lvl(i) * (lvl(i) + 1)) / 2);
  });

  it('bots reserve gold for the planned XP purchase', () => {
    const plan3 = { id: 'xp', label: 'xp', priorities: ELEMENTS.map((e) => ({ unit: `${e}/Tank` as const, level: 1 })), levelCurve: [[1, 4]] as [number, number][] };
    const m = createMatch({
      seed: 5,
      roster: { ...roster, builds: [plan3] },
      config: makeConfig({ player: { startGold: 14 } as never }),
      seats: [human, { kind: 'bot', buildId: 'xp', luck: 10 }, ...bots(6, 'none')],
    });
    const p = m.players[1];
    // Level 4 needs 10 XP = 3 bundles = 12 gold; only 2 gold free for units.
    expect(p.level).toBe(4);
    expect(p.units.length).toBe(2);
    expect(p.gold).toBe(0);
  });
});
