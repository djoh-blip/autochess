/**
 * Plain-language trait descriptions, built from the live rule numbers in GameConfig so they stay in sync
 * with balance changes. Wording follows the design draft's trait tables.
 */
import type { GameConfig, TraitName } from '@autochess/engine';

export interface TraitInfo {
  /** How the trait counts (what fills the meter). */
  counts: string;
  /** Effect at each tier, in threshold order. */
  tiers: string[];
  /** Extra note shown under the tiers. */
  note?: string;
  /** Tiers stack (Nature, Dark) instead of replacing each other. */
  cumulative?: boolean;
}

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
const sec = (ms: number) => `${Math.round(ms / 100) / 10}s`;

export function traitInfo(name: TraitName, cfg: GameConfig): TraitInfo {
  const t = cfg.traits;
  const classPts = 'Each fielded unit gives 1 / 2 / 3 / 4 points at Unit Level 1 / 4 / 7 / 10.';
  switch (name) {
    case 'Assassin':
      return { counts: classPts, tiers: t.Assassin.amp.map((a, i) => `Assassins deal +${pct(a)} damage to enemies below ${pct(t.Assassin.belowHp[i])} Health.`) };
    case 'Bruiser':
      return {
        counts: classPts,
        tiers: t.Bruiser.maxHp.map(
          (h, i) =>
            `Bruisers gain +${pct(h)} Max Health and ${pct(t.Bruiser.lifesteal[i])} Lifesteal.` +
            (t.Bruiser.allyLifesteal[i] ? ` Other allies gain ${pct(t.Bruiser.allyLifesteal[i])} Lifesteal.` : '') +
            (i === t.Bruiser.lowHpLifestealBonusAtTier ? ` Bruisers below half Health get ${pct(t.Bruiser.lowHpLifestealMult - 1)} more Lifesteal.` : ''),
        ),
      };
    case 'Caster':
      return {
        counts: classPts,
        tiers: t.Caster.repeatCdr.map((c, i) => `Casters gain ${pct(c)} Cooldown Reduction${t.Caster.startCdr[i] ? ` and start ${pct(t.Caster.startCdr[i])} sooner` : ''}.`),
      };
    case 'Slayer':
      return {
        counts: classPts,
        tiers: t.Slayer.pctMaxHp.map(
          (p, i) =>
            `Slayer attacks deal bonus True Damage equal to ${pct(p)} of the enemy's Max Health.` +
            (i === t.Slayer.pctMaxHp.length - 1 ? ` ${pct(t.Slayer.shieldedPctAtTop)} against shielded enemies.` : ''),
        ),
      };
    case 'Tank':
      return {
        counts: classPts,
        tiers: t.Tank.dr.map((d, i) => `Tanks take ${pct(d)} less damage.${t.Tank.adjacentDr[i] ? ` Allies next to a Tank take ${pct(t.Tank.adjacentDr[i])} less.` : ''}`),
      };
    case 'Fire':
      return {
        counts: `Each Fire unit gives 1 point, plus 1 more at Unit Level ${t.Fire.bonusPointAtLevel}.`,
        tiers: t.Fire.dps.map(
          (d, i) =>
            `Fire hits Ignite enemies for ${sec(t.Fire.durationMs)}: ${d} magic damage per second per stack, up to ${t.Fire.maxStacks[i]} stacks.` +
            (t.Fire.spreadStacks[i] ? ` A burning enemy that dies passes ${t.Fire.spreadStacks[i]} stacks to an enemy within ${t.Fire.spreadRange} hexes.` : ''),
        ),
      };
    case 'Electric':
      return {
        counts: 'Each Electric unit gives 1 point; each adjacent pair of Electric units gives 1 more.',
        tiers: t.Electric.strikeAtMs.map(
          (ms, i) => `Thunder strikes all enemies at ${sec(ms)} for ${pct(t.Electric.pctMaxHp)} of their Max Health as True Damage and stuns them for ${sec(t.Electric.stunMs[i])}.`,
        ),
        note: 'After Thunder, Electric units use their enhanced abilities.',
      };
    case 'Wind':
      return {
        counts: 'Counts fielded Wind units.',
        tiers: t.Wind.attackSpeedPerStack.map(
          (a, i) =>
            `Every ${sec(t.Wind.intervalMs[i])} the team gains a stack (max ${t.Wind.maxStacks[i]}). Each stack gives Wind units +${pct(a)} Attack Speed and ${pct(t.Wind.cdrPerStack[i])} Cooldown Reduction.`,
        ),
        note: `Other allies get ${pct(t.Wind.otherAllyShare)} of those values.`,
      };
    case 'Ice':
      return {
        counts: 'Ice 1 needs one Ice unit. Higher tiers need that many Ice units and that many enemies Chilled at once.',
        tiers: t.Ice.attackSpeedSlow.map(
          (s, i) =>
            `Ice crowd control Chills for ${sec(t.Ice.chillMs[i])}: −${pct(s)} Attack Speed and −${pct(t.Ice.physicalReduction[i])} physical damage dealt.` +
            (i === t.Ice.damageAppliesChillAtTier ? ' Ice ability damage also Chills.' : ''),
        ),
      };
    case 'Water':
      return {
        counts: 'Counts fielded Water units.',
        tiers: t.Water.effectiveness.map((e) => `Water units cast their ability twice, each at ${pct(e)} strength.`),
      };
    case 'Nature': {
      const n = t.Nature;
      return {
        counts: 'Each Nature unit gives 1 point; each other element on the team gives 1 more (up to the number of Nature units).',
        cumulative: true,
        tiers: [
          `Team gains +${pct(n.maxHpPct)} Max Health.`,
          `Team regenerates ${pct(n.regenPctPerSec)} Max Health per second.`,
          `Regeneration is doubled below half Health.`,
          `Team receives ${pct(n.healingReceived)} more healing.`,
          `Team gains +${n.powerFlat} Attack Power and Magic Power.`,
          `Team gains +${n.resistFlat} Armor and Magic Resist.`,
        ],
        note: `Nature units get ${pct(n.natureUnitMult - 1)} more of the stat bonuses. Tiers stack.`,
      };
    }
    case 'Earth':
      return {
        counts: 'Counts fielded Earth units.',
        tiers: t.Earth.statues.map(
          (s, i) =>
            `Place ${s} Earth Statue${s > 1 ? 's' : ''} with ${t.Earth.health[i]} Health. They taunt enemies within ${t.Earth.tauntRange[i]} hex for ${sec(t.Earth.tauntMs)} and deal ${t.Earth.deathDamage[i]} damage around them when destroyed.`,
        ),
      };
    case 'Magma':
      return {
        counts: `Needs exactly ${t.Magma.exact.join(' or ')} Magma units.`,
        tiers: [
          `A lone Magma unit gains (${pct(t.Magma.soloBase)} + ${pct(t.Magma.soloPerLevel)} × Unit Level) Damage Amp.`,
          `Each of three Magma units gains (${pct(t.Magma.trioBase)} + ${pct(t.Magma.trioPerLevel)} × Unit Level) Damage Amp.`,
        ],
      };
    case 'Metal':
      return {
        counts: `Needs ${t.Metal.unitsToActivate}+ Metal units, then earns points in combat: every ${pct(t.Metal.preventionPctMaxHp)} of a Metal unit's Max Health in magic damage blocked by its Magic Resist adds a point.`,
        tiers: t.Metal.magicResist.map((mr, i) => `All allies gain +${mr} Magic Resist. Each point earned cuts that unit's cooldown by ${sec(t.Metal.cooldownRefundMs[i])}.`),
      };
    case 'Arcane':
      return {
        counts: classPts,
        tiers: t.Arcane.magicPowerPerPoint.map(
          (mp, i) => `For each point it gives, an Arcane unit gains +${mp} Magic Power and a ${pct(t.Arcane.shieldPctPerPoint[i])} Max Health shield for ${sec(t.Arcane.shieldMs)}.`,
        ),
      };
    case 'Light':
      return {
        counts: 'Light 1 needs one Light unit. Higher tiers count Light units that were healed or shielded this fight.',
        tiers: t.Light.healShieldBonus.map(
          (b, i) => `Light units get ${pct(b)} more healing and shields. Being healed or shielded gives +${pct(t.Light.amp[i])} damage for ${sec(t.Light.ampMs)}.`,
        ),
      };
    case 'Dark': {
      const d = t.Dark;
      return {
        counts: 'Each Dark unit gives 1 point, and 1 more on its first kill.',
        cumulative: true,
        tiers: [
          `Dark units gain ${pct(d.lifesteal)} Lifesteal.`,
          `Hits mark enemies below ${pct(d.markBelowHp)} Health for ${sec(d.markMs)}; Dark units focus marked enemies.`,
          `+${pct(d.markedLifestealBonus)} Lifesteal against marked enemies.`,
          `Hits execute enemies left below ${pct(d.execute[0])} Health.`,
          `Kills cut remaining cooldown by ${pct(d.cdRefund[0])}.`,
          `Each Dark unit survives its first lethal hit at ${pct(d.surviveHpPct)} Health.`,
          `Execute threshold rises to ${pct(d.execute[1])}.`,
          `Kill cooldown refund rises to ${pct(d.cdRefund[1])}.`,
        ],
        note: 'Tiers stack.',
      };
    }
  }
}
