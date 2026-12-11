/**
 * Match state machine: seats, rounds, preparation actions, lock-in, pairings, fights, damage, eliminations.
 * The state is plain data (JSON-serialisable) so a future server can own it and send it to clients.
 */
import { DEFAULT_CONFIG, type GameConfig } from './config.ts';
import { simulateCombat, type ChampionRolls, type CombatResult, type CombatTeamInput, type CombatUnitInput } from './combat/combat.ts';
import {
  baseIncomeFor,
  copiesForLevel,
  freeXpFor,
  interestFor,
  levelForXp,
  lossDamage,
  purchaseCost,
  stageBaseDamage,
  totalUnitCost,
} from './economy.ts';
import { hexEq, hexKey, inHomeHalf, type Hex } from './hex.ts';
import { createPool, returnCopies, takeCopy, type ElementPool } from './pool.ts';
import { deriveSeed, Rng } from './rng.ts';
import { rollOffers } from './shop.ts';
import { computeTraits, statueCount, type TeamTraits } from './traits.ts';
import { CLASSES, ELEMENTS, pairingKey, parsePairingKey, type Element, type PairingKey, type Roster, type UnitClass, type UnitDef } from './types.ts';
import { indexRoster } from './validation.ts';
import { runBotPreparation } from './bots.ts';

// ------------------------------------------------------------------ types

export interface SeatSetup {
  kind: 'human' | 'bot';
  name?: string;
  buildId?: string;
  /** 1..10, default config.bots.defaultLuck */
  luck?: number;
}

export interface MatchSetup {
  seed: number | string;
  seats: SeatSetup[];
  roster: Roster;
  config?: GameConfig;
  /** Override the Champion roll (practice / tests). */
  champions?: ChampionRolls;
}

export interface OwnedUnit {
  uid: string;
  key: PairingKey;
  level: number;
  /** Bench slot index, or null when on the board. */
  bench: number | null;
  /** Home-side board hex, or null when on the bench. */
  hex: Hex | null;
}

export interface ShopOffer {
  element: Element;
  used: boolean;
}

export interface SpendLog {
  units: number;
  xp: number;
  refresh: number;
}

export interface PlayerState {
  idx: number;
  name: string;
  kind: 'human' | 'bot';
  buildId: string | null;
  luck: number;
  hp: number;
  gold: number;
  xp: number;
  level: number;
  units: OwnedUnit[];
  statues: Hex[];
  offers: ShopOffer[];
  refreshesThisRound: number;
  alive: boolean;
  eliminatedRound: number | null;
  placement: number | null;
  interestSnapshot: number;
  lastOpponent: number | null;
  spent: SpendLog;
  nextUid: number;
}

export type Opponent = { kind: 'neutral' } | { kind: 'player'; idx: number } | { kind: 'ghost'; copyOf: number };

export interface Pairing {
  a: number;
  b: Opponent;
}

export interface FightRecord {
  round: number;
  player: number;
  opponent: Opponent;
  /** Combat seen from `player` (team 0). */
  winner: 'player' | 'opponent' | 'draw';
  reason: CombatResult['reason'];
  durationMs: number;
  playerSurvivors: number;
  enemySurvivors: number;
  damageTaken: number;
  opponentDamageTaken: number;
  seed: number;
  /** Locked inputs in simulation order, so the fight can be replayed exactly. */
  teams: [CombatTeamInput, CombatTeamInput];
  /** Which simulation team (0 = home/bottom, 1 = away/top) is `player`. */
  side: 0 | 1;
  champions: [string | null, string | null];
  summary: string;
}

export interface RoundPlayerLog {
  round: number;
  player: number;
  name: string;
  build: string | null;
  luck: number | null;
  income: number;
  interestPaid: number;
  spent: SpendLog;
  goldAfterLock: number;
  level: number;
  board: string[];
  activeTraits: string[];
  champion: string | null;
  opponent: string;
  combatMs: number;
  enemySurvivors: number;
  damageTaken: number;
  hpAfter: number;
  botPurchases?: string[];
}

export interface RoundLog {
  round: number;
  pairings: Pairing[];
  neutralLineup: PairingKey[] | null;
  poolsAtLock: ElementPool;
  players: RoundPlayerLog[];
  fights: FightRecord[];
  eliminated: number[];
}

