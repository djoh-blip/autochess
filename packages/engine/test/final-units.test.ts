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

// Tests for the 40 units added from the final unit list (Water, Nature, Earth, Magma, Metal, Arcane, Light, Dark).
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
const unit = (element: Element, cls: UnitClass, over: Partial<UnitDef> = {}) => ({ ...content.units.find((u) => u.cls === cls && u.element === element)!, ...over });
const dummy = (element: Element, cls: UnitClass, over: Partial<UnitDef> = {}): UnitDef => ({ ...placeholderUnit(element, cls), health: 100000, ...over });
const fighter = (element: Element, cls: UnitClass, over: Partial<UnitDef> = {}): UnitDef => dummy(element, cls, { placeholder: false, ...over });
const at = (col: number, row: number) => ({ col, row });
const away = (col: number, row: number) => rotate({ col, row });

function fight(defs: UnitDef[], a: CombatUnitInput[], b: CombatUnitInput[], cfg: GameConfig = cfg0, seed = 1): CombatResult {
  const units = new Map<PairingKey, UnitDef>(defs.map((d) => [pairingKey(d.element, d.cls), d]));
  const teams: [CombatTeamInput, CombatTeamInput] = [
    { name: 'A', units: a },
    { name: 'B', units: b },
  ];
  return simulateCombat(teams, { config: cfg, units, champions: noChampsFor(defs), seed, recordFrames: true });
}
const u = (key: PairingKey, hex: { col: number; row: number }, level = 1): CombatUnitInput => ({ key, level, hex });
const frameAt = (r: CombatResult, t: number) => r.frames.find((f) => f.t === t)!;
type Hit = Extract<FxEvent, { kind: 'hit' }>;
const hits = (r: CombatResult, src: number, tag?: Hit['tag']) => r.fx.filter((f): f is Hit => f.kind === 'hit' && f.src === src && (!tag || f.tag === tag));
const castTimes = (r: CombatResult, uid: string) => r.log.filter((l) => l.type === 'cast' && l.text.startsWith(uid + ' ')).map((l) => l.t);
const fxOf = <K extends FxEvent['kind']>(r: CombatResult, kind: K) => r.fx.filter((f): f is Extract<FxEvent, { kind: K }> => f.kind === kind);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- Water

describe('Water Assassin', () => {
  it('thrusts through the nearest enemy within 3 to its far side for physical + magic; every 4th cast hits the farthest enemy for 75% more', () => {
    const defs = [unit('Water', 'Assassin'), dummy('Dark', 'Slayer'), dummy('Dark', 'Caster')];
    const r = fight(defs, [u('Water/Assassin', at(4, 5))], [u('Dark/Slayer', away(4, 3)), u('Dark/Caster', away(0, 0))]);
    const ab = hits(r, 0, 'ability');
    const first = ab.filter((h) => h.t === 2500);
    expect(first.map((h) => [h.tgt, h.dmg])).toEqual([
      [1, 'physical'],
      [1, 'magic'],
    ]);
    expect(first[0].amount).toBeCloseTo(50 + 0.55 * 76, 6);
    expect(first[1].amount).toBeCloseTo(32, 6);
    const dash = fxOf(r, 'dash').find((d) => d.t === 2500)!;
    expect(hexDistance(dash.to, at(4, 3))).toBe(1);
    expect(hexDistance(dash.to, dash.from)).toBe(hexDistance(dash.from, at(4, 3)) + 1);
    // Casts 2500, 7000, 11500, 16000: the 4th goes for the farthest enemy, empowered.
    const fourth = ab.filter((h) => h.t === castTimes(r, '0:Water/Assassin')[3]);
    expect(fourth[0].tgt).toBe(2);
    expect(fourth[0].amount).toBeCloseTo((50 + 0.55 * 76) * 1.75, 6);
  });
});

describe('Water Bruiser', () => {
  it('strikes the nearest enemy within 3 and pulls it 1 hex closer', () => {
    const defs = [unit('Water', 'Bruiser'), dummy('Dark', 'Slayer')];
    const r = fight(defs, [u('Water/Bruiser', at(4, 9))], [u('Dark/Slayer', away(4, 2))]);
    const h = hits(r, 0, 'ability')[0];
    expect(h.t).toBe(2000);
    expect(h.amount).toBeCloseTo(64 + 0.65 * 64, 6);
    const kb = fxOf(r, 'knockback').find((k) => k.t === 2000)!;
    expect(kb.tgt).toBe(1);
    expect(hexDistance(kb.to, frameAt(r, 2000).entities[0].hex)).toBe(hexDistance(kb.from, frameAt(r, 2000).entities[0].hex) - 1);
  });
  it('with Water 3 it casts twice at 70% and the second cast prefers a different enemy', () => {
    const defs = [unit('Water', 'Bruiser'), dummy('Water', 'Caster'), dummy('Water', 'Tank'), dummy('Dark', 'Slayer'), dummy('Dark', 'Caster')];
    const r = fight(
      defs,
      [u('Water/Bruiser', at(4, 7)), u('Water/Caster', at(0, 9)), u('Water/Tank', at(9, 9))],
      [u('Dark/Slayer', away(4, 4)), u('Dark/Caster', away(6, 4))],
    );
    const first = hits(r, 0, 'ability').filter((h) => h.t === 2000);
    expect(first.map((h) => h.tgt).sort()).toEqual([3, 4]);
    for (const h of first) expect(h.amount).toBeCloseTo(0.7 * (64 + 0.65 * 64), 6);
  });
});

describe('Water Caster', () => {
  it('rains on the hex covering the most allies: heals 4 times and adds magic damage to their basic attacks', () => {
    const defs = [unit('Water', 'Caster'), fighter('Fire', 'Slayer', { attackPower: 10, health: 2000 }), fighter('Fire', 'Bruiser', { health: 8000 }), dummy('Dark', 'Caster'), fighter('Dark', 'Assassin', { attackPower: 300 })];
    const r = fight(
      defs,
      [u('Water/Caster', at(4, 8)), u('Fire/Slayer', at(4, 5)), u('Fire/Bruiser', at(5, 5))],
      [u('Dark/Caster', away(4, 4)), u('Dark/Assassin', away(5, 4))],
    );
    const field = fxOf(r, 'field')[0];
    expect(field.t).toBe(3500);
    expect(field.style).toBe('rain');
    expect(hexDistance(field.center, at(4, 5)) <= 1 && hexDistance(field.center, at(5, 5)) <= 1).toBe(true);
    const heals = r.fx.filter((f) => f.kind === 'heal' && f.tgt === 2 && f.t >= 3500 && f.t <= 6600).map((f) => f.t);
    expect(heals).toEqual([3500, 4500, 5500, 6500]);
    // Slayer basic attack inside the rain: 10 physical + 12 magic.
    const rider = hits(r, 1, 'basic').filter((h) => h.t > 3500 && h.t < 7500 && h.dmg === 'magic');
    expect(rider.length).toBeGreaterThan(0);
    expect(rider[0].amount).toBeCloseTo(12, 6);
  });
});

