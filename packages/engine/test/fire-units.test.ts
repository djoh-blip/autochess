import { describe, expect, it } from 'vitest';
import rosterJson from '../../../content/roster.json';
import {
  CLASSES,
  ELEMENTS,
  completeRoster,
  createMatch,
  playOut,
  runPractice,
  makeConfig,
  pairingKey,
  placeholderUnit,
  rotate,
  hexDistance,
  simulateCombat,
  validateRoster,
  type ChampionRolls,
  type CombatResult,
  type CombatTeamInput,
  type CombatUnitInput,
  type Element,
  type PairingKey,
  type Roster,
  type UnitClass,
  type UnitDef,
} from '../src/index.ts';

const content = rosterJson as unknown as Roster;
/** Ignite switched off so ability numbers can be checked exactly. */
const noIgnite = makeConfig({ traits: { Fire: { dps: [0, 0, 0, 0, 0, 0] } } as never });
const withIgnite = makeConfig();
/** Champion rolls that match none of the given units. */
function noChampsFor(defs: UnitDef[]): ChampionRolls {
  const out = {} as ChampionRolls;
  for (const e of ELEMENTS) {
    const used = new Set(defs.filter((d) => d.element === e).map((d) => d.cls));
    out[e] = CLASSES.find((c) => !used.has(c)) ?? 'Tank';
  }
  return out;
}
const fire = (cls: UnitClass) => content.units.find((u) => u.cls === cls && u.element === 'Fire')!;
const dummy = (element: Element, cls: UnitClass, over: Partial<UnitDef> = {}): UnitDef => ({ ...placeholderUnit(element, cls), health: 100000, ...over });
const at = (col: number, row: number) => ({ col, row });
const away = (col: number, row: number) => rotate({ col, row });

function fight(defs: UnitDef[], a: CombatUnitInput[], b: CombatUnitInput[], cfg = noIgnite, champs = noChampsFor(defs)): CombatResult {
  const units = new Map<PairingKey, UnitDef>(defs.map((d) => [pairingKey(d.element, d.cls), d]));
  const teams: [CombatTeamInput, CombatTeamInput] = [
    { name: 'A', units: a },
    { name: 'B', units: b },
  ];
  return simulateCombat(teams, { config: cfg, units, champions: champs, seed: 1, recordFrames: true });
}
const frameAt = (r: CombatResult, t: number) => r.frames.find((f) => f.t === t)!;
const lost = (r: CombatResult, t: number, id: number) => {
  const e = frameAt(r, t).entities[id];
  return e.maxHp - e.hp;
};

describe('Roster content', () => {
  it('has all 5 classes for Fire, Electric, Wind and Ice and fills the other 40 pairings with placeholders', () => {
    expect(validateRoster(content, withIgnite)).toEqual([]);
    for (const el of ['Fire', 'Electric', 'Wind', 'Ice'] as const)
      expect(content.units.filter((u) => u.element === el).map((u) => u.cls).sort()).toEqual([...CLASSES].sort());
    expect(content.units.length).toBe(20);
    const full = completeRoster(content);
    expect(full.units.length).toBe(60);
    expect(validateRoster(full, withIgnite)).toEqual([]);
    expect(full.units.find((u) => u.element === 'Ice' && u.cls === 'Tank')!.placeholder).toBeUndefined();
    expect(full.units.find((u) => u.element === 'Water' && u.cls === 'Tank')!.placeholder).toBe(true);
  });
});

