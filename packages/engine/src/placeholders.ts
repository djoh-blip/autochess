/**
 * Placeholder roster: one unit per element/class pairing with no stats and no abilities.
 * Placeholder units can be bought, upgraded, sold, fielded and count for traits, but they do nothing in
 * combat (every fight times out). This lets the shop, pools, economy, traits and bots be playtested before
 * the real unit descriptions exist. Replace it by filling content/roster.json.
 */
import { fixtureBuilds } from './fixtures.ts';
import { CLASSES, ELEMENTS, type Roster, type UnitDef } from './types.ts';

export function placeholderUnit(element: UnitDef['element'], cls: UnitDef['cls']): UnitDef {
  return {
    id: `placeholder_${element.toLowerCase()}_${cls.toLowerCase()}`,
    label: `${element} ${cls}`,
    element,
    cls,
    health: 1000,
    armor: 0,
    magicResist: 0,
    attackPower: 0,
    attackSpeed: 1,
    range: 1,
    startCooldownMs: 0,
    cooldownMs: 0,
    ability: { id: `placeholder_${element.toLowerCase()}_${cls.toLowerCase()}_ability`, kind: 'passive', effects: [] },
    placeholder: true,
  };
}

export function placeholderRoster(): Roster {
  const units: UnitDef[] = [];
  for (const e of ELEMENTS) for (const c of CLASSES) units.push(placeholderUnit(e, c));
  // Generic bot plans (just unit keys and target levels) so bots compete for pools during playtests.
  const builds = fixtureBuilds().map((b) => ({ ...b, id: b.id.replace('fx-', 'ph-'), label: b.label.replace('[Fixture]', '[Placeholder]') }));
  return { version: 'placeholder', units, builds };
}

/**
 * Fill every element/class pairing the roster doesn't define with a placeholder unit, and use the
 * placeholder bot builds when the roster has none. Real units always win.
 */
export function completeRoster(roster: Roster): Roster {
  const have = new Set(roster.units.map((u) => `${u.element}/${u.cls}`));
  const ph = placeholderRoster();
  return {
    version: roster.version,
    units: [...roster.units, ...ph.units.filter((u) => !have.has(`${u.element}/${u.cls}`))],
    builds: roster.builds.length ? roster.builds : ph.builds,
  };
}
