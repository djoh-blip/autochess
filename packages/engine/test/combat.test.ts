import { describe, expect, it } from 'vitest';
import {
  CLASSES,
  DEFAULT_CONFIG as cfg,
  ELEMENTS,
  computeTraits,
  createMatch,
  fixtureRoster,
  pairingKey,
  placeholderUnit,
  repeatCooldownMs,
  runFight,
  runPractice,
  simulateCombat,
  rotate,
  hexDistance,
  type ChampionRolls,
  type CombatTeamInput,
  type Element,
  type PairingKey,
  type UnitClass,
  type UnitDef,
} from '../src/index.ts';

/** A dummy that only basic attacks (no ability). */
function attacker(element: Element, cls: UnitClass, over: Partial<UnitDef> = {}): UnitDef {
  return {
    ...placeholderUnit(element, cls),
    placeholder: false,
    attackPower: 100,
    attackSpeed: 1,
    range: cls === 'Tank' ? 1 : 10,
    ...over,
  };
}
/** A target that does nothing. */
function dummy(element: Element, cls: UnitClass, over: Partial<UnitDef> = {}): UnitDef {
  return { ...placeholderUnit(element, cls), health: 100000, ...over };
}

/** No unit is Champion unless a test asks for it (Champion classes set to an impossible match). */
const NO_CHAMPS = Object.fromEntries(ELEMENTS.map((e) => [e, 'Tank'])) as ChampionRolls;

function fight(defs: UnitDef[], teams: [CombatTeamInput, CombatTeamInput], champions: ChampionRolls = noChampsFor(defs), seed = 1, frames = false) {
  const units = new Map<PairingKey, UnitDef>(defs.map((d) => [pairingKey(d.element, d.cls), d]));
  return simulateCombat(teams, { config: cfg, units, champions, seed, recordFrames: frames });
}
function noChampsFor(defs: UnitDef[]): ChampionRolls {
  // pick a class per element that no def uses
  const out = { ...NO_CHAMPS };
  for (const e of ELEMENTS) {
    const used = new Set(defs.filter((d) => d.element === e).map((d) => d.cls));
    out[e] = CLASSES.find((c) => !used.has(c)) ?? 'Tank';
  }
  return out;
}
const at = (col: number, row: number) => ({ col, row });
/** Home coords of the away team for a given absolute board tile. */
const away = (col: number, row: number) => rotate({ col, row });

