import type { GameConfig } from './config.ts';
import { CLASSES, ELEMENTS, KITS, pairingKey, type AbilityDef, type EffectDef, type KitId, type PairingKey, type Roster, type UnitDef } from './types.ts';

/** Parameter names each scripted kit reads from `ability.params`. */
export const KIT_PARAMS: Record<KitId, string[]> = {
  electricAssassin: ['reach', 'flat', 'apRatio', 'secondReach', 'secondPct'],
  electricBruiser: ['radius', 'thunderRadius', 'flat', 'mpRatio'],
  electricCaster: ['radius', 'shred', 'shredMs', 'flat', 'mpRatio', 'maxHpPct', 'thunderMaxHpPct'],
  electricSlayer: ['bounceRange', 'pct', 'thunderPct', 'bouncePct'],
  electricTank: ['radius', 'stunMs', 'flat', 'mpRatio', 'shieldPct', 'shieldCapPct', 'shieldMs', 'thunderShieldPct', 'shieldedArmor', 'shieldedMr'],
  windAssassin: ['flat', 'apRatio', 'push'],
  windBruiser: ['armorPen', 'maxStacks', 'reach', 'flat', 'flatPerStack', 'apRatio', 'apRatioPerStack'],
  windCaster: ['durationMs', 'tickMs', 'flat', 'flatPerStack', 'mpRatio', 'moveSlow'],
  windSlayer: ['threatRange', 'steps', 'stepMs', 'flat', 'apRatio'],
  windTank: ['shieldPct', 'shieldMs', 'healPct', 'radius', 'flat', 'mpRatio'],
  iceAssassin: ['reach', 'flat', 'apRatio', 'chilledBonus', 'stunMs'],
  iceBruiser: ['reach', 'flat', 'apRatio', 'chillMs'],
  iceCaster: ['reach', 'durationMs', 'healPct', 'healMpRatio', 'healTicks', 'flat', 'mpRatio', 'chillMs'],
  iceSlayer: ['everyN', 'flat', 'maxHpPct', 'chillMs'],
  iceTank: ['radius', 'flat', 'mpRatio', 'chillMs', 'deathFlat', 'deathMpRatio', 'farPct', 'deathChillMs'],
  waterAssassin: ['reach', 'flat', 'apRatio', 'magicFlat', 'mpRatio', 'everyN', 'empowerPct'],
  waterBruiser: ['reach', 'flat', 'apRatio', 'pull'],
  waterCaster: ['reach', 'radius', 'durationMs', 'tickMs', 'healFlat', 'healMpRatio', 'bonusFlat', 'bonusMpRatio'],
  waterSlayer: ['length', 'flat', 'maxHpPct'],
  waterTank: ['regenPct', 'reach', 'marks', 'everyN', 'bigMarks', 'radius', 'delayMs', 'flat', 'mpRatio', 'stunMs'],
  natureAssassin: ['flat', 'apRatio'],
  natureBruiser: ['bonusHpMult', 'healingReceived', 'hitPctBase', 'hitPctPerLevel', 'healPctBase', 'healPctPerLevel'],
  natureCaster: ['reach', 'durationMs', 'tickMs', 'vulnerable', 'flat', 'mpRatio'],
  natureSlayer: ['reach', 'hpPct', 'range', 'attackSpeed', 'flat', 'apRatio', 'maxPlants', 'plantAttackSpeedBonus'],
  natureTank: ['tauntMs', 'drBase', 'drPerLevel', 'drCap'],
  earthAssassin: ['everyN', 'bonusFlat', 'bonusApRatio', 'reach', 'steps', 'flat', 'apRatio', 'stunMs'],
  earthBruiser: ['intervalMs', 'flat', 'maxHpPct', 'capPct'],
  earthCaster: ['radius', 'flat', 'mpRatio', 'stunMs'],
  earthSlayer: ['slayerMult', 'asBase', 'asPerLevel', 'durationMs'],
  earthTank: ['flat', 'maxHpPct', 'perAllyPct', 'maxAllies', 'durationMs', 'armor', 'magicResist'],
  magmaAssassin: ['reach', 'flat', 'apRatio', 'maxHpPct'],
  magmaBruiser: ['intervalMs', 'maxStacks', 'apPctBase', 'apPctPerLevel', 'attackSpeed'],
  magmaCaster: ['reach', 'radius', 'finalRadius', 'hits', 'intervalMs', 'flat', 'mpRatio', 'magmaAmpShare'],
  magmaSlayer: ['critBase', 'critPerLevel', 'critCap', 'critMult', 'reach', 'flat', 'mpRatio', 'critRefundMs'],
  magmaTank: ['durationMs', 'ticks', 'healPctBase', 'healPctPerLevel'],
  metalAssassin: ['reach', 'flat', 'apRatio', 'silenceMs'],
  metalBruiser: ['bleedPctBase', 'bleedPctPerLevel', 'bleedMs', 'bleedTickMs', 'durationMs', 'bonusRange', 'behindPct'],
  metalCaster: ['length', 'shred', 'shredMs', 'flat', 'mpRatio'],
  metalSlayer: ['chiselMin', 'chisel', 'chiselMs', 'spikeHpRatio', 'spikeFlat', 'spikeMaxHpPct', 'bladeFlat', 'bladeApRatio'],
  metalTank: ['radius', 'durationMs', 'absorbPct', 'flat', 'maxHpPct', 'collapsePct'],
  arcaneAssassin: ['reach', 'flat', 'mpRatio', 'isolatedBonus'],
  arcaneBruiser: ['bonusRange', 'bonusFlat', 'bonusMpRatio', 'flat', 'maxHpPct', 'mpRatio', 'shieldMs'],
  arcaneCaster: ['reach', 'durationMs', 'flat', 'mpRatio'],
  arcaneSlayer: ['reach', 'firstMissiles', 'flat', 'mpRatio'],
  arcaneTank: ['reach', 'belowHp', 'moveRange', 'flat', 'maxHpPct', 'mpRatio', 'shieldMs'],
  lightAssassin: ['reach', 'shieldFlat', 'shieldMaxHpPct', 'shieldMs', 'flat', 'apRatio'],
  lightBruiser: ['reach', 'flat', 'apRatio', 'healFlat', 'healDamagePct', 'healRange'],
  lightCaster: ['reach', 'jumps', 'jumpRange', 'jumpPct', 'healFlat', 'healMpRatio', 'burstRadius', 'flat', 'mpRatio'],
  lightSlayer: ['maxCharges', 'flat', 'apRatio', 'behindPct', 'shieldFlat', 'shieldMpRatio', 'shieldMs'],
  lightTank: ['radius', 'allies', 'shieldMs', 'flat', 'maxHpPct', 'mpRatio', 'smiteFlat', 'smiteMpRatio', 'healFlat', 'healMpRatio'],
  darkAssassin: ['reach', 'flat', 'apRatio', 'executeBase', 'executePerLevel'],
  darkBruiser: ['poisonMs', 'poisonTickMs', 'poisonFlat', 'poisonMaxHpPct', 'reach', 'flat', 'apRatio'],
  darkCaster: ['reach', 'maxSkeletons', 'skeletonMs', 'hpFlat', 'hpMpRatio', 'range', 'attackSpeed', 'atkFlat', 'atkMpRatio', 'boltFlat', 'boltMpRatio'],
  darkSlayer: ['everyN', 'flat', 'apRatio', 'silenceMs'],
  darkTank: ['flat', 'maxHpPct', 'shieldMs', 'chains', 'radius', 'chainMs', 'tickMs', 'chainFlat', 'chainMpRatio', 'healPct'],
};

