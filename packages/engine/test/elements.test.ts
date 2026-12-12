import { describe, expect, it } from 'vitest';
import rosterJson from '../../../content/roster.json';
import {
  CLASSES,
  ELEMENTS,
  hexDistance,
  makeConfig,
  pairingKey,
  placeholderUnit,
  rotate,
  simulateCombat,
  type ChampionRolls,
  type CombatResult,
  type CombatTeamInput,
  type CombatUnitInput,
  type Element,
  type FxEvent,
  type GameConfig,
  type PairingKey,
  type Roster,
  type UnitClass,
  type UnitDef,
} from '../src/index.ts';

// Positions are absolute board hexes for both teams (team B inputs are given pre-rotated).
const content = rosterJson as unknown as Roster;
const cfg0 = makeConfig({ traits: { Fire: { dps: [0, 0, 0, 0, 0, 0] } } as never });
function noChampsFor(defs: UnitDef[]): ChampionRolls {
  const out = {} as ChampionRolls;
  for (const e of ELEMENTS) {
    const used = new Set(defs.filter((d) => d.element === e).map((d) => d.cls));
    out[e] = CLASSES.find((c) => !used.has(c)) ?? 'Tank';
  }
  return out;
}
const unit = (element: Element, cls: UnitClass) => content.units.find((u) => u.cls === cls && u.element === element)!;
const dummy = (element: Element, cls: UnitClass, over: Partial<UnitDef> = {}): UnitDef => ({ ...placeholderUnit(element, cls), health: 100000, ...over });
/** A non-placeholder dummy that walks and attacks. */
const fighter = (element: Element, cls: UnitClass, over: Partial<UnitDef> = {}): UnitDef => dummy(element, cls, { placeholder: false, ...over });
const at = (col: number, row: number) => ({ col, row });
const away = (col: number, row: number) => rotate({ col, row });

function fight(defs: UnitDef[], a: CombatUnitInput[], b: CombatUnitInput[], cfg: GameConfig = cfg0): CombatResult {
  const units = new Map<PairingKey, UnitDef>(defs.map((d) => [pairingKey(d.element, d.cls), d]));
  const teams: [CombatTeamInput, CombatTeamInput] = [
    { name: 'A', units: a },
    { name: 'B', units: b },
  ];
  return simulateCombat(teams, { config: cfg, units, champions: noChampsFor(defs), seed: 1, recordFrames: true });
}
const u = (key: PairingKey, hex: { col: number; row: number }, level = 1): CombatUnitInput => ({ key, level, hex });
const frameAt = (r: CombatResult, t: number) => r.frames.find((f) => f.t === t)!;
type Hit = Extract<FxEvent, { kind: 'hit' }>;
const hits = (r: CombatResult, src: number, tag?: Hit['tag']) => r.fx.filter((f): f is Hit => f.kind === 'hit' && f.src === src && (!tag || f.tag === tag));
const castTimes = (r: CombatResult, uid: string) => r.log.filter((l) => l.type === 'cast' && l.text.startsWith(uid + ' ')).map((l) => l.t);
const fxOf = <K extends FxEvent['kind']>(r: CombatResult, kind: K) => r.fx.filter((f): f is Extract<FxEvent, { kind: K }> => f.kind === kind);

describe('Fire Slayer Infused scales with Unit Level', () => {
  it('(33 + 2 * Unit Level)% Attack Speed: 35% at level 1, 37% at level 2', () => {
    const secondInfusedAttack = (level: number) => {
      const r = fight([unit('Fire', 'Slayer'), dummy('Dark', 'Caster')], [u('Fire/Slayer', at(4, 5), level)], [u('Dark/Caster', away(4, 1))]);
      return fxOf(r, 'attack').filter((f) => f.src === 0 && f.t >= 4000)[1].t;
    };
    expect(secondInfusedAttack(1)).toBe(4750); // 4000 + 1000 / 1.35, rounded up to the 10 ms tick
    expect(secondInfusedAttack(2)).toBe(4730); // 4000 + 1000 / 1.37
  });
});