describe('targeting and movement', () => {
  it('chooses shortest hex distance first, then Tank > Bruiser > Caster/Slayer > Assassin', () => {
    const atk = attacker('Fire', 'Slayer', { range: 3 });
    const near = dummy('Ice', 'Assassin');
    const far = dummy('Ice', 'Tank');
    const defs = [atk, near, far];
    // Attacker at (4,5). Assassin at (4,4) distance 1, Tank at (4,3) distance 2.
    const res = fight(defs, [
      { name: 'A', units: [{ key: 'Fire/Slayer', level: 1, hex: at(4, 5) }] },
      { name: 'B', units: [{ key: 'Ice/Assassin', level: 1, hex: away(4, 4) }, { key: 'Ice/Tank', level: 1, hex: away(4, 3) }] },
    ]);
    const hp = (k: string) => res.entities.find((e) => e.key === k)!;
    expect(hp('Ice/Assassin').hp).toBeLessThan(hp('Ice/Assassin').maxHp);
    expect(hp('Ice/Tank').hp).toBe(hp('Ice/Tank').maxHp);

    // Equal distance: Tank preferred over Assassin, Bruiser over Caster.
    const defs2 = [atk, dummy('Ice', 'Assassin'), dummy('Ice', 'Tank'), dummy('Ice', 'Bruiser')];
    const res2 = fight(defs2, [
      { name: 'A', units: [{ key: 'Fire/Slayer', level: 1, hex: at(4, 5) }] },
      { name: 'B', units: [{ key: 'Ice/Assassin', level: 1, hex: away(3, 4) }, { key: 'Ice/Tank', level: 1, hex: away(4, 4) }, { key: 'Ice/Bruiser', level: 1, hex: away(5, 3) }] },
    ]);
    const damaged = res2.entities.filter((e) => e.team === 1 && e.hp < e.maxHp).map((e) => e.key);
    expect(damaged).toEqual(['Ice/Tank']);
  });

  it('units walk one hex per step toward the nearest enemy, then stop and attack', () => {
    const tank = attacker('Fire', 'Tank');
    const target = dummy('Ice', 'Caster');
    const res = fight([tank, target], [
      { name: 'A', units: [{ key: 'Fire/Tank', level: 1, hex: at(0, 9) }] },
      { name: 'B', units: [{ key: 'Ice/Caster', level: 1, hex: away(9, 0) }] },
    ], undefined, 1, true);
    const path = res.frames.map((f) => f.entities[0].hex);
    // Each frame moves at most one hex, and a step takes moveMsPerHex.
    for (let i = 1; i < path.length; i++) expect(hexDistance(path[i - 1], path[i])).toBeLessThanOrEqual(1);
    const startDist = hexDistance(at(0, 9), at(9, 0));
    const arrive = res.frames.find((f) => hexDistance(f.entities[0].hex, f.entities[1].hex) === 1)!;
    expect(arrive.t).toBe((startDist - 2) * cfg.combat.meleeMoveMsPerHex);
    // Once adjacent it never moves again, and it deals damage.
    const last = path[path.length - 1];
    expect(res.frames.filter((f) => f.t >= arrive.t + cfg.combat.meleeMoveMsPerHex).every((f) => f.entities[0].hex.col === last.col && f.entities[0].hex.row === last.row)).toBe(true);
    expect(res.entities[1].hp).toBeLessThan(res.entities[1].maxHp);
    // The target (a placeholder) never moves.
    expect(res.frames.every((f) => f.entities[1].hex.col === 9 && f.entities[1].hex.row === 0)).toBe(true);
  });

  it('melee units walk faster than ranged units', () => {
    const run = (cls: UnitClass, range: number) =>
      fight([attacker('Fire', cls, { range }), dummy('Ice', 'Caster')], [
        { name: 'A', units: [{ key: pairingKey('Fire', cls), level: 1, hex: at(0, 9) }] },
        { name: 'B', units: [{ key: 'Ice/Caster', level: 1, hex: away(9, 0) }] },
      ], undefined, 1, true);
    const firstStepAt = (r: ReturnType<typeof run>) => r.frames.find((f) => f.entities[0].hex.row !== 9 || f.entities[0].hex.col !== 0)!.t;
    const melee = run('Bruiser', 1);
    const ranged = run('Caster', 2);
    expect(cfg.combat.meleeMoveMsPerHex).toBeLessThan(cfg.combat.moveMsPerHex);
    // Compare when each reaches its 4th hex.
    const fourth = (r: ReturnType<typeof run>) => r.frames.find((f) => hexDistance(f.entities[0].hex, at(0, 9)) >= 4)!.t;
    expect(fourth(melee)).toBe(3 * cfg.combat.meleeMoveMsPerHex);
    expect(fourth(ranged)).toBe(3 * cfg.combat.moveMsPerHex);
    expect(firstStepAt(melee)).toBe(0);
  });

  it('a unit already in range does not move', () => {
    const res = fight([attacker('Fire', 'Caster'), dummy('Ice', 'Caster')], [
      { name: 'A', units: [{ key: 'Fire/Caster', level: 1, hex: at(4, 9) }] },
      { name: 'B', units: [{ key: 'Ice/Caster', level: 1, hex: away(4, 0) }] },
    ], undefined, 1, true);
    expect(res.frames.every((f) => f.entities[0].hex.col === 4 && f.entities[0].hex.row === 9)).toBe(true);
  });

  it('walks around blocking allies and two units never share a hex', () => {
    const defs = [attacker('Fire', 'Tank'), attacker('Fire', 'Bruiser', { range: 1 }), dummy('Ice', 'Tank'), dummy('Wind', 'Tank'), dummy('Dark', 'Tank'), dummy('Earth', 'Caster')];
    const res = fight(defs, [
      {
        name: 'A',
        units: [
          { key: 'Fire/Tank', level: 1, hex: at(4, 9) },
          { key: 'Fire/Bruiser', level: 1, hex: at(5, 9) },
          // a wall of do-nothing allies right in front
          { key: 'Ice/Tank', level: 1, hex: at(4, 8) },
          { key: 'Wind/Tank', level: 1, hex: at(5, 8) },
          { key: 'Dark/Tank', level: 1, hex: at(3, 8) },
        ],
      },
      { name: 'B', units: [{ key: 'Earth/Caster', level: 1, hex: away(4, 3) }] },
    ], undefined, 1, true);
    for (const f of res.frames) {
      const keys = f.entities.filter((e) => e.alive).map((e) => `${e.hex.col},${e.hex.row}`);
      expect(new Set(keys).size).toBe(keys.length);
    }
    expect(res.entities[5].hp).toBeLessThan(res.entities[5].maxHp);
    expect(res.entities[0].damageDealt).toBeGreaterThan(0);
    expect(res.entities[1].damageDealt).toBeGreaterThan(0);
  });

  it('back-row melee units reach the fight instead of timing out', () => {
    const res = fight([attacker('Fire', 'Bruiser', { range: 1, attackPower: 200 }), dummy('Ice', 'Caster', { health: 2000 })], [
      { name: 'A', units: [{ key: 'Fire/Bruiser', level: 1, hex: at(0, 9) }] },
      { name: 'B', units: [{ key: 'Ice/Caster', level: 1, hex: away(9, 0) }] },
    ]);
    expect(res.winner).toBe(0);
  });
});