export interface ValidationIssue {
  path: string;
  message: string;
}

const TARGETINGS = new Set([
  'currentTarget', 'nearestEnemy', 'lowestCurrentHealthEnemy', 'bestAreaHex', 'farthestEnemy', 'lowestHealthEnemy', 'highestHealthEnemy', 'lowestHealthAlly', 'self', 'allEnemies', 'allAllies',
]);
const EFFECT_TYPES = new Set(['damage', 'heal', 'shield', 'status', 'taunt', 'knockback', 'dash', 'buff', 'healReduction', 'repeat', 'zone']);
const DAMAGE_TYPES = new Set(['physical', 'magic', 'true']);

/** Validate roster content. Returns an empty list when the data is loadable. */
export function validateRoster(roster: Roster, cfg: GameConfig): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (path: string, message: string): void => void issues.push({ path, message });
  if (!roster || !Array.isArray(roster.units)) return [{ path: 'units', message: 'units must be an array' }];
  const ids = new Set<string>();
  const pairs = new Set<PairingKey>();
  roster.units.forEach((u, i) => {
    const p = `units[${i}]${u?.id ? `(${u.id})` : ''}`;
    if (!u.id) add(p, 'missing id');
    else if (ids.has(u.id)) add(p, `duplicate id ${u.id}`);
    ids.add(u.id);
    if (!u.label) add(p, 'missing label');
    if (!ELEMENTS.includes(u.element)) add(p, `unknown element ${u.element}`);
    if (!CLASSES.includes(u.cls)) add(p, `unknown class ${u.cls}`);
    const key = pairingKey(u.element, u.cls);
    if (pairs.has(key)) add(p, `duplicate pairing ${key} (each element/class pair is one unique unit)`);
    pairs.add(key);
    for (const f of ['health', 'attackSpeed'] as const) if (!(u[f] > 0)) add(p, `${f} must be > 0`);
    for (const f of ['armor', 'magicResist', 'attackPower', 'startCooldownMs', 'cooldownMs'] as const)
      if (!(Number.isFinite(u[f]) && u[f] >= 0)) add(p, `${f} must be a number >= 0`);
    if (u.magicPower !== undefined && u.magicPower !== 0) add(p, 'units start at 0 base Magic Power (use modifiers for items)');
    if (!(Number.isInteger(u.range) && u.range >= 1)) add(p, 'range must be an integer >= 1');
    if (u.cls === 'Tank' && u.range !== 1) add(p, 'Tanks always have basic attack range 1');
    if (u.basicAttack?.damageType && !DAMAGE_TYPES.has(u.basicAttack.damageType)) add(p, 'bad basicAttack.damageType');
    if (!u.ability) add(p, 'missing ability');
    else validateAbility(u.ability, `${p}.ability`, add, u.basicAttack);
  });

  const unitKeys = new Set(roster.units.map((u) => pairingKey(u.element, u.cls)));
  const buildIds = new Set<string>();
  (roster.builds ?? []).forEach((b, i) => {
    const p = `builds[${i}]${b?.id ? `(${b.id})` : ''}`;
    if (!b.id) add(p, 'missing id');
    else if (buildIds.has(b.id)) add(p, `duplicate build id ${b.id}`);
    buildIds.add(b.id);
    for (const [j, s] of [...(b.priorities ?? []), ...(b.fallbacks ?? [])].entries()) {
      if (!unitKeys.has(s.unit)) add(`${p}.step[${j}]`, `unit ${s.unit} is not in the roster`);
      if (!(Number.isInteger(s.level) && s.level >= 1 && s.level <= cfg.unit.maxLevel)) add(`${p}.step[${j}]`, 'level must be 1..max unit level');
    }
    if (!Array.isArray(b.levelCurve) || b.levelCurve.length === 0) add(p, 'levelCurve must have at least one [round, level] entry');
    for (const [k, pos] of Object.entries(b.formation ?? {})) {
      if (!pos || pos.row < cfg.board.rows - cfg.board.deployRows || pos.row >= cfg.board.rows || pos.col < 0 || pos.col >= cfg.board.cols)
        add(`${p}.formation.${k}`, 'formation tile must be in the home deployment half (rows 5..9)');
    }
  });
  return issues;
}

