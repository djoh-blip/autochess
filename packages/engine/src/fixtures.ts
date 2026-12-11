/**
 * TEST FIXTURES ONLY. Generic placeholder units for every element/class pairing so the systems can be
 * exercised before the real roster exists. These are not the production roster (content/roster.json).
 */
import { CLASSES, ELEMENTS, pairingKey, type AbilityDef, type BuildPlan, type Element, type Roster, type UnitClass, type UnitDef } from './types.ts';

const CLASS_TEMPLATES: Record<UnitClass, Omit<UnitDef, 'id' | 'label' | 'element' | 'cls' | 'ability'> & { ability: Omit<AbilityDef, 'id'> }> = {
  Tank: {
    health: 750, armor: 40, magicResist: 40, attackPower: 45, attackSpeed: 0.6, range: 1,
    startCooldownMs: 3000, cooldownMs: 8000,
    ability: {
      kind: 'active', label: 'Bulwark', targeting: 'self',
      effects: [{ type: 'shield', who: 'self', flat: 150, ratio: 0.1, stat: 'maxHealth', durationMs: 4000 }, { type: 'taunt', durationMs: 1500, area: { radius: 1, center: 'self' } }],
    },
  },
  Bruiser: {
    health: 650, armor: 30, magicResist: 30, attackPower: 60, attackSpeed: 0.75, range: 1,
    startCooldownMs: 2000, cooldownMs: 6000,
    ability: { kind: 'active', label: 'Cleave', targeting: 'currentTarget', effects: [{ type: 'damage', damageType: 'physical', flat: 120, ratio: 1, stat: 'attackPower' }] },
  },
  Slayer: {
    health: 550, armor: 25, magicResist: 25, attackPower: 65, attackSpeed: 0.8, range: 2,
    startCooldownMs: 2500, cooldownMs: 6000,
    ability: { kind: 'active', label: 'Rend', targeting: 'currentTarget', effects: [{ type: 'damage', damageType: 'physical', flat: 100, ratio: 1.2, stat: 'attackPower' }] },
  },
  Assassin: {
    health: 500, armor: 20, magicResist: 20, attackPower: 70, attackSpeed: 0.9, range: 2,
    startCooldownMs: 2000, cooldownMs: 7000,
    ability: {
      kind: 'active', label: 'Shadowstep', targeting: 'lowestHealthEnemy', reach: 6,
      effects: [{ type: 'dash', to: 'adjacentToTarget' }, { type: 'damage', damageType: 'magic', flat: 150, ratio: 1, stat: 'magicPower' }],
    },
  },
  Caster: {
    health: 450, armor: 15, magicResist: 15, attackPower: 40, attackSpeed: 0.6, range: 4,
    startCooldownMs: 3000, cooldownMs: 6000,
    ability: {
      kind: 'active', label: 'Burst', targeting: 'currentTarget', reach: 5, castTimeMs: 300,
      effects: [{ type: 'damage', damageType: 'magic', flat: 180, ratio: 1, stat: 'magicPower', area: { radius: 1 } }],
    },
  },
};

export function fixtureUnit(element: Element, cls: UnitClass): UnitDef {
  const tpl = JSON.parse(JSON.stringify(CLASS_TEMPLATES[cls]));
  const ability: AbilityDef = { id: `${element}-${cls}-ability`, ...tpl.ability };
  const unit: UnitDef = { ...tpl, id: `fx_${element.toLowerCase()}_${cls.toLowerCase()}`, label: `${element} ${cls}`, element, cls, ability };
  switch (element) {
    case 'Fire':
      unit.basicAttack = { igniteEveryN: 2 };
      for (const fx of ability.effects) if (fx.type === 'damage') fx.appliesIgnite = true;
      break;
    case 'Ice':
      ability.effects = [...ability.effects, { type: 'status', status: 'stun', durationMs: 500 }];
      break;
    case 'Electric':
      ability.electricEnhancedEffects = ability.effects.map((fx) =>
        fx.type === 'damage' ? { ...fx, flat: (fx.flat ?? 0) * 1.5 } : fx,
      );
      break;
    case 'Light':
      ability.effects = [...ability.effects, { type: 'heal', who: 'self', flat: 60 }];
      break;
    case 'Water':
      if (cls !== 'Tank') ability.effects = [...ability.effects, { type: 'shield', who: 'self', flat: 80, durationMs: 3000 }];
      break;
    case 'Metal':
      unit.magicResist += 15;
      break;
    case 'Earth':
      unit.armor += 15;
      break;
    default:
      break;
  }
  return unit;
}

export function fixtureRoster(): Roster {
  const units: UnitDef[] = [];
  for (const e of ELEMENTS) for (const c of CLASSES) units.push(fixtureUnit(e, c));
  return { version: 'fixture', units, builds: fixtureBuilds() };
}

export function fixtureBuilds(): BuildPlan[] {
  const k = pairingKey;
  return [
    {
      id: 'fx-frontline-fire',
      label: '[Fixture] Fire frontline',
      priorities: [
        { unit: k('Fire', 'Tank'), level: 2 },
        { unit: k('Fire', 'Bruiser'), level: 2 },
        { unit: k('Earth', 'Tank'), level: 2 },
        { unit: k('Fire', 'Caster'), level: 3 },
        { unit: k('Fire', 'Slayer'), level: 3 },
        { unit: k('Fire', 'Tank'), level: 4 },
        { unit: k('Metal', 'Bruiser'), level: 2 },
        { unit: k('Fire', 'Assassin'), level: 3 },
        { unit: k('Fire', 'Caster'), level: 6 },
        { unit: k('Fire', 'Tank'), level: 7 },
      ],
      fallbacks: [{ unit: k('Nature', 'Tank'), level: 3 }, { unit: k('Nature', 'Caster'), level: 3 }],
      levelCurve: [[1, 2], [5, 4], [10, 6], [15, 7], [20, 8], [28, 9]],
      formation: { 'Fire/Tank': { col: 4, row: 5 }, 'Earth/Tank': { col: 5, row: 5 }, 'Fire/Bruiser': { col: 3, row: 5 } },
    },
    {
      id: 'fx-ice-casters',
      label: '[Fixture] Ice casters',
      priorities: [
        { unit: k('Ice', 'Tank'), level: 2 },
        { unit: k('Ice', 'Caster'), level: 2 },
        { unit: k('Water', 'Caster'), level: 2 },
        { unit: k('Ice', 'Bruiser'), level: 2 },
        { unit: k('Water', 'Tank'), level: 2 },
        { unit: k('Ice', 'Caster'), level: 5 },
        { unit: k('Water', 'Slayer'), level: 3 },
        { unit: k('Ice', 'Slayer'), level: 3 },
        { unit: k('Ice', 'Caster'), level: 8 },
      ],
      levelCurve: [[1, 2], [6, 4], [10, 5], [15, 7], [22, 8]],
    },
    {
      id: 'fx-dark-assassins',
      label: '[Fixture] Dark assassins',
      priorities: [
        { unit: k('Dark', 'Tank'), level: 2 },
        { unit: k('Dark', 'Assassin'), level: 2 },
        { unit: k('Wind', 'Assassin'), level: 2 },
        { unit: k('Dark', 'Slayer'), level: 2 },
        { unit: k('Dark', 'Bruiser'), level: 3 },
        { unit: k('Dark', 'Assassin'), level: 5 },
        { unit: k('Light', 'Tank'), level: 3 },
        { unit: k('Dark', 'Caster'), level: 3 },
      ],
      levelCurve: [[1, 2], [4, 3], [8, 5], [14, 7], [20, 8]],
    },
  ];
}
