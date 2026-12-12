/**
 * Deterministic auto-combat. The match and the 1v1 practice tool both call `simulateCombat`.
 *
 * Units walk toward enemies one hex at a time (config.combat.moveMsPerHex) and stop to fight once an
 * enemy is within basic attack range. Time advances in fixed ticks (config.combat.tickMs). Within a tick:
 *   1. team timers (Electric Thunder, Wind stacks)
 *   2. Ignite ticks, Nature regeneration, Earth statue taunts
 *   3. each living unit acts (cast resolution -> ability start -> basic attack);
 *      teams alternate who acts first every tick so neither side has a built-in edge
 *   4. end check (a side with no living units loses; statues don't count)
 * See RULES.md for the damage pipeline and ordering decisions.
 */
import type { GameConfig } from '../config.ts';
import { levelMultiplier } from '../economy.ts';
import { fromCube, hexDistance, hexKey, inBoard, neighbors, rotate, toCube, type Hex } from '../hex.ts';
import { Rng } from '../rng.ts';
import { computeTraits, tierFor, classPointsForLevel, type TeamTraits, type TraitName } from '../traits.ts';
import {
  ELEMENTS,
  parsePairingKey,
  type AbilityDef,
  type DamageType,
  type EffectDef,
  type Element,
  type KitId,
  type PairingKey,
  type ScaledValue,
  type StatModifiers,
  type StatName,
  type UnitClass,
  type UnitDef,
} from '../types.ts';

// ------------------------------------------------------------------ public types

export interface CombatUnitInput {
  key: PairingKey;
  level: number;
  /** Home-side coordinates (rows 5..9). */
  hex: Hex;
  modifiers?: StatModifiers;
  /** Optional stable id from the owner (for logs). */
  uid?: string;
}

export interface CombatTeamInput {
  name: string;
  units: CombatUnitInput[];
  /** Home-side coordinates for Earth Statues; missing ones are auto-placed. */
  statues?: Hex[];
}

export type ChampionRolls = Record<Element, UnitClass>;

export interface CombatOptions {
  config: GameConfig;
  units: ReadonlyMap<PairingKey, UnitDef>;
  champions: ChampionRolls;
  seed: number;
  /** Record animation frames (for UI replay). */
  recordFrames?: boolean;
}

export type CombatEvent = { t: number; type: string; team?: 0 | 1; text: string };

/**
 * Visual effect events, recorded only with `recordFrames` (for replays). They describe what happened so the
 * client can animate it; they never feed back into the simulation. Ids are entity ids.
 */
export type FxEvent =
  | { t: number; kind: 'attack'; src: number; tgt: number; ranged: boolean; dmg: DamageType; splash: number[] }
  | { t: number; kind: 'proc'; src: number; tgt: number; label: string }
  | { t: number; kind: 'castStart'; src: number; tgt: number; ms: number }
  | { t: number; kind: 'cast'; src: number; tgt: number; label: string; twice: boolean }
  | { t: number; kind: 'hit'; src: number; tgt: number; amount: number; absorbed: number; dmg: DamageType; tag: 'basic' | 'ability' | 'ignite' | 'other' }
  | { t: number; kind: 'heal'; tgt: number; amount: number }
  | { t: number; kind: 'shield'; tgt: number; amount: number; ms: number }
  | { t: number; kind: 'status'; tgt: number; status: 'stun' | 'root' | 'taunt' | 'chill' | 'healCut'; ms: number }
  | { t: number; kind: 'ignite'; tgt: number; stacks: number }
  | { t: number; kind: 'dash'; src: number; from: Hex; to: Hex }
  | { t: number; kind: 'knockback'; tgt: number; from: Hex; to: Hex }
  | { t: number; kind: 'zone'; src: number; center: Hex; radius: number; ms: number }
  | { t: number; kind: 'zonePulse'; src: number; center: Hex; radius: number }
  | { t: number; kind: 'wave'; src: number; radius: number }
  | { t: number; kind: 'buff'; tgt: number; ms: number; ignite: boolean }
  | { t: number; kind: 'thunder'; team: 0 | 1; targets: number[] }
  /** A thrown or shot ability projectile (or a lightning arc from one unit to another). */
  | { t: number; kind: 'bolt'; src: number; tgt: number; style: 'lightning' | 'shuriken' | 'spear' | 'gust' }
  /** An ability striking an area of hexes (drawn per element: lightning, ice spikes, gusts). */
  | { t: number; kind: 'strike'; src: number; center: Hex; radius: number }
  /** A board-wide storm started or refreshed by `src`, lasting `ms`. */
  | { t: number; kind: 'storm'; src: number; ms: number }
  /** `tgt` is frozen in ice (stunned and immune) for `ms`. */
  | { t: number; kind: 'freeze'; tgt: number; ms: number }
  | { t: number; kind: 'death'; tgt: number; execute: boolean; at: Hex };

export interface FrameEntity {
  id: number;
  team: 0 | 1;
  hex: Hex;
  hp: number;
  maxHp: number;
  shield: number;
  alive: boolean;
  statue: boolean;
  stunned: boolean;
  chilled: boolean;
  casting: boolean;
  /** Ignite stacks on this unit (0 = not burning). */
  ignite?: number;
  rooted?: boolean;
  /** An ability buff is active (e.g. Infused). */
  buffed?: boolean;
  /** Immune to damage (e.g. frozen by the Ice Caster). */
  immune?: boolean;
  /** Has a stat-reducing debuff (e.g. Minor Thunder's shred). */
  shredded?: boolean;
  /** While stepping: where the unit came from and how far along it is (0..1), for smooth animation. */
  from?: Hex;
  progress?: number;
}

export interface TeamMeters {
  ice: number;
  light: number;
  dark: number;
  darkPoints: number;
  metal: number;
  metalPoints: number;
  windStacks: number;
  thunder: boolean;
}

export interface Frame {
  t: number;
  entities: FrameEntity[];
  meters: [TeamMeters, TeamMeters];
}

export interface EntitySummary {
  id: number;
  uid: string;
  team: 0 | 1;
  label: string;
  key: PairingKey | 'Statue';
  level: number;
  alive: boolean;
  hp: number;
  maxHp: number;
  damageDealt: number;
  healingDone: number;
  casts: number;
  champion: boolean;
  /** Stats at combat start (after level, traits, Champion). */
  start: { maxHp: number; attackPower: number; magicPower: number; armor: number; magicResist: number; shield: number };
}

export interface CombatResult {
  /** 0 or 1 = that team won; null = draw (timeout or simultaneous wipe). */
  winner: 0 | 1 | null;
  reason: 'wipe' | 'timeout' | 'mutualWipe';
  durationMs: number;
  /** Surviving fielded units per team (statues and summons excluded). */
  survivors: [number, number];
  traits: [TeamTraits, TeamTraits];
  finalMeters: [TeamMeters, TeamMeters];
  champions: [string | null, string | null];
  entities: EntitySummary[];
  log: CombatEvent[];
  frames: Frame[];
  /** Visual effect events (empty unless frames were recorded). */
  fx: FxEvent[];
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

// ------------------------------------------------------------------ runtime types

interface Shield {
  amount: number;
  expiresAt: number;
  pairId?: number;
  onDamaged?: { effects: EffectDef[]; internalCooldownMs: number };
  nextReactAt?: number;
}

interface Buff {
  mods: StatModifiers;
  until: number;
  pairId?: number;
  igniteOnAttack?: boolean;
  /** Same-key buffs refresh instead of stacking (e.g. one shred per caster). */
  key?: string;
  /** Stat reduction placed on an enemy. */
  debuff?: boolean;
}

/** Per-unit state used by scripted kits. */
interface KitState {
  /** Wind Bruiser Hit stacks. */
  hitStacks: number;
  /** Wind Caster Storm stacks (kept for the rest of combat) and the active storm. */
  stormStacks: number;
  storm: { end: number; nextTick: number } | null;
  /** Wind Slayer enhanced attack held. */
  charged: boolean;
  /** Wind Tank rotation counter. */
  rot: number;
  /** Electric Slayer basic attacks since Thunder struck. */
  attacksSinceThunder: number;
  /** Electric Tank's current ability shield (the larger one is kept). */
  tankShield: Shield | null;
}

interface Scheduled {
  at: number;
  targetId: number;
  effects: EffectDef[];
  eff: number;
  pairId?: number;
}

interface Zone {
  team: 0 | 1;
  srcId: number;
  center: Hex;
  radius: number;
  remaining: number;
  intervalMs: number;
  nextAt: number;
  effects: EffectDef[];
}

/** Synthetic ability context for effects that are not a cast (on-hit effects, shield waves, zones). */
const TRIGGER_AB: AbilityDef = { id: 'trigger', kind: 'active', targeting: 'currentTarget', effects: [] };

interface Ent {
  id: number;
  uid: string;
  team: 0 | 1;
  statue: boolean;
  def: UnitDef | null;
  key: PairingKey | 'Statue';
  label: string;
  element: Element | null;
  cls: UnitClass | null;
  level: number;
  hex: Hex;
  alive: boolean;
  maxHp: number;
  hp: number;
  shields: Shield[];
  buffs: Buff[];
  mods: StatModifiers;
  // base stats after level + static traits
  armor: number;
  magicResist: number;
  attackPower: number;
  magicPower: number;
  attackSpeed: number;
  range: number;
  // trait-derived
  champion: boolean;
  staticAmp: number; // Champion + Magma
  arcanePoints: number;
  // timers
  nextAttackAt: number;
  attackCount: number;
  targetId: number;
  cooldownReadyAt: number;
  castCount: number;
  cast: { endsAt: number; remaining: number; targetId: number; pausedAt: number | null } | null;
  activeUntil: number;
  pendingCooldownAfterActive: boolean;
  // statuses
  stunUntil: number;
  rootUntil: number;
  tauntBy: number;
  tauntUntil: number;
  chillUntil: number;
  markUntil: number;
  lightAmpUntil: number;
  ignite: { sources: number[]; expiresAt: number; nextTickAt: number } | null;
  healReductionUntil: number;
  healReductionPct: number;
  /** Multi-hit channel (repeat effect) in progress until this time; blocks basic attacks unless attacksDuringCast. */
  channelUntil: number;
  scheduled: Scheduled[];
  /** Hex chosen by 'bestAreaHex' targeting for the current cast. */
  abilityHex: Hex | null;
  /** Shield whose break/expiry ends the ability's active window. */
  linkedShield: Shield | null;
  /** Step in progress (the unit already occupies `to`). */
  move: { from: Hex; to: Hex; start: number; end: number } | null;
  /** When the current target left attack range (NO_TIME while in range). */
  targetLostAt: number;
  /** Takes no damage until this time. */
  immuneUntil: number;
  ks: KitState;
  // trait state
  darkKilled: boolean;
  darkSurviveUsed: boolean;
  metalProgress: number;
  // statue
  tauntedIds: Set<number>;
  statueTier: number;
  start: EntitySummary['start'] | null;
  // stats
  damageDealt: number;
  healingDone: number;
}

interface Team {
  idx: 0 | 1;
  traits: TeamTraits;
  tiers: Record<TraitName, number>;
  windStacks: number;
  nextWindAt: number;
  thunderAt: number;
  thunderStruck: boolean;
  metalActive: boolean;
  metalPoints: number;
  metalTier: number;
  iceUnits: number;
  iceTier: number;
  lightUnits: number;
  lightTriggered: Set<number>;
  lightTier: number;
  darkUnits: number;
  darkKills: number;
  darkTier: number;
}

// ------------------------------------------------------------------ helpers

function statMod(mods: StatModifiers | undefined, kind: 'flat' | 'percent', s: StatName): number {
  return mods?.[kind]?.[s] ?? 0;
}

const NO_TIME = -1;

// ------------------------------------------------------------------ simulation

export function simulateCombat(teams: [CombatTeamInput, CombatTeamInput], opts: CombatOptions): CombatResult {
  const sim = new CombatSim(teams, opts);
  return sim.run();
}

class CombatSim {
  private cfg: GameConfig;
  private rng: Rng;
  private ents: Ent[] = [];
  private teams: [Team, Team];
  private occ = new Map<string, number>();
  private t = 0;
  private log: CombatEvent[] = [];
  private frames: Frame[] = [];
  private fxLog: FxEvent[] = [];
  private pairSeq = 1;
  private zones: Zone[] = [];
  private recordFrames: boolean;
  private championUids: [string | null, string | null] = [null, null];
  /** One-off delayed actions (kit heal ticks, retreat steps), run at the start of their tick. */
  private timers: { at: number; seq: number; fn: () => void }[] = [];
  private timerSeq = 0;

  constructor(
    inputs: [CombatTeamInput, CombatTeamInput],
    private opts: CombatOptions,
  ) {
    this.cfg = opts.config;
    this.rng = new Rng(opts.seed);
    this.recordFrames = !!opts.recordFrames;
    this.teams = [this.setupTeam(inputs[0], 0), this.setupTeam(inputs[1], 1)];
    for (const team of this.teams) this.applyStartOfCombat(team);
    for (const e of this.ents)
      e.start = {
        maxHp: e.maxHp,
        attackPower: this.stat(e, 'attackPower'),
        magicPower: this.stat(e, 'magicPower'),
        armor: this.stat(e, 'armor'),
        magicResist: this.stat(e, 'magicResist'),
        shield: this.shieldTotal(e),
      };
  }