describe('Fire Assassin', () => {
  it('teleports next to the lowest current Health enemy and strikes 5 times over 1 second', () => {
    const tough = dummy('Ice', 'Tank', { health: 100000 });
    const weak = dummy('Dark', 'Caster', { health: 3000 }); // lowest absolute Health
    const r = fight(
      [fire('Assassin'), tough, weak],
      [{ key: 'Fire/Assassin', level: 1, hex: at(0, 9) }],
      [
        { key: 'Ice/Tank', level: 1, hex: away(9, 4) },
        { key: 'Dark/Caster', level: 1, hex: away(5, 0) },
      ],
    );
    const weakId = 2;
    // Before the cast nothing is in range.
    expect(lost(r, 2900, weakId)).toBe(0);
    // Teleported adjacent to the weak enemy at 3s.
    const pos = frameAt(r, 3000).entities[0].hex;
    const tgt = frameAt(r, 3000).entities[weakId].hex;
    expect(Math.abs(pos.row - tgt.row) <= 1).toBe(true);
    const hit = 12 + 0.3 * 80; // level 1, Armor 0
    expect(lost(r, 3000, weakId)).toBeCloseTo(hit, 6);
    expect(lost(r, 3900, weakId)).toBeCloseTo(4 * hit, 6); // no basic attacks during the strikes
    expect(lost(r, 4000, weakId)).toBeCloseTo(5 * hit + 80, 6); // 5th strike, then basic attacks resume
    expect(r.entities[1].hp).toBe(r.entities[1].maxHp);
  });

  it('each strike applies Ignite', () => {
    const weak = dummy('Dark', 'Caster', { health: 3000, armor: 100000 }); // strikes do ~0
    const r = fight([fire('Assassin'), weak], [{ key: 'Fire/Assassin', level: 1, hex: at(0, 9) }], [{ key: 'Dark/Caster', level: 1, hex: away(5, 0) }], withIgnite);
    // Ignite: first tick 1s after the first stack (t=4.0s). Stacks at 3.0, 3.25, 3.5, 3.75 exist then.
    expect(lost(r, 4000, 1)).toBeGreaterThan(4 * 8 - 1);
  });
});

describe('Fire Bruiser', () => {
  it('basic attacks hit the target for 100% AP and adjacent enemies for 50%, each also takes bonus magic damage', () => {
    const r = fight(
      [fire('Bruiser'), dummy('Ice', 'Caster'), dummy('Dark', 'Caster'), dummy('Wind', 'Caster')],
      [{ key: 'Fire/Bruiser', level: 1, hex: at(4, 5) }],
      [
        { key: 'Ice/Caster', level: 1, hex: away(4, 4) }, // target (distance 1)
        { key: 'Dark/Caster', level: 1, hex: away(3, 3) }, // adjacent to the target
        { key: 'Wind/Caster', level: 1, hex: away(8, 1) }, // far away
      ],
    );
    expect(lost(r, 0, 1)).toBeCloseTo(65 + 16, 6);
    expect(lost(r, 0, 2)).toBeCloseTo(32.5 + 16, 6);
    expect(lost(r, 0, 3)).toBe(0);
  });

  it('scales with Unit Level: level 5 multiplier 2.0', () => {
    const r = fight([fire('Bruiser'), dummy('Ice', 'Caster')], [{ key: 'Fire/Bruiser', level: 5, hex: at(4, 5) }], [{ key: 'Ice/Caster', level: 1, hex: away(4, 4) }]);
    expect(lost(r, 0, 1)).toBeCloseTo(65 * 2 + 16 * 2, 6);
  });
});