describe('Water Slayer', () => {
  it('thrusts along the 2-hex line with the most enemies for True Damage, each with its own Slayer bonus', () => {
    const defs = [unit('Water', 'Slayer'), dummy('Dark', 'Caster', { health: 10000 }), dummy('Dark', 'Assassin', { health: 10000 }), dummy('Dark', 'Bruiser', { health: 10000 })];
    const r = fight(defs, [u('Water/Slayer', at(4, 6))], [u('Dark/Caster', away(5, 6)), u('Dark/Assassin', away(6, 6)), u('Dark/Bruiser', away(3, 5))]);
    const line = fxOf(r, 'cells').find((c) => c.t === 2000)!;
    expect(line.style).toBe('thrust');
    expect(line.cells).toEqual([at(5, 6), at(6, 6)]);
    const ab = hits(r, 0, 'ability').filter((h) => h.t === 2000);
    expect(ab.map((h) => h.tgt).sort()).toEqual([1, 2]);
    for (const h of ab) expect(h.amount).toBeCloseTo(20 + 0.03 * 10000, 6);
    const bonus = hits(r, 0).filter((h) => h.t === 2000 && h.tag === 'other' && h.dmg === 'true' && h.tgt !== 3);
    expect(bonus.map((h) => h.tgt).sort()).toEqual([1, 2]);
    for (const h of bonus) expect(h.amount).toBeCloseTo(0.02 * 10000, 6);
  });
});

describe('Water Tank', () => {
  it('marks hexes covering the most enemies; 0.75 s later the bombs hit each enemy once and stun for 0.5 s', () => {
    const defs = [unit('Water', 'Tank'), dummy('Dark', 'Caster'), dummy('Dark', 'Assassin'), dummy('Dark', 'Slayer')];
    const r = fight(defs, [u('Water/Tank', at(4, 6))], [u('Dark/Caster', away(3, 3)), u('Dark/Assassin', away(4, 3)), u('Dark/Slayer', away(8, 2))]);
    const marks = fxOf(r, 'cells').filter((c) => c.style === 'mark');
    expect(marks[0].t).toBe(3000);
    expect(marks[0].cells).toHaveLength(2);
    const ab = hits(r, 0, 'ability').filter((h) => h.t === 3750);
    expect(ab.map((h) => h.tgt).sort()).toEqual([1, 2, 3]);
    for (const h of ab) expect(h.amount).toBeCloseTo(48, 6);
    expect(fxOf(r, 'status').filter((s) => s.t === 3750 && s.status === 'stun').map((s) => s.ms)).toEqual([500, 500, 500]);
    expect(fxOf(r, 'cells').find((c) => c.style === 'blast')!.t).toBe(3750);
    // Fourth cast marks 4 hexes.
    expect(marks[3].cells.length).toBeGreaterThanOrEqual(3);
  });
  it('regenerates 0.75% of Max Health per second', () => {
    const defs = [unit('Water', 'Tank'), fighter('Dark', 'Caster', { attackPower: 200, attackSpeed: 0.2 })];
    const r = fight(defs, [u('Water/Tank', at(4, 6))], [u('Dark/Caster', away(4, 5))]);
    const hp = (t: number) => frameAt(r, t).entities[0].hp;
    const hit = hits(r, 1, 'basic')[0];
    expect(hp(hit.t + 1000) - hp(hit.t)).toBeCloseTo(1250 * 0.0075, 4);
  });
});

// ---------------------------------------------------------------- Nature

describe('Nature Assassin', () => {
  it('transforms once at 4 s, teleports behind the top damage dealer and gains a missing-Health bonus on attacks', () => {
    const defs = [unit('Nature', 'Assassin'), fighter('Fire', 'Tank', { health: 100000 }), fighter('Dark', 'Slayer', { attackPower: 30, range: 4 }), dummy('Dark', 'Caster')];
    const r = fight(defs, [u('Nature/Assassin', at(4, 6)), u('Fire/Tank', at(0, 9))], [u('Dark/Caster', away(4, 4)), u('Dark/Slayer', away(0, 5))]);
    expect(castTimes(r, '0:Nature/Assassin')).toEqual([4000]);
    expect(fxOf(r, 'form')[0]).toMatchObject({ t: 4000, tgt: 0, form: 'cougar' });
    const dash = fxOf(r, 'dash').find((d) => d.t === 4000)!;
    expect(hexDistance(dash.to, at(0, 5))).toBe(1);
    expect(frameAt(r, 4100).entities[0].form).toBe('cougar');
    // Prey first: its attacks go to the Dark Slayer (id 3).
    expect(hits(r, 0, 'basic').filter((h) => h.t > 4000)[0].tgt).toBe(3);
  });
});

describe('Nature Bruiser', () => {
  it('gets 25% more bonus Max Health, heals (11.5 + 0.5L)% on cast and hits for an extra 2% of its Max Health', () => {
    const defs = [unit('Nature', 'Bruiser'), dummy('Dark', 'Slayer')];
    const r = fight(defs, [u('Nature/Bruiser', at(4, 5))], [u('Dark/Slayer', away(4, 4))]);
    const max = r.entities[0].maxHp;
    expect(max).toBeCloseTo(1100 * (1 + 0.12 * 1.5 * 1.25), 6);
    expect(hits(r, 0, 'basic')[0].amount).toBeCloseTo(58 + 0.02 * max, 6);
  });
});

describe('Nature Caster', () => {
  it('poisons the highest-Health enemy: 4 hits over 3 s and 15% more damage taken (including the poison)', () => {
    const defs = [unit('Nature', 'Caster'), dummy('Dark', 'Slayer', { health: 5000 }), dummy('Dark', 'Caster', { health: 9000 })];
    const r = fight(defs, [u('Nature/Caster', at(4, 6))], [u('Dark/Slayer', away(4, 4)), u('Dark/Caster', away(5, 3))]);
    const ab = hits(r, 0, 'ability').filter((h) => h.t >= 3500 && h.t < 9000);
    expect(ab.map((h) => [h.t, h.tgt])).toEqual([
      [3500, 2],
      [4500, 2],
      [5500, 2],
      [6500, 2],
    ]);
    expect(ab[0].amount).toBeCloseTo(24 * 1.15, 6);
    expect(frameAt(r, 4000).entities[2].poisoned).toBe(true);
  });
});