export interface MatchState {
  config: GameConfig;
  roster: Roster;
  seed: number;
  round: number;
  phase: 'prep' | 'done';
  players: PlayerState[];
  pool: ElementPool;
  champions: ChampionRolls;
  pairings: Pairing[];
  shortlists: Record<number, { candidates: number[]; ghost: boolean }>;
  neutralLineup: PairingKey[] | null;
  /** Income/interest paid at the start of the current round, per player. */
  roundIncome: { base: number; interest: number }[];
  botPurchases: Record<number, string[]>;
  history: RoundLog[];
  winner: number | null;
}

export type ActionResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): ActionResult => ({ ok: false, error });
const OK: ActionResult = { ok: true };

// ------------------------------------------------------------------ setup

export function rollChampions(seed: number): ChampionRolls {
  const rng = new Rng(deriveSeed(seed, 'champions'));
  const out = {} as ChampionRolls;
  for (const e of ELEMENTS) out[e] = rng.pick(CLASSES);
  return out;
}

export function createMatch(setup: MatchSetup): MatchState {
  const config = setup.config ?? DEFAULT_CONFIG;
  if (!config.seats.allowed.includes(setup.seats.length))
    throw new Error(`Seat count ${setup.seats.length} not allowed (${config.seats.allowed.join('/')})`);
  const seed = typeof setup.seed === 'number' ? setup.seed >>> 0 : deriveSeed(setup.seed);
  const players: PlayerState[] = setup.seats.map((s, idx) => ({
    idx,
    name: s.name ?? (s.kind === 'human' ? 'You' : `Bot ${idx}`),
    kind: s.kind,
    buildId: s.kind === 'bot' ? (s.buildId ?? setup.roster.builds[0]?.id ?? null) : null,
    luck: Math.min(10, Math.max(1, s.luck ?? config.bots.defaultLuck)),
    hp: config.player.startHp,
    gold: config.player.startGold,
    xp: 0,
    level: config.player.startLevel,
    units: [],
    statues: [],
    offers: [],
    refreshesThisRound: 0,
    alive: true,
    eliminatedRound: null,
    placement: null,
    interestSnapshot: 0,
    lastOpponent: null,
    spent: { units: 0, xp: 0, refresh: 0 },
    nextUid: 1,
  }));
  const m: MatchState = {
    config,
    roster: setup.roster,
    seed,
    round: 0,
    phase: 'prep',
    players,
    pool: createPool(config.pool.copiesPerElement),
    champions: setup.champions ?? rollChampions(seed),
    pairings: [],
    shortlists: {},
    neutralLineup: null,
    roundIncome: players.map(() => ({ base: 0, interest: 0 })),
    botPurchases: {},
    history: [],
    winner: null,
  };
  beginRound(m);
  return m;
}

const unitIndexCache = new WeakMap<Roster, Map<PairingKey, UnitDef>>();
export function unitsOf(m: { roster: Roster }): Map<PairingKey, UnitDef> {
  let idx = unitIndexCache.get(m.roster);
  if (!idx) {
    idx = indexRoster(m.roster);
    unitIndexCache.set(m.roster, idx);
  }
  return idx;
}

export function activePlayers(m: MatchState): PlayerState[] {
  return m.players.filter((p) => p.alive);
}

// ------------------------------------------------------------------ round start

function beginRound(m: MatchState): void {
  const cfg = m.config;
  m.round += 1;
  m.botPurchases = {};
  for (const p of activePlayers(m)) {
    const base = baseIncomeFor(m.round, cfg);
    const interest = m.round >= cfg.economy.incomeFromRound ? p.interestSnapshot : 0;
    p.gold += base + interest;
    m.roundIncome[p.idx] = { base, interest };
    p.xp += freeXpFor(m.round, cfg);
    p.level = levelForXp(p.xp, cfg);
    p.spent = { units: 0, xp: 0, refresh: 0 };
    p.refreshesThisRound = 0;
    p.offers = [];
  }
  // Neutral lineup for the whole lobby.
  m.neutralLineup = m.round <= cfg.rounds.neutralRounds ? rollNeutralLineup(m) : null;
  // Bots buy first (in a seeded order), then the human gets a free shop roll.
  const order = new Rng(deriveSeed(m.seed, 'botOrder', m.round)).shuffle(activePlayers(m).filter((p) => p.kind === 'bot'));
  for (const p of order) m.botPurchases[p.idx] = runBotPreparation(m, p);
  for (const p of activePlayers(m)) if (p.kind === 'human') rollShop(m, p);
  m.pairings = makePairings(m);
  m.shortlists = makeShortlists(m);
}