  // ---------------------------------------------------------------- setup

  private setupTeam(input: CombatTeamInput, idx: 0 | 1): Team {
    const cfg = this.cfg;
    const tc = cfg.traits;
    const place = (h: Hex): Hex => (idx === 0 ? h : rotate(h, cfg.board.cols, cfg.board.rows));
    const traits = computeTraits(
      input.units.map((u) => ({ key: u.key, level: u.level, hex: u.hex })),
      cfg,
    );
    const tiers = {} as Record<TraitName, number>;
    for (const k of Object.keys(traits.byName) as TraitName[]) tiers[k] = traits.byName[k].tier;

    const team: Team = {
      idx,
      traits,
      tiers,
      windStacks: 0,
      nextWindAt: tiers.Wind >= 0 ? tc.Wind.intervalMs[tiers.Wind] : Infinity,
      thunderAt: tiers.Electric >= 0 ? tc.Electric.strikeAtMs[tiers.Electric] : Infinity,
      thunderStruck: false,
      metalActive: traits.counts.Metal >= tc.Metal.unitsToActivate,
      metalPoints: 0,
      metalTier: traits.counts.Metal >= tc.Metal.unitsToActivate ? 0 : -1,
      iceUnits: traits.counts.Ice,
      iceTier: traits.counts.Ice > 0 ? 0 : -1,
      lightUnits: traits.counts.Light,
      lightTriggered: new Set(),
      lightTier: traits.counts.Light > 0 ? 0 : -1,
      darkUnits: traits.counts.Dark,
      darkKills: 0,
      darkTier: tierFor(traits.counts.Dark, tc.Dark.thresholds),
    };

    // Champion: highest-level fielded Champion; ties broken with the combat seed.
    const champs = input.units.filter((u) => {
      const { element, cls } = parsePairingKey(u.key);
      return this.opts.champions[element] === cls;
    });
    let champion: CombatUnitInput | null = null;
    if (champs.length > 0) {
      const top = Math.max(...champs.map((c) => c.level));
      const tied = champs.filter((c) => c.level === top);
      champion = tied.length === 1 ? tied[0] : this.rng.pick(tied);
    }

    const magmaUnits = traits.counts.Magma;
    for (const u of input.units) {
      const def = this.opts.units.get(u.key);
      if (!def) throw new Error(`Unknown unit ${u.key}`);
      const { element, cls } = parsePairingKey(u.key);
      const hex = place(u.hex);
      if (!inBoard(hex)) throw new Error(`Unit ${u.key} off board`);
      if (this.occ.has(hexKey(hex))) throw new Error(`Two entities on ${hexKey(hex)}`);
      const mult = levelMultiplier(u.level);
      const mods: StatModifiers = mergeMods(u.modifiers, def.ability.kind === 'passive' ? def.ability.passiveModifiers : undefined);

      // ---- static trait stat bonuses
      let hpPct = statMod(mods, 'percent', 'maxHealth');
      let apFlat = statMod(mods, 'flat', 'attackPower');
      let mpFlat = statMod(mods, 'flat', 'magicPower');
      let armorFlat = statMod(mods, 'flat', 'armor');
      let mrFlat = statMod(mods, 'flat', 'magicResist');
      let staticAmp = 0;
      if (cls === 'Bruiser' && tiers.Bruiser >= 0) hpPct += tc.Bruiser.maxHp[tiers.Bruiser];
      const nt = tiers.Nature;
      if (nt >= 0) {
        const m = element === 'Nature' ? tc.Nature.natureUnitMult : 1;
        hpPct += tc.Nature.maxHpPct * m;
        if (nt >= 4) {
          apFlat += tc.Nature.powerFlat * m;
          mpFlat += tc.Nature.powerFlat * m;
        }
        if (nt >= 5) {
          armorFlat += tc.Nature.resistFlat * m;
          mrFlat += tc.Nature.resistFlat * m;
        }
      }
      let arcanePoints = 0;
      if (element === 'Arcane' && tiers.Arcane >= 0) {
        arcanePoints = classPointsForLevel(u.level, cfg);
        mpFlat += arcanePoints * tc.Arcane.magicPowerPerPoint[tiers.Arcane];
      }
      const isChampion = champion === u;
      if (isChampion) {
        hpPct += (cfg.champion.hpBase + cfg.champion.hpPerLevel * u.level) / 100;
        staticAmp += (cfg.champion.ampBase + cfg.champion.ampPerLevel * u.level) / 2 / 100;
      }
      if (element === 'Magma') {
        if (magmaUnits === tc.Magma.exact[0]) staticAmp += tc.Magma.soloBase + tc.Magma.soloPerLevel * u.level;
        else if (magmaUnits === tc.Magma.exact[1]) staticAmp += tc.Magma.trioBase + tc.Magma.trioPerLevel * u.level;
      }

      const maxHp = def.health * mult * (1 + hpPct) + statMod(mods, 'flat', 'maxHealth');
      const id = this.ents.length;
      const uid = u.uid ?? `${idx}:${u.key}`;
      const ent: Ent = {
        ...this.blankEnt(id, uid, idx, hex),
        def,
        key: u.key,
        label: def.label,
        element,
        cls,
        level: u.level,
        maxHp,
        hp: maxHp,
        mods,
        armor: def.armor + armorFlat,
        magicResist: def.magicResist + mrFlat,
        attackPower: def.attackPower * mult * (1 + statMod(mods, 'percent', 'attackPower')) + apFlat,
        magicPower: (def.magicPower ?? 0) * (1 + statMod(mods, 'percent', 'magicPower')) + mpFlat,
        attackSpeed: def.attackSpeed,
        range: cls === 'Tank' ? 1 : def.range,
        champion: isChampion,
        staticAmp,
        arcanePoints,
      };
      if (isChampion) this.championUids[idx] = uid;
      this.ents.push(ent);
      this.occ.set(hexKey(hex), id);
    }

    // Earth statues.
    if (tiers.Earth >= 0) {
      const want = tc.Earth.statues[tiers.Earth];
      const placed: Hex[] = [];
      for (const h of input.statues ?? []) {
        if (placed.length >= want) break;
        const ph = place(h);
        const inHome = h.row >= cfg.board.rows - cfg.board.deployRows && h.row < cfg.board.rows;
        if (inHome && inBoard(ph) && !this.occ.has(hexKey(ph))) {
          placed.push(ph);
          this.occ.set(hexKey(ph), -2);
        }
      }
      for (const h of autoStatueTiles(cfg)) {
        if (placed.length >= want) break;
        const ph = place(h);
        if (!this.occ.has(hexKey(ph))) {
          placed.push(ph);
          this.occ.set(hexKey(ph), -2);
        }
      }
      for (const ph of placed) {
        const id = this.ents.length;
        const hp = tc.Earth.health[tiers.Earth];
        const ent: Ent = {
          ...this.blankEnt(id, `${idx}:Statue${id}`, idx, ph),
          statue: true,
          key: 'Statue',
          label: 'Earth Statue',
          maxHp: hp,
          hp,
          statueTier: tiers.Earth,
        };
        this.ents.push(ent);
        this.occ.set(hexKey(ph), id);
      }
    }
    return team;
  }

  private blankEnt(id: number, uid: string, team: 0 | 1, hex: Hex): Ent {
    return {
      id,
      uid,
      team,
      statue: false,
      def: null,
      key: 'Statue',
      label: '',
      element: null,
      cls: null,
      level: 1,
      hex,
      alive: true,
      maxHp: 1,
      hp: 1,
      shields: [],
      buffs: [],
      mods: {},
      armor: 0,
      magicResist: 0,
      attackPower: 0,
      magicPower: 0,
      attackSpeed: 0,
      range: 1,
      champion: false,
      staticAmp: 0,
      arcanePoints: 0,
      nextAttackAt: 0,
      attackCount: 0,
      targetId: -1,
      cooldownReadyAt: Infinity,
      castCount: 0,
      cast: null,
      activeUntil: NO_TIME,
      pendingCooldownAfterActive: false,
      stunUntil: NO_TIME,
      rootUntil: NO_TIME,
      tauntBy: -1,
      tauntUntil: NO_TIME,
      chillUntil: NO_TIME,
      markUntil: NO_TIME,
      lightAmpUntil: NO_TIME,
      ignite: null,
      healReductionUntil: NO_TIME,
      healReductionPct: 0,
      channelUntil: NO_TIME,
      scheduled: [],
      abilityHex: null,
      linkedShield: null,
      move: null,
      targetLostAt: NO_TIME,
      immuneUntil: NO_TIME,
      ks: { hitStacks: 0, stormStacks: 0, storm: null, charged: false, rot: 0, attacksSinceThunder: 0, tankShield: null },
      darkKilled: false,
      darkSurviveUsed: false,
      metalProgress: 0,
      tauntedIds: new Set(),
      statueTier: -1,
      start: null,
      damageDealt: 0,
      healingDone: 0,
    };
  }

  private applyStartOfCombat(team: Team): void {
    const tc = this.cfg.traits;
    const tr = team.traits.byName;
    const active = (Object.values(tr) as { name: string; tier: number; points: number }[])
      .filter((s) => s.tier >= 0)
      .map((s) => `${s.name} ${s.tier + 1} (${s.points})`);
    this.emit('traits', team.idx, active.length ? `Active traits: ${active.join(', ')}` : 'No active traits');
    if (this.championUids[team.idx]) this.emit('champion', team.idx, `Champion: ${this.championUids[team.idx]}`);
    for (const e of this.teamEnts(team.idx)) {
      if (e.statue || !e.def) continue;
      // First cast uses Start Cooldown (Caster shortens it).
      let start = e.def.startCooldownMs;
      if (e.cls === 'Caster' && team.tiers.Caster >= 0) start *= 1 - tc.Caster.startCdr[team.tiers.Caster];
      e.cooldownReadyAt = e.def.ability.kind === 'active' ? start : Infinity;
      // Arcane starting shield.
      if (e.arcanePoints > 0 && team.tiers.Arcane >= 0) {
        const amt = e.maxHp * tc.Arcane.shieldPctPerPoint[team.tiers.Arcane] * e.arcanePoints;
        this.addShield(e, e, amt, tc.Arcane.shieldMs);
      }
    }
  }

  // ---------------------------------------------------------------- main loop

  run(): CombatResult {
    const { timeoutMs, tickMs, frameEveryMs } = this.cfg.combat;
    let ended: { winner: 0 | 1 | null; reason: CombatResult['reason'] } | null = null;
    let nextFrame = 0;
    let tick = 0;
    for (this.t = 0; this.t <= timeoutMs; this.t = ++tick * tickMs) {
      this.teamTimers();
      this.periodicEffects(tickMs);
      const first: 0 | 1 = (tick & 1) as 0 | 1;
      for (const teamIdx of [first, (1 - first) as 0 | 1]) {
        for (const e of this.ents) {
          if (e.team !== teamIdx || !e.alive || e.statue || e.def?.placeholder) continue;
          this.act(e);
        }
      }
      if (this.recordFrames && this.t >= nextFrame) {
        this.frames.push(this.frame());
        nextFrame += frameEveryMs;
      }
      const alive0 = this.livingUnits(0).length;
      const alive1 = this.livingUnits(1).length;
      if (alive0 === 0 || alive1 === 0) {
        ended =
          alive0 === 0 && alive1 === 0
            ? { winner: null, reason: 'mutualWipe' }
            : { winner: alive0 === 0 ? 1 : 0, reason: 'wipe' };
        break;
      }
    }
    if (!ended) {
      ended = { winner: null, reason: 'timeout' };
      this.t = timeoutMs;
    }
    if (this.recordFrames) this.frames.push(this.frame());
    const survivors: [number, number] = [this.livingUnits(0).length, this.livingUnits(1).length];
    this.emit(
      'end',
      undefined,
      ended.reason === 'timeout'
        ? 'Timeout: draw'
        : ended.reason === 'mutualWipe'
          ? 'Both teams wiped: draw'
          : `Team ${ended.winner} wins with ${survivors[ended.winner!]} survivors`,
    );
    return {
      winner: ended.winner,
      reason: ended.reason,
      durationMs: this.t,
      survivors,
      traits: [this.teams[0].traits, this.teams[1].traits],
      finalMeters: [this.meters(this.teams[0]), this.meters(this.teams[1])],
      champions: this.championUids,
      entities: this.ents.map((e) => ({
        id: e.id,
        uid: e.uid,
        team: e.team,
        label: e.label,
        key: e.key,
        level: e.level,
        alive: e.alive,
        hp: e.hp,
        maxHp: e.maxHp,
        damageDealt: e.damageDealt,
        healingDone: e.healingDone,
        casts: e.castCount,
        champion: e.champion,
        start: e.start!,
      })),
      log: this.log,
      frames: this.frames,
      fx: this.fxLog,
    };
  }