describe('Nature Slayer', () => {
  it('summons thorn plants that attack from range 3 with the Slayer bonus; at 5 plants casts grow their Attack Speed', () => {
    const defs = [unit('Nature', 'Slayer'), dummy('Dark', 'Caster', { health: 1e6 })];
    const r = fight(defs, [u('Nature/Slayer', at(4, 7))], [u('Dark/Caster', away(4, 4))]);
    const summons = fxOf(r, 'summon');
    expect(summons.map((s) => s.t)).toEqual([1500, 4500, 7500, 10500, 13500]);
    const plant = r.entities[summons[0].tgt];
    expect(plant.key).toBe('Summon');
    expect(plant.summon).toEqual({ kind: 'plant', owner: 0 });
    const maxHp = r.entities[0].maxHp;
    expect(plant.maxHp).toBeCloseTo(0.12 * maxHp, 6);
    const ph = hits(r, plant.id, 'basic');
    expect(ph[0].amount).toBeCloseTo(12 + 0.2 * 68, 6);
    expect(hits(r, plant.id).some((h) => h.dmg === 'true' && h.amount === 0.02 * 1e6)).toBe(true);
    // Sixth cast: no new plant.
    expect(castTimes(r, '0:Nature/Slayer')[5]).toBe(16500);
    expect(r.entities.filter((e) => e.summon).length).toBe(5);
  });
});

describe('Nature Tank', () => {
  it('taunts all enemies (only those in reach switch) and stacks (4 + L/4)% Damage Reduction up to 25%', () => {
    const defs = [unit('Nature', 'Tank', { health: 5000 }), fighter('Dark', 'Slayer', { attackPower: 100 })];
    const r = fight(defs, [u('Nature/Tank', at(4, 5), 10)], [u('Dark/Slayer', away(4, 4))]);
    const basic = hits(r, 1, 'basic').filter((h) => h.tgt === 0);
    const mit = 100 * (100 / 145) * (1 - 0.25); // armor 45; a level 10 Tank gives 4 Tank points (25%)
    expect(basic[0].amount).toBeCloseTo(mit, 4);
    const after = basic.find((h) => h.t > 3000 && h.t < 8500)!;
    expect(after.amount).toBeCloseTo(mit * (1 - 0.065), 4); // level 10: 4 + 10/4 = 6.5 points
    const late = basic.filter((h) => h.t > 19500)[0]; // after 4 casts: 26% -> capped at 25%
    expect(late.amount).toBeCloseTo(mit * (1 - 0.25), 4);
    expect(fxOf(r, 'status').some((s) => s.t === 3000 && s.status === 'taunt' && s.tgt === 1)).toBe(true);
  });
});

// ---------------------------------------------------------------- Earth

describe('Earth Assassin', () => {
  it('every second attack hits harder; the cast charges the top damage dealer within 5, hits and stuns it', () => {
    const defs = [unit('Earth', 'Assassin'), dummy('Dark', 'Caster'), fighter('Dark', 'Slayer', { attackPower: 20, range: 4 })];
    const r = fight(defs, [u('Earth/Assassin', at(4, 7))], [u('Dark/Caster', away(4, 5)), u('Dark/Slayer', away(1, 4))]);
    const basic = hits(r, 0, 'basic').filter((h) => h.dmg === 'physical' && h.tgt === 1);
    expect(basic[0].amount).toBeCloseTo(76, 6);
    expect(basic[1].amount).toBeCloseTo(76 + 20 + 0.25 * 76, 6);
    const ab = hits(r, 0, 'ability')[0];
    expect(ab).toMatchObject({ t: 3500, tgt: 2 });
    expect(ab.amount).toBeCloseTo(68 + 0.65 * 76, 6);
    expect(hexDistance(fxOf(r, 'dash').find((d) => d.t === 3500)!.to, at(1, 4))).toBe(1);
    expect(fxOf(r, 'status').find((s) => s.t === 3500 && s.status === 'stun')).toMatchObject({ tgt: 2, ms: 750 });
  });
});

describe('Earth Bruiser', () => {
  it('grows one shield by 16 + 2% Max Health every second from 1 s, up to 18% Max Health', () => {
    const defs = [unit('Earth', 'Bruiser'), dummy('Dark', 'Caster')];
    const r = fight(defs, [u('Earth/Bruiser', at(4, 9))], [u('Dark/Caster', away(4, 0))]);
    const sh = (t: number) => frameAt(r, t).entities[0].shield;
    expect(sh(900)).toBe(0);
    expect(sh(1000)).toBeCloseTo(16 + 0.02 * 1150, 6);
    expect(sh(3000)).toBeCloseTo(3 * (16 + 0.02 * 1150), 6);
    expect(sh(8000)).toBeCloseTo(0.18 * 1150, 6);
  });
});

describe('Earth Caster', () => {
  it('earthquake: every enemy within 3 takes 88 + 65% MP magic damage and is stunned for 1.25 s', () => {
    const defs = [unit('Earth', 'Caster'), dummy('Dark', 'Caster'), dummy('Dark', 'Slayer'), dummy('Dark', 'Assassin')];
    const r = fight(defs, [u('Earth/Caster', at(4, 6))], [u('Dark/Caster', away(4, 4)), u('Dark/Slayer', away(4, 3)), u('Dark/Assassin', away(4, 0))]);
    const ab = hits(r, 0, 'ability').filter((h) => h.t === 4000);
    expect(ab.map((h) => h.tgt).sort()).toEqual([1, 2]);
    for (const h of ab) expect(h.amount).toBeCloseTo(88, 6);
    expect(fxOf(r, 'cells').find((c) => c.t === 4000)!.style).toBe('quake');
    expect(frameAt(r, 5000).entities[1].stunned).toBe(true);
    expect(frameAt(r, 5300).entities[1].stunned).toBe(false);
  });
});

describe('Earth Slayer', () => {
  it('bonus Attack Speed becomes Damage Amp on attacks (and on its 150% Slayer bonus) instead of attack rate', () => {
    const defs = [unit('Earth', 'Slayer'), dummy('Dark', 'Caster', { health: 10000 })];
    const r = fight(defs, [u('Earth/Slayer', at(4, 5))], [u('Dark/Caster', away(4, 4))]);
    const basic = hits(r, 0, 'basic');
    const bonus = hits(r, 0, 'other');
    expect(basic[0].amount).toBeCloseTo(105, 6);
    expect(bonus[0].amount).toBeCloseTo(0.02 * 1.5 * 10000, 6);
    const buffed = basic.find((h) => h.t > 3000 && h.t < 7000)!;
    expect(buffed.amount).toBeCloseTo(105 * 1.22, 6);
    expect(bonus.find((h) => h.t === buffed.t)!.amount).toBeCloseTo(300 * 1.22, 4);
    // Attack rate stays at 0.65 per second.
    const times = basic.map((h) => h.t).slice(0, 6);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(1530);
  });
});