describe('Electric Assassin', () => {
  const defs = (over: Partial<UnitDef> = {}) => [unit('Electric', 'Assassin'), dummy('Electric', 'Tank'), dummy('Dark', 'Slayer', over), dummy('Dark', 'Caster', { health: 50000 })];
  it('dashes through the nearest enemy to its far side; after Thunder dashes again through the lowest-Health enemy for 75%', () => {
    const r = fight(defs(), [u('Electric/Assassin', at(4, 7)), u('Electric/Tank', at(0, 9))], [u('Dark/Slayer', away(4, 4)), u('Dark/Caster', away(6, 3))]);
    const first = hits(r, 0, 'ability').filter((h) => h.t === 2500);
    expect(first).toHaveLength(1);
    expect(first[0].amount).toBeCloseTo(80 + 0.75 * 75, 6);
    const dash = fxOf(r, 'dash').find((d) => d.t === 2500)!;
    const tgtHex = frameAt(r, 2500).entities[first[0].tgt].hex;
    expect(hexDistance(dash.to, tgtHex)).toBe(1);
    expect(hexDistance(dash.from, dash.to)).toBe(hexDistance(dash.from, tgtHex) + 1);
    // Thunder (Electric 2) strikes at 8s, the same tick the second cast is due: two dashes.
    const second = hits(r, 0, 'ability').filter((h) => h.t === 8000);
    expect(second).toHaveLength(2);
    expect(second[0].tgt).not.toBe(second[1].tgt);
    expect(second[1].amount).toBeCloseTo(0.75 * second[0].amount, 6);
  });
});

describe('Electric Bruiser', () => {
  const defs = [unit('Electric', 'Bruiser'), dummy('Electric', 'Tank'), dummy('Dark', 'Slayer'), dummy('Dark', 'Caster')];
  const teams = (): [CombatUnitInput[], CombatUnitInput[]] => [
    [u('Electric/Bruiser', at(4, 5)), u('Electric/Tank', at(0, 9))],
    [u('Dark/Slayer', away(4, 4)), u('Dark/Caster', away(4, 3))], // adjacent, and 2 hexes away
  ];
  it('zaps enemies within 1; Thunder casts an upgraded 2-hex zap at once and the regular cooldown keeps running', () => {
    const r = fight(defs, ...teams());
    const zapTimes = (tgt: number) => hits(r, 0, 'ability').filter((h) => h.tgt === tgt && h.t < 11000).map((h) => h.t);
    expect(zapTimes(2)).toEqual([1000, 3500, 6000, 8000, 8500]);
    expect(zapTimes(3)).toEqual([8000, 8500]);
    for (const h of hits(r, 0, 'ability')) expect(h.amount).toBeCloseTo(32, 6);
  });
  it('if the regular zap is due when Thunder strikes, only one zap happens and the next cooldown starts', () => {
    const cfg = makeConfig({ traits: { Fire: { dps: [0, 0, 0, 0, 0, 0] }, Electric: { strikeAtMs: [8500, 7000, 6000, 5000, 4000, 4000] } } as never });
    const r = fight(defs, ...teams(), cfg);
    expect(hits(r, 0, 'ability').filter((h) => h.tgt === 3 && h.t < 12000).map((h) => h.t)).toEqual([8500, 11000]);
  });
});