function rollNeutralLineup(m: MatchState): PairingKey[] {
  const classes = m.config.rounds.neutralLineups[m.round - 1] ?? [];
  const rng = new Rng(deriveSeed(m.seed, 'neutral', m.round));
  const units = unitsOf(m);
  const usedElements = new Set<Element>();
  const out: PairingKey[] = [];
  for (const cls of classes) {
    // Random element without replacement within this encounter, restricted to pairings the roster defines.
    const options = ELEMENTS.filter((e) => !usedElements.has(e) && units.has(pairingKey(e, cls)));
    if (options.length === 0) continue;
    const e = rng.pick(options);
    usedElements.add(e);
    out.push(pairingKey(e, cls));
  }
  return out;
}

export function neutralTeam(lineup: PairingKey[]): CombatTeamInput {
  const slots = [
    { col: 4, row: 5 },
    { col: 5, row: 5 },
    { col: 3, row: 5 },
    { col: 6, row: 5 },
  ];
  return {
    name: 'Neutral',
    units: lineup.map((key, i) => ({ key, level: 1, hex: slots[i % slots.length], uid: `N:${key}` })),
    statues: [],
  };
}

// ------------------------------------------------------------------ pairings

function makePairings(m: MatchState): Pairing[] {
  const act = activePlayers(m);
  if (m.round <= m.config.rounds.neutralRounds) return act.map((p) => ({ a: p.idx, b: { kind: 'neutral' } }));
  if (act.length < 2) return [];
  const rng = new Rng(deriveSeed(m.seed, 'pairing', m.round));
  let best: number[] | null = null;
  let bestRematches = Infinity;
  for (let attempt = 0; attempt < 64 && bestRematches > 0; attempt++) {
    const order = rng.shuffle(act.map((p) => p.idx));
    let rematches = 0;
    for (let i = 0; i + 1 < order.length; i += 2) {
      if (m.players[order[i]].lastOpponent === order[i + 1] || m.players[order[i + 1]].lastOpponent === order[i]) rematches++;
    }
    if (rematches < bestRematches) {
      best = order;
      bestRematches = rematches;
    }
  }
  const order = best!;
  const out: Pairing[] = [];
  for (let i = 0; i + 1 < order.length; i += 2) out.push({ a: order[i], b: { kind: 'player', idx: order[i + 1] } });
  if (order.length % 2 === 1) {
    // Odd count: the extra player fights a copy of another active player's locked board.
    const extra = order[order.length - 1];
    const candidates = order.filter((i) => i !== extra && i !== m.players[extra].lastOpponent);
    const copyOf = rng.pick(candidates.length ? candidates : order.filter((i) => i !== extra));
    out.push({ a: extra, b: { kind: 'ghost', copyOf } });
  }
  return out;
}

/** The opponent a player will face this round (from their perspective). */
export function opponentOf(m: MatchState, idx: number): Opponent | null {
  for (const p of m.pairings) {
    if (p.a === idx) return p.b;
    if (p.b.kind === 'player' && p.b.idx === idx) return { kind: 'player', idx: p.a };
  }
  return null;
}

function makeShortlists(m: MatchState): MatchState['shortlists'] {
  const out: MatchState['shortlists'] = {};
  if (m.round <= m.config.rounds.neutralRounds) return out;
  for (const p of activePlayers(m)) {
    const opp = opponentOf(m, p.idx);
    if (!opp || opp.kind === 'neutral') continue;
    const actual = opp.kind === 'player' ? opp.idx : opp.copyOf;
    const eligible = activePlayers(m).filter((o) => o.idx !== p.idx).map((o) => o.idx);
    out[p.idx] = { candidates: shortlist(m, p.idx, actual, eligible), ghost: opp.kind === 'ghost' };
  }
  return out;
}

export function shortlistSize(eligible: number, cfg: GameConfig): number {
  if (eligible <= 1) return eligible;
  return Math.min(eligible, Math.max(cfg.shortlist.min, Math.ceil(eligible * cfg.shortlist.fraction)));
}

function shortlist(m: MatchState, self: number, actual: number, eligible: number[]): number[] {
  const n = shortlistSize(eligible.length, m.config);
  const rng = new Rng(deriveSeed(m.seed, 'shortlist', m.round, self));
  const others = rng.shuffle(eligible.filter((i) => i !== actual)).slice(0, n - 1);
  return [actual, ...others].sort((a, b) => a - b);
}