  private teamTimers(): void {
    const tc = this.cfg.traits;
    for (const team of this.teams) {
      // Electric Thunder (strikes once).
      if (!team.thunderStruck && this.t >= team.thunderAt) {
        team.thunderStruck = true;
        const tier = team.tiers.Electric;
        const enemies = this.ents.filter((e) => e.team !== team.idx && e.alive);
        this.fx({ kind: 'thunder', team: team.idx, targets: enemies.map((x) => x.id) });
        this.emit('thunder', team.idx, `Thunder strikes ${enemies.length} enemies (Electric ${tier + 1})`);
        for (const en of enemies) {
          const src = this.firstLiving(team.idx);
          this.dealDamage(src, en, en.maxHp * tc.Electric.pctMaxHp, 'true', { direct: false, noAmp: true });
          if (en.alive) this.applyStun(en, tc.Electric.stunMs[tier]);
        }
        // Electric kits that react to Thunder (before regular casts due this tick).
        for (const a of this.ents) if (a.team === team.idx && a.alive && a.def?.ability.kit && !a.def.placeholder) this.onThunder(a);
      }
      // Wind stacks.
      const wt = team.tiers.Wind;
      while (wt >= 0 && this.t >= team.nextWindAt) {
        if (team.windStacks < tc.Wind.maxStacks[wt]) team.windStacks += 1;
        team.nextWindAt = team.windStacks >= tc.Wind.maxStacks[wt] ? Infinity : team.nextWindAt + tc.Wind.intervalMs[wt];
      }
    }
  }

  private periodicEffects(dt: number): void {
    const tc = this.cfg.traits;
    // Kit timers due by now, in time order (a timer may add more).
    for (;;) {
      const due = this.timers.filter((x) => x.at <= this.t).sort((a, b) => a.at - b.at || a.seq - b.seq)[0];
      if (!due) break;
      this.timers.splice(this.timers.indexOf(due), 1);
      due.fn();
    }
    // Wind Caster storms keep going if the caster dies.
    for (const e of this.ents) if (e.ks.storm) this.stormTicks(e);
    for (const e of this.ents) {
      if (!e.alive) continue;
      // Ignite ticks (cadence independent of refreshes).
      if (e.ignite) {
        const ig = e.ignite;
        while (ig.nextTickAt <= this.t && ig.nextTickAt <= ig.expiresAt && e.alive && ig.sources.length) {
          const srcTeam = this.teams[1 - e.team];
          const tier = Math.max(0, srcTeam.tiers.Fire);
          // Each stack deals its own damage and is attributed to the unit that applied it.
          for (const srcId of ig.sources.slice()) {
            if (!e.alive) break;
            this.dealDamage(this.ents[srcId], e, tc.Fire.dps[tier] * (tc.Fire.tickMs / 1000), 'magic', {
              direct: false,
              noAmp: true,
              ignite: true,
            });
          }
          ig.nextTickAt += tc.Fire.tickMs;
        }
        if (e.ignite && this.t >= e.ignite.expiresAt) e.ignite = null;
      }
      // Nature regeneration.
      const team = this.teams[e.team];
      if (!e.statue && team.tiers.Nature >= 1) {
        let rate = tc.Nature.regenPctPerSec;
        if (team.tiers.Nature >= 2 && e.hp < e.maxHp / 2) rate *= tc.Nature.lowHpRegenMult;
        this.heal(e, e, e.maxHp * rate * (dt / 1000), { regen: true });
      }
      // Statue taunts: first time each enemy is within range.
      if (e.statue) {
        const range = tc.Earth.tauntRange[e.statueTier];
        for (const en of this.ents) {
          if (en.team === e.team || !en.alive || en.statue || e.tauntedIds.has(en.id)) continue;
          if (hexDistance(e.hex, en.hex) <= range) {
            e.tauntedIds.add(en.id);
            this.applyTaunt(en, e, tc.Earth.tauntMs);
          }
        }
      }
      // Expire shields and buffs.
      if (e.shields.length) e.shields = e.shields.filter((s) => s.expiresAt > this.t && s.amount > 0);
      if (e.linkedShield && !e.shields.includes(e.linkedShield)) {
        e.linkedShield = null;
        if (e.pendingCooldownAfterActive) e.activeUntil = Math.min(e.activeUntil, this.t);
      }
      if (e.buffs.length) e.buffs = e.buffs.filter((b) => b.until > this.t);
      // Timed ability end -> start cooldown.
      if (e.pendingCooldownAfterActive && this.t >= e.activeUntil) {
        e.pendingCooldownAfterActive = false;
        e.cooldownReadyAt = this.t + this.repeatCooldown(e);
      }
    }
    // Ground zones (keep working even if the caster has died).
    for (const z of this.zones) {
      while (z.remaining > 0 && this.t >= z.nextAt) {
        this.zoneHit(z);
        z.nextAt += z.intervalMs;
      }
    }
    this.zones = this.zones.filter((z) => z.remaining > 0);
    for (const team of this.teams) this.updateIceTier(team);
  }

  private zoneHit(z: Zone): void {
    z.remaining -= 1;
    const src = this.ents[z.srcId];
    this.fx({ kind: 'zonePulse', src: z.srcId, center: z.center, radius: z.radius });
    const inside = this.ents.filter((o) => o.alive && o.team !== z.team && hexDistance(z.center, o.hex) <= z.radius);
    for (const o of inside) if (o.alive) this.applyEffects(src, TRIGGER_AB, z.effects, o.id, 1, undefined, true);
  }

  // ---------------------------------------------------------------- unit actions

  private act(e: Ent): void {
    const ability = e.def!.ability;
    const stunned = this.t < e.stunUntil;
    // Scheduled multi-hits (repeat effects) follow the ability's crowd-control behaviour.
    if (e.scheduled.length) {
      const behavior = ability.ccBehavior ?? 'pause';
      if (stunned && behavior === 'cancel') {
        e.scheduled = [];
        e.channelUntil = this.t;
      } else if (stunned && behavior === 'pause') {
        for (const sc of e.scheduled) sc.at += this.cfg.combat.tickMs;
        e.channelUntil += this.cfg.combat.tickMs;
      } else {
        const due = e.scheduled.filter((sc) => sc.at <= this.t);
        e.scheduled = e.scheduled.filter((sc) => sc.at > this.t);
        for (const sc of due) {
          if (!this.ents[sc.targetId].alive) {
            e.scheduled = [];
            e.channelUntil = this.t;
            break;
          }
          this.applyEffects(e, TRIGGER_AB, sc.effects, sc.targetId, sc.eff, sc.pairId);
        }
      }
    }
    if (e.cast) {
      const behavior = ability.ccBehavior ?? 'pause';
      if (stunned && behavior === 'cancel') {
        e.cast = null;
        e.cooldownReadyAt = this.t + this.repeatCooldown(e);
        this.emit('cast', e.team, `${e.uid} cast cancelled by crowd control`);
      } else if (stunned && behavior === 'pause') {
        e.cast.endsAt += this.cfg.combat.tickMs;
      } else if (this.t >= e.cast.endsAt) {
        const tid = e.cast.targetId;
        e.cast = null;
        this.resolveAbility(e, ability, tid);
      }
    }
    if (stunned) return;

    // Mid-step: a unit finishes its step before doing anything else.
    if (e.move) {
      if (this.t < e.move.end) return;
      e.move = null;
    }

    // Start an ability.
    if (!e.cast && this.t >= e.channelUntil && ability.kind === 'active' && this.t >= e.cooldownReadyAt && !e.pendingCooldownAfterActive) {
      const target = ability.kit ? this.kitTarget(e, ability) : this.pickAbilityTarget(e, ability);
      if (target !== undefined) {
        const castTime = ability.castTimeMs ?? 0;
        if (castTime <= 0) this.resolveAbility(e, ability, target);
        else {
          e.cast = { endsAt: this.t + castTime, remaining: castTime, targetId: target, pausedAt: null };
          this.fx({ kind: 'castStart', src: e.id, tgt: target, ms: castTime });
          e.cooldownReadyAt = Infinity;
        }
      }
    }

    if (e.move) return; // the ability started a step (Wind Slayer retreat)
    // Basic attack.
    if ((e.cast || this.t < e.channelUntil) && !ability.attacksDuringCast) return;
    const inRange = this.acquireBasicTarget(e);
    if (inRange) {
      if (this.t >= e.nextAttackAt) {
        e.targetId = inRange.id;
        this.basicAttack(e, inRange);
        e.nextAttackAt = this.t + 1000 / this.attackSpeed(e);
      }
      return; // in range: stand and fight
    }
    // Nothing in range: take one step toward an enemy.
    if (this.t >= e.rootUntil) this.step(e);
  }

  // ---------------------------------------------------------------- movement

  /** The enemy a unit walks toward: its taunter, else the nearest enemy (class priority, then current target, then id). */
  private moveTarget(e: Ent): Ent | null {
    if (this.t < e.tauntUntil && e.tauntBy >= 0 && this.ents[e.tauntBy].alive) return this.ents[e.tauntBy];
    // During the grace window, follow the target that just stepped out of range.
    const cur = e.targetId >= 0 ? this.ents[e.targetId] : null;
    if (cur && cur.alive && e.targetLostAt !== NO_TIME && this.t - e.targetLostAt < this.cfg.combat.retargetGraceMs) return cur;
    const pr = this.cfg.traits.classTargetPriority;
    const prio = (o: Ent): number => (o.statue ? pr.Tank : pr[o.cls!]);
    const enemies = this.ents.filter((o) => o.alive && o.team !== e.team);
    enemies.sort(
      (a, b) =>
        hexDistance(e.hex, a.hex) - hexDistance(e.hex, b.hex) ||
        prio(a) - prio(b) ||
        (a.id === e.targetId ? -1 : b.id === e.targetId ? 1 : 0) ||
        a.id - b.id,
    );
    return enemies[0] ?? null;
  }

  /**
   * Breadth-first search over empty tiles for the shortest walk to a tile from which `goal` says the unit can attack.
   * Returns the first tile of that walk, or null if no such tile can be reached.
   */
  private firstStep(e: Ent, goal: (h: Hex) => boolean, toward: Hex): Hex | null {
    const start = hexKey(e.hex);
    const parent = new Map<string, string>([[start, '']]);
    const hexOf = new Map<string, Hex>([[start, e.hex]]);
    let frontier: Hex[] = [e.hex];
    while (frontier.length) {
      const next: Hex[] = [];
      for (const cur of frontier) {
        // Deterministic neighbour order: closer to the target first, then lower row, then lower column.
        const ns = neighbors(cur, this.cfg.board.cols, this.cfg.board.rows).sort(
          (a, b) => hexDistance(a, toward) - hexDistance(b, toward) || a.row - b.row || a.col - b.col,
        );
        for (const n of ns) {
          const k = hexKey(n);
          if (parent.has(k) || this.occ.has(k)) continue;
          parent.set(k, hexKey(cur));
          hexOf.set(k, n);
          if (goal(n)) {
            let k2 = k;
            while (parent.get(k2) !== start) k2 = parent.get(k2)!;
            return hexOf.get(k2)!;
          }
          next.push(n);
        }
      }
      frontier = next;
    }
    return null;
  }

  private step(e: Ent): void {
    const target = this.moveTarget(e);
    if (!target) return;
    const range = e.range;
    let to = this.firstStep(e, (h) => hexDistance(h, target.hex) <= range, target.hex);
    if (!to) {
      // Preferred target is walled off: walk toward any enemy that can be reached.
      const enemies = this.ents.filter((o) => o.alive && o.team !== e.team);
      to = this.firstStep(e, (h) => enemies.some((o) => hexDistance(h, o.hex) <= range), target.hex);
    }
    if (!to) return; // fully blocked: wait and try again next tick
    const from = e.hex;
    this.moveTo(e, to); // the destination is reserved immediately, so nobody else can step into it
    let ms = e.def?.moveMsPerHex ?? (e.range <= 1 ? this.cfg.combat.meleeMoveMsPerHex : this.cfg.combat.moveMsPerHex);
    ms /= 1 - this.moveSlow(e);
    e.move = { from, to, start: this.t, end: this.t + Math.round(ms) };
  }

  private acquireBasicTarget(e: Ent): Ent | null {
    const team = this.teams[e.team];
    // Taunt overrides target preference while the taunter is in reach.
    if (this.t < e.tauntUntil && e.tauntBy >= 0) {
      const tb = this.ents[e.tauntBy];
      if (tb.alive && hexDistance(e.hex, tb.hex) <= e.range) return tb;
    }
    // Sticky targeting: keep the current target while it is alive and in range. If it steps out of range,
    // hold on to it (no attacks on anyone else) for a short grace window before picking a new target.
    const cur = e.targetId >= 0 ? this.ents[e.targetId] : null;
    if (cur && cur.alive && cur.team !== e.team) {
      if (hexDistance(e.hex, cur.hex) <= e.range) {
        e.targetLostAt = NO_TIME;
        return cur;
      }
      if (e.targetLostAt === NO_TIME) e.targetLostAt = this.t;
      if (this.t - e.targetLostAt < this.cfg.combat.retargetGraceMs) return null;
    }
    e.targetLostAt = NO_TIME;
    let eligible = this.ents.filter((o) => o.alive && o.team !== e.team && hexDistance(e.hex, o.hex) <= e.range);
    if (eligible.length === 0) return null;
    // Dark 2: Dark units prioritise marked enemies in range.
    if (e.element === 'Dark' && team.darkTier >= 1) {
      const marked = eligible.filter((o) => this.t < o.markUntil);
      if (marked.length) eligible = marked;
    }
    const pr = this.cfg.traits.classTargetPriority;
    const prio = (o: Ent): number => (o.statue ? pr.Tank : pr[o.cls!]);
    eligible.sort((a, b) => {
      const d = hexDistance(e.hex, a.hex) - hexDistance(e.hex, b.hex);
      if (d) return d;
      const p = prio(a) - prio(b);
      if (p) return p;
      if (a.id === e.targetId) return -1;
      if (b.id === e.targetId) return 1;
      return a.id - b.id;
    });
    return eligible[0];
  }

