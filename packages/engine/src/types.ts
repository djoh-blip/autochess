/**
 * Content schema and shared types.
 * The production roster is supplied later as data that matches these types (see content/roster.json).
 */

export const ELEMENTS = [
  'Fire',
  'Electric',
  'Wind',
  'Ice',
  'Water',
  'Nature',
  'Earth',
  'Magma',
  'Metal',
  'Arcane',
  'Light',
  'Dark',
] as const;
export type Element = (typeof ELEMENTS)[number];

export const CLASSES = ['Assassin', 'Bruiser', 'Caster', 'Slayer', 'Tank'] as const;
export type UnitClass = (typeof CLASSES)[number];

export type DamageType = 'physical' | 'magic' | 'true';
export type ScalingStat = 'attackPower' | 'magicPower' | 'maxHealth' | 'armor' | 'magicResist';

/** Unique key for an element/class pairing, e.g. "Fire/Tank". */
export type PairingKey = `${Element}/${UnitClass}`;
export function pairingKey(element: Element, cls: UnitClass): PairingKey {
  return `${element}/${cls}`;
}
export function parsePairingKey(key: string): { element: Element; cls: UnitClass } {
  const [element, cls] = key.split('/') as [Element, UnitClass];
  return { element, cls };
}

// ---------------------------------------------------------------- abilities

export type AbilityTargeting =
  | 'currentTarget' // the unit's basic-attack target if within ability reach, otherwise nearest enemy in reach
  | 'nearestEnemy'
  | 'farthestEnemy' // farthest enemy within reach
  | 'lowestHealthEnemy' // lowest current Health % within reach
  | 'lowestCurrentHealthEnemy' // lowest absolute current Health within reach (units only, not statues)
  | 'bestAreaHex' // the hex within reach whose area (ability.areaRadius) covers the most enemy units
  | 'highestHealthEnemy'
  | 'lowestHealthAlly' // lowest Health % ally within reach (including self)
  | 'self'
  | 'allEnemies'
  | 'allAllies';

/** Where an area is centred. */
export type AreaCenter = 'target' | 'self';

export interface AreaDef {
  radius: number; // hexes; 0 = only the centre tile
  center?: AreaCenter; // default 'target'
}

/** Scaling term: flat * levelMultiplier + ratio * currentStat. */
export interface ScaledValue {
  /** Extra term: maxHealth * (base + armorRatio * Armor + magicResistRatio * Magic Resist) / 100 (caster's current stats). */
  maxHealthPct?: { base: number; armorRatio?: number; magicResistRatio?: number };
  flat?: number;
  ratio?: number;
  stat?: ScalingStat; // stat of the caster used by `ratio` (default magicPower)
  /** If set, the ratio reads this stat from the *target* instead (e.g. % of target Max Health). */
  statOf?: 'caster' | 'target';
}

export type CrowdControl = 'stun' | 'taunt' | 'root' | 'knockback';

export type EffectDef =
  | ({
      type: 'damage';
      damageType: DamageType;
      area?: AreaDef;
      /** This hit applies an Ignite stack (Fire designated hit). */
      appliesIgnite?: boolean;
    } & ScaledValue)
  | ({ type: 'heal'; who?: 'target' | 'self'; area?: AreaDef } & ScaledValue)
  | ({
      type: 'shield';
      who?: 'target' | 'self';
      durationMs: number;
      area?: AreaDef;
      /** While this shield is up, taking damage (including the hit that breaks it) triggers these effects, centred on the shielded unit. */
      onDamaged?: { effects: EffectDef[]; internalCooldownMs: number };
      /** The ability's active window ends when this shield breaks or expires (pair with cooldownAfterActiveEnds). */
      endsActiveWindow?: boolean;
    } & ScaledValue)
  | { type: 'healReduction'; pct: number; durationMs: number; area?: AreaDef }
  /** Repeat `effects` on the primary target `count` times, `intervalMs` apart (first immediately). Stops if the target dies. */
  | { type: 'repeat'; count: number; intervalMs: number; effects: EffectDef[] }
  /** Ground zone at the primary hex/target: applies `effects` to enemies inside on cast and every `intervalMs`, `hits` times total. */
  | { type: 'zone'; radius: number; hits: number; intervalMs: number; effects: EffectDef[] }
  | { type: 'status'; status: 'stun' | 'root'; durationMs: number; area?: AreaDef }
  | { type: 'taunt'; durationMs: number; area?: AreaDef } // targets are forced to attack the caster
  | { type: 'knockback'; distance: number } // pushes the target away from the caster
  | { type: 'dash'; to: 'adjacentToTarget' | 'awayFromTarget' | 'nearestToTarget' } // moves the caster
  | {
      type: 'buff';
      who?: 'self' | 'target';
      durationMs: number;
      modifiers: StatModifiers;
      area?: AreaDef;
      /** While active, every basic attack applies Ignite. */
      igniteOnAttack?: boolean;
      /** Extra percent modifiers per Unit Level, e.g. { attackSpeed: 0.02 } = +2% per level. */
      levelPercent?: Partial<Record<StatName, number>>;
    };

/**
 * Unit-specific ability scripts for kits that the generic effects can't express. The engine implements each kit;
 * its numbers live in `ability.params` (see KIT_PARAMS in validation.ts for the names each kit reads).
 */
