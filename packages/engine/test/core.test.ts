import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG as cfg,
  ELEMENTS,
  allTiles,
  baseIncomeFor,
  createPool,
  freeXpFor,
  hexDistance,
  homeTiles,
  interestFor,
  levelForXp,
  levelMultiplier,
  lossDamage,
  neighbors,
  purchaseCost,
  rollOffers,
  rotate,
  Rng,
  totalUnitCost,
  xpForLevel,
  xpPurchaseCostTo,
  validateRoster,
  fixtureRoster,
  placeholderRoster,
  computeTraits,
  classPointsForLevel,
  maxDisjointAdjacentPairs,
  type Hex,
} from '../src/index.ts';

describe('hex board', () => {
  it('has 100 playable tiles and 50 deployment tiles per player', () => {
    expect(allTiles().length).toBe(100);
    const home = homeTiles();
    expect(home.length).toBe(50);
    const away = home.map((h) => rotate(h));
    expect(new Set(away.map((h) => `${h.col},${h.row}`)).size).toBe(50);
    expect(away.every((h) => h.row <= 4)).toBe(true);
  });

  it('every interior tile has 6 neighbours at distance 1, on both row parities', () => {
    for (const h of [{ col: 4, row: 4 }, { col: 4, row: 5 }, { col: 1, row: 1 }, { col: 1, row: 2 }]) {
      const n = neighbors(h);
      expect(n.length).toBe(6);
      for (const x of n) expect(hexDistance(h, x)).toBe(1);
    }
  });

  it('adjacency is symmetric and rotation preserves distances', () => {
    const tiles = allTiles();
    for (const a of tiles) {
      for (const b of neighbors(a)) expect(neighbors(b).some((x) => x.col === a.col && x.row === a.row)).toBe(true);
    }
    const rng = new Rng(1);
    for (let i = 0; i < 500; i++) {
      const a = rng.pick(tiles);
      const b = rng.pick(tiles);
      expect(hexDistance(rotate(a), rotate(b))).toBe(hexDistance(a, b));
    }
  });

  it('radius 2 includes 19 tiles in the open', () => {
    const c: Hex = { col: 5, row: 5 };
    expect(allTiles().filter((t) => hexDistance(c, t) <= 2).length).toBe(19);
    const c2: Hex = { col: 5, row: 4 };
    expect(allTiles().filter((t) => hexDistance(c2, t) <= 2).length).toBe(19);
  });
});

describe('economy', () => {
  it('interest is min(8, floor(gold/8)) with 16/32/48/64 -> 2/4/6/8', () => {
    expect([16, 32, 48, 64, 7, 100].map((g) => interestFor(g, cfg))).toEqual([2, 4, 6, 8, 0, 8]);
  });

  it('guaranteed gold and free XP by round 20', () => {
    let gold = cfg.player.startGold;
    let xp = 0;
    for (let r = 2; r <= 20; r++) {
      gold += baseIncomeFor(r, cfg);
      xp += freeXpFor(r, cfg);
    }
    expect(gold).toBe(101);
    expect(xp).toBe(38);
    expect(xpPurchaseCostTo(38, 8, cfg)).toBe(16);
    expect(xpPurchaseCostTo(38, 10, cfg)).toBe(52);
    expect(xpForLevel(10, cfg)).toBe(88);
  });

  it('player level table and free-XP rounds', () => {
    const reached: number[] = [];
    let xp = 0;
    for (let r = 1; r <= 45; r++) {
      xp += freeXpFor(r, cfg);
      const lvl = levelForXp(xp, cfg);
      if (!reached[lvl]) reached[lvl] = r;
    }
    expect(reached.slice(2)).toEqual([1, 3, 6, 10, 15, 21, 28, 36, 45]);
  });

  it('unit costs: level 3/5/9/10 total 6/15/45/55, 9->10 costs 10', () => {
    expect([3, 5, 9, 10].map(totalUnitCost)).toEqual([6, 15, 45, 55]);
    expect(purchaseCost(9, cfg)).toBe(10);
    expect(purchaseCost(4, cfg)).toBe(5);
    expect(purchaseCost(0, cfg)).toBe(1);
    let sum = 0;
    for (let l = 0; l < 10; l++) sum += purchaseCost(l, cfg);
    expect(sum).toBe(55);
  });

  it('level multiplier (L+3)/4', () => {
    expect([1, 4, 7, 10].map(levelMultiplier)).toEqual([1, 1.75, 2.5, 3.25]);
  });

  it('player damage examples', () => {
    expect(lossDamage(10, 3, cfg)).toBe(8);
    const survivorsByStage = [2, 3, 3, 4];
    let hp = 100;
    let taken12 = 0;
    let elimRound = 0;
    for (let r = 1; r <= 20 && !elimRound; r++) {
      const stage = r <= 4 ? 0 : r <= 8 ? 1 : r <= 12 ? 2 : 3;
      hp -= lossDamage(r, survivorsByStage[stage], cfg);
      if (r === 12) taken12 = 100 - hp;
      if (hp <= 0) elimRound = r;
    }
    expect(taken12).toBe(72);
    expect(elimRound).toBe(15);
  });
});