// ------------------------------------------------------------------ preparation actions

export function benchFree(p: PlayerState, cfg: GameConfig): number | null {
  const used = new Set(p.units.filter((u) => u.bench !== null).map((u) => u.bench));
  for (let i = 0; i < cfg.player.benchSlots; i++) if (!used.has(i)) return i;
  return null;
}

export function fielded(p: PlayerState): OwnedUnit[] {
  return p.units.filter((u) => u.hex !== null);
}

export function ownedUnit(p: PlayerState, key: PairingKey): OwnedUnit | undefined {
  return p.units.find((u) => u.key === key);
}

function inPrep(m: MatchState, p: PlayerState): ActionResult | null {
  if (m.phase !== 'prep') return fail('Match is over');
  if (!p.alive) return fail('Player is eliminated');
  return null;
}

export function rollShop(m: MatchState, p: PlayerState): void {
  const rng = new Rng(deriveSeed(m.seed, 'shop', m.round, p.idx, p.refreshesThisRound));
  const available = new Set(unitElements(m));
  p.offers = rollOffers(m.pool, rng, m.config.shop.offers, available).map((element) => ({ element, used: false }));
  p.refreshesThisRound += 1;
}

/** Elements with at least one roster unit (an empty roster offers nothing). */
export function unitElements(m: MatchState): Element[] {
  const units = unitsOf(m);
  return ELEMENTS.filter((e) => CLASSES.some((c) => units.has(pairingKey(e, c))));
}

export function refreshShop(m: MatchState, idx: number): ActionResult {
  const p = m.players[idx];
  const bad = inPrep(m, p);
  if (bad) return bad;
  const cost = m.config.economy.refreshCost;
  if (p.gold < cost) return fail('Not enough gold to refresh');
  p.gold -= cost;
  p.spent.refresh += cost;
  rollShop(m, p);
  return OK;
}

export function buyXp(m: MatchState, idx: number): ActionResult {
  const p = m.players[idx];
  const bad = inPrep(m, p);
  if (bad) return bad;
  const { xpPurchaseCost, xpPurchaseAmount } = m.config.economy;
  if (p.level >= m.config.player.maxLevel) return fail('Already at max Player Level');
  if (p.gold < xpPurchaseCost) return fail('Not enough gold for XP');
  p.gold -= xpPurchaseCost;
  p.spent.xp += xpPurchaseCost;
  p.xp += xpPurchaseAmount;
  p.level = levelForXp(p.xp, m.config);
  return OK;
}

/** Price for the next copy of `key` for this player (recruit or upgrade). */
export function priceFor(p: PlayerState, key: PairingKey, cfg: GameConfig): number {
  return purchaseCost(ownedUnit(p, key)?.level ?? 0, cfg);
}

/**
 * Buy one copy of a pairing for a player: recruit to the bench (cost 1) or upgrade in place (cost level + 1).
 * Everything is validated before any part of the purchase is committed.
 */
export function purchaseUnit(m: MatchState, idx: number, key: PairingKey): ActionResult {
  const p = m.players[idx];
  const bad = inPrep(m, p);
  if (bad) return bad;
  const cfg = m.config;
  if (!unitsOf(m).has(key)) return fail(`${key} is not in the roster`);
  const { element } = parsePairingKey(key);
  const owned = ownedUnit(p, key);
  if (owned && owned.level >= cfg.unit.maxLevel) return fail('Unit is already at max level');
  const cost = purchaseCost(owned?.level ?? 0, cfg);
  if (p.gold < cost) return fail('Not enough gold');
  if (m.pool[element] <= 0) return fail(`No ${element} copies left`);
  const slot = owned ? null : benchFree(p, cfg);
  if (!owned && slot === null) return fail('Bench is full');
  // Commit.
  if (!takeCopy(m.pool, element)) return fail(`No ${element} copies left`);
  p.gold -= cost;
  p.spent.units += cost;
  if (owned) owned.level += 1;
  else p.units.push({ uid: `p${idx}u${p.nextUid++}`, key, level: 1, bench: slot, hex: null });
  return OK;
}