  private basicAttack(e: Ent, target: Ent): void {
    const team = this.teams[e.team];
    e.attackCount += 1;
    const shieldedBefore = this.shieldTotal(target) > 0;
    const ba = e.def!.basicAttack;
    const ab = e.def!.ability;
    const kit = ab.kit;
    const dtype: DamageType = ba?.damageType ?? 'physical';
    const ap = this.stat(e, 'attackPower');
    // Splash targets are fixed before the main hit lands.
    const splash = ba?.splashAdjacentPct
      ? this.ents.filter((o) => o.alive && o.team !== e.team && o !== target && hexDistance(o.hex, target.hex) === 1)
      : [];
    this.fx({ kind: 'attack', src: e.id, tgt: target.id, ranged: e.range > 1, dmg: dtype, splash: splash.map((o) => o.id) });
    let raw = ap;
    // Wind Slayer: the enhanced attack held after a retreat.
    if (kit === 'windSlayer' && e.ks.charged) {
      e.ks.charged = false;
      raw += this.kitFlat(e, 'flat') + this.kp(e, 'apRatio') * ap;
      this.fx({ kind: 'bolt', src: e.id, tgt: target.id, style: 'gust' });
    }
    const armorPen = kit === 'windBruiser' ? this.kp(e, 'armorPen') : 0;
    this.dealDamage(e, target, raw, dtype, { direct: true, basic: true, armorPen });
    for (const o of splash) this.dealDamage(e, o, ap * ba!.splashAdjacentPct!, dtype, { direct: true, basic: true });
    if (kit === 'windBruiser') e.ks.hitStacks = Math.min(this.kp(e, 'maxStacks'), e.ks.hitStacks + 1);
    const hit = [target, ...splash];
    // Fire: designated Ignite hits (content cadence, or an active buff such as Infused).
    const n = ba?.igniteEveryN ?? 0;
    const buffIgnite = e.buffs.some((b) => b.igniteOnAttack && b.until > this.t);
    if (((n > 0 && e.attackCount % n === 0) || buffIgnite) && target.alive) this.addIgnite(e, target);
    // On-hit effects for every enemy hit (target and splash).
    if (ba?.onHitEffects?.length) this.fx({ kind: 'proc', src: e.id, tgt: target.id, label: e.def!.ability.label ?? '' });
    if (ba?.onHitEffects?.length) for (const o of hit) if (o.alive) this.applyEffects(e, TRIGGER_AB, ba.onHitEffects, o.id, 1, undefined);
    // Slayer: bonus true damage % of target Max Health, once per enemy per attack.
    this.slayerBonus(e, target, shieldedBefore);
    // Electric Slayer: ricochets (each enemy hit gets the Slayer bonus once).
    if (kit === 'electricSlayer') this.ricochet(e, target, new Set(hit.map((o) => o.id)), ap);
    // Ice Slayer: every Nth attack throws an ice spear.
    if (kit === 'iceSlayer' && e.attackCount % this.kp(e, 'everyN') === 0 && target.alive) {
      this.fx({ kind: 'bolt', src: e.id, tgt: target.id, style: 'spear' });
      this.fx({ kind: 'cast', src: e.id, tgt: target.id, label: ab.label ?? ab.id, twice: false });
      e.castCount += 1;
      this.kitDamage(e, target, this.kitFlat(e, 'flat') + this.kp(e, 'maxHpPct') * target.maxHp, 'magic');
      this.chillFor(e, target, this.kp(e, 'chillMs'));
    }
    // Passive every-Nth-attack effects.
    if (ab.kind === 'passive' && ab.onEveryNthAttack && e.attackCount % ab.onEveryNthAttack.n === 0) {
      this.fx({ kind: 'cast', src: e.id, tgt: target.id, label: ab.label ?? ab.id, twice: false });
      this.applyEffects(e, ab, ab.onEveryNthAttack.effects, target.id, 1, undefined);
      e.castCount += 1;
    }
    void team;
  }

  /** Slayer trait: bonus true damage equal to a % of the target's Max Health. */
  private slayerBonus(e: Ent, target: Ent, shieldedBefore: boolean): void {
    const tc = this.cfg.traits;
    const team = this.teams[e.team];
    if (e.cls !== 'Slayer' || team.tiers.Slayer < 0 || !target.alive) return;
    const tier = team.tiers.Slayer;
    const top = tier === tc.Slayer.thresholds.length - 1;
    const pct = top && shieldedBefore ? tc.Slayer.shieldedPctAtTop : tc.Slayer.pctMaxHp[tier];
    this.dealDamage(e, target, target.maxHp * pct, 'true', { direct: true, noAmp: true });
  }

  /** Electric Slayer ricochet chain from the primary target. */
  private ricochet(e: Ent, primary: Ent, hitIds: Set<number>, ap: number): void {
    const team = this.teams[e.team];
    const thunder = team.thunderStruck;
    if (thunder) e.ks.attacksSinceThunder += 1;
    const range = this.kp(e, 'bounceRange');
    const next = (from: Ent): Ent | undefined =>
      this.ents
        .filter((o) => o.alive && o.team !== e.team && !o.statue && !hitIds.has(o.id) && hexDistance(o.hex, from.hex) <= range)
        .sort((a, b) => hexDistance(a.hex, from.hex) - hexDistance(b.hex, from.hex) || a.id - b.id)[0];
    const bounce = (from: Ent, to: Ent, pct: number): void => {
      hitIds.add(to.id);
      this.fx({ kind: 'bolt', src: from.id, tgt: to.id, style: 'lightning' });
      const shielded = this.shieldTotal(to) > 0;
      this.dealDamage(e, to, ap * pct, 'physical', { direct: true, basic: true });
      this.slayerBonus(e, to, shielded);
    };
    const second = next(primary);
    if (!second) return;
    bounce(primary, second, this.kp(e, thunder ? 'thunderPct' : 'pct'));
    if (thunder && e.ks.attacksSinceThunder % 2 === 0) {
      const third = next(second);
      if (third) bounce(second, third, this.kp(e, 'bouncePct'));
    }
  }

  // ---------------------------------------------------------------- abilities