function validateAbility(a: AbilityDef, p: string, add: (p: string, m: string) => void, basic?: UnitDef['basicAttack']): void {
  (basic?.onHitEffects ?? []).forEach((fx, i) => {
    if (!EFFECT_TYPES.has(fx.type)) add(`${p}.basicAttack.onHitEffects[${i}]`, `unknown effect type ${(fx as { type: string }).type}`);
  });
  if (!a.id) add(p, 'missing id');
  if (a.kind !== 'active' && a.kind !== 'passive') add(p, 'kind must be active or passive');
  if (a.kind === 'active' && a.targeting && !TARGETINGS.has(a.targeting)) add(p, `unknown targeting ${a.targeting}`);
  if (a.ccBehavior && !['cancel', 'pause', 'continue'].includes(a.ccBehavior)) add(p, 'bad ccBehavior');
  const lists: [string, EffectDef[] | undefined][] = [
    ['effects', a.effects],
    ['electricEnhancedEffects', a.electricEnhancedEffects],
    ['waterRepeatEffects', a.waterRepeatEffects],
    ['onEveryNthAttack.effects', a.onEveryNthAttack?.effects],
  ];
  if (!Array.isArray(a.effects)) add(p, 'effects must be an array');
  const nested = (list: EffectDef[] | undefined): EffectDef[] =>
    (list ?? []).flatMap((fx) => [
      fx,
      ...nested(fx.type === 'repeat' || fx.type === 'zone' ? fx.effects : fx.type === 'shield' ? fx.onDamaged?.effects : undefined),
    ]);
  for (const [name, list] of lists) {
    nested(list).forEach((fx, i) => {
      const fp = `${p}.${name}[${i}]`;
      if (!EFFECT_TYPES.has(fx.type)) add(fp, `unknown effect type ${(fx as { type: string }).type}`);
      if (fx.type === 'damage' && !DAMAGE_TYPES.has(fx.damageType)) add(fp, 'bad damageType');
      if ('durationMs' in fx && !(fx.durationMs >= 0)) add(fp, 'durationMs must be >= 0');
    });
  }
  if (a.onEveryNthAttack && !(a.onEveryNthAttack.n >= 1)) add(p, 'onEveryNthAttack.n must be >= 1');
  if (a.kit !== undefined) {
    if (!(KITS as readonly string[]).includes(a.kit)) add(p, `unknown kit ${a.kit}`);
    else
      for (const name of KIT_PARAMS[a.kit])
        if (!Number.isFinite(a.params?.[name])) add(`${p}.params`, `kit ${a.kit} needs a number for ${name}`);
  }
}

/** Map of loaded units by pairing key. */
export function indexRoster(roster: Roster): Map<PairingKey, UnitDef> {
  return new Map(roster.units.map((u) => [pairingKey(u.element, u.cls), u]));
}