describe('Fire Caster', () => {
  it('Wild Fire targets the hex covering the most enemies and hits on cast, +1s and +2s', () => {
    const defs = [fire('Caster'), dummy('Ice', 'Caster'), dummy('Dark', 'Caster'), dummy('Wind', 'Caster'), dummy('Metal', 'Caster')];
    const r = fight(
      defs,
      [{ key: 'Fire/Caster', level: 1, hex: at(4, 6) }],
      [
        { key: 'Ice/Caster', level: 1, hex: away(3, 4) }, // lone, nearest: basic attack target
        { key: 'Dark/Caster', level: 1, hex: away(5, 3) }, // cluster of three around (5,3)
        { key: 'Wind/Caster', level: 1, hex: away(6, 3) },
        { key: 'Metal/Caster', level: 1, hex: away(5, 2) },
      ],
    );
    for (const id of [2, 3, 4]) {
      expect(lost(r, 3900, id)).toBe(0);
      expect(lost(r, 4000, id)).toBeCloseTo(64, 6);
      expect(lost(r, 5000, id)).toBeCloseTo(128, 6);
      expect(lost(r, 6000, id)).toBeCloseTo(192, 6);
      expect(lost(r, 9900, id)).toBeCloseTo(192, 6);
    }
    expect(r.log.filter((l) => l.type === 'zone').map((l) => l.t)).toEqual([4000, 10000, 16000, 22000, 28000]);
  });

  it('reduces healing received by 25%', () => {
    const regen = makeConfig({ traits: { Fire: { dps: [0, 0, 0, 0, 0, 0] } } as never });
    const natureDefs = [dummy('Nature', 'Tank', { health: 1000 }), dummy('Nature', 'Bruiser', { health: 1000 }), dummy('Nature', 'Slayer', { health: 1000 })];
    const r = fight(
      [fire('Caster'), ...natureDefs],
      [{ key: 'Fire/Caster', level: 1, hex: at(4, 6) }],
      [
        { key: 'Nature/Tank', level: 1, hex: away(4, 3) },
        { key: 'Nature/Bruiser', level: 1, hex: away(5, 3) },
        { key: 'Nature/Slayer', level: 1, hex: away(4, 2) },
      ],
      regen,
    );
    // Nature 3 = regeneration 1.2% Max Health/s. With 25% reduction, between hits (4.0s -> 4.9s) a unit regains 75% as much.
    const id = 2;
    const e4 = frameAt(r, 4000).entities[id];
    const e49 = frameAt(r, 4900).entities[id];
    const maxHp = e4.maxHp;
    expect(e49.hp - e4.hp).toBeCloseTo(maxHp * 0.012 * 0.9 * 0.75, 4);
  });
});

describe('Fire Slayer', () => {
  it('Infused for 5s: +35% Attack Speed, Ignite on every attack; cooldown starts when it ends', () => {
    const r = fight([fire('Slayer'), dummy('Ice', 'Caster')], [{ key: 'Fire/Slayer', level: 1, hex: at(4, 5) }], [{ key: 'Ice/Caster', level: 1, hex: away(4, 1) }]);
    expect(r.log.filter((l) => l.type === 'cast').map((l) => l.t)).toEqual([4000, 12000, 20000, 28000]);
    // Attacks at 0,1,2,3 s, then at 1.35/s while Infused.
    const dmgBefore = lost(r, 3900, 1);
    expect(dmgBefore).toBeCloseTo(4 * (75 + 100000 * 0.02), 3); // Slayer 1 bonus: 2% Max Health true damage
  });
});

describe('Fire Tank', () => {
  it('shield = (12 + (Armor + MR)/5)% Max Health; waves hit enemies within 2 at most every 0.75s; cooldown after expiry', () => {
    const pecker = dummy('Ice', 'Bruiser', { placeholder: false, attackPower: 1, attackSpeed: 20, range: 1 });
    const bystander = dummy('Dark', 'Caster');
    const far = dummy('Wind', 'Caster');
    const r = fight(
      [fire('Tank'), pecker, bystander, far],
      [{ key: 'Fire/Tank', level: 1, hex: at(4, 5) }],
      [
        { key: 'Ice/Bruiser', level: 1, hex: away(4, 4) },
        { key: 'Dark/Caster', level: 1, hex: away(3, 3) }, // distance 2 from the Tank
        { key: 'Wind/Caster', level: 1, hex: away(4, 1) },
      ],
    );
    const shield = frameAt(r, 2000).entities[0].shield;
    expect(shield).toBeGreaterThan(1250 * 0.28 - 2);
    expect(shield).toBeLessThanOrEqual(1250 * 0.28);
    // Shield 2s -> 6s: waves at 2.00, 2.75, 3.50, 4.25, 5.00, 5.75 (each 24 magic damage, MR 0).
    expect(lost(r, 6000, 2)).toBeCloseTo(6 * 24, 6);
    expect(lost(r, 6000, 3)).toBe(0);
    expect(frameAt(r, 6100).entities[0].shield).toBe(0);
    // Cooldown (8s) starts when the shield expires at 6s.
    expect(r.log.filter((l) => l.type === 'cast').map((l) => l.t)).toEqual([2000, 14000, 26000]);
  });

  it('breaking the shield triggers a wave and starts the cooldown', () => {
    const hitter = dummy('Ice', 'Bruiser', { placeholder: false, attackPower: 50000, attackSpeed: 0.25, range: 1 });
    const r = fight(
      [fire('Tank'), hitter, dummy('Dark', 'Caster')],
      [{ key: 'Fire/Tank', level: 1, hex: at(4, 5), modifiers: { flat: { maxHealth: 100000 } } }],
      [
        { key: 'Ice/Bruiser', level: 1, hex: away(4, 4) },
        { key: 'Dark/Caster', level: 1, hex: away(3, 3) },
      ],
    );
    expect(frameAt(r, 4000).entities[0].shield).toBe(0);
    expect(lost(r, 4000, 2)).toBeCloseTo(24, 6);
    const casts = r.log.filter((l) => l.type === 'cast').map((l) => l.t);
    expect(casts[0]).toBe(2000);
    expect(casts[1]).toBeGreaterThanOrEqual(12000);
    expect(casts[1]).toBeLessThanOrEqual(12020);
  });
});