describe('damage pipeline', () => {
  it('physical damage = raw * 100 / (armor + 100); 31 attacks in 30s at 1 attack/s', () => {
    const atk = attacker('Fire', 'Slayer');
    const tgt = dummy('Ice', 'Caster', { armor: 100 });
    // Slayer trait would add bonus damage; use Caster for the attacker class instead.
    const a2 = attacker('Fire', 'Caster');
    const res = fight([a2, tgt], [
      { name: 'A', units: [{ key: 'Fire/Caster', level: 1, hex: at(4, 5) }] },
      { name: 'B', units: [{ key: 'Ice/Caster', level: 1, hex: away(4, 4) }] },
    ]);
    const t = res.entities.find((e) => e.team === 1)!;
    expect(t.maxHp - t.hp).toBeCloseTo(31 * 50, 6);
    void atk;
  });

  it('Tank Damage Reduction applies after armor; adjacent non-Tank allies get the adjacent value', () => {
    const a = attacker('Fire', 'Caster');
    const defs = [a, dummy('Ice', 'Tank'), dummy('Wind', 'Tank'), dummy('Dark', 'Tank'), dummy('Ice', 'Caster', { armor: 0 })];
    // Three Tanks -> Tank tier 2 (25% / adjacent 8%). Caster sits next to a Tank.
    const res = fight(defs, [
      { name: 'A', units: [{ key: 'Fire/Caster', level: 1, hex: at(4, 5) }] },
      {
        name: 'B',
        units: [
          { key: 'Ice/Tank', level: 1, hex: away(0, 0) },
          { key: 'Wind/Tank', level: 1, hex: away(9, 0) },
          { key: 'Dark/Tank', level: 1, hex: away(5, 4) },
          { key: 'Ice/Caster', level: 1, hex: away(4, 4) },
        ],
      },
    ]);
    // Attacker targets nearest: Ice/Caster (4,4) and Dark/Tank (5,4) are both distance 1 -> Tank priority.
    const tank = res.entities.find((e) => e.key === 'Dark/Tank')!;
    expect(tank.maxHp - tank.hp).toBeCloseTo(31 * 100 * 0.75, 6);
    const res2 = fight(defs, [
      { name: 'A', units: [{ key: 'Fire/Caster', level: 1, hex: at(3, 5) }] },
      {
        name: 'B',
        units: [
          { key: 'Ice/Tank', level: 1, hex: away(0, 0) },
          { key: 'Wind/Tank', level: 1, hex: away(9, 0) },
          { key: 'Dark/Tank', level: 1, hex: away(4, 3) },
          { key: 'Ice/Caster', level: 1, hex: away(4, 4) },
        ],
      },
    ]);
    const caster = res2.entities.find((e) => e.key === 'Ice/Caster')!;
    expect(caster.maxHp - caster.hp).toBeCloseTo(31 * 100 * 0.92, 6);
  });

  it('Wind and Caster cooldown factors multiply: 6s with 40% and 35% -> 2.34s', () => {
    expect(repeatCooldownMs(6000, 0.4, 0.35)).toBeCloseTo(2340, 9);
  });

  it('timeout after 30 seconds is a draw', () => {
    const res = fight([dummy('Ice', 'Tank'), dummy('Fire', 'Tank')], [
      { name: 'A', units: [{ key: 'Ice/Tank', level: 1, hex: at(4, 5) }] },
      { name: 'B', units: [{ key: 'Fire/Tank', level: 1, hex: away(4, 4) }] },
    ]);
    expect(res.winner).toBeNull();
    expect(res.reason).toBe('timeout');
  });
});