/** Human shop purchase: pick an element offer, then a class. Cancel simply never calls this. */
export function buyFromShop(m: MatchState, idx: number, offerIndex: number, cls: UnitClass): ActionResult {
  const p = m.players[idx];
  const offer = p.offers[offerIndex];
  if (!offer) return fail('No such offer');
  if (offer.used) return fail('Offer already used');
  const res = purchaseUnit(m, idx, pairingKey(offer.element, cls));
  if (res.ok) offer.used = true;
  return res;
}

export function sellUnit(m: MatchState, idx: number, uid: string): ActionResult {
  const p = m.players[idx];
  const bad = inPrep(m, p);
  if (bad) return bad;
  const i = p.units.findIndex((u) => u.uid === uid);
  if (i < 0) return fail('Unit not owned');
  const [u] = p.units.splice(i, 1); // remove first so a unit can never be returned twice
  p.gold += totalUnitCost(u.level);
  returnCopies(m.pool, parsePairingKey(u.key).element, copiesForLevel(u.level), m.config.pool.copiesPerElement);
  return OK;
}

export type Destination = { bench: number } | { hex: Hex };

/** Move a unit to a bench slot or a home-half hex, swapping with whatever is there. */
export function moveUnit(m: MatchState, idx: number, uid: string, dest: Destination): ActionResult {
  const p = m.players[idx];
  const bad = inPrep(m, p);
  if (bad) return bad;
  const cfg = m.config;
  const u = p.units.find((x) => x.uid === uid);
  if (!u) return fail('Unit not owned');
  let other: OwnedUnit | undefined;
  if ('bench' in dest) {
    if (dest.bench < 0 || dest.bench >= cfg.player.benchSlots) return fail('Bad bench slot');
    other = p.units.find((x) => x.bench === dest.bench);
  } else {
    if (!inHomeHalf(dest.hex, cfg.board.rows, cfg.board.deployRows)) return fail('Must deploy in your half');
    if (p.statues.some((s) => hexEq(s, dest.hex))) return fail('An Earth Statue is there');
    other = p.units.find((x) => x.hex && hexEq(x.hex, dest.hex));
  }
  if (other === u) return OK;
  const wasOnBoard = u.hex !== null;
  const goingToBoard = 'hex' in dest;
  // Field limit: moving a bench unit onto an empty tile adds one fielded unit.
  if (goingToBoard && !wasOnBoard && !other && fielded(p).length >= p.level) return fail(`Player Level ${p.level} allows ${p.level} fielded units`);
  const from = { bench: u.bench, hex: u.hex };
  if ('bench' in dest) {
    u.bench = dest.bench;
    u.hex = null;
  } else {
    u.hex = { ...dest.hex };
    u.bench = null;
  }
  if (other) {
    other.bench = from.bench;
    other.hex = from.hex;
  }
  return OK;
}

/** Earth Statues: place statue `i` on an empty home tile. */
export function placeStatue(m: MatchState, idx: number, i: number, hex: Hex): ActionResult {
  const p = m.players[idx];
  const bad = inPrep(m, p);
  if (bad) return bad;
  if (!inHomeHalf(hex, m.config.board.rows, m.config.board.deployRows)) return fail('Must be in your half');
  if (p.units.some((u) => u.hex && hexEq(u.hex, hex))) return fail('Tile occupied by a unit');
  if (p.statues.some((s, j) => j !== i && hexEq(s, hex))) return fail('Tile occupied by a statue');
  const max = statueCount(playerTraits(m, p), m.config);
  if (i < 0 || i >= Math.max(max, 1)) return fail(`Earth tier grants ${max} statue(s)`);
  p.statues[i] = { ...hex };
  return OK;
}

export function playerTraits(m: MatchState, p: PlayerState): TeamTraits {
  return computeTraits(
    fielded(p).map((u) => ({ key: u.key, level: u.level, hex: u.hex! })),
    m.config,
  );
}

export function projectedInterest(m: MatchState, p: PlayerState): number {
  return interestFor(p.gold, m.config);
}

/** Highest-level fielded Champion candidates (the actual one is chosen at combat start). */
export function championCandidates(m: MatchState, p: PlayerState): OwnedUnit[] {
  const champs = fielded(p).filter((u) => {
    const { element, cls } = parsePairingKey(u.key);
    return m.champions[element] === cls;
  });
  if (!champs.length) return [];
  const top = Math.max(...champs.map((c) => c.level));
  return champs.filter((c) => c.level === top);
}

// ------------------------------------------------------------------ lock + resolve