describe('Electric Caster', () => {
  it('Minor Thunder: -15 Magic Resist then 32 + 4% Max Health; after Thunder also -15 Armor and 6%', () => {
    const defs = [unit('Electric', 'Caster'), dummy('Electric', 'Tank'), dummy('Dark', 'Slayer', { armor: 30, magicResist: 30 }), dummy('Dark', 'Caster', { armor: 30, magicResist: 30 })];
    const r = fight(defs, [u('Electric/Caster', at(4, 6)), u('Electric/Tank', at(0, 9))], [u('Dark/Slayer', away(4, 2)), u('Dark/Caster', away(5, 2))]);
    const casts = castTimes(r, '0:Electric/Caster');
    expect(casts.slice(0, 2)).toEqual([4000, 10000]);
    const ab = hits(r, 0, 'ability');
    const at4 = ab.filter((h) => h.t === 4000);
    expect(at4).toHaveLength(2); // both enemies are inside the 1-hex area
    for (const h of at4) expect(h.amount).toBeCloseTo((32 + 4000) * (100 / 115), 4);
    for (const h of ab.filter((x) => x.t === 10000)) expect(h.amount).toBeCloseTo((32 + 6000) * (100 / 115), 4);
    // Basic attacks (physical) see the Armor shred only after Thunder.
    const basic = hits(r, 0, 'basic');
    expect(basic.find((h) => h.t < 4000)!.amount).toBeCloseTo(40 * (100 / 130), 4);
    expect(basic.find((h) => h.t > 10000 && h.t < 14000)!.amount).toBeCloseTo(40 * (100 / 115), 4);
    expect(frameAt(r, 5000).entities[2].shredded).toBe(true);
  });
});

describe('Electric Slayer', () => {
  it('ricochets for 40% AP; after Thunder 70%, and every second attack bounces again for 40%', () => {
    const defs = [unit('Electric', 'Slayer'), dummy('Electric', 'Tank'), dummy('Dark', 'Slayer'), dummy('Dark', 'Caster'), dummy('Dark', 'Bruiser')];
    const r = fight(
      defs,
      [u('Electric/Slayer', at(4, 5)), u('Electric/Tank', at(0, 9))],
      [u('Dark/Slayer', away(4, 2)), u('Dark/Caster', away(4, 1)), u('Dark/Bruiser', away(4, 0))],
    );
    const phys = hits(r, 0, 'basic').filter((h) => h.dmg === 'physical');
    const before = phys.filter((h) => h.t < 8000);
    expect(before.filter((h) => h.tgt === 2).every((h) => Math.abs(h.amount - 72) < 1e-6)).toBe(true);
    expect(before.filter((h) => h.tgt === 3).every((h) => Math.abs(h.amount - 0.4 * 72) < 1e-6)).toBe(true);
    expect(before.filter((h) => h.tgt === 4)).toHaveLength(0);
    const after = phys.filter((h) => h.t > 8000);
    const attacks = after.filter((h) => h.tgt === 2).length;
    expect(after.filter((h) => h.tgt === 3).every((h) => Math.abs(h.amount - 0.7 * 72) < 1e-6)).toBe(true);
    const third = after.filter((h) => h.tgt === 4);
    expect(third.length).toBe(Math.floor(attacks / 2));
    expect(third.every((h) => Math.abs(h.amount - 0.4 * 72) < 1e-6)).toBe(true);
    // Each enemy hit takes the Slayer trait bonus (2% Max Health true damage) once per attack.
    const trueHits = hits(r, 0).filter((h) => h.dmg === 'true' && h.t > 8000);
    expect(trueHits.filter((h) => h.tgt === 4).length).toBe(third.length);
  });
});

