/**
 * Standalone 1v1 practice tool: build and control both teams, skip shop/HP/gold/XP/pools.
 * Uses exactly the same combat entry point (runFight -> simulateCombat) as the match.
 */
import { DEFAULT_CONFIG, type GameConfig } from './config.ts';
import type { ChampionRolls, CombatResult, CombatTeamInput } from './combat/combat.ts';
import { hexKey, inHomeHalf } from './hex.ts';
import { rollChampions, runFight } from './match.ts';
import { deriveSeed } from './rng.ts';
import { computeTraits, statueCount } from './traits.ts';
import type { Roster } from './types.ts';
import { indexRoster } from './validation.ts';

export interface PracticeSetup {
  roster: Roster;
  config?: GameConfig;
  /** Both teams in their own home coordinates (rows 5..9). Team 1 is shown rotated on top. */
  teams: [CombatTeamInput, CombatTeamInput];
  champions?: ChampionRolls;
  /** Fixed seed for repeatable comparisons. */
  seed: number | string;
}

export function validatePracticeTeam(team: CombatTeamInput, setup: Pick<PracticeSetup, 'roster' | 'config'>): string[] {
  const cfg = setup.config ?? DEFAULT_CONFIG;
  const units = indexRoster(setup.roster);
  const errs: string[] = [];
  if (team.units.length > cfg.player.maxLevel) errs.push(`At most ${cfg.player.maxLevel} units per side`);
  const seen = new Set<string>();
  const keys = new Set<string>();
  for (const u of team.units) {
    if (!units.has(u.key)) errs.push(`${u.key} is not loaded`);
    if (keys.has(u.key)) errs.push(`${u.key} used twice`);
    keys.add(u.key);
    if (!(u.level >= 1 && u.level <= cfg.unit.maxLevel)) errs.push(`${u.key}: level must be 1..${cfg.unit.maxLevel}`);
    if (!inHomeHalf(u.hex, cfg.board.rows, cfg.board.deployRows)) errs.push(`${u.key}: outside deployment zone`);
    if (seen.has(hexKey(u.hex))) errs.push(`Two units on ${hexKey(u.hex)}`);
    seen.add(hexKey(u.hex));
  }
  const want = statueCount(computeTraits(team.units, cfg), cfg);
  if ((team.statues?.length ?? 0) > want) errs.push(`Earth tier allows ${want} statue(s)`);
  for (const s of team.statues ?? []) if (seen.has(hexKey(s))) errs.push(`Statue on an occupied tile ${hexKey(s)}`);
  return errs;
}

export function runPractice(setup: PracticeSetup, recordFrames = true): CombatResult {
  const config = setup.config ?? DEFAULT_CONFIG;
  const seed = typeof setup.seed === 'number' ? setup.seed >>> 0 : deriveSeed(setup.seed);
  const champions = setup.champions ?? rollChampions(seed);
  return runFight({ config, roster: setup.roster, champions }, setup.teams, seed, recordFrames);
}