  private pickAbilityTarget(e: Ent, ab: AbilityDef): number | undefined {
    const reach = ab.reach ?? e.range;
    const tg = ab.targeting ?? 'currentTarget';
    if (tg === 'bestAreaHex') e.abilityHex = null;
    if (tg === 'self' || tg === 'allAllies') return e.id;
    const enemies = this.ents.filter((o) => o.alive && o.team !== e.team);
    if (tg === 'allEnemies') return enemies.length ? enemies[0].id : undefined;
    const inReach = enemies.filter((o) => hexDistance(e.hex, o.hex) <= reach);
    const byDist = (a: Ent, b: Ent): number => hexDistance(e.hex, a.hex) - hexDistance(e.hex, b.hex) || a.id - b.id;
    switch (tg) {
      case 'currentTarget': {
        const basic = this.acquireBasicTarget(e);
        if (basic && hexDistance(e.hex, basic.hex) <= reach) return basic.id;
        return inReach.sort(byDist)[0]?.id;
      }
      case 'nearestEnemy':
        return inReach.sort(byDist)[0]?.id;
      case 'farthestEnemy':
        return inReach.sort((a, b) => -byDist(a, b) || a.id - b.id)[0]?.id;
      case 'lowestCurrentHealthEnemy':
        return inReach.filter((o) => !o.statue).sort((a, b) => a.hp - b.hp || a.id - b.id)[0]?.id;
      case 'bestAreaHex': {
        const r = ab.areaRadius ?? 1;
        const units = enemies.filter((o) => !o.statue);
        let best: { hex: Hex; n: number; d: number } | null = null;
        for (let row = 0; row < this.cfg.board.rows; row++)
          for (let col = 0; col < this.cfg.board.cols; col++) {
            const h = { col, row };
            const d = hexDistance(e.hex, h);
            if (d > reach) continue;
            const n = units.filter((o) => hexDistance(h, o.hex) <= r).length;
            // Most enemies; ties: closer to the caster, then lower row, then lower column.
            if (n > 0 && (!best || n > best.n || (n === best.n && d < best.d))) best = { hex: h, n, d };
          }
        if (!best) return undefined;
        e.abilityHex = best.hex;
        const c = best.hex;
        return units.filter((o) => hexDistance(c, o.hex) <= r).sort((a, b) => hexDistance(c, a.hex) - hexDistance(c, b.hex) || a.id - b.id)[0].id;
      }
      case 'lowestHealthEnemy':
        return inReach.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id)[0]?.id;
      case 'highestHealthEnemy':
        return inReach.sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp || a.id - b.id)[0]?.id;
      case 'lowestHealthAlly': {
        const allies = this.ents.filter((o) => o.alive && o.team === e.team && !o.statue && hexDistance(e.hex, o.hex) <= reach);
        return allies.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id)[0]?.id;
      }
    }
    return undefined;
  }

  private resolveAbility(e: Ent, ab: AbilityDef, targetId: number): void {
    const tc = this.cfg.traits;
    const team = this.teams[e.team];
    let effects = ab.effects;
    if (e.element === 'Electric' && team.thunderStruck && ab.electricEnhancedEffects) effects = ab.electricEnhancedEffects;
    e.castCount += 1;
    const waterTier = e.element === 'Water' && !ab.kit ? team.tiers.Water : -1;
    this.fx({ kind: 'cast', src: e.id, tgt: targetId, label: ab.label ?? ab.id, twice: waterTier >= 0 });
    if (ab.kit) {
      const enhanced = e.element === 'Electric' && team.thunderStruck;
      this.emit('cast', e.team, `${e.uid} casts ${ab.label ?? ab.id}${enhanced ? ' (after Thunder)' : ''}`);
      this.kitCast(e, ab.kit, targetId);
    } else if (waterTier >= 0) {
      const eff = tc.Water.effectiveness[waterTier];
      const pairId = this.pairSeq++;
      this.emit('cast', e.team, `${e.uid} casts ${ab.label ?? ab.id} twice (Water ${waterTier + 1}, ${Math.round(eff * 100)}% each)`);
      this.applyEffects(e, ab, effects, targetId, eff, pairId);
      if (e.alive) {
        const repeatTarget = this.ents[targetId]?.alive ? targetId : (this.pickAbilityTarget(e, ab) ?? targetId);
        this.applyEffects(e, ab, ab.waterRepeatEffects ?? effects, repeatTarget, eff, pairId);
      }
    } else {
      this.emit('cast', e.team, `${e.uid} casts ${ab.label ?? ab.id}${effects !== ab.effects ? ' (Electric enhanced)' : ''}`);
      this.applyEffects(e, ab, effects, targetId, 1, undefined);
    }
    // Cooldown (shared by both Water casts).
    if (ab.activeDurationMs && ab.activeDurationMs > 0) {
      e.activeUntil = this.t + ab.activeDurationMs;
      if (ab.cooldownAfterActiveEnds) {
        e.pendingCooldownAfterActive = true;
        e.cooldownReadyAt = Infinity;
        return;
      }
    }
    e.cooldownReadyAt = this.t + this.repeatCooldown(e);
  }

  private applyEffects(e: Ent, ab: AbilityDef, effects: EffectDef[], targetId: number, eff: number, pairId: number | undefined, _fromZone = false): void {
    const tc = this.cfg.traits;
    const team = this.teams[e.team];
    const primary = this.ents[targetId];
    const isIce = e.element === 'Ice' && team.iceTier >= 0;
    const tg = ab.targeting ?? 'currentTarget';
    for (const fx of effects) {
      if (!e.alive && fx.type !== 'damage' && fx.type !== 'healReduction') continue;
      const enemyTargets = (area?: { radius: number; center?: 'target' | 'self' }): Ent[] => {
        if (tg === 'allEnemies') return this.ents.filter((o) => o.alive && o.team !== e.team);
        if (!area) return primary && primary.alive && primary.team !== e.team ? [primary] : [];
        const c = area.center === 'self' ? e.hex : (primary?.hex ?? e.hex);
        return this.ents.filter((o) => o.alive && o.team !== e.team && hexDistance(c, o.hex) <= area.radius);
      };
      const allyTargets = (who: 'target' | 'self' | undefined, area?: { radius: number; center?: 'target' | 'self' }): Ent[] => {
        if (tg === 'allAllies') return this.ents.filter((o) => o.alive && o.team === e.team && !o.statue);
        if (area) {
          const c = area.center === 'target' && primary ? primary.hex : e.hex;
          return this.ents.filter((o) => o.alive && o.team === e.team && !o.statue && hexDistance(c, o.hex) <= area.radius);
        }
        if (who === 'self' || !primary || primary.team !== e.team) return [e];
        return primary.alive ? [primary] : [];
      };
      switch (fx.type) {
        case 'damage': {
          for (const o of enemyTargets(fx.area)) {
            const raw = this.scaled(e, o, fx) * eff;
            this.dealDamage(e, o, raw, fx.damageType, { direct: true, ability: true });
            if (fx.appliesIgnite && o.alive) this.addIgnite(e, o);
            if (isIce && team.iceTier >= tc.Ice.damageAppliesChillAtTier && o.alive) this.applyChill(e, o, eff);
          }
          break;
        }
        case 'heal':
          for (const o of allyTargets(fx.who, fx.area)) this.heal(e, o, this.scaled(e, o, fx) * eff);
          break;
        case 'shield':
          for (const o of allyTargets(fx.who, fx.area)) {
            const sh = this.addShield(e, o, this.scaled(e, o, fx) * eff, fx.durationMs * eff, pairId);
            if (sh && fx.onDamaged) sh.onDamaged = fx.onDamaged;
            if (sh && fx.endsActiveWindow) o.linkedShield = sh;
          }
          break;
        case 'healReduction':
          for (const o of enemyTargets(fx.area)) {
            o.healReductionUntil = this.t + fx.durationMs * eff;
            o.healReductionPct = fx.pct;
            this.fx({ kind: 'status', tgt: o.id, status: 'healCut', ms: fx.durationMs * eff });
          }
          break;
        case 'repeat': {
          if (!primary || !primary.alive) break;
          for (let i = 0; i < fx.count; i++) {
            if (i === 0) this.applyEffects(e, TRIGGER_AB, fx.effects, primary.id, eff, pairId);
            else e.scheduled.push({ at: this.t + i * fx.intervalMs, targetId: primary.id, effects: fx.effects, eff, pairId });
          }
          e.channelUntil = Math.max(e.channelUntil, this.t + (fx.count - 1) * fx.intervalMs);
          break;
        }
        case 'zone': {
          const center = e.abilityHex ?? primary?.hex ?? e.hex;
          const z: Zone = { team: e.team, srcId: e.id, center: { ...center }, radius: fx.radius, remaining: fx.hits, intervalMs: fx.intervalMs, nextAt: this.t + fx.intervalMs, effects: fx.effects };
          this.fx({ kind: 'zone', src: e.id, center: z.center, radius: z.radius, ms: fx.hits * fx.intervalMs });
          this.zoneHit(z);
          if (z.remaining > 0) this.zones.push(z);
          this.emit('zone', e.team, `${e.uid} places a zone at ${center.col},${center.row}`);
          break;
        }
        case 'status':
          for (const o of enemyTargets(fx.area)) {
            if (fx.status === 'stun') this.applyStun(o, fx.durationMs * eff);
            else {
              o.rootUntil = Math.max(o.rootUntil, this.t + fx.durationMs * eff);
              this.fx({ kind: 'status', tgt: o.id, status: 'root', ms: fx.durationMs * eff });
            }
            if (isIce) this.applyChill(e, o, eff);
          }
          break;
        case 'taunt':
          for (const o of enemyTargets(fx.area)) {
            this.applyTaunt(o, e, fx.durationMs * eff);
            if (isIce) this.applyChill(e, o, eff);
          }
          break;
        case 'knockback':
          if (primary && primary.alive && primary.team !== e.team) {
            this.knockback(e, primary, fx.distance);
            if (isIce) this.applyChill(e, primary, eff);
          }
          break;
        case 'dash':
          if (primary && this.t >= e.rootUntil) this.dash(e, primary, fx.to);
          if (primary && primary.team !== e.team) this.lockTarget(e, primary);
          break;
        case 'buff': {
          const targets = fx.area ? allyTargets(undefined, fx.area) : fx.who === 'target' && primary ? [primary] : [e];
          // Level-scaled part, e.g. Infused: (33 + 2 * Unit Level)% Attack Speed.
          let mods = fx.modifiers;
          if (fx.levelPercent) {
            const percent = { ...(mods.percent ?? {}) };
            for (const [k, v] of Object.entries(fx.levelPercent) as [StatName, number][]) percent[k] = (percent[k] ?? 0) + v * e.level;
            mods = { ...mods, percent };
          }
          for (const o of targets) {
            const existing = pairId !== undefined ? o.buffs.find((b) => b.pairId === pairId) : undefined;
            const until = this.t + fx.durationMs * eff;
            this.fx({ kind: 'buff', tgt: o.id, ms: fx.durationMs * eff, ignite: !!fx.igniteOnAttack });
            if (existing) existing.until = Math.max(existing.until, until);
            else o.buffs.push({ mods, until, pairId, igniteOnAttack: fx.igniteOnAttack });
          }
          break;
        }
      }
    }
  }

  private scaled(src: Ent, target: Ent, v: ScaledValue): number {
    let flat = (v.flat ?? 0) * levelMultiplier(src.level);
    if (v.maxHealthPct) {
      const p = v.maxHealthPct;
      flat += (src.maxHp * (p.base + (p.armorRatio ?? 0) * this.stat(src, 'armor') + (p.magicResistRatio ?? 0) * this.stat(src, 'magicResist'))) / 100;
    }
    const statOwner = v.statOf === 'target' ? target : src;
    const stat = v.ratio ? this.readScalingStat(statOwner, v.stat ?? 'magicPower') : 0;
    return flat + (v.ratio ?? 0) * stat;
  }

  private readScalingStat(e: Ent, s: NonNullable<ScaledValue['stat']>): number {
    switch (s) {
      case 'maxHealth':
        return e.maxHp;
      case 'armor':
        return this.stat(e, 'armor');
      case 'magicResist':
        return this.stat(e, 'magicResist');
      case 'attackPower':
        return this.stat(e, 'attackPower');
      case 'magicPower':
        return this.stat(e, 'magicPower');
    }
  }

  // ---------------------------------------------------------------- stats

  private buffSum(e: Ent, kind: 'flat' | 'percent', s: StatName): number {
    let v = 0;
    for (const b of e.buffs) if (b.until > this.t) v += statMod(b.mods, kind, s);
    return v;
  }

  private stat(e: Ent, s: 'attackPower' | 'magicPower' | 'armor' | 'magicResist'): number {
    let base = e[s] + this.buffSum(e, 'flat', s);
    // Electric Tank: bonus Armor and Magic Resist while shielded.
    if ((s === 'armor' || s === 'magicResist') && e.def?.ability.kit === 'electricTank' && this.shieldTotal(e) > 0)
      base += this.kp(e, s === 'armor' ? 'shieldedArmor' : 'shieldedMr');
    base *= 1 + this.buffSum(e, 'percent', s);
    if (s === 'magicResist') {
      const team = this.teams[e.team];
      if (team.metalTier >= 0) base += this.cfg.traits.Metal.magicResist[team.metalTier];
    }
    // Shred can't push Armor or Magic Resist below 0.
    return s === 'armor' || s === 'magicResist' ? Math.max(0, base) : base;
  }

  private attackSpeed(e: Ent): number {
    const tc = this.cfg.traits;
    const team = this.teams[e.team];
    let bonus = statMod(e.mods, 'percent', 'attackSpeed') + this.buffSum(e, 'percent', 'attackSpeed');
    if (team.tiers.Wind >= 0 && team.windStacks > 0) {
      const per = tc.Wind.attackSpeedPerStack[team.tiers.Wind] * team.windStacks;
      bonus += e.element === 'Wind' ? per : per * tc.Wind.otherAllyShare;
    }
    let as = e.attackSpeed * (1 + bonus);
    if (this.t < e.chillUntil) {
      const iceTeam = this.teams[1 - e.team];
      as *= 1 - tc.Ice.attackSpeedSlow[Math.max(0, iceTeam.iceTier)];
    }
    return Math.max(0.05, as);
  }

  private repeatCooldown(e: Ent): number {
    const tc = this.cfg.traits;
    const team = this.teams[e.team];
    let wind = 0;
    if (team.tiers.Wind >= 0 && team.windStacks > 0) {
      const per = tc.Wind.cdrPerStack[team.tiers.Wind] * team.windStacks;
      wind = e.element === 'Wind' ? per : per * tc.Wind.otherAllyShare;
    }
    const caster = e.cls === 'Caster' && team.tiers.Caster >= 0 ? tc.Caster.repeatCdr[team.tiers.Caster] : 0;
    const other = statMod(e.mods, 'flat', 'cooldownReduction') + this.buffSum(e, 'flat', 'cooldownReduction');
    return repeatCooldownMs(e.def!.cooldownMs, wind, caster, other);
  }

  private lifesteal(e: Ent, target: Ent): number {
    const tc = this.cfg.traits;
    const team = this.teams[e.team];
    let ls = statMod(e.mods, 'flat', 'lifesteal') + this.buffSum(e, 'flat', 'lifesteal');
    const bt = team.tiers.Bruiser;
    if (bt >= 0) {
      if (e.cls === 'Bruiser') {
        let b = tc.Bruiser.lifesteal[bt];
        if (bt >= tc.Bruiser.lowHpLifestealBonusAtTier && e.hp < e.maxHp / 2) b *= tc.Bruiser.lowHpLifestealMult;
        ls += b;
      } else ls += tc.Bruiser.allyLifesteal[bt];
    }
    if (e.element === 'Dark' && team.darkTier >= 0) {
      ls += tc.Dark.lifesteal;
      if (team.darkTier >= 2 && this.t < target.markUntil) ls += tc.Dark.markedLifestealBonus;
    }
    return ls;
  }

  private shieldTotal(e: Ent): number {
    let s = 0;
    for (const sh of e.shields) if (sh.expiresAt > this.t) s += sh.amount;
    return s;
  }

  // ---------------------------------------------------------------- damage, healing, shields

  private dealDamage(
    src: Ent | null,
    tgt: Ent,
    raw: number,
    type: DamageType,
    o: { direct: boolean; basic?: boolean; ability?: boolean; noAmp?: boolean; ignite?: boolean; armorPen?: number },
  ): number {
    if (!tgt.alive || raw <= 0) return 0;
    if (this.t < tgt.immuneUntil) return 0;
    const tc = this.cfg.traits;
    const tgtTeam = this.teams[tgt.team];
    let dmg = raw;
    // 1. Amplification (additive): Champion, Magma, Light, Assassin, item modifiers.
    if (src && !o.noAmp && !src.statue) {
      const srcTeam = this.teams[src.team];
      let amp = src.staticAmp + statMod(src.mods, 'flat', 'damageAmp') + this.buffSum(src, 'flat', 'damageAmp');
      if (this.t < src.lightAmpUntil && srcTeam.lightTier >= 0) amp += tc.Light.amp[srcTeam.lightTier];
      if (src.cls === 'Assassin' && srcTeam.tiers.Assassin >= 0 && o.direct) {
        const at = srcTeam.tiers.Assassin;
        if (tgt.hp / tgt.maxHp < tc.Assassin.belowHp[at]) amp += tc.Assassin.amp[at];
      }
      dmg *= 1 + amp;
      // 2. Chill reduces physical damage dealt.
      if (type === 'physical' && this.t < src.chillUntil) {
        const iceTeam = this.teams[1 - src.team];
        dmg *= 1 - tc.Ice.physicalReduction[Math.max(0, iceTeam.iceTier)];
      }
    }
    const preMitigation = dmg;
    // 3. Armor / Magic Resist.
    if (type === 'physical') dmg *= 100 / (this.stat(tgt, 'armor') * (1 - (o.armorPen ?? 0)) + 100);
    else if (type === 'magic') {
      dmg *= 100 / (this.stat(tgt, 'magicResist') + 100);
    }
    // 4. Tank Damage Reduction (multiplicative, physical and magic only; highest source applies).
    if (type !== 'true' && !tgt.statue && tgtTeam.tiers.Tank >= 0) {
      const tt = tgtTeam.tiers.Tank;
      let dr = 0;
      if (tgt.cls === 'Tank') dr = tc.Tank.dr[tt];
      else if (this.ents.some((a) => a.alive && a.team === tgt.team && a.cls === 'Tank' && hexDistance(a.hex, tgt.hex) === 1))
        dr = tc.Tank.adjacentDr[tt];
      dmg *= 1 - dr;
    }
    // Metal: track magic damage prevented by this unit's own Magic Resist.
    if (type === 'magic' && tgt.element === 'Metal' && tgtTeam.metalActive) {
      const mr = this.stat(tgt, 'magicResist');
      const prevented = preMitigation - (preMitigation * 100) / (mr + 100);
      this.metalPrevention(tgt, prevented);
    }
    // 5. Shields absorb first (soonest-expiring first), then Health.
    const reactive = dmg > 0 ? tgt.shields.filter((sh) => sh.onDamaged && sh.amount > 0 && sh.expiresAt > this.t) : [];
    let remaining = dmg;
    let absorbed = 0;
    tgt.shields.sort((a, b) => a.expiresAt - b.expiresAt);
    for (const sh of tgt.shields) {
      if (remaining <= 0) break;
      if (sh.expiresAt <= this.t) continue;
      const take = Math.min(sh.amount, remaining);
      sh.amount -= take;
      remaining -= take;
      absorbed += take;
    }
    let hpLost = 0;
    let died = false;
    if (remaining > 0) {
      if (remaining >= tgt.hp) {
        // Lethal hit: Dark 6 survival.
        const tt = tgtTeam;
        if (tgt.element === 'Dark' && tt.darkTier >= 5 && !tgt.darkSurviveUsed) {
          tgt.darkSurviveUsed = true;
          const newHp = tgt.maxHp * tc.Dark.surviveHpPct;
          hpLost = Math.max(0, tgt.hp - newHp);
          tgt.hp = newHp;
          this.emit('survive', tgt.team, `${tgt.uid} survives a lethal hit (Dark)`);
        } else {
          hpLost = tgt.hp; // overkill excluded
          tgt.hp = 0;
          died = true;
        }
      } else {
        hpLost = remaining;
        tgt.hp -= remaining;
      }
    }
    const applied = absorbed + hpLost;
    if (src) src.damageDealt += applied;
    if (applied > 0)
      this.fx({ kind: 'hit', src: src?.id ?? -1, tgt: tgt.id, amount: applied, absorbed, dmg: type, tag: o.ignite ? 'ignite' : o.basic ? 'basic' : o.ability ? 'ability' : 'other' });
    // Reactive shields (e.g. Fire Tank waves): taking damage while shielded, including the breaking hit.
    for (const sh of reactive) {
      if (this.t >= (sh.nextReactAt ?? -Infinity) && (tgt.alive || died)) {
        sh.nextReactAt = this.t + sh.onDamaged!.internalCooldownMs;
        if (!died) {
          const area = sh.onDamaged!.effects.find((x) => 'area' in x && x.area) as { area?: { radius: number } } | undefined;
          this.fx({ kind: 'wave', src: tgt.id, radius: area?.area?.radius ?? 1 });
        }
        if (!died) this.applyEffects(tgt, { ...TRIGGER_AB, targeting: 'self' }, sh.onDamaged!.effects, tgt.id, 1, undefined);
      }
    }
    // 6. Lifesteal (post-mitigation, includes shield damage, excludes overkill).
    if (src && !src.statue && src.alive && applied > 0) {
      const ls = this.lifesteal(src, tgt);
      if (ls > 0) this.heal(src, src, applied * ls, { lifesteal: true });
    }
    if (died) {
      this.kill(tgt, src, false);
      return applied;
    }
    // 7. Dark direct-hit effects: mark, then execute.
    if (src && o.direct && src.element === 'Dark' && tgt.alive && !tgt.statue) {
      const st = this.teams[src.team];
      if (st.darkTier >= 1 && tgt.hp / tgt.maxHp < tc.Dark.markBelowHp) tgt.markUntil = this.t + tc.Dark.markMs;
      if (st.darkTier >= 3) {
        const threshold = st.darkTier >= 6 ? tc.Dark.execute[1] : tc.Dark.execute[0];
        if (tgt.hp / tgt.maxHp < threshold) {
          this.emit('execute', src.team, `${src.uid} executes ${tgt.uid}`);
          tgt.hp = 0;
          this.kill(tgt, src, true);
        }
      }
    }
    return applied;
  }

  private kill(tgt: Ent, src: Ent | null, execution: boolean): void {
    const tc = this.cfg.traits;
    tgt.alive = false;
    tgt.cast = null;
    this.occ.delete(hexKey(tgt.hex));
    this.fx({ kind: 'death', tgt: tgt.id, execute: execution, at: { ...tgt.hex } });
    this.emit('death', tgt.team, `${tgt.uid} ${execution ? 'executed' : 'dies'}${src ? ` (by ${src.uid})` : ''}`);
    const srcTeam = src ? this.teams[src.team] : null;
    // Dark: first kill adds a point; kills refund cooldown.
    if (src && srcTeam && src.element === 'Dark' && !tgt.statue) {
      if (!src.darkKilled) {
        src.darkKilled = true;
        srcTeam.darkKills += 1;
        const before = srcTeam.darkTier;
        srcTeam.darkTier = tierFor(srcTeam.darkUnits + srcTeam.darkKills, tc.Dark.thresholds);
        if (srcTeam.darkTier !== before) this.emit('tier', src.team, `Dark tier ${before + 1} -> ${srcTeam.darkTier + 1}`);
      }
      if (srcTeam.darkTier >= 4 && src.castCount > 0 && Number.isFinite(src.cooldownReadyAt)) {
        const refund = srcTeam.darkTier >= 7 ? tc.Dark.cdRefund[1] : tc.Dark.cdRefund[0];
        const rem = Math.max(0, src.cooldownReadyAt - this.t);
        src.cooldownReadyAt = this.t + rem * (1 - refund);
      }
    }
    // Fire 8/10: pass Ignite stacks to the nearest living enemy (tgt's ally) within range.
    if (tgt.ignite && tgt.ignite.sources.length) {
      const fireTeam = this.teams[1 - tgt.team];
      const ft = fireTeam.tiers.Fire;
      const pass = ft >= 0 ? tc.Fire.spreadStacks[ft] : 0;
      if (pass > 0) {
        const near = this.ents
          .filter((o) => o.alive && o.team === tgt.team && hexDistance(o.hex, tgt.hex) <= tc.Fire.spreadRange)
          .sort((a, b) => hexDistance(a.hex, tgt.hex) - hexDistance(b.hex, tgt.hex) || a.id - b.id)[0];
        if (near) {
          // Newest stacks pass first; each keeps its original source for attribution.
          const moving = tgt.ignite.sources.slice(-pass);
          for (const s of moving) this.addIgnite(this.ents[s], near);
          this.emit('ignite', fireTeam.idx, `${moving.length} Ignite stacks spread from ${tgt.uid} to ${near.uid}`);
        }
      }
    }
    tgt.ignite = null;
    // Earth statue death explosion.
    if (tgt.statue) {
      const dmg = tc.Earth.deathDamage[tgt.statueTier];
      for (const o of this.ents) {
        if (o.alive && o.team !== tgt.team && hexDistance(o.hex, tgt.hex) === 1) {
          this.dealDamage(tgt, o, dmg, 'physical', { direct: false, noAmp: true });
        }
      }
    }
    // Ice Tank: explode on death.
    if (tgt.def?.ability.kit === 'iceTank' && !tgt.def.placeholder) this.iceTankExplosion(tgt);
  }

  private heal(src: Ent, tgt: Ent, amount: number, o: { regen?: boolean; lifesteal?: boolean } = {}): number {
    if (!tgt.alive || amount <= 0 || tgt.statue) return 0;
    const tc = this.cfg.traits;
    const team = this.teams[tgt.team];
    let mult = 1;
    if (team.tiers.Nature >= 3) mult += tc.Nature.healingReceived;
    if (tgt.element === 'Light' && team.lightTier >= 0) mult += tc.Light.healShieldBonus[team.lightTier];
    if (this.t < tgt.healReductionUntil) mult *= 1 - tgt.healReductionPct;
    const eff = Math.min(amount * mult, tgt.maxHp - tgt.hp);
    if (eff <= 0) return 0;
    tgt.hp += eff;
    src.healingDone += eff;
    if (!o.regen) this.fx({ kind: 'heal', tgt: tgt.id, amount: eff });
    this.lightTrigger(tgt);
    return eff;
  }

  private addShield(src: Ent, tgt: Ent, amount: number, durationMs: number, pairId?: number): Shield | null {
    if (!tgt.alive || amount <= 0 || tgt.statue) return null;
    const tc = this.cfg.traits;
    const team = this.teams[tgt.team];
    let amt = amount;
    if (tgt.element === 'Light' && team.lightTier >= 0) amt *= 1 + tc.Light.healShieldBonus[team.lightTier];
    const expiresAt = this.t + durationMs;
    // Water pair: keep the larger remaining shield from the two casts.
    const existing = pairId !== undefined ? tgt.shields.find((s) => s.pairId === pairId) : undefined;
    let sh: Shield;
    if (existing) {
      if (amt > existing.amount) {
        existing.amount = amt;
        existing.expiresAt = expiresAt;
      }
      sh = existing;
    } else {
      sh = { amount: amt, expiresAt, pairId };
      tgt.shields.push(sh);
    }
    this.fx({ kind: 'shield', tgt: tgt.id, amount: amt, ms: durationMs });
    this.lightTrigger(tgt);
    return sh;
  }

  private lightTrigger(e: Ent): void {
    if (e.element !== 'Light') return;
    const tc = this.cfg.traits;
    const team = this.teams[e.team];
    if (team.lightTier < 0) return;
    if (!team.lightTriggered.has(e.id)) {
      team.lightTriggered.add(e.id);
      const before = team.lightTier;
      team.lightTier = Math.min(tc.Light.thresholds.length - 1, Math.max(1, team.lightTriggered.size) - 1);
      if (before !== team.lightTier) this.emit('tier', team.idx, `Light tier ${before + 1} -> ${team.lightTier + 1}`);
    }
    e.lightAmpUntil = this.t + tc.Light.ampMs;
  }

  private metalPrevention(e: Ent, prevented: number): void {
    const tc = this.cfg.traits;
    const team = this.teams[e.team];
    e.metalProgress += prevented;
    const step = e.maxHp * tc.Metal.preventionPctMaxHp;
    // Each threshold crossed by one hit is processed separately, in order.
    while (step > 0 && e.metalProgress >= step) {
      e.metalProgress -= step;
      team.metalPoints += 1;
      const before = team.metalTier;
      team.metalTier = Math.max(0, tierFor(team.metalPoints, tc.Metal.pointThresholds));
      if (before !== team.metalTier) this.emit('tier', team.idx, `Metal tier ${before + 1} -> ${team.metalTier + 1}`);
      if (e.castCount > 0 && Number.isFinite(e.cooldownReadyAt)) {
        e.cooldownReadyAt = Math.max(this.t, e.cooldownReadyAt - tc.Metal.cooldownRefundMs[team.metalTier]);
      }
    }
  }

  // ---------------------------------------------------------------- statuses

  private applyStun(e: Ent, ms: number): void {
    if (!e.alive || e.statue) return;
    e.stunUntil = Math.max(e.stunUntil, this.t + ms);
    this.fx({ kind: 'status', tgt: e.id, status: 'stun', ms });
  }

  private applyTaunt(e: Ent, by: Ent, ms: number): void {
    if (!e.alive || e.statue) return;
    e.tauntBy = by.id;
    e.tauntUntil = Math.max(this.t < e.tauntUntil && e.tauntBy === by.id ? e.tauntUntil : 0, this.t + ms);
    this.fx({ kind: 'status', tgt: e.id, status: 'taunt', ms });
  }

  /** Chill with the Ice team's current tier duration. */
  private applyChill(src: Ent, e: Ent, eff: number): void {
    const team = this.teams[src.team];
    this.chillFor(src, e, this.cfg.traits.Ice.chillMs[Math.max(0, team.iceTier)] * eff);
  }

  /** Chill for an exact duration; reapplying keeps the longer remaining time. */
  private chillFor(src: Ent, e: Ent, ms: number): void {
    if (!e.alive || e.statue) return;
    e.chillUntil = Math.max(e.chillUntil, this.t + ms);
    this.fx({ kind: 'status', tgt: e.id, status: 'chill', ms });
    this.updateIceTier(this.teams[src.team]);
  }

  private updateIceTier(team: Team): void {
    if (team.iceUnits <= 0) return;
    const tc = this.cfg.traits;
    const chilled = this.ents.filter((o) => o.team !== team.idx && o.alive && !o.statue && this.t < o.chillUntil).length;
    let tier = 0;
    for (let n = 2; n <= tc.Ice.thresholds.length; n++) if (team.iceUnits >= n && chilled >= n) tier = n - 1;
    if (tier !== team.iceTier) {
      this.emit('tier', team.idx, `Ice tier ${team.iceTier + 1} -> ${tier + 1} (${chilled} chilled)`);
      team.iceTier = tier;
    }
  }

  private addIgnite(src: Ent, tgt: Ent): void {
    if (!tgt.alive) return;
    const tc = this.cfg.traits;
    const ft = this.teams[src.team].tiers.Fire;
    if (ft < 0) return;
    const cap = tc.Fire.maxStacks[ft];
    if (!tgt.ignite) tgt.ignite = { sources: [], expiresAt: 0, nextTickAt: this.t + tc.Fire.tickMs };
    if (tgt.ignite.sources.length < cap) tgt.ignite.sources.push(src.id);
    tgt.ignite.expiresAt = this.t + tc.Fire.durationMs;
    this.fx({ kind: 'ignite', tgt: tgt.id, stacks: tgt.ignite.sources.length });
  }

  // ---------------------------------------------------------------- movement (abilities only)

  private moveTo(e: Ent, h: Hex): void {
    e.move = null;
    this.occ.delete(hexKey(e.hex));
    e.hex = h;
    this.occ.set(hexKey(h), e.id);
  }

  private knockback(src: Ent, tgt: Ent, distance: number): void {
    if (tgt.statue) return;
    const from = { ...tgt.hex };
    this.knockbackSteps(src, tgt, distance);
    if (hexKey(from) !== hexKey(tgt.hex)) this.fx({ kind: 'knockback', tgt: tgt.id, from, to: { ...tgt.hex } });
  }

  private knockbackSteps(src: Ent, tgt: Ent, distance: number): void {
    for (let i = 0; i < distance; i++) {
      const cur = hexDistance(src.hex, tgt.hex);
      const opts = neighbors(tgt.hex)
        .filter((h) => !this.occ.has(hexKey(h)) && hexDistance(src.hex, h) > cur)
        .sort((a, b) => a.row - b.row || a.col - b.col);
      if (!opts.length) break;
      this.moveTo(tgt, opts[0]);
    }
  }

  private dash(e: Ent, tgt: Ent, to: 'adjacentToTarget' | 'awayFromTarget' | 'nearestToTarget'): void {
    const from = { ...e.hex };
    this.dashMove(e, tgt, to);
    if (hexKey(from) !== hexKey(e.hex)) this.fx({ kind: 'dash', src: e.id, from, to: { ...e.hex } });
  }

  private dashMove(e: Ent, tgt: Ent, to: 'adjacentToTarget' | 'awayFromTarget' | 'nearestToTarget'): void {
    if (to === 'nearestToTarget') {
      let best: Hex | null = null;
      let bd = Infinity;
      let bc = Infinity;
      for (let row = 0; row < this.cfg.board.rows; row++)
        for (let col = 0; col < this.cfg.board.cols; col++) {
          const h = { col, row };
          if (this.occ.has(hexKey(h))) continue;
          const d = hexDistance(h, tgt.hex);
          const c = hexDistance(h, e.hex);
          if (d < bd || (d === bd && c < bc)) {
            best = h;
            bd = d;
            bc = c;
          }
        }
      if (best && bd < hexDistance(e.hex, tgt.hex)) this.moveTo(e, best);
    } else if (to === 'adjacentToTarget') {
      const opts = neighbors(tgt.hex)
        .filter((h) => !this.occ.has(hexKey(h)))
        .sort((a, b) => hexDistance(e.hex, a) - hexDistance(e.hex, b) || a.row - b.row || a.col - b.col);
      if (opts.length) this.moveTo(e, opts[0]);
    } else {
      const cur = hexDistance(e.hex, tgt.hex);
      const opts = neighbors(e.hex)
        .filter((h) => !this.occ.has(hexKey(h)) && hexDistance(tgt.hex, h) > cur)
        .sort((a, b) => a.row - b.row || a.col - b.col);
      if (opts.length) this.moveTo(e, opts[0]);
    }
  }

  // ---------------------------------------------------------------- scripted kits (Electric, Wind, Ice)

  private kp(e: Ent, name: string): number {
    return e.def!.ability.params![name];
  }

  /** A flat kit number times the level multiplier (Unit Level + 3) / 4. */
  private kitFlat(e: Ent, name: string): number {
    return this.kp(e, name) * levelMultiplier(e.level);
  }

  private later(ms: number, fn: () => void): void {
    this.timers.push({ at: this.t + ms, seq: this.timerSeq++, fn });
  }

  /** After diving onto an enemy, attack that enemy (instead of walking back to the old target). */
  private lockTarget(e: Ent, tgt: Ent): void {
    if (!tgt.alive) return;
    e.targetId = tgt.id;
    e.targetLostAt = NO_TIME;
  }

  private enemiesOf(e: Ent, unitsOnly = false): Ent[] {
    return this.ents.filter((o) => o.alive && o.team !== e.team && (!unitsOnly || !o.statue));
  }

  private openNeighbors(h: Hex): Hex[] {
    return neighbors(h, this.cfg.board.cols, this.cfg.board.rows).filter((n) => !this.occ.has(hexKey(n)));
  }

  /** Ability damage from a kit. Ice 5: ability damage from Ice units also applies Chill. */
  private kitDamage(e: Ent, o: Ent, raw: number, type: DamageType): number {
    const applied = this.dealDamage(e, o, raw, type, { direct: true, ability: true });
    const team = this.teams[e.team];
    if (e.element === 'Ice' && team.iceTier >= this.cfg.traits.Ice.damageAppliesChillAtTier && o.alive) this.applyChill(e, o, 1);
    return applied;
  }

  /** Movement slow on `e` from enemy Windstorms (the strongest applies). */
  private moveSlow(e: Ent): number {
    let slow = 0;
    for (const o of this.ents)
      if (o.team !== e.team && o.ks.storm && this.t < o.ks.storm.end && o.def?.ability.kit === 'windCaster') slow = Math.max(slow, this.kp(o, 'moveSlow'));
    return Math.min(0.9, slow);
  }

  /** Whether a kit ability may start now, and its primary target id. */
  private kitTarget(e: Ent, ab: AbilityDef): number | undefined {
    const team = this.teams[e.team];
    const enemies = this.enemiesOf(e);
    const units = enemies.filter((o) => !o.statue);
    const within = (list: Ent[], r: number, from: Hex = e.hex) => list.filter((o) => hexDistance(from, o.hex) <= r);
    const nearest = (list: Ent[], from: Hex = e.hex) => list.sort((a, b) => hexDistance(from, a.hex) - hexDistance(from, b.hex) || a.id - b.id)[0];
    switch (ab.kit) {
      case 'electricAssassin':
        return nearest(within(units, this.kp(e, 'reach')))?.id;
      case 'electricBruiser':
        return within(enemies, this.kp(e, team.thunderStruck ? 'thunderRadius' : 'radius')).length ? e.id : undefined;
      case 'electricCaster':
        return this.pickAbilityTarget(e, { ...ab, targeting: 'bestAreaHex', areaRadius: this.kp(e, 'radius') });
      case 'electricTank':
      case 'iceTank':
        return within(enemies, this.kp(e, 'radius')).length ? e.id : undefined;
      case 'windAssassin':
        return units.sort((a, b) => hexDistance(e.hex, b.hex) - hexDistance(e.hex, a.hex) || a.id - b.id)[0]?.id;
      case 'windBruiser':
      case 'iceBruiser':
        return nearest(within(enemies, this.kp(e, 'reach')))?.id;
      case 'windCaster':
      case 'windSlayer':
        return enemies.length ? e.id : undefined;
      case 'windTank':
        return e.id;
      case 'iceAssassin': {
        const ok = within(units, this.kp(e, 'reach')).filter(
          (o) => this.openNeighbors(o.hex).length > 0 || hexDistance(o.hex, e.hex) === 1,
        );
        const chilled = (o: Ent) => (this.t < o.chillUntil ? 0 : 1);
        return ok.sort((a, b) => chilled(a) - chilled(b) || a.hp - b.hp || a.id - b.id)[0]?.id;
      }
      case 'iceCaster': {
        const allies = this.ents.filter(
          (o) =>
            o.alive && o.team === e.team && o !== e && !o.statue && hexDistance(e.hex, o.hex) <= this.kp(e, 'reach') &&
            enemies.some((x) => hexDistance(x.hex, o.hex) === 1),
        );
        return allies.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id)[0]?.id;
      }
    }
    return undefined;
  }

  private kitCast(e: Ent, kit: KitId, targetId: number): void {
    const team = this.teams[e.team];
    const tgt = this.ents[targetId];
    const ap = this.stat(e, 'attackPower');
    const mp = this.stat(e, 'magicPower');
    const inRadius = (from: Hex, r: number) => this.enemiesOf(e).filter((o) => hexDistance(from, o.hex) <= r);
    switch (kit) {
      case 'electricAssassin': {
        if (!tgt.alive) return;
        const raw = this.kitFlat(e, 'flat') + this.kp(e, 'apRatio') * ap;
        this.dashThrough(e, tgt);
        this.kitDamage(e, tgt, raw, 'magic');
        this.lockTarget(e, tgt);
        if (team.thunderStruck && e.alive) {
          const second = this.enemiesOf(e, true)
            .filter((o) => o !== tgt && hexDistance(e.hex, o.hex) <= this.kp(e, 'secondReach'))
            .sort((a, b) => a.hp - b.hp || a.id - b.id)[0];
          if (second) {
            this.dashThrough(e, second);
            this.kitDamage(e, second, raw * this.kp(e, 'secondPct'), 'magic');
            this.lockTarget(e, second);
          }
        }
        return;
      }
      case 'electricBruiser':
        this.zap(e, this.kp(e, team.thunderStruck ? 'thunderRadius' : 'radius'));
        return;
      case 'electricCaster': {
        const c = e.abilityHex ?? tgt.hex;
        const r = this.kp(e, 'radius');
        this.fx({ kind: 'strike', src: e.id, center: { ...c }, radius: r });
        const shred = this.kp(e, 'shred');
        const mods: StatModifiers = { flat: team.thunderStruck ? { magicResist: -shred, armor: -shred } : { magicResist: -shred } };
        const pct = this.kp(e, team.thunderStruck ? 'thunderMaxHpPct' : 'maxHpPct');
        for (const o of inRadius(c, r)) {
          this.addDebuff(o, `shred:${e.id}`, mods, this.kp(e, 'shredMs'));
          this.kitDamage(e, o, this.kitFlat(e, 'flat') + this.kp(e, 'mpRatio') * mp + pct * o.maxHp, 'magic');
        }
        return;
      }
      case 'electricTank': {
        const r = this.kp(e, 'radius');
        this.fx({ kind: 'strike', src: e.id, center: { ...e.hex }, radius: r });
        let dealt = 0;
        const raw = this.kitFlat(e, 'flat') + this.kp(e, 'mpRatio') * mp;
        for (const o of inRadius(e.hex, r)) {
          this.applyStun(o, this.kp(e, 'stunMs'));
          dealt += this.kitDamage(e, o, raw, 'magic');
        }
        this.tankShield(e, Math.min(dealt * this.kp(e, 'shieldPct'), e.maxHp * this.kp(e, 'shieldCapPct')));
        return;
      }
      case 'windAssassin': {
        if (!tgt.alive) return;
        const start = { ...e.hex };
        if (this.t >= e.rootUntil) {
          const behind = behindHex(start, tgt.hex);
          let dest = behind && inBoard(behind, this.cfg.board.cols, this.cfg.board.rows) && !this.occ.has(hexKey(behind)) ? behind : null;
          if (!dest)
            dest = this.openNeighbors(tgt.hex).sort((a, b) => hexDistance(start, b) - hexDistance(start, a) || a.row - b.row || a.col - b.col)[0] ?? null;
          if (dest) {
            this.moveTo(e, dest);
            this.fx({ kind: 'dash', src: e.id, from: start, to: { ...dest } });
          }
        }
        this.fx({ kind: 'bolt', src: e.id, tgt: tgt.id, style: 'shuriken' });
        this.kitDamage(e, tgt, this.kitFlat(e, 'flat') + this.kp(e, 'apRatio') * ap, 'physical');
        if (tgt.alive) this.knockback(e, tgt, this.kp(e, 'push'));
        this.lockTarget(e, tgt);
        return;
      }
      case 'windBruiser': {
        const st = e.ks.hitStacks;
        e.ks.hitStacks = 0;
        if (!tgt.alive) return;
        this.fx({ kind: 'bolt', src: e.id, tgt: tgt.id, style: 'gust' });
        const raw =
          (this.kp(e, 'flat') + this.kp(e, 'flatPerStack') * st) * levelMultiplier(e.level) +
          (this.kp(e, 'apRatio') + this.kp(e, 'apRatioPerStack') * st) * ap;
        this.kitDamage(e, tgt, raw, 'physical');
        return;
      }
      case 'windCaster': {
        e.ks.stormStacks += 1;
        const dur = this.kp(e, 'durationMs');
        this.fx({ kind: 'storm', src: e.id, ms: dur });
        if (e.ks.storm && this.t < e.ks.storm.end) e.ks.storm.end = this.t + dur; // refresh keeps the tick schedule
        else {
          e.ks.storm = { end: this.t + dur, nextTick: this.t };
          this.stormTicks(e);
        }
        return;
      }
      case 'windSlayer': {
        const threat = this.enemiesOf(e, true).sort((a, b) => hexDistance(e.hex, a.hex) - hexDistance(e.hex, b.hex) || a.id - b.id)[0];
        if (threat && hexDistance(e.hex, threat.hex) <= this.kp(e, 'threatRange')) {
          const cur = e.targetId >= 0 && this.ents[e.targetId].alive && this.ents[e.targetId].team !== e.team ? this.ents[e.targetId] : null;
          this.retreatStep(e, threat, cur, this.kp(e, 'steps'));
        }
        e.ks.charged = true;
        this.fx({ kind: 'buff', tgt: e.id, ms: 300, ignite: false });
        return;
      }
      case 'windTank': {
        const phase = e.ks.rot % 3;
        e.ks.rot += 1;
        if (phase === 0) this.addShield(e, e, e.maxHp * this.kp(e, 'shieldPct'), this.kp(e, 'shieldMs'));
        else if (phase === 1) this.heal(e, e, e.maxHp * this.kp(e, 'healPct'));
        else {
          const r = this.kp(e, 'radius');
          this.fx({ kind: 'wave', src: e.id, radius: r });
          for (const o of inRadius(e.hex, r)) this.kitDamage(e, o, this.kitFlat(e, 'flat') + this.kp(e, 'mpRatio') * mp, 'magic');
        }
        return;
      }
      case 'iceAssassin': {
        if (!tgt.alive) return;
        if (hexDistance(e.hex, tgt.hex) > 1 && this.t >= e.rootUntil) {
          const dest = this.openNeighbors(tgt.hex).sort((a, b) => hexDistance(e.hex, a) - hexDistance(e.hex, b) || a.row - b.row || a.col - b.col)[0];
          if (dest) {
            const from = { ...e.hex };
            this.moveTo(e, dest);
            this.fx({ kind: 'dash', src: e.id, from, to: { ...dest } });
          }
        }
        this.lockTarget(e, tgt);
        const wasChilled = this.t < tgt.chillUntil;
        const raw = (this.kitFlat(e, 'flat') + this.kp(e, 'apRatio') * ap) * (wasChilled ? 1 + this.kp(e, 'chilledBonus') : 1);
        this.kitDamage(e, tgt, raw, 'magic');
        if (tgt.alive) {
          this.applyStun(tgt, this.kp(e, 'stunMs'));
          this.applyChill(e, tgt, 1);
        }
        return;
      }
      case 'iceBruiser': {
        // The wind-up has ended: strike whoever is nearest within reach now.
        const o = this.enemiesOf(e)
          .filter((x) => hexDistance(e.hex, x.hex) <= this.kp(e, 'reach'))
          .sort((a, b) => hexDistance(e.hex, a.hex) - hexDistance(e.hex, b.hex) || a.id - b.id)[0];
        if (!o) {
          this.emit('cast', e.team, `${e.uid}'s strike finds no enemy in reach`);
          return;
        }
        this.fx({ kind: 'strike', src: e.id, center: { ...o.hex }, radius: 0 });
        this.kitDamage(e, o, this.kitFlat(e, 'flat') + this.kp(e, 'apRatio') * ap, 'physical');
        this.chillFor(e, o, this.kp(e, 'chillMs'));
        return;
      }
      case 'iceCaster': {
        if (!tgt.alive) return;
        const dur = this.kp(e, 'durationMs');
        tgt.stunUntil = Math.max(tgt.stunUntil, this.t + dur);
        tgt.immuneUntil = Math.max(tgt.immuneUntil, this.t + dur);
        this.fx({ kind: 'freeze', tgt: tgt.id, ms: dur });
        const total = tgt.maxHp * this.kp(e, 'healPct') + this.kp(e, 'healMpRatio') * mp;
        const ticks = Math.max(1, Math.round(this.kp(e, 'healTicks')));
        for (let i = 1; i <= ticks; i++) this.later((dur * i) / ticks, () => this.heal(e, tgt, total / ticks));
        const raw = this.kitFlat(e, 'flat') + this.kp(e, 'mpRatio') * mp;
        for (const o of this.enemiesOf(e).filter((x) => hexDistance(x.hex, tgt.hex) === 1)) {
          this.kitDamage(e, o, raw, 'magic');
          this.chillFor(e, o, this.kp(e, 'chillMs'));
        }
        return;
      }
      case 'iceTank': {
        const r = this.kp(e, 'radius');
        this.fx({ kind: 'strike', src: e.id, center: { ...e.hex }, radius: r });
        for (const o of inRadius(e.hex, r)) {
          this.kitDamage(e, o, this.kitFlat(e, 'flat') + this.kp(e, 'mpRatio') * mp, 'magic');
          this.chillFor(e, o, this.kp(e, 'chillMs'));
        }
        return;
      }
      case 'electricSlayer':
      case 'iceSlayer':
        return; // passives
    }
  }

  /** Thunder just struck for `e`'s team. */
  private onThunder(e: Ent): void {
    const kit = e.def!.ability.kit;
    if (kit === 'electricTank') this.tankShield(e, e.maxHp * this.kp(e, 'thunderShieldPct'));
    if (kit === 'electricBruiser' && this.t >= e.stunUntil) {
      const ab = e.def!.ability;
      e.castCount += 1;
      this.fx({ kind: 'cast', src: e.id, tgt: e.id, label: ab.label ?? ab.id, twice: false });
      this.emit('cast', e.team, `${e.uid} casts ${ab.label ?? ab.id} as Thunder strikes`);
      this.zap(e, this.kp(e, 'thunderRadius'));
      // A regular zap due right now is replaced by this one; otherwise the cooldown keeps running.
      if (this.t >= e.cooldownReadyAt && !e.cast) e.cooldownReadyAt = this.t + this.repeatCooldown(e);
    }
  }

  private zap(e: Ent, radius: number): void {
    this.fx({ kind: 'strike', src: e.id, center: { ...e.hex }, radius });
    const raw = this.kitFlat(e, 'flat') + this.kp(e, 'mpRatio') * this.stat(e, 'magicPower');
    for (const o of this.enemiesOf(e).filter((x) => hexDistance(e.hex, x.hex) <= radius)) {
      this.fx({ kind: 'bolt', src: e.id, tgt: o.id, style: 'lightning' });
      this.kitDamage(e, o, raw, 'magic');
    }
  }

  /** Electric Tank shield: if an ability shield is still up, keep the larger of the two. */
  private tankShield(e: Ent, amount: number): void {
    if (amount <= 0 || !e.alive) return;
    const old = e.ks.tankShield;
    if (old && e.shields.includes(old) && old.amount > 0 && old.expiresAt > this.t) {
      if (old.amount >= amount) return;
      e.shields.splice(e.shields.indexOf(old), 1);
    }
    e.ks.tankShield = this.addShield(e, e, amount, this.kp(e, 'shieldMs'));
  }

  /** Electric Assassin: dash through `tgt` to an open hex on its far side, or strike from where it stands. */
  private dashThrough(e: Ent, tgt: Ent): void {
    const start = { ...e.hex };
    const d = hexDistance(start, tgt.hex);
    const dest =
      this.t >= e.rootUntil
        ? this.openNeighbors(tgt.hex)
            .filter((h) => hexDistance(start, h) > d)
            .sort((a, b) => hexDistance(start, b) - hexDistance(start, a) || a.row - b.row || a.col - b.col)[0]
        : undefined;
    if (dest) {
      this.moveTo(e, dest);
      this.fx({ kind: 'dash', src: e.id, from: start, to: { ...dest } });
    } else this.fx({ kind: 'bolt', src: e.id, tgt: tgt.id, style: 'lightning' });
  }

  private addDebuff(o: Ent, key: string, mods: StatModifiers, ms: number): void {
    const existing = o.buffs.find((b) => b.key === key);
    if (existing) {
      existing.mods = mods;
      existing.until = this.t + ms;
    } else o.buffs.push({ mods, until: this.t + ms, key, debuff: true });
  }

  /** Windstorm ticks that are due (the first lands when the storm starts). */
  private stormTicks(e: Ent): void {
    const st = e.ks.storm!;
    while (st.nextTick <= this.t && st.nextTick < st.end) {
      const raw =
        (this.kp(e, 'flat') + this.kp(e, 'flatPerStack') * e.ks.stormStacks) * levelMultiplier(e.level) +
        this.kp(e, 'mpRatio') * this.stat(e, 'magicPower');
      for (const o of this.enemiesOf(e)) this.kitDamage(e, o, raw, 'magic');
      st.nextTick += this.kp(e, 'tickMs');
    }
    if (st.nextTick >= st.end && this.t >= st.end) e.ks.storm = null;
  }

  /** Wind Slayer: one retreat step away from `threat`, keeping `cur` in range; then the next one after a short delay. */
  private retreatStep(e: Ent, threat: Ent, cur: Ent | null, stepsLeft: number): void {
    if (!e.alive || !threat.alive || this.t < e.stunUntil || this.t < e.rootUntil || stepsLeft <= 0) return;
    const d = hexDistance(e.hex, threat.hex);
    const keep = cur && cur.alive ? cur : null;
    const to = this.openNeighbors(e.hex)
      .filter((h) => hexDistance(h, threat.hex) > d && (!keep || hexDistance(h, keep.hex) <= e.range))
      .sort((a, b) => hexDistance(b, threat.hex) - hexDistance(a, threat.hex) || a.row - b.row || a.col - b.col)[0];
    if (!to) return;
    const from = { ...e.hex };
    const ms = this.kp(e, 'stepMs');
    this.moveTo(e, to);
    e.move = { from, to, start: this.t, end: this.t + ms };
    if (stepsLeft > 1) this.later(ms, () => this.retreatStep(e, threat, keep, stepsLeft - 1));
  }

  /** Ice Tank death: explode around the Tank, weaker farther away, and Chill every enemy. */
  private iceTankExplosion(t: Ent): void {
    const r = this.kp(t, 'radius');
    const raw = this.kitFlat(t, 'deathFlat') + this.kp(t, 'deathMpRatio') * this.stat(t, 'magicPower');
    this.fx({ kind: 'strike', src: t.id, center: { ...t.hex }, radius: r });
    this.emit('explode', t.team, `${t.uid} explodes`);
    for (const o of this.enemiesOf(t)) {
      if (!o.alive) continue;
      this.kitDamage(t, o, hexDistance(t.hex, o.hex) <= r ? raw : raw * this.kp(t, 'farPct'), 'magic');
    }
    for (const o of this.enemiesOf(t)) this.chillFor(t, o, this.kp(t, 'deathChillMs'));
  }

  // ---------------------------------------------------------------- misc

  private teamEnts(team: 0 | 1): Ent[] {
    return this.ents.filter((e) => e.team === team);
  }

  private livingUnits(team: 0 | 1): Ent[] {
    return this.ents.filter((e) => e.team === team && e.alive && !e.statue);
  }

  private firstLiving(team: 0 | 1): Ent | null {
    return this.ents.find((e) => e.team === team && e.alive && !e.statue) ?? null;
  }

  /** Record a visual effect event (replays only; never read by the simulation). */
  private fx(ev: DistributiveOmit<FxEvent, 't'>): void {
    if (this.recordFrames) this.fxLog.push({ ...ev, t: this.t } as FxEvent);
  }

  private emit(type: string, team: 0 | 1 | undefined, text: string): void {
    this.log.push({ t: this.t, type, team, text });
  }

  private meters(team: Team): TeamMeters {
    return {
      ice: team.iceTier,
      light: team.lightTier,
      dark: team.darkTier,
      darkPoints: team.darkUnits + team.darkKills,
      metal: team.metalTier,
      metalPoints: team.metalPoints,
      windStacks: team.windStacks,
      thunder: team.thunderStruck,
    };
  }

  private frame(): Frame {
    return {
      t: this.t,
      entities: this.ents.map((e) => ({
        id: e.id,
        team: e.team,
        hex: { ...e.hex },
        hp: e.hp,
        maxHp: e.maxHp,
        shield: this.shieldTotal(e),
        alive: e.alive,
        statue: e.statue,
        stunned: this.t < e.stunUntil,
        chilled: this.t < e.chillUntil,
        casting: !!e.cast,
        ignite: e.ignite && this.t < e.ignite.expiresAt ? e.ignite.sources.length : 0,
        rooted: this.t < e.rootUntil,
        buffed: e.buffs.some((b) => b.until > this.t && !b.debuff),
        shredded: e.buffs.some((b) => b.until > this.t && b.debuff),
        immune: this.t < e.immuneUntil,
        ...(e.move && e.alive && this.t < e.move.end
          ? { from: { ...e.move.from }, progress: (this.t - e.move.start) / (e.move.end - e.move.start) }
          : {}),
      })),
      meters: [this.meters(this.teams[0]), this.meters(this.teams[1])],
    };
  }
}