describe('traits in combat', () => {
  it('Champion: (6 + 2L)% Max Health and ((3L + 7)/2)% Damage Amp; highest level fielded wins', () => {
    const a = attacker('Fire', 'Caster');
    const b = attacker('Ice', 'Caster');
    const t = dummy('Dark', 'Caster', { armor: 0 });
    const champs = { ...noChampsFor([a, b, t]), Fire: 'Caster', Ice: 'Caster' } as ChampionRolls;
    const res = fight([a, b, t], [
      { name: 'A', units: [{ key: 'Fire/Caster', level: 10, hex: at(4, 5) }, { key: 'Ice/Caster', level: 3, hex: at(0, 9) }] },
      { name: 'B', units: [{ key: 'Dark/Caster', level: 1, hex: away(4, 4) }] },
    ], champs);
    const fire = res.entities.find((e) => e.key === 'Fire/Caster')!;
    expect(fire.champion).toBe(true);
    expect(fire.start.maxHp).toBeCloseTo(1000 * 3.25 * 1.26, 6);
    const ice = res.entities.find((e) => e.key === 'Ice/Caster')!;
    expect(ice.champion).toBe(false);
    // Fire/Caster dealt 100*3.25 * 1.185 per hit.
    expect(fire.damageDealt).toBeCloseTo(31 * 325 * 1.185, 4);
  });

  it('Champion ties are broken by the seed, repeatably', () => {
    const a = attacker('Fire', 'Caster');
    const b = attacker('Ice', 'Caster');
    const champs = { ...NO_CHAMPS, Fire: 'Caster', Ice: 'Caster' } as ChampionRolls;
    const teams: [CombatTeamInput, CombatTeamInput] = [
      { name: 'A', units: [{ key: 'Fire/Caster', level: 2, hex: at(4, 5) }, { key: 'Ice/Caster', level: 2, hex: at(0, 9) }] },
      { name: 'B', units: [{ key: 'Fire/Caster', level: 2, hex: away(4, 4) }] },
    ];
    const picks = new Set<string>();
    for (let s = 1; s < 30; s++) {
      const r1 = fight([a, b], teams, champs, s);
      const r2 = fight([a, b], teams, champs, s);
      expect(r1.champions).toEqual(r2.champions);
      picks.add(r1.champions[0]!);
    }
    expect(picks.size).toBe(2);
  });

  it('Magma: exactly 1 -> (24 + 6L)% amp', () => {
    const m = attacker('Magma', 'Caster');
    const t = dummy('Dark', 'Caster');
    const res = fight([m, t], [
      { name: 'A', units: [{ key: 'Magma/Caster', level: 1, hex: at(4, 5) }] },
      { name: 'B', units: [{ key: 'Dark/Caster', level: 1, hex: away(4, 4) }] },
    ]);
    expect(res.entities[0].damageDealt).toBeCloseTo(31 * 100 * 1.3, 6);
  });

  it('Arcane: level 7 unit at Arcane 10 gets 60 Magic Power and a 15% Max Health shield', () => {
    const defs = (['Caster', 'Slayer', 'Bruiser', 'Assassin'] as UnitClass[]).map((c) => dummy('Arcane', c));
    const res = fight([...defs, dummy('Dark', 'Tank')], [
      {
        name: 'A',
        units: [
          { key: 'Arcane/Caster', level: 7, hex: at(1, 9) },
          { key: 'Arcane/Slayer', level: 7, hex: at(3, 9) },
          { key: 'Arcane/Bruiser', level: 7, hex: at(5, 9) },
          { key: 'Arcane/Assassin', level: 1, hex: at(7, 9) },
        ],
      },
      { name: 'B', units: [{ key: 'Dark/Tank', level: 1, hex: away(4, 4) }] },
    ]);
    expect(res.traits[0].byName.Arcane.points).toBe(10);
    const c = res.entities.find((e) => e.key === 'Arcane/Caster')!;
    expect(c.start.magicPower).toBe(60);
    expect(c.start.shield / c.start.maxHp).toBeCloseTo(0.15, 9);
  });

  it('Bruiser Max Health, Nature Max Health (Nature units get 50% more)', () => {
    const defs = [dummy('Nature', 'Bruiser'), dummy('Fire', 'Bruiser'), dummy('Dark', 'Tank')];
    const res = fight(defs, [
      { name: 'A', units: [{ key: 'Nature/Bruiser', level: 1, hex: at(1, 9) }, { key: 'Fire/Bruiser', level: 1, hex: at(3, 9) }] },
      { name: 'B', units: [{ key: 'Dark/Tank', level: 1, hex: away(4, 4) }] },
    ]);
    const nat = res.entities.find((e) => e.key === 'Nature/Bruiser')!;
    const fire = res.entities.find((e) => e.key === 'Fire/Bruiser')!;
    expect(nat.start.maxHp).toBeCloseTo(100000 * (1 + 0.15 + 0.18), 6);
    expect(fire.start.maxHp).toBeCloseTo(100000 * (1 + 0.15 + 0.12), 6);
  });

  it('Electric: Thunder strikes once at the tier time and deals 5% Max Health true damage', () => {
    const defs = [dummy('Electric', 'Tank'), dummy('Electric', 'Caster'), dummy('Dark', 'Tank')];
    const res = fight(defs, [
      { name: 'A', units: [{ key: 'Electric/Tank', level: 1, hex: at(1, 9) }, { key: 'Electric/Caster', level: 1, hex: at(5, 9) }] },
      { name: 'B', units: [{ key: 'Dark/Tank', level: 1, hex: away(4, 4) }] },
    ]);
    // 2 units, not adjacent -> 2 points -> tier 1 -> 8s.
    const thunder = res.log.filter((l) => l.type === 'thunder');
    expect(thunder.length).toBe(1);
    expect(thunder[0].t).toBe(8000);
    const t = res.entities.find((e) => e.team === 1)!;
    expect(t.maxHp - t.hp).toBeCloseTo(t.maxHp * 0.05, 6);
  });

  it('Water: units cast twice in one action at 70% each (3 Water units)', () => {
    const caster: UnitDef = {
      ...attacker('Water', 'Caster'),
      attackPower: 0,
      startCooldownMs: 1000,
      cooldownMs: 100000,
      ability: { id: 'bolt', kind: 'active', targeting: 'nearestEnemy', reach: 10, effects: [{ type: 'damage', damageType: 'true', flat: 100 }] },
    };
    const defs = [caster, dummy('Water', 'Tank'), dummy('Water', 'Slayer'), dummy('Dark', 'Caster')];
    const res = fight(defs, [
      {
        name: 'A',
        units: [
          { key: 'Water/Caster', level: 1, hex: at(4, 9) },
          { key: 'Water/Tank', level: 1, hex: at(0, 9) },
          { key: 'Water/Slayer', level: 1, hex: at(8, 9) },
        ],
      },
      { name: 'B', units: [{ key: 'Dark/Caster', level: 1, hex: away(4, 4) }] },
    ]);
    const casts = res.log.filter((l) => l.type === 'cast');
    expect(casts.length).toBe(1);
    expect(casts[0].t).toBe(1000);
    expect(casts[0].text).toContain('twice');
    const t = res.entities.find((e) => e.team === 1)!;
    expect(t.maxHp - t.hp).toBeCloseTo(140, 6);
  });

  it('Ice: the meter rises as more enemies are Chilled at once', () => {
    const stunner = (cls: UnitClass): UnitDef => ({
      ...dummy('Ice', cls),
      placeholder: false,
      attackPower: 0,
      startCooldownMs: 500,
      cooldownMs: 1000,
      range: cls === 'Tank' ? 1 : 10,
      ability: { id: 's', kind: 'active', targeting: cls === 'Caster' ? 'nearestEnemy' : 'farthestEnemy', reach: 10, effects: [{ type: 'status', status: 'stun', durationMs: 100 }] },
    });
    const defs = [stunner('Caster'), stunner('Slayer'), dummy('Dark', 'Caster'), dummy('Fire', 'Caster')];
    const res = fight(defs, [
      { name: 'A', units: [{ key: 'Ice/Caster', level: 1, hex: at(4, 9) }, { key: 'Ice/Slayer', level: 1, hex: at(6, 9) }] },
      { name: 'B', units: [{ key: 'Dark/Caster', level: 1, hex: away(4, 4) }, { key: 'Fire/Caster', level: 1, hex: away(4, 0) }] },
    ]);
    expect(res.log.some((l) => l.type === 'tier' && l.text.startsWith('Ice tier 1 -> 2'))).toBe(true);
    // With only one Ice unit the meter cannot pass tier 1.
    const res1 = fight(defs, [
      { name: 'A', units: [{ key: 'Ice/Caster', level: 1, hex: at(4, 9) }] },
      { name: 'B', units: [{ key: 'Dark/Caster', level: 1, hex: away(4, 4) }, { key: 'Fire/Caster', level: 1, hex: away(4, 0) }] },
    ]);
    expect(res1.log.some((l) => l.type === 'tier' && l.text.startsWith('Ice'))).toBe(false);
  });

  it('Earth Statues occupy tiles but never count as survivors', () => {
    const defs = [dummy('Earth', 'Tank'), dummy('Earth', 'Caster'), dummy('Dark', 'Tank')];
    const res = fight(defs, [
      { name: 'A', units: [{ key: 'Earth/Tank', level: 1, hex: at(1, 9) }, { key: 'Earth/Caster', level: 1, hex: at(5, 9) }], statues: [at(3, 7)] },
      { name: 'B', units: [{ key: 'Dark/Tank', level: 1, hex: away(4, 4) }] },
    ]);
    expect(res.entities.filter((e) => e.key === 'Statue').length).toBe(1);
    expect(res.survivors).toEqual([2, 1]);
  });

  it('Slayer adds % Max Health true damage per basic attack', () => {
    const s = attacker('Fire', 'Slayer', { attackPower: 0.0001 });
    const t = dummy('Dark', 'Caster', { health: 10000 });
    const res = fight([s, t], [
      { name: 'A', units: [{ key: 'Fire/Slayer', level: 1, hex: at(4, 5) }] },
      { name: 'B', units: [{ key: 'Dark/Caster', level: 1, hex: away(4, 4) }] },
    ]);
    const tgt = res.entities.find((e) => e.team === 1)!;
    expect(tgt.maxHp - tgt.hp).toBeCloseTo(31 * (10000 * 0.02 + 0.0001), 3);
  });

  it('static trait activation boundaries for count-based traits', () => {
    const cases: [Element, number[]][] = [
      ['Wind', cfg.traits.Wind.thresholds],
      ['Water', cfg.traits.Water.thresholds],
      ['Earth', cfg.traits.Earth.thresholds],
    ];
    for (const [el, th] of cases) {
      for (let i = 0; i < Math.min(th.length, 5); i++) {
        const units = CLASSES.slice(0, th[i]).map((c, j) => ({ key: pairingKey(el, c), level: 1, hex: at(j * 2, 9) }));
        if (units.length < th[i]) continue;
        expect(computeTraits(units, cfg).byName[el].tier).toBe(i);
        expect(computeTraits(units.slice(0, -1), cfg).byName[el].tier).toBe(i - 1);
      }
    }
    for (const cls of CLASSES) {
      const th = cfg.traits[cls].thresholds[0];
      const units = ELEMENTS.slice(0, th).map((e, j) => ({ key: pairingKey(e, cls), level: 1, hex: at(j, 9) }));
      expect(computeTraits(units, cfg).byName[cls].tier).toBe(0);
      expect(computeTraits(units.slice(0, -1), cfg).byName[cls].tier).toBe(-1);
    }
  });
});