describe('Electric Tank', () => {
  it('stuns and damages enemies within 2, shields for 75% of the damage dealt; Thunder shield keeps the larger one', () => {
    const defs = [unit('Electric', 'Tank'), dummy('Electric', 'Caster'), dummy('Dark', 'Slayer'), dummy('Dark', 'Caster'), dummy('Dark', 'Bruiser')];
    const r = fight(
      defs,
      [u('Electric/Tank', at(4, 5)), u('Electric/Caster', at(0, 9))],
      [u('Dark/Slayer', away(4, 4)), u('Dark/Caster', away(4, 3)), u('Dark/Bruiser', away(4, 1))],
    );
    const at3 = hits(r, 0, 'ability').filter((h) => h.t === 3000);
    expect(at3.map((h) => h.tgt).sort()).toEqual([2, 3]);
    for (const h of at3) expect(h.amount).toBeCloseTo(64, 6);
    expect(fxOf(r, 'status').filter((s) => s.t === 3000 && s.status === 'stun').map((s) => s.tgt).sort()).toEqual([2, 3]);
    expect(frameAt(r, 3000).entities[0].shield).toBeCloseTo(0.75 * 128, 6);
    // Thunder at 8s: 18% Max Health (216) replaces the smaller shield instead of stacking.
    expect(frameAt(r, 8000).entities[0].shield).toBeCloseTo(0.18 * 1200, 6);
  });
  it('gains 20 Armor and 20 Magic Resist while shielded', () => {
    const defs = [unit('Electric', 'Tank'), fighter('Dark', 'Bruiser', { attackPower: 100, attackSpeed: 1 })];
    const r = fight(defs, [u('Electric/Tank', at(4, 5))], [u('Dark/Bruiser', away(4, 4))]);
    // Shield from the 3s cast: 75% of 64 * 100/(100+0) = 48. Hits that break into Health show the bonus armor.
    const taken = r.fx.filter((f): f is Hit => f.kind === 'hit' && f.tgt === 0 && f.src === 1);
    const unshielded = taken.find((h) => h.t < 3000)!;
    expect(unshielded.amount).toBeCloseTo(100 * (100 / 140) * 0.85, 4); // Armor 40, Tank 1 damage reduction
    const shielded = taken.find((h) => h.t > 3000 && h.t < 7000)!;
    expect(shielded.amount).toBeCloseTo(100 * (100 / 160) * 0.85, 4);
  });
});

describe('Wind Assassin', () => {
  it('teleports behind the farthest enemy, throws a shuriken and pushes it up to 2 hexes away', () => {
    const defs = [unit('Wind', 'Assassin'), dummy('Dark', 'Slayer'), dummy('Dark', 'Caster')];
    const r = fight(defs, [u('Wind/Assassin', at(4, 7))], [u('Dark/Slayer', away(4, 4)), u('Dark/Caster', away(5, 2))]);
    const t = castTimes(r, '0:Wind/Assassin')[0];
    expect(t).toBe(3500);
    const dash = fxOf(r, 'dash').find((d) => d.t === t)!;
    const hit = hits(r, 0, 'ability').find((h) => h.t === t)!;
    expect(hit.tgt).toBe(2); // the farthest enemy
    expect(hit.amount).toBeCloseTo(72 + 0.65 * 75, 6);
    const tgtBefore = { col: 5, row: 2 };
    expect(hexDistance(dash.to, tgtBefore)).toBe(1);
    expect(hexDistance(dash.from, dash.to)).toBe(hexDistance(dash.from, tgtBefore) + 1);
    const kb = fxOf(r, 'knockback').find((k) => k.t === t)!;
    expect(hexDistance(kb.from, kb.to)).toBe(2);
    expect(hexDistance(dash.to, kb.to)).toBe(3);
  });
});

describe('Wind Bruiser', () => {
  it('basic attacks ignore 15% Armor and build Hit stacks; the cast consumes them', () => {
    const defs = [unit('Wind', 'Bruiser'), dummy('Dark', 'Slayer', { armor: 100 })];
    const r = fight(defs, [u('Wind/Bruiser', at(4, 5))], [u('Dark/Slayer', away(4, 4))]);
    const basic = hits(r, 0, 'basic');
    expect(basic[0].amount).toBeCloseTo(68 * (100 / 185), 6);
    const casts = castTimes(r, '0:Wind/Bruiser');
    let prev = -1;
    for (const c of casts.slice(0, 3)) {
      const stacks = Math.min(6, basic.filter((h) => h.t >= prev && h.t < c).length + (prev >= 0 ? 0 : 0));
      const cast = hits(r, 0, 'ability').find((h) => h.t === c)!;
      expect(cast.amount).toBeCloseTo(((40 + 12 * stacks) + (0.25 + 0.1 * stacks) * 68) * (100 / 200), 6);
      prev = c;
    }
  });
});