/** The hex directly behind `target` as seen from `from` (one step further along the line), or null. */
function behindHex(from: Hex, target: Hex): Hex | null {
  const a = toCube(from);
  const b = toCube(target);
  const d = hexDistance(from, target);
  if (d === 0) return null;
  // Point one step past the target along the line, rounded to the nearest hex.
  let x = b.x + (b.x - a.x) / d;
  let y = b.y + (b.y - a.y) / d;
  let z = b.z + (b.z - a.z) / d;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rz = Math.round(z);
  const dx = Math.abs(rx - x);
  const dy = Math.abs(ry - y);
  const dz = Math.abs(rz - z);
  x = rx;
  y = ry;
  z = rz;
  if (dx > dy && dx > dz) x = -y - z;
  else if (dy > dz) y = -x - z;
  else z = -x - y;
  return fromCube(x, y, z);
}

/** Wind, Caster and other cooldown reductions apply multiplicatively: 6000 * 0.6 * 0.65 = 2340. */
export function repeatCooldownMs(baseMs: number, windCdr: number, casterCdr: number, otherCdr = 0): number {
  return baseMs * (1 - windCdr) * (1 - casterCdr) * (1 - Math.min(0.9, otherCdr));
}

function mergeMods(a?: StatModifiers, b?: StatModifiers): StatModifiers {
  const out: StatModifiers = { flat: {}, percent: {} };
  for (const m of [a, b]) {
    if (!m) continue;
    for (const kind of ['flat', 'percent'] as const) {
      for (const [k, v] of Object.entries(m[kind] ?? {})) {
        (out[kind] as Record<string, number>)[k] = ((out[kind] as Record<string, number>)[k] ?? 0) + (v as number);
      }
    }
  }
  return out;
}

/** Deterministic default statue tiles (home coords): second row from the front, centre outward. */
export function autoStatueTiles(cfg: GameConfig): Hex[] {
  const rows = cfg.board.rows;
  const front = rows - cfg.board.deployRows;
  const out: Hex[] = [];
  for (let row = front + 1; row < rows; row++) {
    const cols = Array.from({ length: cfg.board.cols }, (_, c) => c).sort(
      (a, b) => Math.abs(a - (cfg.board.cols - 1) / 2) - Math.abs(b - (cfg.board.cols - 1) / 2) || a - b,
    );
    for (const col of cols) out.push({ col, row });
  }
  out.push(...Array.from({ length: cfg.board.cols }, (_, col) => ({ col, row: front })));
  return out;
}

export { ELEMENTS };