export function lockedTeam(m: MatchState, p: PlayerState): CombatTeamInput {
  const units: CombatUnitInput[] = fielded(p).map((u) => ({ key: u.key, level: u.level, hex: { ...u.hex! }, uid: `${p.name}:${u.key}` }));
  const seen = new Set<string>();
  for (const u of units) {
    const k = hexKey(u.hex);
    if (seen.has(k)) throw new Error(`${p.name}: two units on ${k}`);
    if (!inHomeHalf(u.hex, m.config.board.rows, m.config.board.deployRows)) throw new Error(`${p.name}: unit outside deployment half`);
    seen.add(k);
  }
  if (units.length > p.level) throw new Error(`${p.name}: too many fielded units`);
  const want = statueCount(playerTraits(m, p), m.config);
  const statues = p.statues.filter((s) => s && !seen.has(hexKey(s))).slice(0, want);
  return { name: p.name, units, statues };
}

/** Resolve the current round (the human pressed Ready). Returns the round log. */
export function resolveRound(m: MatchState): RoundLog {
  if (m.phase !== 'prep') throw new Error('Match is over');
  const cfg = m.config;
  const act = activePlayers(m);
  // Lock boards and interest snapshots.
  const locked = new Map<number, CombatTeamInput>();
  const lockTraits = new Map<number, TeamTraits>();
  for (const p of act) {
    locked.set(p.idx, lockedTeam(m, p));
    lockTraits.set(p.idx, playerTraits(m, p));
    p.interestSnapshot = interestFor(p.gold, cfg);
  }
  const log: RoundLog = {
    round: m.round,
    pairings: m.pairings,
    neutralLineup: m.neutralLineup,
    poolsAtLock: { ...m.pool },
    players: [],
    fights: [],
    eliminated: [],
  };
  const damage = new Map<number, number>();
  const fightOf = new Map<number, FightRecord>();
  m.pairings.forEach((pair, i) => {
    const seed = deriveSeed(m.seed, 'combat', m.round, i);
    const a = m.players[pair.a];
    let teamB: CombatTeamInput;
    if (pair.b.kind === 'neutral') teamB = neutralTeam(m.neutralLineup ?? []);
    else if (pair.b.kind === 'player') teamB = locked.get(pair.b.idx)!;
    else teamB = { ...locked.get(pair.b.copyOf)!, name: `${m.players[pair.b.copyOf].name} (copy)` };
    const teams: [CombatTeamInput, CombatTeamInput] = [locked.get(a.idx)!, teamB];
    const res = runFight(m, teams, seed);
    const base = stageBaseDamage(m.round, cfg);
    let dmgA = 0;
    let dmgB = 0;
    if (res.winner === 0) dmgB = lossDamage(m.round, res.survivors[0], cfg);
    else if (res.winner === 1) dmgA = lossDamage(m.round, res.survivors[1], cfg);
    else {
      dmgA = base;
      dmgB = base;
    }
    damage.set(a.idx, (damage.get(a.idx) ?? 0) + dmgA);
    if (pair.b.kind === 'player') damage.set(pair.b.idx, (damage.get(pair.b.idx) ?? 0) + dmgB);
    const recA = fightRecord(m, a.idx, pair.b, res, teams, seed, dmgA, dmgB, false);
    fightOf.set(a.idx, recA);
    if (pair.b.kind === 'player') {
      fightOf.set(pair.b.idx, fightRecord(m, pair.b.idx, { kind: 'player', idx: a.idx }, res, teams, seed, dmgB, dmgA, true));
      m.players[pair.b.idx].lastOpponent = a.idx;
      a.lastOpponent = pair.b.idx;
    } else if (pair.b.kind === 'ghost') a.lastOpponent = pair.b.copyOf;
  });

  for (const p of act) {
    const dmg = damage.get(p.idx) ?? 0;
    p.hp -= dmg;
    const f = fightOf.get(p.idx);
    const traits = lockTraits.get(p.idx)!;
    log.players.push({
      round: m.round,
      player: p.idx,
      name: p.name,
      build: p.buildId,
      luck: p.kind === 'bot' ? p.luck : null,
      income: m.roundIncome[p.idx]?.base ?? 0,
      interestPaid: m.roundIncome[p.idx]?.interest ?? 0,
      spent: { ...p.spent },
      goldAfterLock: p.gold,
      level: p.level,
      board: fielded(p).map((u) => `${u.key} L${u.level}`),
      activeTraits: Object.values(traits.byName)
        .filter((t) => t.tier >= 0)
        .map((t) => `${t.name} ${t.tier + 1}`),
      champion: f ? f.champions[0] : null,
      opponent: f ? opponentLabel(m, f.opponent) : '-',
      combatMs: f?.durationMs ?? 0,
      enemySurvivors: f?.enemySurvivors ?? 0,
      damageTaken: dmg,
      hpAfter: p.hp,
      botPurchases: m.botPurchases[p.idx],
    });
  }
  // Eliminations: return every owned copy exactly once.
  let dead = act.filter((p) => p.hp <= 0).sort((a, b) => a.hp - b.hp || b.idx - a.idx);
  // If everyone left would be eliminated at once, the highest remaining HP wins (ties: seeded pick).
  if (dead.length === act.length && dead.length > 0) {
    const bestHp = dead[dead.length - 1].hp;
    const tied = dead.filter((p) => p.hp === bestHp);
    const survivor = new Rng(deriveSeed(m.seed, 'lastStand', m.round)).pick(tied);
    dead = dead.filter((p) => p !== survivor);
  }
  let remaining = act.length;
  for (const p of dead) {
    p.alive = false;
    p.eliminatedRound = m.round;
    p.placement = remaining--;
    const units = p.units.splice(0);
    for (const u of units) returnCopies(m.pool, parsePairingKey(u.key).element, copiesForLevel(u.level), cfg.pool.copiesPerElement);
    p.offers = [];
    log.eliminated.push(p.idx);
  }
  // One fight record per player, from that player's perspective.
  log.fights = [...fightOf.values()].sort((x, y) => x.player - y.player);
  m.history.push(log);
  const alive = activePlayers(m);
  if (alive.length <= 1) {
    m.phase = 'done';
    m.winner = alive[0]?.idx ?? null;
    if (alive[0]) alive[0].placement = 1;
    return log;
  }
  beginRound(m);
  return log;
}