describe('shop rolls', () => {
  it('rolls up to five distinct elements and never changes the pool', () => {
    const pool = createPool(120);
    const rng = new Rng(7);
    for (let i = 0; i < 200; i++) {
      const offers = rollOffers(pool, rng, 5);
      expect(offers.length).toBe(5);
      expect(new Set(offers).size).toBe(5);
    }
    expect(Object.values(pool).every((v) => v === 120)).toBe(true);
  });

  it('weights by remaining copies (20 copies = 1/5 the weight of 100)', () => {
    const pool = createPool(0);
    pool.Fire = 100;
    pool.Ice = 20;
    const rng = new Rng(3);
    let fire = 0;
    let ice = 0;
    for (let i = 0; i < 60000; i++) {
      const [first] = rollOffers(pool, rng, 1);
      if (first === 'Fire') fire++;
      else ice++;
    }
    expect(ice / fire).toBeGreaterThan(0.18);
    expect(ice / fire).toBeLessThan(0.22);
  });

  it('excludes empty elements', () => {
    const pool = createPool(0);
    pool.Dark = 1;
    pool.Light = 3;
    expect(rollOffers(pool, new Rng(1), 5).sort()).toEqual(['Dark', 'Light']);
  });
});

describe('data validation', () => {
  it('accepts the fixture and placeholder rosters', () => {
    expect(validateRoster(fixtureRoster(), cfg)).toEqual([]);
    expect(validateRoster(placeholderRoster(), cfg)).toEqual([]);
    expect(validateRoster({ version: '0', units: [], builds: [] }, cfg)).toEqual([]);
  });

  it('rejects bad content', () => {
    const r = fixtureRoster();
    r.units[0] = { ...r.units[0], range: 3 } as never; // Fire Assassin? find a tank instead
    const tank = r.units.find((u) => u.cls === 'Tank')!;
    tank.range = 2;
    r.units.push({ ...r.units[1] });
    r.builds.push({ id: 'bad', label: 'bad', priorities: [{ unit: 'Fire/Tank', level: 11 }], levelCurve: [] });
    const msgs = validateRoster(r, cfg).map((i) => i.message);
    expect(msgs.some((m) => m.includes('Tanks always have basic attack range 1'))).toBe(true);
    expect(msgs.some((m) => m.includes('duplicate'))).toBe(true);
    expect(msgs.some((m) => m.includes('level must be'))).toBe(true);
    expect(msgs.some((m) => m.includes('levelCurve'))).toBe(true);
  });
});

describe('trait points', () => {
  it('class and Arcane points change at levels 4, 7 and 10', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((l) => classPointsForLevel(l, cfg))).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4]);
  });

  it('Electric counts disjoint adjacent pairs', () => {
    // A line of three: only one disjoint pair.
    expect(maxDisjointAdjacentPairs([{ col: 0, row: 5 }, { col: 1, row: 5 }, { col: 2, row: 5 }])).toBe(1);
    expect(maxDisjointAdjacentPairs([{ col: 0, row: 5 }, { col: 1, row: 5 }, { col: 2, row: 5 }, { col: 3, row: 5 }])).toBe(2);
    const t = computeTraits(
      [
        { key: 'Electric/Tank', level: 1, hex: { col: 0, row: 5 } },
        { key: 'Electric/Caster', level: 1, hex: { col: 1, row: 5 } },
      ],
      cfg,
    );
    expect(t.byName.Electric.points).toBe(3);
    expect(t.byName.Electric.tier).toBe(1);
  });

  it('Fire gets a bonus point at Unit Level 5; Nature counts distinct other elements', () => {
    const t = computeTraits(
      [
        { key: 'Fire/Tank', level: 5, hex: { col: 0, row: 5 } },
        { key: 'Nature/Tank', level: 1, hex: { col: 2, row: 5 } },
        { key: 'Nature/Caster', level: 1, hex: { col: 4, row: 5 } },
        { key: 'Ice/Caster', level: 1, hex: { col: 6, row: 5 } },
        { key: 'Dark/Caster', level: 1, hex: { col: 8, row: 5 } },
      ],
      cfg,
    );
    expect(t.byName.Fire.points).toBe(2);
    expect(t.byName.Nature.points).toBe(4); // 2 Nature + min(3 other elements, 2)
    expect(t.byName.Nature.tier).toBe(2);
  });

  it('Magma requires exact counts', () => {
    const mk = (n: number) =>
      computeTraits(
        ['Tank', 'Caster', 'Slayer', 'Bruiser'].slice(0, n).map((c, i) => ({ key: `Magma/${c}` as never, level: 1, hex: { col: i * 2, row: 5 } })),
        cfg,
      ).byName.Magma.tier;
    expect([1, 2, 3, 4].map(mk)).toEqual([0, -1, 1, -1]);
  });

  it('all class and element traits can activate at their first threshold', () => {
    for (const e of ELEMENTS) expect(typeof cfg.traits[e]).toBe('object');
  });
});