describe('practice tool uses the match combat', () => {
  it('same formations and seed give the same result in practice and match combat', () => {
    const roster = fixtureRoster();
    const m = createMatch({ seed: 42, roster, seats: [{ kind: 'human' }, ...Array.from({ length: 7 }, () => ({ kind: 'bot' as const }))] });
    const teams: [CombatTeamInput, CombatTeamInput] = [
      { name: 'A', units: [{ key: 'Fire/Tank', level: 3, hex: at(4, 5) }, { key: 'Fire/Caster', level: 2, hex: at(4, 7) }, { key: 'Fire/Slayer', level: 2, hex: at(5, 6) }] },
      { name: 'B', units: [{ key: 'Ice/Tank', level: 3, hex: at(4, 5) }, { key: 'Ice/Caster', level: 2, hex: at(3, 7) }, { key: 'Water/Caster', level: 2, hex: at(5, 7) }] },
    ];
    const a = runFight(m, teams, 1234, true);
    const b = runPractice({ roster, teams, champions: m.champions, seed: 1234 });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    expect(a.log.length).toBeGreaterThan(3);
  });
});

describe('trait smoke tests with the fixture roster', () => {
  it('Fire Ignite deals 8 magic damage per second per stack', () => {
    const f = attacker('Fire', 'Caster', { attackPower: 0.0001, basicAttack: { igniteEveryN: 1 }, attackSpeed: 0.1 });
    const t = dummy('Dark', 'Caster');
    // One attack at t=0 (next at 10s): one stack, ticks at 1,2,3,4s -> 32 damage.
    const res = fight([f, t], [
      { name: 'A', units: [{ key: 'Fire/Caster', level: 1, hex: at(4, 5) }] },
      { name: 'B', units: [{ key: 'Dark/Caster', level: 1, hex: away(4, 4) }] },
    ]);
    const tgt = res.entities.find((e) => e.team === 1)!;
    // 4 attacks (0,10,20,30s) each followed by 4 ticks except the last (fight ends at 30s).
    expect(tgt.maxHp - tgt.hp).toBeCloseTo(4 * 0.0001 + 3 * 32, 3);
  });

  it('every element team fights to a result and activates its trait', () => {
    const roster = fixtureRoster();
    const m = createMatch({ seed: 3, roster, seats: [{ kind: 'human' }, ...Array.from({ length: 7 }, () => ({ kind: 'bot' as const }))] });
    for (const el of ELEMENTS) {
      const units = CLASSES.map((c, i) => ({ key: pairingKey(el, c), level: 5, hex: at(2 * i, c === 'Tank' || c === 'Bruiser' ? 5 : 7) }));
      const foe = CLASSES.map((c, i) => ({ key: pairingKey(el === 'Dark' ? 'Light' : 'Dark', c), level: 4, hex: at(2 * i + 1, c === 'Tank' || c === 'Bruiser' ? 5 : 6) }));
      const res = runFight(m, [{ name: el, units }, { name: 'foe', units: foe }], 7, true);
      expect(res.traits[0].byName[el].tier).toBeGreaterThanOrEqual(el === 'Magma' ? -1 : 0);
      expect(res.durationMs).toBeGreaterThan(0);
      expect(res.frames.length).toBeGreaterThan(1);
    }
  });
});