describe('Earth Tank', () => {
  it('shields for 60 + 16% Max Health + 3% per adjacent ally; after two different enemies hit it, +20 Armor and +15 Magic Resist', () => {
    const defs = [unit('Earth', 'Tank'), dummy('Fire', 'Caster'), fighter('Dark', 'Slayer', { attackPower: 100 }), fighter('Dark', 'Assassin', { attackPower: 100, attackSpeed: 0.4 })];
    const r = fight(defs, [u('Earth/Tank', at(4, 5)), u('Fire/Caster', at(3, 5))], [u('Dark/Slayer', away(4, 4)), u('Dark/Assassin', away(5, 4))]);
    const sh = fxOf(r, 'shield').find((s) => s.t === 2000 && s.tgt === 0)!;
    expect(sh.amount).toBeCloseTo(60 + 0.16 * 1300 + 0.03 * 1300, 6);
    const slayerHits = hits(r, 2, 'basic').filter((h) => h.tgt === 0);
    const base = 100 * (100 / 145) * 0.85;
    expect(slayerHits.find((h) => h.t === 2000)!.amount).toBeCloseTo(base, 4);
    // The Assassin attacks at 0 and 2500: from 2500 the shield has two different attackers.
    expect(slayerHits.find((h) => h.t === 3000)!.amount).toBeCloseTo(100 * (100 / 165) * 0.85, 4);
  });
});

// ---------------------------------------------------------------- Magma

describe('Magma Assassin', () => {
  it('hurls a molten ring at the lowest-Health% enemy within 5 (48 + 40% AP + 12% of its Max Health, Magma amp)', () => {
    const defs = [unit('Magma', 'Assassin'), fighter('Fire', 'Slayer', { attackPower: 300, range: 6 }), dummy('Dark', 'Caster', { health: 2000 }), dummy('Dark', 'Slayer', { health: 2000 })];
    const r = fight(defs, [u('Magma/Assassin', at(4, 6)), u('Fire/Slayer', at(9, 9))], [u('Dark/Caster', away(4, 3)), u('Dark/Slayer', away(8, 4))]);
    const ab = hits(r, 0, 'ability')[0];
    expect(ab.t).toBe(3500);
    expect(ab.tgt).toBe(3); // the one the Fire Slayer has been hitting
    // Magma 30% amp, plus Assassin 20% since the target is below 35% Health.
    expect(ab.amount).toBeCloseTo((48 + 0.4 * 76 + 240) * 1.5, 6);
    expect(fxOf(r, 'bolt').find((b) => b.t === 3500)!.style).toBe('ring');
  });
});

describe('Magma Bruiser', () => {
  it('gains a Heat stack every 2 s (3% base AP and 2% Attack Speed each at level 1)', () => {
    const defs = [unit('Magma', 'Bruiser'), dummy('Dark', 'Caster')];
    const r = fight(defs, [u('Magma/Bruiser', at(4, 5))], [u('Dark/Caster', away(4, 4))]);
    const basic = hits(r, 0, 'basic');
    expect(basic[0].amount).toBeCloseTo(65 * 1.3, 6);
    const h = basic.find((x) => x.t >= 4000 && x.t < 6000)!;
    expect(h.amount).toBeCloseTo(65 * (1 + 2 * 0.03) * 1.3, 6);
    const late = basic.find((x) => x.t >= 26000)!;
    expect(late.amount).toBeCloseTo(65 * (1 + 12 * 0.03) * 1.3, 6);
  });
});

describe('Magma Caster', () => {
  it('Magma Rain hits at 0, 1 and 2 s (the last with radius 2) for True Damage with half the Magma amp', () => {
    const defs = [unit('Magma', 'Caster'), dummy('Dark', 'Caster'), dummy('Dark', 'Slayer'), dummy('Dark', 'Assassin')];
    const r = fight(defs, [u('Magma/Caster', at(4, 7))], [u('Dark/Caster', away(4, 4)), u('Dark/Slayer', away(5, 4)), u('Dark/Assassin', away(6, 5))]);
    const field = fxOf(r, 'field')[0];
    expect(field).toMatchObject({ t: 4500, style: 'magma' });
    const pos = frameAt(r, 4500).entities.map((e) => e.hex);
    const inside = (rad: number) => [1, 2, 3].filter((id) => hexDistance(field.center, pos[id]) <= rad);
    expect(inside(1).length).toBe(2);
    expect(inside(2).length).toBe(3);
    const ab = hits(r, 0, 'ability').filter((h) => h.t >= 4500 && h.t <= 6500);
    const at_ = (t: number) => ab.filter((h) => h.t === t).map((h) => h.tgt);
    expect(at_(4500)).toEqual(inside(1));
    expect(at_(5500)).toEqual(inside(1));
    expect(at_(6500)).toEqual(inside(2));
    for (const h of ab) {
      expect(h.dmg).toBe('true');
      expect(h.amount).toBeCloseTo(36 * (1 + 0.5 * 0.3), 6);
    }
  });
});

describe('Magma Slayer', () => {
  it('gains crit chance every second; crits deal 150%, and a Magma Bolt crit takes 1.5 s off its cooldown', () => {
    const defs = [unit('Magma', 'Slayer'), dummy('Dark', 'Caster', { health: 1e6 })];
    let found = false;
    for (let seed = 1; seed < 30 && !found; seed++) {
      const r = fight(defs, [u('Magma/Slayer', at(4, 7))], [u('Dark/Caster', away(4, 4))], cfg0, seed);
      const bolts = hits(r, 0, 'ability');
      const crit = bolts.find((h) => h.crit && h.t < 24000);
      if (!crit) continue;
      found = true;
      expect(crit.amount).toBeCloseTo(80 * 1.3 * 1.5, 6);
      const casts = castTimes(r, '0:Magma/Slayer');
      const i = casts.indexOf(crit.t);
      expect(casts[i + 1] - casts[i]).toBe(3000);
      expect(hits(r, 0, 'basic').some((h) => h.crit && Math.abs(h.amount - 70 * 1.3 * 1.5) < 1e-6)).toBe(true);
      expect(hits(r, 0, 'basic').filter((h) => h.t < 1000).every((h) => !h.crit)).toBe(true);
    }
    expect(found).toBe(true);
  });
});