describe('Fire units in matches and practice', () => {
  it('a full bot match with the real Fire units is deterministic and conserves copies', () => {
    const roster = completeRoster(content);
    const seats = Array.from({ length: 8 }, (_, i) => ({ kind: 'bot' as const, buildId: roster.builds[i % roster.builds.length].id, luck: 1 + i }));
    const a = createMatch({ seed: 5, roster, seats });
    const b = createMatch({ seed: 5, roster, seats });
    playOut(a, 60);
    playOut(b, 60);
    expect(JSON.stringify(a.history)).toBe(JSON.stringify(b.history));
    const fireFights = a.history.flatMap((h) => h.fights).filter((f) => f.teams.some((t) => t.units.some((u) => u.key.startsWith('Fire/'))));
    expect(fireFights.some((f) => f.reason !== 'timeout')).toBe(true);
  });

  it('practice tool runs the Fire units', () => {
    const roster = completeRoster(content);
    const units = CLASSES.map((c, i) => ({ key: pairingKey('Fire', c), level: 3, hex: at(2 * i, c === 'Tank' || c === 'Bruiser' || c === 'Assassin' ? 5 : 8) }));
    const res = runPractice({ roster, seed: 1, teams: [{ name: 'A', units }, { name: 'B', units }] });
    expect(res.log.some((l) => l.type === 'cast')).toBe(true);
  });
});

describe('sticky targeting', () => {
  const setup = (tankHp: number) =>
    fight(
      [fire('Slayer'), fire('Assassin'), dummy('Ice', 'Tank', { health: tankHp })],
      [{ key: 'Fire/Slayer', level: 1, hex: at(4, 8) }],
      [
        { key: 'Ice/Tank', level: 1, hex: away(4, 4) }, // in the Slayer's range from the start
        { key: 'Fire/Assassin', level: 1, hex: away(0, 0) },
      ],
    );

  it('a Slayer keeps shooting its target when an Assassin jumps on it', () => {
    const r = setup(100000);
    const assassin = r.entities.find((e) => e.key === 'Fire/Assassin')!;
    // The Assassin dives the Slayer (it ends up adjacent) ...
    const f = frameAt(r, 3100);
    expect(hexDistance(f.entities[0].hex, f.entities[assassin.id].hex)).toBe(1);
    // ... but the Slayer never turns away from the Tank, so the Assassin takes no damage.
    expect(assassin.hp).toBe(assassin.maxHp);
    expect(r.entities.find((e) => e.key === 'Ice/Tank')!.hp).toBeLessThan(100000);
  });

  it('once its target dies, the Slayer picks a new one', () => {
    const r = setup(300);
    const assassin = r.entities.find((e) => e.key === 'Fire/Assassin')!;
    expect(r.entities.find((e) => e.key === 'Ice/Tank')!.alive).toBe(false);
    expect(assassin.hp).toBeLessThan(assassin.maxHp);
  });
});