export const KITS = [
  'electricAssassin',
  'electricBruiser',
  'electricCaster',
  'electricSlayer',
  'electricTank',
  'windAssassin',
  'windBruiser',
  'windCaster',
  'windSlayer',
  'windTank',
  'iceAssassin',
  'iceBruiser',
  'iceCaster',
  'iceSlayer',
  'iceTank',
  'waterAssassin',
  'waterBruiser',
  'waterCaster',
  'waterSlayer',
  'waterTank',
  'natureAssassin',
  'natureBruiser',
  'natureCaster',
  'natureSlayer',
  'natureTank',
  'earthAssassin',
  'earthBruiser',
  'earthCaster',
  'earthSlayer',
  'earthTank',
  'magmaAssassin',
  'magmaBruiser',
  'magmaCaster',
  'magmaSlayer',
  'magmaTank',
  'metalAssassin',
  'metalBruiser',
  'metalCaster',
  'metalSlayer',
  'metalTank',
  'arcaneAssassin',
  'arcaneBruiser',
  'arcaneCaster',
  'arcaneSlayer',
  'arcaneTank',
  'lightAssassin',
  'lightBruiser',
  'lightCaster',
  'lightSlayer',
  'lightTank',
  'darkAssassin',
  'darkBruiser',
  'darkCaster',
  'darkSlayer',
  'darkTank',
] as const;
export type KitId = (typeof KITS)[number];

export interface AbilityDef {
  id: string;
  label?: string;
  kind: 'active' | 'passive';
  /** Active only: how the primary target is chosen. */
  targeting?: AbilityTargeting;
  /** For 'bestAreaHex' targeting: the area radius used to count enemies. */
  areaRadius?: number;
  /** Active only: reach in hexes (separate from basic attack range). Default: unit's basic range. */
  reach?: number;
  /** Time from cast start to effect resolution, ms. 0 = instant. */
  castTimeMs?: number;
  /** Whether basic attacks continue during the cast. Default false. */
  attacksDuringCast?: boolean;
  /** What crowd control does to an in-progress cast. Default 'pause'. */
  ccBehavior?: 'cancel' | 'pause' | 'continue';
  /** For timed abilities (e.g. channel/buff windows): duration after resolution during which the ability is "active". */
  activeDurationMs?: number;
  /** If true, the repeat cooldown begins only after activeDurationMs ends. */
  cooldownAfterActiveEnds?: boolean;
  effects: EffectDef[];
  /** Electric hook: replaces `effects` for this unit after Thunder has struck (if provided). */
  electricEnhancedEffects?: EffectDef[];
  /** Water hook: effects for the repeat cast. Defaults to the same effects (scaled by Water effectiveness). */
  waterRepeatEffects?: EffectDef[];
  /** Passive only: flat/percent stat modifiers always on. */
  passiveModifiers?: StatModifiers;
  /** Passive only: effects applied to the basic-attack target every N basic attacks. */
  onEveryNthAttack?: { n: number; effects: EffectDef[] };
  /** Scripted kit: replaces `effects` (and, for passives, adds basic-attack behaviour). */
  kit?: KitId;
  /** Numbers read by the kit. Flat values are multiplied by the level multiplier where the design says so. */
  params?: Record<string, number>;
}

export interface BasicAttackDef {
  /** Override damage type of basic attacks. Default physical. */
  damageType?: DamageType;
  /** Ignite designated hit: every Nth basic attack applies Ignite (1 = every attack). 0/undefined = never. */
  igniteEveryN?: number;
  /** Splash: each enemy adjacent to the target also takes this fraction of the basic attack's damage. */
  splashAdjacentPct?: number;
  /** Applied to every enemy hit by a basic attack (target and splash), e.g. bonus damage + Ignite. */
  onHitEffects?: EffectDef[];
}

export interface StatModifiers {
  flat?: Partial<Record<StatName, number>>;
  /** Fractions: 0.1 = +10%. Applied additively with other percentage bonuses of the same stat. */
  percent?: Partial<Record<StatName, number>>;
}

export type StatName =
  | 'maxHealth'
  | 'armor'
  | 'magicResist'
  | 'attackPower'
  | 'magicPower'
  | 'attackSpeed'
  | 'lifesteal'
  | 'damageAmp'
  | 'cooldownReduction';

// ---------------------------------------------------------------- units

export interface UnitDef {
  /** Stable identifier, never shown. */
  id: string;
  /** Design label shown to players. */
  label: string;
  /** Optional design description. */
  description?: string;
  element: Element;
  cls: UnitClass;
  /** Level 1 values. */
  health: number;
  armor: number;
  magicResist: number;
  attackPower: number;
  /** Units start at 0 base Magic Power; kept in the schema for future content. */
  magicPower?: number;
  /** Attacks per second. */
  attackSpeed: number;
  /** Basic attack range in hexes. Tanks are forced to 1 by validation. */
  range: number;
  /** Optional: time to walk one hex, ms (default config.combat.moveMsPerHex). */
  moveMsPerHex?: number;
  startCooldownMs: number;
  cooldownMs: number;
  ability: AbilityDef;
  basicAttack?: BasicAttackDef;
  /**
   * Placeholder units exist (shop, pools, traits, board) but take no actions in combat:
   * no basic attacks and no abilities. Used until the real unit descriptions are supplied.
   */
  placeholder?: boolean;
}

export interface BuildStep {
  unit: PairingKey;
  /** Buy until the unit reaches at least this Unit Level. */
  level: number;
}

export interface BuildPlan {
  id: string;
  label: string;
  /** Ordered unit and upgrade priorities. */
  priorities: BuildStep[];
  /** Used after priorities when nothing there is valid. */
  fallbacks?: BuildStep[];
  /** Desired Player Level by round: [[round, level], ...]; the highest round <= current applies. */
  levelCurve: [number, number][];
  /** Preferred home-side tile (col,row in 0..9, row 5..9) per unit; others are auto-placed. */
  formation?: Partial<Record<PairingKey, { col: number; row: number }>>;
}

export interface Roster {
  version: string;
  units: UnitDef[];
  builds: BuildPlan[];
}