describe('Magma Tank', () => {
  it('molten form: immune to damage for 1.5 s while still attacking, healing (11 + L)% in three ticks', () => {
    const defs = [unit('Magma', 'Tank'), fighter('Dark', 'Slayer', { attackPower: 200 })];
    const r = fight(defs, [u('Magma/Tank', at(4, 5))], [u('Dark/Slayer', away(4, 4))]);
    expect(hits(r, 1).filter((h) => h.tgt === 0 && h.t >= 3000 && h.t < 4500)).toHaveLength(0);
    expect(hits(r, 1).some((h) => h.tgt === 0 && h.t === 4000)).toBe(false);
    expect(hits(r, 0, 'basic').some((h) => h.t > 3000 && h.t < 4500)).toBe(true);
    expect(frameAt(r, 3500).entities[0]).toMatchObject({ immune: true, form: 'molten' });
    const heals = r.fx.filter((f) => f.kind === 'heal' && f.tgt === 0 && f.t >= 3000 && f.t <= 4500);
    expect(heals.map((h) => h.t)).toEqual([3500, 4000, 4500]);
    const maxHp = r.entities[0].maxHp;
    for (const h of heals) expect((h as { amount: number }).amount).toBeCloseTo((0.12 * maxHp) / 3, 4);
  });
});

// ---------------------------------------------------------------- Metal

describe('Metal Assassin', () => {
  it('teleports beside the top magic damage dealer within 5, hits it and Silences it for 1.5 s', () => {
    const defs = [
      unit('Metal', 'Assassin'),
      dummy('Fire', 'Tank'),
      dummy('Dark', 'Slayer'),
      fighter('Dark', 'Caster', { attackPower: 30, range: 6, basicAttack: { damageType: 'magic' } }),
    ];
    const r = fight(defs, [u('Metal/Assassin', at(4, 7)), u('Fire/Tank', at(0, 9))], [u('Dark/Slayer', away(4, 5)), u('Dark/Caster', away(1, 4))]);
    const ab = hits(r, 0, 'ability')[0];
    expect(ab).toMatchObject({ t: 3000, tgt: 3 });
    expect(ab.amount).toBeCloseTo(84 + 0.65 * 74, 6);
    expect(hexDistance(frameAt(r, 3000).entities[0].hex, at(1, 4))).toBe(1);
    expect(fxOf(r, 'status').find((s) => s.status === 'silence')).toMatchObject({ t: 3000, tgt: 3, ms: 1500 });
    expect(frameAt(r, 4000).entities[3].silenced).toBe(true);
    expect(frameAt(r, 4600).entities[3].silenced).toBeUndefined();
  });
});

describe('Metal Bruiser', () => {
  it('attacks apply a 4 s Bleed ticking every second; the cast adds 1 Range and also hits the enemy behind the target', () => {
    const defs = [unit('Metal', 'Bruiser'), dummy('Dark', 'Caster', { health: 10000 }), dummy('Dark', 'Slayer', { health: 10000 })];
    const r = fight(defs, [u('Metal/Bruiser', at(4, 5))], [u('Dark/Caster', away(4, 4)), u('Dark/Slayer', away(3, 3))]);
    const bleed = hits(r, 0, 'other').filter((h) => h.tgt === 1 && h.t < 3000);
    expect(bleed.map((h) => h.t)).toEqual([1000, 2000]);
    for (const h of bleed) expect(h.amount).toBeCloseTo((0.045 * 10000) / 4, 6);
    expect(frameAt(r, 1500).entities[1].bleeding).toBe(true);
    const behind = hits(r, 0, 'basic').filter((h) => h.tgt === 2);
    expect(behind.length).toBeGreaterThan(0);
    expect(behind[0].t).toBeGreaterThan(3000);
    expect(behind[0].amount).toBeCloseTo(0.6 * 65, 6);
    // The billhook lasts 4 s (until 7000); the next cast is at 10000.
    expect(behind.filter((h) => h.t > 7000 && h.t < 10000)).toHaveLength(0);
  });
});

describe('Metal Caster', () => {
  it('sends a 3-hex cone shockwave the way that hits the most enemies: -20 Magic Resist, then 124 + 65% MP magic damage', () => {
    const defs = [unit('Metal', 'Caster'), dummy('Dark', 'Caster', { magicResist: 20 }), dummy('Dark', 'Slayer', { magicResist: 20 }), dummy('Dark', 'Assassin', { magicResist: 20 })];
    const r = fight(defs, [u('Metal/Caster', at(4, 7))], [u('Dark/Caster', away(4, 4)), u('Dark/Slayer', away(3, 4)), u('Dark/Assassin', away(9, 7))]);
    const cone = fxOf(r, 'cells').find((c) => c.style === 'cone')!;
    expect(cone.t).toBe(4500);
    expect(cone.cells.length).toBe(7); // 1 + 3 + 3 hexes within 30 degrees of the direction
    expect(cone.cells).toContainEqual(at(4, 4));
    expect(cone.cells).toContainEqual(at(3, 4));
    const ab = hits(r, 0, 'ability').filter((h) => h.t === 4500);
    expect(ab.map((h) => h.tgt).sort()).toEqual([1, 2]);
    for (const h of ab) expect(h.amount).toBeCloseTo(124, 6);
  });
});

describe('Metal Slayer', () => {
  it('Chisel on a 30+ resist target, then Spike on a big target; Blade otherwise', () => {
    const defs = [unit('Metal', 'Slayer'), dummy('Dark', 'Caster', { magicResist: 40 }), dummy('Dark', 'Slayer', { health: 1000 })];
    const r = fight(defs, [u('Metal/Slayer', at(4, 7))], [u('Dark/Caster', away(4, 4))]);
    const b = fxOf(r, 'bolt').filter((x) => x.src === 0);
    expect(b[0].style).toBe('dart'); // chisel
    const magic = hits(r, 0, 'basic').filter((h) => h.dmg === 'magic');
    // Spike: 12 + 3% of 100000 against 40 - 12 = 28 Magic Resist.
    expect(magic[0].amount).toBeCloseTo((12 + 3000) * (100 / 128), 4);
    const r2 = fight(defs, [u('Metal/Slayer', at(4, 7))], [u('Dark/Slayer', away(4, 4))]);
    const phys = hits(r2, 0, 'basic').filter((h) => h.dmg === 'physical');
    expect(phys[0].amount).toBeCloseTo(68, 6);
    expect(phys[1].amount).toBeCloseTo(24 + 0.25 * 68, 6); // blade
  });
});