describe('Wind Caster', () => {
  const defs = (over: Record<string, number> = {}) => {
    const c = unit('Wind', 'Caster');
    return [
      { ...c, ability: { ...c.ability, params: { ...c.ability.params, ...over } } },
      dummy('Dark', 'Slayer'),
      dummy('Dark', 'Caster'),
      fighter('Dark', 'Assassin', { attackPower: 0, moveMsPerHex: 2000 }),
    ];
  };
  const teams: [CombatUnitInput[], CombatUnitInput[]] = [
    [u('Wind/Caster', at(4, 9))],
    [u('Dark/Slayer', away(0, 0)), u('Dark/Caster', away(9, 0)), u('Dark/Assassin', away(4, 0))],
  ];
  it('the storm hits every enemy on cast and each second for 4 seconds; stacks grow with each cast', () => {
    const r = fight(defs(), ...teams);
    const casts = castTimes(r, '0:Wind/Caster');
    expect(casts[0]).toBe(4500);
    const onTank = hits(r, 0, 'ability').filter((h) => h.tgt === 1);
    const firstStorm = onTank.filter((h) => h.t < casts[1]);
    expect(firstStorm.map((h) => h.t)).toEqual([4500, 5500, 6500, 7500]);
    for (const h of firstStorm) expect(h.amount).toBeCloseTo(12 + 4, 6);
    expect(onTank.find((h) => h.t === casts[1])!.amount).toBeCloseTo(12 + 8, 6);
    expect(hits(r, 0, 'ability').filter((h) => h.t === 4500).length).toBe(3); // board-wide
  });
  it('a refresh keeps the tick schedule and raises the damage of later ticks', () => {
    const r = fight(defs({ durationMs: 7000 }), ...teams);
    const casts = castTimes(r, '0:Wind/Caster');
    expect(casts[1]).toBeLessThan(4500 + 7000);
    const onTank = hits(r, 0, 'ability').filter((h) => h.tgt === 1 && h.t <= casts[1] + 3000);
    for (const h of onTank) expect((h.t - 4500) % 1000).toBe(0);
    for (const h of onTank) expect(h.amount).toBeCloseTo(h.t < casts[1] ? 16 : 20, 6);
  });
  it('enemies move 20% slower while the storm is active', () => {
    const r = fight(defs(), ...teams);
    const speeds = new Set<number>();
    for (let t = 4500; t < 8400; t += 100) {
      const a = frameAt(r, t).entities[3];
      const b = frameAt(r, t + 100).entities[3];
      if (a.progress !== undefined && b.progress !== undefined && b.progress > a.progress) speeds.add(Math.round((b.progress - a.progress) * 1000));
    }
    expect(speeds.has(40)).toBe(true); // 100 ms of a 2500 ms step (2000 / 0.8)
    expect([...speeds].every((x) => x === 40 || x === 50)).toBe(true);
  });
});

describe('Wind Slayer', () => {
  it('retreats up to 2 hexes from a nearby enemy, keeping its target in range, and empowers the next attack', () => {
    const defs = [unit('Wind', 'Slayer'), dummy('Dark', 'Slayer')];
    const r = fight(defs, [u('Wind/Slayer', at(4, 5))], [u('Dark/Slayer', away(4, 4))]);
    expect(castTimes(r, '0:Wind/Slayer')[0]).toBe(2000);
    const enemy = { col: 4, row: 4 };
    expect(hexDistance(frameAt(r, 2000).entities[0].hex, enemy)).toBe(2);
    expect(hexDistance(frameAt(r, 2300).entities[0].hex, enemy)).toBe(3);
    const phys = hits(r, 0, 'basic').filter((h) => h.dmg === 'physical');
    const next = phys.filter((h) => h.t >= 2000);
    expect(next[0].t).toBeGreaterThanOrEqual(2300);
    expect(next[0].amount).toBeCloseTo(70 + 24 + 0.3 * 70, 6);
    expect(next[1].amount).toBeCloseTo(70, 6);
  });
});