/** Same combat entry point as the practice tool. */
export function runFight(
  m: { config: GameConfig; roster: Roster; champions: ChampionRolls },
  teams: [CombatTeamInput, CombatTeamInput],
  seed: number,
  recordFrames = false,
): CombatResult {
  return simulateCombat(teams, { config: m.config, units: unitsOf(m), champions: m.champions, seed, recordFrames });
}

function fightRecord(
  m: MatchState,
  player: number,
  opponent: Opponent,
  res: CombatResult,
  teams: [CombatTeamInput, CombatTeamInput],
  seed: number,
  dmgTaken: number,
  oppDmg: number,
  swapped: boolean,
): FightRecord {
  const me = swapped ? 1 : 0;
  const them = swapped ? 0 : 1;
  const winner = res.winner === null ? 'draw' : res.winner === me ? 'player' : 'opponent';
  const oppName = opponentLabel(m, opponent);
  const summary =
    winner === 'draw'
      ? `Draw vs ${oppName} (${res.reason === 'timeout' ? 'timeout' : 'both wiped'}): -${dmgTaken} HP`
      : winner === 'player'
        ? `Won vs ${oppName} with ${res.survivors[me]} survivors in ${(res.durationMs / 1000).toFixed(1)}s`
        : `Lost vs ${oppName}: ${res.survivors[them]} enemy survivors, -${dmgTaken} HP`;
  return {
    round: m.round,
    player,
    opponent,
    winner,
    reason: res.reason,
    durationMs: res.durationMs,
    playerSurvivors: res.survivors[me],
    enemySurvivors: res.survivors[them],
    damageTaken: dmgTaken,
    opponentDamageTaken: oppDmg,
    seed,
    teams,
    side: me,
    champions: [res.champions[me], res.champions[them]],
    summary,
  };
}

export function opponentLabel(m: MatchState, o: Opponent): string {
  if (o.kind === 'neutral') return 'Neutrals';
  if (o.kind === 'player') return m.players[o.idx].name;
  return `${m.players[o.copyOf].name} (copied board)`;
}

/** Replay a recorded fight exactly. */
export function replayFight(m: MatchState, f: FightRecord, recordFrames = true): CombatResult {
  return runFight(m, f.teams, f.seed, recordFrames);
}

/** Auto-play: resolve rounds until the match ends or `maxRounds` is reached (bots-only sims, tests). */
export function playOut(m: MatchState, maxRounds = 200): void {
  while (m.phase === 'prep' && m.round <= maxRounds) resolveRound(m);
}