describe('Metal Tank', () => {
  it('a cage absorbs 30% of damage after mitigation up to its capacity, then collapses for 60% of it as magic damage', () => {
    const defs = [unit('Metal', 'Tank'), fighter('Dark', 'Slayer', { attackPower: 700, attackSpeed: 0.5 })];
    const r = fight(defs, [u('Metal/Tank', at(4, 5))], [u('Dark/Slayer', away(4, 4))]);
    const field = fxOf(r, 'field')[0];
    expect(field).toMatchObject({ t: 2000, style: 'cage', radius: 2 });
    const cap = 70 + 0.12 * 1250;
    const full = 700 * (100 / 140) * 0.85;
    const inCage = hits(r, 1, 'basic').filter((h) => h.tgt === 0 && h.t >= 2000);
    expect(inCage[0].amount).toBeCloseTo(full * 0.7, 4);
    const collapse = hits(r, 0, 'ability').find((h) => h.tgt === 1)!;
    expect(collapse.amount).toBeCloseTo(0.6 * cap, 4);
    expect(fxOf(r, 'cells').some((c) => c.style === 'blast' && c.src === 0)).toBe(true);
  });
});

// ---------------------------------------------------------------- Arcane

describe('Arcane Assassin', () => {
  it('blinks to the nearest isolated enemy, hits it (+65%) and enemies next to it, then returns to its start hex', () => {
    const defs = [unit('Arcane', 'Assassin'), dummy('Dark', 'Caster'), dummy('Dark', 'Slayer'), dummy('Dark', 'Assassin')];
    const r = fight(defs, [u('Arcane/Assassin', at(4, 6))], [u('Dark/Caster', away(2, 3)), u('Dark/Slayer', away(3, 3)), u('Dark/Assassin', away(7, 3))]);
    const ab = hits(r, 0, 'ability').filter((h) => h.t === 3500);
    expect(ab).toHaveLength(1);
    expect(ab[0].tgt).toBe(3);
    expect(ab[0].amount).toBeCloseTo(68 * 1.65, 6);
    const dashes = fxOf(r, 'dash').filter((d) => d.t === 3500);
    expect(dashes).toHaveLength(2);
    expect(dashes[1].to).toEqual(dashes[0].from);
  });
});

describe('Arcane Bruiser', () => {
  it('while shielded it has +1 Range and adds 24 + 35% MP magic damage to attacks; the cast shields it', () => {
    const defs = [unit('Arcane', 'Bruiser'), dummy('Dark', 'Caster')];
    const r = fight(defs, [u('Arcane/Bruiser', at(4, 5))], [u('Dark/Caster', away(4, 4))]);
    expect(fxOf(r, 'shield').find((s) => s.t === 2000)!.amount).toBeCloseTo(56 + 0.07 * 1080, 6);
    const magic = hits(r, 0, 'basic').filter((h) => h.dmg === 'magic');
    expect(magic.length).toBeGreaterThan(0);
    expect(magic.filter((h) => (h.t >= 5000 && h.t < 8000) || h.t < 2000)).toHaveLength(0);
    expect(magic[0].amount).toBeCloseTo(24, 6);
    expect(hits(r, 0, 'basic').filter((h) => h.dmg === 'magic' && h.t < 2000)).toHaveLength(0);
  });
});

describe('Arcane Caster', () => {
  it('Polymorphs new targets first (top damage dealer); polymorphed units stop and are ignored; repeats deal 176 + 110% MP', () => {
    const defs = [
      unit('Arcane', 'Caster'),
      fighter('Fire', 'Tank', { health: 1e6 }),
      fighter('Fire', 'Slayer', { health: 1e6, attackPower: 1 }),
      fighter('Dark', 'Slayer', { attackPower: 30 }),
      fighter('Dark', 'Assassin', { attackPower: 20 }),
    ];
    const r = fight(
      defs,
      [u('Arcane/Caster', at(4, 9)), u('Fire/Tank', at(4, 5)), u('Fire/Slayer', at(5, 5))],
      [u('Dark/Slayer', away(4, 4)), u('Dark/Assassin', away(5, 4))],
    );
    const polys = fxOf(r, 'status').filter((s) => s.status === 'polymorph');
    expect(polys.map((p) => [p.t, p.tgt]).slice(0, 3)).toEqual([
      [4000, 3],
      [11500, 4],
      [19000, 3],
    ]);
    expect(frameAt(r, 5000).entities[3].polymorphed).toBe(true);
    expect(fxOf(r, 'attack').filter((a) => a.src === 3 && a.t > 4000 && a.t < 6000)).toHaveLength(0);
    expect(fxOf(r, 'attack').filter((a) => a.tgt === 3 && a.t > 4000 && a.t < 6000)).toHaveLength(0);
    const dmg = hits(r, 0, 'ability');
    expect(dmg[0].t).toBe(19000);
    expect(dmg[0].amount).toBeCloseTo(176, 6);
  });
});

describe('Arcane Slayer', () => {
  it('fires 2 missiles, then one more each cast, cycling nearest to farthest, each with the Slayer bonus', () => {
    const defs = [unit('Arcane', 'Slayer'), dummy('Dark', 'Caster'), dummy('Dark', 'Assassin')];
    const r = fight(defs, [u('Arcane/Slayer', at(4, 7))], [u('Dark/Caster', away(4, 4)), u('Dark/Assassin', away(6, 3))]);
    const ab = hits(r, 0, 'ability');
    const per = (t: number) => ab.filter((h) => h.t === t).map((h) => h.tgt);
    expect(per(2500)).toEqual([1, 2]);
    expect(per(7000)).toEqual([1, 2, 1]);
    expect(per(11500)).toEqual([1, 2, 1, 2]);
    for (const h of ab) expect(h.amount).toBeCloseTo(28, 6);
    expect(hits(r, 0, 'other').filter((h) => h.t === 2500)).toHaveLength(2);
  });
});

describe('Arcane Tank', () => {
  it('teleports a low-Health ally in enemy reach to a safe hex and shields both', () => {
    const defs = [unit('Arcane', 'Tank'), dummy('Fire', 'Caster', { health: 1000 }), fighter('Dark', 'Slayer', { attackPower: 300 })];
    const r = fight(defs, [u('Arcane/Tank', at(4, 8)), u('Fire/Caster', at(4, 5))], [u('Dark/Slayer', away(4, 4))]);
    const tp = fxOf(r, 'dash').find((d) => d.t === 2500)!;
    expect(tp.src).toBe(1);
    expect(hexDistance(tp.to, tp.from)).toBeLessThanOrEqual(3);
    expect(hexDistance(tp.to, frameAt(r, 2400).entities[2].hex)).toBeGreaterThan(1);
    const sh = fxOf(r, 'shield').filter((s) => s.t === 2500);
    expect(sh.map((s) => s.tgt).sort()).toEqual([0, 1]);
    for (const s of sh) expect(s.amount).toBeCloseTo(64 + 0.08 * 1250, 6);
  });
});