describe('Wind Tank', () => {
  it('rotates shield (22%), heal (14%) and a 2-hex damage burst', () => {
    const defs = [unit('Wind', 'Tank'), fighter('Dark', 'Bruiser', { attackPower: 150 })];
    const r = fight(defs, [u('Wind/Tank', at(4, 5))], [u('Dark/Bruiser', away(4, 4))]);
    const casts = castTimes(r, '0:Wind/Tank');
    expect(casts[0]).toBe(2000);
    expect(fxOf(r, 'shield').find((s) => s.t === casts[0] && s.tgt === 0)!.amount).toBeCloseTo(0.22 * 1200, 6);
    const heal = fxOf(r, 'heal').find((h) => h.t === casts[1] && h.tgt === 0)!;
    expect(heal.amount).toBeCloseTo(0.14 * 1200, 6);
    expect(hits(r, 0, 'ability').find((h) => h.t === casts[2])!.amount).toBeCloseTo(96, 6);
    expect(fxOf(r, 'shield').some((s) => s.t === casts[3] && s.tgt === 0)).toBe(true);
  });
});

describe('Ice Assassin', () => {
  it('blinks to the lowest-Health enemy, stuns 0.6s and Chills 3s (Ice 1)', () => {
    const defs = [unit('Ice', 'Assassin'), dummy('Dark', 'Slayer'), dummy('Dark', 'Caster', { health: 60000 })];
    const r = fight(defs, [u('Ice/Assassin', at(4, 7))], [u('Dark/Slayer', away(4, 4)), u('Dark/Caster', away(6, 3))]);
    const hit = hits(r, 0, 'ability').find((h) => h.t === 3500)!;
    expect(hit.tgt).toBe(2);
    expect(hit.amount).toBeCloseTo(80 + 0.65 * 76, 6);
    expect(hexDistance(frameAt(r, 3500).entities[0].hex, frameAt(r, 3500).entities[2].hex)).toBe(1);
    expect(fxOf(r, 'status').find((s) => s.t === 3500 && s.status === 'stun')!.ms).toBe(600);
    expect(fxOf(r, 'status').find((s) => s.t === 3500 && s.status === 'chill')!.ms).toBe(3000);
  });
  it('prefers Chilled enemies and deals 35% more to them', () => {
    const defs = [unit('Ice', 'Assassin'), unit('Ice', 'Slayer'), dummy('Dark', 'Slayer'), dummy('Dark', 'Caster', { health: 60000 })];
    const r = fight(defs, [u('Ice/Assassin', at(4, 7)), u('Ice/Slayer', at(3, 8))], [u('Dark/Slayer', away(4, 4)), u('Dark/Caster', away(7, 2))]);
    const hit = hits(r, 0, 'ability').find((h) => h.t === 3500)!;
    expect(hit.tgt).toBe(2); // the Tank, chilled by the Ice Slayer, despite more Health
    expect(hit.amount).toBeCloseTo((80 + 0.65 * 76) * 1.35, 6);
  });
});

describe('Ice Bruiser', () => {
  it('winds up 0.75s, then strikes the nearest enemy within 2 and Chills it for 7s', () => {
    const defs = [unit('Ice', 'Bruiser'), dummy('Dark', 'Slayer')];
    const r = fight(defs, [u('Ice/Bruiser', at(4, 5))], [u('Dark/Slayer', away(4, 4))]);
    expect(fxOf(r, 'castStart').find((c) => c.src === 0)!.t).toBe(4000);
    const hit = hits(r, 0, 'ability')[0];
    expect(hit.t).toBe(4750);
    expect(hit.amount).toBeCloseTo(156 + 65, 6);
    expect(frameAt(r, 11700).entities[1].chilled).toBe(true);
    expect(frameAt(r, 11800).entities[1].chilled).toBe(false);
  });
});