// ---------------------------------------------------------------- Light

describe('Light Assassin', () => {
  it('Judgement: shields itself, blinks beside the enemy attacking the weakest ally and strikes', () => {
    const defs = [unit('Light', 'Assassin'), dummy('Fire', 'Caster', { health: 2000 }), dummy('Dark', 'Caster'), fighter('Dark', 'Slayer', { attackPower: 100 })];
    const r = fight(defs, [u('Light/Assassin', at(4, 6)), u('Fire/Caster', at(7, 6))], [u('Dark/Caster', away(4, 4)), u('Dark/Slayer', away(7, 5))]);
    const sh = fxOf(r, 'shield').find((s) => s.t === 3000 && s.tgt === 0)!;
    expect(sh.amount).toBeCloseTo((40 + 0.07 * 710) * 1.15, 6); // Light 1: +15% shields
    const ab = hits(r, 0, 'ability')[0];
    expect(ab).toMatchObject({ t: 3000, tgt: 3 });
    expect(ab.amount).toBeCloseTo((100 + 0.6 * 74) * 1.1, 6); // Light amp after its own shield
    expect(hexDistance(frameAt(r, 3000).entities[0].hex, at(7, 5))).toBe(1);
  });
});

describe('Light Bruiser', () => {
  it('smites the nearest enemy within 2 and heals itself and the weakest wounded ally within 2', () => {
    const defs = [unit('Light', 'Bruiser'), dummy('Fire', 'Caster', { health: 3000 }), fighter('Dark', 'Caster', { attackPower: 150 })];
    const r = fight(defs, [u('Light/Bruiser', at(4, 7)), u('Fire/Caster', at(5, 5))], [u('Dark/Caster', away(5, 4))]);
    const ab = hits(r, 0, 'ability')[0];
    expect(ab.t).toBe(2500);
    expect(ab.amount).toBeCloseTo(80 + 0.65 * 65, 6);
    const heals = r.fx.filter((f): f is Extract<FxEvent, { kind: 'heal' }> => f.kind === 'heal' && f.t === 2500);
    const amt = 36 + 0.2 * ab.amount;
    expect(heals.find((h) => h.tgt === 1)!.amount).toBeCloseTo(amt, 6);
  });
});

describe('Light Caster', () => {
  it('a holy orb heals the weakest wounded ally, jumps to two more for 70% and 49%, then bursts on the last one', () => {
    const defs = [unit('Light', 'Caster'), dummy('Fire', 'Caster', { health: 3000 }), dummy('Fire', 'Slayer', { health: 3000 }), dummy('Fire', 'Bruiser', { health: 3000 }), fighter('Dark', 'Slayer', { attackPower: 150, basicAttack: { splashAdjacentPct: 1 } })];
    const r = fight(
      defs,
      [u('Light/Caster', at(4, 9)), u('Fire/Caster', at(3, 5)), u('Fire/Slayer', at(4, 5)), u('Fire/Bruiser', at(4, 6))],
      [u('Dark/Slayer', away(4, 4))],
    );
    const heals = r.fx.filter((f): f is Extract<FxEvent, { kind: 'heal' }> => f.kind === 'heal' && f.t === 3500);
    expect(heals).toHaveLength(3);
    expect(heals[1].amount / heals[0].amount).toBeCloseTo(0.7, 6);
    expect(heals[2].amount / heals[0].amount).toBeCloseTo(0.49, 6);
    expect(heals[0].amount).toBeCloseTo(92, 6);
    expect(fxOf(r, 'bolt').filter((b) => b.t === 3500 && b.style === 'orb')).toHaveLength(3);
    const burst = fxOf(r, 'strike').find((s) => s.t === 3500)!;
    expect(burst.radius).toBe(1);
  });
});

describe('Light Slayer', () => {
  it('casting gives a charge and a shield; the charged attack fires a beam through the target (50% behind)', () => {
    const defs = [unit('Light', 'Slayer'), dummy('Dark', 'Caster', { health: 1e5 }), dummy('Dark', 'Assassin', { health: 1e5 })];
    const r = fight(defs, [u('Light/Slayer', at(4, 7))], [u('Dark/Caster', away(4, 4)), u('Dark/Assassin', away(3, 3))]);
    expect(fxOf(r, 'shield').find((s) => s.t === 3000)!.amount).toBeCloseTo((44 + 0) * 1.15, 6);
    const beams = fxOf(r, 'bolt').filter((b) => b.style === 'beam');
    expect(beams[0].t).toBeGreaterThanOrEqual(3000);
    const t = beams[0].t;
    const magic = hits(r, 0, 'basic').filter((h) => h.t === t && h.dmg === 'magic');
    expect(magic).toHaveLength(2);
    expect(magic[0].amount).toBeCloseTo((28 + 0.35 * 70) * 1.1, 6);
    expect(magic[1].amount).toBeCloseTo(0.5 * magic[0].amount, 6);
    expect(hits(r, 0, 'other').filter((h) => h.t === t)).toHaveLength(2);
  });
});

describe('Light Tank', () => {
  it('shields itself and nearby allies; the first shield to break smites the attacker and heals its holder, once per cast', () => {
    const defs = [unit('Light', 'Tank'), dummy('Fire', 'Caster', { health: 5000 }), fighter('Dark', 'Slayer', { attackPower: 1000, attackSpeed: 0.5 })];
    const r = fight(defs, [u('Light/Tank', at(4, 7)), u('Fire/Caster', at(4, 5))], [u('Dark/Slayer', away(4, 4))]);
    const sh = fxOf(r, 'shield').filter((s) => s.t === 3000);
    expect(sh.find((s) => s.tgt === 1)!.amount).toBeCloseTo(56 + 0.06 * 1240, 6);
    expect(sh.find((s) => s.tgt === 0)!.amount).toBeCloseTo((56 + 0.06 * 1240) * 1.15, 6);
    const smite = hits(r, 0, 'ability').filter((h) => h.tgt === 2 && h.t < 12000); // second cast at 12000
    expect(smite).toHaveLength(1);
    expect(smite[0].amount).toBeCloseTo(56 * 1.1, 6);
    expect(r.fx.some((f) => f.kind === 'heal' && f.tgt === 1 && f.t === smite[0].t && Math.abs(f.amount - 45) < 1e-6)).toBe(true);
  });
});

// ---------------------------------------------------------------- Dark

describe('Dark Assassin', () => {
  it('blinks beside the lowest-Health% enemy within 4, hits, and executes it below (8 + L/2)% Health', () => {
    // 380 Health: three basic attacks (228) leave 152, the strike (125.2) leaves 26.8 = 7% -> executed.
    const defs = [unit('Dark', 'Assassin'), dummy('Fire', 'Caster', { health: 380 })];
    const r = fight(defs, [u('Dark/Assassin', at(4, 7))], [u('Fire/Caster', away(4, 4))]);
    expect(hits(r, 0, 'basic').filter((h) => h.t < 3500)).toHaveLength(3);
    const ab = hits(r, 0, 'ability').find((h) => h.t === 3500)!;
    expect(ab.tgt).toBe(1);
    expect(ab.amount).toBeCloseTo(72 + 0.7 * 76, 6);
    expect(fxOf(r, 'death').find((d) => d.tgt === 1)).toMatchObject({ t: 3500, execute: true });
  });
});

describe('Dark Bruiser', () => {
  it('attacks Poison for 4 s; the cast strikes and consumes its Poison for the remaining damage at once', () => {
    const defs = [unit('Dark', 'Bruiser'), dummy('Fire', 'Caster', { health: 10000 })];
    const r = fight(defs, [u('Dark/Bruiser', at(4, 5))], [u('Fire/Caster', away(4, 4))]);
    const per = 10 + 0.01 * 10000;
    const ticks = hits(r, 0, 'other').filter((h) => h.t < 3500);
    expect(ticks.map((h) => h.t)).toEqual([1000, 2000, 3000]);
    for (const h of ticks) expect(h.amount).toBeCloseTo(per, 6);
    const at35 = hits(r, 0, 'ability').filter((h) => h.t === 3500);
    expect(at35[0].amount).toBeCloseTo(44 + 0.4 * 63, 6);
    // Last attack before the cast was at ~3330: poison runs to ~7330 -> 4 ticks (4000..7000) remain.
    expect(at35[1].amount).toBeCloseTo(4 * per, 6);
  });
});

describe('Dark Caster', () => {
  it('raises a skeleton beside an enemy corpse (8 s); without a corpse it fires a Grave Bolt', () => {
    const defs = [unit('Dark', 'Caster'), fighter('Fire', 'Slayer', { attackPower: 500, range: 6 }), dummy('Water', 'Caster', { health: 100 }), dummy('Water', 'Slayer')];
    const r = fight(defs, [u('Dark/Caster', at(4, 7)), u('Fire/Slayer', at(0, 9))], [u('Water/Caster', away(4, 4)), u('Water/Slayer', away(6, 4))]);
    const sum0 = fxOf(r, 'summon')[0];
    expect(sum0).toMatchObject({ t: 3500, summon: 'skeleton', from: at(4, 4) });
    const sk = r.entities[sum0.tgt];
    expect(sk.summon).toEqual({ kind: 'skeleton', owner: 0 });
    expect(sk.maxHp).toBeCloseTo(120, 6);
    expect(hits(r, sk.id, 'basic')[0].amount).toBeCloseTo(22, 6);
    expect(frameAt(r, 11400).entities[sk.id].alive).toBe(true);
    expect(frameAt(r, 11600).entities[sk.id].alive).toBe(false);
    const bolt = fxOf(r, 'bolt').find((b) => b.src === 0 && b.style === 'grave')!;
    expect(bolt.t).toBe(10000);
    expect(hits(r, 0, 'ability').find((h) => h.t === 10000)!.amount).toBeCloseTo(68, 6);
  });
});

describe('Dark Slayer', () => {
  it('every third consecutive attack on one enemy fires a cursed dart (24 + 25% AP magic) and Silences for 1 s', () => {
    const defs = [unit('Dark', 'Slayer'), dummy('Fire', 'Caster')];
    const r = fight(defs, [u('Dark/Slayer', at(4, 7))], [u('Fire/Caster', away(4, 4))]);
    const darts = hits(r, 0, 'ability');
    const basic = hits(r, 0, 'basic').filter((h) => h.dmg === 'physical');
    expect(darts[0].t).toBe(basic[2].t);
    expect(darts[1].t).toBe(basic[5].t);
    expect(darts[0].amount).toBeCloseTo(24 + 0.25 * 70, 6);
    expect(fxOf(r, 'status').find((s) => s.status === 'silence')).toMatchObject({ t: basic[2].t, ms: 1000 });
  });
});

describe('Dark Tank', () => {
  it('shields itself and chains up to 2 enemies within 2, hitting them each second for 3 s and healing for half', () => {
    const defs = [unit('Dark', 'Tank'), dummy('Fire', 'Caster'), dummy('Fire', 'Slayer'), fighter('Fire', 'Assassin', { attackPower: 100, range: 3 })];
    const r = fight(defs, [u('Dark/Tank', at(4, 5))], [u('Fire/Caster', away(4, 4)), u('Fire/Slayer', away(5, 4)), u('Fire/Assassin', away(4, 2))]);
    expect(fxOf(r, 'shield').find((s) => s.t === 2500)!.amount).toBeCloseTo(104 + 0.16 * 1250, 6);
    expect(fxOf(r, 'chain').filter((c) => c.t === 2500).map((c) => c.tgt).sort()).toEqual([1, 2]);
    const ab = hits(r, 0, 'ability').filter((h) => h.t > 2500 && h.t <= 5500);
    expect(ab.map((h) => h.t)).toEqual([3500, 3500, 4500, 4500, 5500, 5500]);
    for (const h of ab) expect(h.amount).toBeCloseTo(16, 6);
  });
});

// ---------------------------------------------------------------- shared rules

describe('Final shared rules', () => {
  it('general Damage Amp does not apply to True Damage (Water Slayer thrust as Champion)', () => {
    const defs = [unit('Water', 'Slayer'), dummy('Dark', 'Caster', { health: 10000 }), dummy('Dark', 'Assassin', { health: 10000 })];
    const units = new Map<PairingKey, UnitDef>(defs.map((d) => [pairingKey(d.element, d.cls), d]));
    const champions = { ...noChampsFor(defs), Water: 'Slayer' as UnitClass };
    const r = simulateCombat(
      [
        { name: 'A', units: [u('Water/Slayer', at(4, 6))] },
        { name: 'B', units: [u('Dark/Caster', away(5, 6)), u('Dark/Assassin', away(6, 6))] },
      ],
      { config: cfg0, units, champions, seed: 1, recordFrames: true },
    );
    expect(r.champions[0]).toBe('0:Water/Slayer');
    const ab = hits(r, 0, 'ability').filter((h) => h.t === 2000);
    for (const h of ab) expect(h.amount).toBeCloseTo(320, 6);
    // Its basic attack is amplified by the Champion amp (6 + 3*1 -> (3+7)/2 = 5%).
    expect(hits(r, 0, 'basic')[0].amount).toBeCloseTo(68 * 1.05, 6);
  });
  void sum;
});