describe('Ice Caster', () => {
  it('freezes the hurt ally next to an enemy: stunned, immune, healed over 1s; adjacent enemies take damage and Chill', () => {
    const defs = [unit('Ice', 'Caster'), dummy('Dark', 'Slayer', { health: 1000 }), fighter('Nature', 'Bruiser', { attackPower: 50 })];
    const r = fight(defs, [u('Ice/Caster', at(4, 9)), u('Dark/Slayer', at(4, 5))], [u('Nature/Bruiser', away(4, 4))]);
    expect(castTimes(r, '0:Ice/Caster')[0]).toBe(4000);
    expect(fxOf(r, 'freeze')[0]).toMatchObject({ t: 4000, tgt: 1, ms: 1000 });
    expect(frameAt(r, 4500).entities[1].stunned).toBe(true);
    expect(frameAt(r, 4500).entities[1].immune).toBe(true);
    const taken = r.fx.filter((f) => f.kind === 'hit' && f.tgt === 1 && f.t > 4000 && f.t < 5000);
    expect(taken).toHaveLength(0);
    const heals = fxOf(r, 'heal').filter((h) => h.tgt === 1 && h.t > 4000 && h.t <= 5000);
    expect(heals).toHaveLength(10);
    expect(heals.reduce((s, h) => s + h.amount, 0)).toBeCloseTo(100, 6);
    expect(hits(r, 0, 'ability').find((h) => h.t === 4000 && h.tgt === 2)!.amount).toBeCloseTo(56, 6);
    expect(fxOf(r, 'status').find((s) => s.t === 4000 && s.tgt === 2 && s.status === 'chill')!.ms).toBe(4000);
  });
});

describe('Ice Slayer', () => {
  it('every second attack adds 12 + 3% Max Health magic damage and Chills 3s', () => {
    const defs = [unit('Ice', 'Slayer'), dummy('Dark', 'Slayer')];
    const r = fight(defs, [u('Ice/Slayer', at(4, 5))], [u('Dark/Slayer', away(4, 2))]);
    const attacks = fxOf(r, 'attack').filter((a) => a.src === 0);
    const spears = hits(r, 0, 'ability');
    expect(spears.map((s) => s.t)).toEqual(attacks.filter((_, i) => i % 2 === 1).map((a) => a.t));
    for (const s of spears.filter((x) => x.t < 20000)) expect(s.amount).toBeCloseTo(12 + 3000, 6);
    expect(fxOf(r, 'status').filter((s) => s.status === 'chill' && s.t === spears[0].t)[0].ms).toBe(3000);
  });
});

describe('Ice Tank', () => {
  it('bursts for 56 within 2 and Chills 3s', () => {
    const defs = [unit('Ice', 'Tank'), dummy('Dark', 'Slayer'), dummy('Dark', 'Caster')];
    const r = fight(defs, [u('Ice/Tank', at(4, 5))], [u('Dark/Slayer', away(4, 4)), u('Dark/Caster', away(4, 2))]);
    const at25 = hits(r, 0, 'ability').filter((h) => h.t === 2500);
    expect(at25.map((h) => h.tgt)).toEqual([1]);
    expect(at25[0].amount).toBeCloseTo(56, 6);
  });
  it('explodes on death: 104 within 2, half that farther away, and Chills every enemy for 4s', () => {
    const tank = { ...unit('Ice', 'Tank'), health: 1 };
    const defs = [tank, fighter('Dark', 'Bruiser', { attackPower: 1000 }), dummy('Dark', 'Caster')];
    const r = fight(defs, [u('Ice/Tank', at(4, 5))], [u('Dark/Bruiser', away(4, 4)), u('Dark/Caster', away(4, 0))]);
    const boom = hits(r, 0, 'ability');
    expect(boom.find((h) => h.tgt === 1)!.amount).toBeCloseTo(104, 6);
    expect(boom.find((h) => h.tgt === 2)!.amount).toBeCloseTo(52, 6);
    expect(fxOf(r, 'status').filter((s) => s.status === 'chill' && s.ms === 4000).map((s) => s.tgt).sort()).toEqual([1, 2]);
  });
});
