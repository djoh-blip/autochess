/**
 * Minimal playtest UI. Everything game-related comes from @autochess/engine; this file only renders
 * state and turns clicks into engine actions.
 */
import {
  CLASSES,
  DEFAULT_CONFIG,
  ELEMENTS,
  activePlayers,
  buyFromShop,
  buyXp,
  championCandidates,
  completeRoster,
  computeTraits,
  createMatch,
  fielded,
  fixtureRoster,
  hexToPixel,
  hexDistance,
  moveUnit,
  opponentLabel,
  pairingKey,
  parsePairingKey,
  placeStatue,
  placeholderRoster,
  playerTraits,
  priceFor,
  projectedInterest,
  refreshShop,
  replayFight,
  resolveRound,
  rotate,
  rollChampions,
  runPractice,
  sellUnit,
  stageOf,
  statueCount,
  validatePracticeTeam,
  validateRoster,
  xpForLevel,
  type ActionResult,
  type ChampionRolls,
  type CombatResult,
  type CombatTeamInput,
  type Element,
  type Frame,
  type Hex,
  type MatchState,
  type PairingKey,
  type Roster,
  type SeatSetup,
  type TeamTraits,
  type UnitClass,
} from '@autochess/engine';
import rosterJson from '../../../content/roster.json';

const cfg = DEFAULT_CONFIG;
const app = document.getElementById('app')!;

// ------------------------------------------------------------------ roster loading

type RosterChoice = 'content' | 'placeholder' | 'fixture';
function loadRoster(choice: RosterChoice): { roster: Roster; note: string } {
  const content = rosterJson as unknown as Roster;
  if (choice === 'fixture') return { roster: fixtureRoster(), note: 'Using TEST FIXTURE units (invented stats, for checking combat systems only).' };
  if (choice === 'content' && content.units.length > 0) {
    const issues = validateRoster(content, cfg);
    if (issues.length === 0) {
      const missing = 60 - content.units.length;
      return { roster: completeRoster(content), note: missing > 0 ? `${content.units.length} real units loaded; the other ${missing} pairings are placeholders that do nothing in combat.` : '' };
    }
    return { roster: placeholderRoster(), note: `content/roster.json has ${issues.length} problem(s): ${issues.slice(0, 3).map((i) => `${i.path}: ${i.message}`).join('; ')}. Using placeholders.` };
  }
  return { roster: placeholderRoster(), note: 'No roster yet: units are placeholders that do nothing in combat (fights time out). Shop, pools, economy, traits and bots all work.' };
}

// ------------------------------------------------------------------ helpers

const EL_COLOR: Record<Element, string> = {
  Fire: '#e0533d', Electric: '#e8d23a', Wind: '#8fd6c2', Ice: '#8fc7ff', Water: '#3d7fe0', Nature: '#57b55a',
  Earth: '#a57a4a', Magma: '#c8461d', Metal: '#9aa3ad', Arcane: '#b05ad6', Light: '#f3eec5', Dark: '#5b4a7a',
};
const CLS_SHORT: Record<UnitClass, string> = { Assassin: 'As', Bruiser: 'Br', Caster: 'Ca', Slayer: 'Sl', Tank: 'Ta' };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const short = (k: PairingKey) => {
  const { element, cls } = parsePairingKey(k);
  return `${element.slice(0, 3)} ${CLS_SHORT[cls]}`;
};

interface BoardEnt {
  hex: Hex; // absolute board coords
  label: string;
  sub?: string;
  color: string;
  team: 0 | 1;
  hp?: number; // 0..1
  shield?: number;
  dead?: boolean;
  statue?: boolean;
  selected?: boolean;
  flags?: string;
}

const SIZE = 25;
function boardSvg(ents: BoardEnt[], opts: { clickable?: 'home' | 'all' | 'none'; highlight?: (h: Hex) => boolean } = {}): string {
  const w = Math.sqrt(3) * SIZE * 10.5 + 4;
  const h = SIZE * 1.5 * 9 + SIZE * 2 + 4;
  const pts = (cx: number, cy: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 180) * (60 * i - 30);
      return `${(cx + SIZE * Math.cos(a)).toFixed(1)},${(cy + SIZE * Math.sin(a)).toFixed(1)}`;
    }).join(' ');
  let s = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;
  for (let row = 0; row < 10; row++)
    for (let col = 0; col < 10; col++) {
      const { x, y } = hexToPixel({ col, row }, SIZE);
      const home = row >= 5;
      const hl = opts.highlight?.({ col, row });
      const fill = hl ? '#3a4a2a' : home ? '#232a36' : '#2a2330';
      const click = opts.clickable === 'all' || (opts.clickable === 'home' && home);
      s += `<polygon points="${pts(x + 2, y + 2)}" fill="${fill}" stroke="#3a4152" ${click ? `data-col="${col}" data-row="${row}" style="cursor:pointer"` : ''}/>`;
    }
  for (const e of ents) {
    if (e.dead) continue;
    const { x, y } = hexToPixel(e.hex, SIZE);
    const cx = x + 2;
    const cy = y + 2;
    const stroke = e.selected ? '#ffd54a' : e.team === 0 ? '#7fd1ff' : '#ff8a8a';
    if (e.statue) s += `<rect x="${cx - 12}" y="${cy - 12}" width="24" height="24" fill="#6b5236" stroke="${stroke}" stroke-width="2" pointer-events="none"/>`;
    else s += `<circle cx="${cx}" cy="${cy}" r="${SIZE * 0.72}" fill="${e.color}" stroke="${stroke}" stroke-width="${e.selected ? 3 : 2}" pointer-events="none"/>`;
    s += `<text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="9" fill="#000" font-weight="600">${esc(e.label)}</text>`;
    if (e.sub) s += `<text x="${cx}" y="${cy + 9}" text-anchor="middle" font-size="9" fill="#000">${esc(e.sub)}</text>`;
    if (e.hp !== undefined) {
      s += `<rect x="${cx - 16}" y="${cy - SIZE + 1}" width="32" height="4" fill="#400" pointer-events="none"/>`;
      s += `<rect x="${cx - 16}" y="${cy - SIZE + 1}" width="${32 * Math.max(0, Math.min(1, e.hp))}" height="4" fill="#4caf50" pointer-events="none"/>`;
      if (e.shield) s += `<rect x="${cx - 16}" y="${cy - SIZE - 3}" width="${32 * Math.min(1, e.shield)}" height="3" fill="#ddd" pointer-events="none"/>`;
    }
    if (e.flags) s += `<text x="${cx + 14}" y="${cy + 16}" font-size="10" fill="#fff">${esc(e.flags)}</text>`;
  }
  return s + '</svg>';
}

function traitsHtml(t: TeamTraits, meters?: Frame['meters'][0]): string {
  const rows = Object.values(t.byName)
    .filter((x) => x.points > 0 || (t.counts[x.name] ?? 0) > 0)
    .sort((a, b) => b.tier - a.tier || b.points - a.points);
  if (!rows.length) return '<div class="muted">No traits yet</div>';
  return rows
    .map((x) => {
      let tier = x.tier;
      let extra = '';
      if (meters) {
        if (x.name === 'Ice') tier = meters.ice;
        if (x.name === 'Light') tier = meters.light;
        if (x.name === 'Dark') {
          tier = meters.dark;
          extra = ` pts ${meters.darkPoints}`;
        }
        if (x.name === 'Metal') {
          tier = meters.metal;
          extra = ` pts ${meters.metalPoints}`;
        }
        if (x.name === 'Wind') extra = ` stacks ${meters.windStacks}`;
        if (x.name === 'Electric' && meters.thunder) extra = ' ⚡struck';
      }
      const on = tier >= 0;
      return `<div class="${on ? 'on' : 'off'}">${x.name} ${on ? `T${tier + 1}` : '–'} · ${x.points} [${x.thresholds.join('/')}]${x.next !== null && !meters ? ` next ${x.next}` : ''}${extra}${x.note ? ` <span class="muted">(${esc(x.note)})</span>` : ''}</div>`;
    })
    .join('');
}

// ------------------------------------------------------------------ app state

type Screen = 'setup' | 'match' | 'practice';
const ui = {
  screen: 'setup' as Screen,
  rosterChoice: 'content' as RosterChoice,
  seats: 8,
  seed: String(Math.floor(Math.random() * 1e6)),
  botBuilds: [] as string[],
  botLuck: [] as number[],
  match: null as MatchState | null,
  note: '',
  error: '',
  selected: null as string | null,
  pickingOffer: null as number | null,
  statueMode: null as number | null,
  inspect: null as number | null,
  lastResult: null as { fightIdx: number; result: CombatResult; frame: number } | null,
  timer: 0 as number,
};

function render(): void {
  if (ui.screen === 'setup') renderSetup();
  else if (ui.screen === 'match') renderMatch();
  else renderPractice();
}

// ------------------------------------------------------------------ setup screen

function renderSetup(): void {
  const { roster, note } = loadRoster(ui.rosterChoice);
  const builds = roster.builds;
  const n = ui.seats - 1;
  while (ui.botBuilds.length < n) ui.botBuilds.push(builds[ui.botBuilds.length % Math.max(1, builds.length)]?.id ?? '');
  while (ui.botLuck.length < n) ui.botLuck.push(cfg.bots.defaultLuck);
  app.innerHTML = `
    <h1>Autochess v0.1 playtest</h1>
    ${note ? `<div class="banner">${esc(note)}</div>` : ''}
    <div class="row">
      <div class="panel col">
        <h2>Match setup</h2>
        <label>Seats <select id="seats">${cfg.seats.allowed.map((s) => `<option ${s === ui.seats ? 'selected' : ''}>${s}</option>`).join('')}</select> (you + ${n} bots)</label>
        <label>Seed <input id="seed" value="${esc(ui.seed)}" size="10"/></label>
        <label>Roster <select id="roster">
          <option value="content" ${ui.rosterChoice === 'content' ? 'selected' : ''}>content/roster.json (placeholders while empty)</option>
          <option value="fixture" ${ui.rosterChoice === 'fixture' ? 'selected' : ''}>Test fixtures (dev check only)</option>
        </select></label>
        <table><tr><th>Seat</th><th>Build</th><th>Bot Luck</th></tr>
        ${Array.from({ length: n }, (_, i) => `<tr><td>Bot ${i + 1}</td>
          <td><select data-build="${i}">${builds.map((b) => `<option value="${b.id}" ${b.id === ui.botBuilds[i] ? 'selected' : ''}>${esc(b.label)}</option>`).join('') || '<option>(no builds)</option>'}</select></td>
          <td><select data-luck="${i}">${Array.from({ length: 10 }, (_, l) => `<option ${l + 1 === ui.botLuck[i] ? 'selected' : ''}>${l + 1}</option>`).join('')}</select></td></tr>`).join('')}
        </table>
        <button class="primary" id="start">Start match</button>
      </div>
      <div class="panel col">
        <h2>1v1 practice tool</h2>
        <p class="muted">Build both teams on one board, set levels, place statues, choose Champions, fight with a fixed seed.</p>
        <button id="practice">Open practice tool</button>
      </div>
    </div>`;
  app.querySelector<HTMLSelectElement>('#seats')!.onchange = (e) => {
    ui.seats = Number((e.target as HTMLSelectElement).value);
    ui.botBuilds = ui.botBuilds.slice(0, ui.seats - 1);
    ui.botLuck = ui.botLuck.slice(0, ui.seats - 1);
    render();
  };
  app.querySelector<HTMLInputElement>('#seed')!.onchange = (e) => (ui.seed = (e.target as HTMLInputElement).value);
  app.querySelector<HTMLSelectElement>('#roster')!.onchange = (e) => {
    ui.rosterChoice = (e.target as HTMLSelectElement).value as RosterChoice;
    ui.botBuilds = [];
    render();
  };
  app.querySelectorAll<HTMLSelectElement>('[data-build]').forEach((s) => (s.onchange = () => (ui.botBuilds[Number(s.dataset.build)] = s.value)));
  app.querySelectorAll<HTMLSelectElement>('[data-luck]').forEach((s) => (s.onchange = () => (ui.botLuck[Number(s.dataset.luck)] = Number(s.value))));
  app.querySelector<HTMLButtonElement>('#start')!.onclick = () => {
    const seats: SeatSetup[] = [{ kind: 'human', name: 'You' }];
    for (let i = 0; i < n; i++) seats.push({ kind: 'bot', name: `Bot ${i + 1}`, buildId: ui.botBuilds[i], luck: ui.botLuck[i] });
    ui.match = createMatch({ seed: ui.seed, roster, seats });
    ui.note = note;
    ui.screen = 'match';
    ui.lastResult = null;
    render();
  };
  app.querySelector<HTMLButtonElement>('#practice')!.onclick = () => {
    practice.roster = roster;
    practice.note = note;
    practice.champions = rollChampions(1);
    ui.screen = 'practice';
    render();
  };
}

// ------------------------------------------------------------------ match screen

function act(r: ActionResult): void {
  ui.error = r.ok ? '' : r.error;
  render();
}

function renderMatch(): void {
  const m = ui.match!;
  const me = m.players[0];
  const traits = playerTraits(m, me);
  const statues = statueCount(traits, m.config);
  const nextXp = me.level < m.config.player.maxLevel ? xpForLevel(me.level + 1, m.config) : null;
  const champs = championCandidates(m, me);
  const short_ = m.shortlists[0];
  const inspectP = ui.inspect !== null ? m.players[ui.inspect] : null;

  // Board entities.
  const ents: BoardEnt[] = [];
  let boardOwner = inspectP ?? me;
  for (const u of fielded(boardOwner)) {
    const { element } = parsePairingKey(u.key);
    ents.push({ hex: u.hex!, label: short(u.key), sub: `L${u.level}`, color: EL_COLOR[element], team: 0, selected: u.uid === ui.selected });
  }
  const tStatues = boardOwner === me ? me.statues.slice(0, statues) : [];
  tStatues.forEach((h) => h && ents.push({ hex: h, label: 'St', color: '#6b5236', team: 0, statue: true }));

  // Replay of the last fight overlays the board.
  let replayHtml = '';
  let svg: string;
  if (ui.lastResult && !inspectP) {
    const lr = ui.lastResult;
    const rec = m.history[m.history.length - 1]?.fights.find((f) => f.player === 0);
    const frame = lr.result.frames[Math.min(lr.frame, lr.result.frames.length - 1)];
    svg = boardSvg(frameEnts(frame, rec!.teams, rec!.side), { clickable: 'none' });
    replayHtml = combatPanel(lr.result, frame, rec!.side);
  } else svg = boardSvg(ents, { clickable: inspectP ? 'none' : 'home' });

  const benchHtml = Array.from({ length: m.config.player.benchSlots }, (_, i) => {
    const u = me.units.find((x) => x.bench === i);
    if (!u) return `<div class="slot" data-bench="${i}"></div>`;
    const { element } = parsePairingKey(u.key);
    return `<div class="slot filled" data-bench="${i}" style="background:${EL_COLOR[element]}33;${u.uid === ui.selected ? 'outline:2px solid #ffd54a' : ''}">${short(u.key)}<br>L${u.level}</div>`;
  }).join('');

  const offersHtml = me.offers
    .map((o, i) => {
      const prices = CLASSES.map((c) => `${c}: ${priceFor(me, pairingKey(o.element, c), m.config)}g`).join('<br>');
      return `<button class="offer ${ui.pickingOffer === i ? 'sel' : ''}" data-offer="${i}" ${o.used || !me.alive ? 'disabled' : ''} style="border-left:6px solid ${EL_COLOR[o.element]}">
        ${o.element}<br><span class="muted">${m.pool[o.element]} left</span><span class="prices">${prices}</span></button>`;
    })
    .join('');
  const classPicker =
    ui.pickingOffer !== null
      ? `<div class="bar">Choose class for ${me.offers[ui.pickingOffer].element}:
        ${CLASSES.map((c) => {
          const key = pairingKey(me.offers[ui.pickingOffer!].element, c);
          return `<button data-cls="${c}">${c} (${priceFor(me, key, m.config)}g)</button>`;
        }).join('')}
        <button data-cls="cancel">Cancel</button></div>`
      : '';

  const players = m.players
    .map((p) => {
      const sl = short_?.candidates.includes(p.idx);
      return `<tr><td>${p.idx === 0 ? '<b>You</b>' : esc(p.name)}</td><td>${p.alive ? p.hp : `out (#${p.placement})`}</td><td>${p.level}</td>
        <td>${p.kind === 'bot' ? `${esc(m.roster.builds.find((b) => b.id === p.buildId)?.label ?? '-')} · luck ${p.luck}` : ''}</td>
        <td>${sl ? `⚠ possible${short_!.ghost ? ' (copy)' : ''}` : ''}</td>
        <td>${p.alive && p.idx !== 0 ? `<button data-inspect="${p.idx}">${ui.inspect === p.idx ? 'close' : 'inspect'}</button>` : ''}</td></tr>`;
    })
    .join('');

  const lastLog = m.history[m.history.length - 1];
  const done = m.phase === 'done';
  app.innerHTML = `
    ${ui.note ? `<div class="banner">${esc(ui.note)}</div>` : ''}
    <div class="panel bar">
      <span class="stat">Round <b>${m.round}</b> (stage ${stageOf(m.round, m.config)}) ${m.round <= m.config.rounds.neutralRounds ? '· neutral' : '· PvP'}</span>
      <span class="stat">HP <b>${me.hp}</b></span>
      <span class="stat">Gold <b>${me.gold}</b> (+${projectedInterest(m, me)} interest)</span>
      <span class="stat">Level <b>${me.level}</b> · XP ${me.xp}${nextXp !== null ? `/${nextXp}` : ''}</span>
      <span class="stat">Fielded <b>${fielded(me).length}/${me.level}</b></span>
      <button id="xp" ${!me.alive || done ? 'disabled' : ''}>Buy XP (${m.config.economy.xpPurchaseCost}g)</button>
      <button id="refresh" ${!me.alive || done ? 'disabled' : ''}>Refresh (${m.config.economy.refreshCost}g)</button>
      <button class="primary" id="ready" ${done ? 'disabled' : ''}>${me.alive ? 'Ready' : 'Next round (spectating)'}</button>
      <button id="quit">Quit</button>
    </div>
    <div class="err">${esc(ui.error)}${done ? ` Match over: ${m.winner !== null ? esc(m.players[m.winner].name) : 'nobody'} wins.` : ''}</div>
    <div class="row">
      <div class="col">
        <div class="panel"><h2>Shop</h2><div class="offers">${offersHtml || '<span class="muted">No offers</span>'}</div>${classPicker}</div>
        <div class="panel">
          <h2>${inspectP ? `Inspecting ${esc(inspectP.name)}` : ui.lastResult ? 'Last fight replay' : 'Your board'}</h2>
          ${svg}
          ${!inspectP && !ui.lastResult ? `<h2>Bench</h2><div class="bench">${benchHtml}</div>
          <div class="bar" style="margin-top:6px">
            <button id="sell" class="danger" ${ui.selected ? '' : 'disabled'}>Sell selected</button>
            ${Array.from({ length: statues }, (_, i) => `<button data-statue="${i}" class="${ui.statueMode === i ? 'sel' : ''}">Place statue ${i + 1}</button>`).join('')}
            <span class="muted">Click a unit, then a tile or bench slot to move it.</span>
          </div>` : ''}
          ${ui.lastResult ? '<button id="closeReplay">Back to preparation</button>' : ''}
          ${replayHtml}
        </div>
      </div>
      <div class="col" style="flex:1;min-width:380px;max-width:760px">
        <div class="panel traits"><h2>Traits${inspectP ? ` (${esc(inspectP.name)})` : ''}</h2>${traitsHtml(inspectP ? playerTraits(m, inspectP) : traits)}</div>
        <div class="panel"><h2>Champion</h2>
          <div>${champs.length ? `Active candidate: ${champs.map((c) => `${short(c.key)} L${c.level}`).join(' / ')}${champs.length > 1 ? ' (tie: seeded pick)' : ''}` : '<span class="muted">No Champion fielded</span>'}</div>
          <div class="muted" style="font-size:12px">${ELEMENTS.map((e) => `${e}: ${m.champions[e]}`).join(' · ')}</div></div>
        <div class="panel"><h2>Element pools</h2><div class="pools">${ELEMENTS.map((e) => `<span style="color:${EL_COLOR[e]}">${e}</span><span>${m.pool[e]}</span>`).join('')}</div></div>
        <div class="panel"><h2>Players</h2><table><tr><th></th><th>HP</th><th>Lvl</th><th>Build</th><th>Next opp.</th><th></th></tr>${players}</table></div>
      </div>
    </div>
    ${lastLog ? roundLogHtml(m, lastLog) : ''}`;
  wireMatch();
}

function frameEnts(frame: Frame, teams: [CombatTeamInput, CombatTeamInput], side: 0 | 1): BoardEnt[] {
  // Show the human's side at the bottom.
  const flip = side === 1;
  const keys: (PairingKey | 'Statue')[] = [];
  const levels: number[] = [];
  for (const t of [0, 1] as const) {
    for (const u of teams[t].units) {
      keys.push(u.key);
      levels.push(u.level);
    }
    const nStat = frame.entities.filter((e) => e.team === t && e.statue).length;
    for (let i = 0; i < nStat; i++) {
      keys.push('Statue');
      levels.push(0);
    }
  }
  return frame.entities.map((e, i) => {
    const key = keys[i];
    const hex = flip ? rotate(e.hex) : e.hex;
    const team = (flip ? 1 - e.team : e.team) as 0 | 1;
    if (e.statue || key === 'Statue') return { hex, label: 'St', color: '#6b5236', team, statue: true, hp: e.hp / e.maxHp, dead: !e.alive };
    const { element } = parsePairingKey(key);
    return {
      hex,
      label: short(key),
      sub: `L${levels[i]}`,
      color: EL_COLOR[element],
      team,
      hp: e.hp / e.maxHp,
      shield: e.shield / e.maxHp,
      dead: !e.alive,
      flags: `${e.stunned ? '✶' : ''}${e.chilled ? '❄' : ''}${e.casting ? '…' : ''}`,
    };
  });
}

function combatPanel(res: CombatResult, frame: Frame, side: 0 | 1): string {
  const me = side;
  const them = (1 - side) as 0 | 1;
  const outcome = res.winner === null ? `Draw (${res.reason})` : res.winner === me ? 'Victory' : 'Defeat';
  return `
    <div class="bar"><b>${outcome}</b> · ${(res.durationMs / 1000).toFixed(2)}s · survivors ${res.survivors[me]} vs ${res.survivors[them]} · t=${(frame.t / 1000).toFixed(1)}s
      <button id="replay">Replay</button></div>
    <div class="row"><div class="traits"><h2>Your meters</h2>${traitsHtml(res.traits[me], frame.meters[me])}</div>
    <div class="traits"><h2>Enemy meters</h2>${traitsHtml(res.traits[them], frame.meters[them])}</div></div>
    <div class="log">${res.log.map((l) => `[${(l.t / 1000).toFixed(2)}] ${esc(l.text)}`).join('<br>')}</div>`;
}

function roundLogHtml(m: MatchState, log: MatchState['history'][0]): string {
  const rows = log.players
    .map(
      (p) => `<tr><td>${esc(p.name)}</td><td>${p.build ? esc(p.build) : ''}${p.luck ? ` / L${p.luck}` : ''}</td><td>${p.income}+${p.interestPaid}</td>
      <td>${p.spent.units}/${p.spent.xp}/${p.spent.refresh}</td><td>${p.level}</td><td>${esc(p.board.join(', '))}</td><td>${esc(p.activeTraits.join(', '))}</td>
      <td>${esc(p.champion ?? '-')}</td><td>${esc(p.opponent)}</td><td>${(p.combatMs / 1000).toFixed(1)}s</td><td>${p.enemySurvivors}</td><td>-${p.damageTaken} → ${p.hpAfter}</td></tr>`,
    )
    .join('');
  const mine = log.fights.find((f) => f.player === 0);
  return `<div class="panel"><h2>Round ${log.round} results</h2>
    ${mine ? `<p><b>${esc(mine.summary)}</b></p>` : ''}
    <table><tr><th>Player</th><th>Build/Luck</th><th>Income+Int</th><th>Spent u/xp/rr</th><th>Lvl</th><th>Board</th><th>Traits</th><th>Champion</th><th>Opponent</th><th>Length</th><th>Enemy surv.</th><th>Damage</th></tr>${rows}</table>
    <details><summary>Bot purchases, pools at lock</summary>
      <div class="log">${log.players.filter((p) => p.botPurchases).map((p) => `${esc(p.name)}: ${esc(p.botPurchases!.join('; ') || 'none')}`).join('<br>')}<br><br>
      ${ELEMENTS.map((e) => `${e} ${log.poolsAtLock[e]}`).join(' · ')}</div></details></div>`;
  void m;
}

function playReplay(res: CombatResult): void {
  window.clearInterval(ui.timer);
  ui.lastResult!.frame = 0;
  ui.timer = window.setInterval(() => {
    if (!ui.lastResult || ui.lastResult.result !== res) return window.clearInterval(ui.timer);
    ui.lastResult.frame += 1;
    if (ui.lastResult.frame >= res.frames.length - 1) window.clearInterval(ui.timer);
    render();
  }, 50);
}

function wireMatch(): void {
  const m = ui.match!;
  const q = <T extends Element_ = HTMLElement>(sel: string) => app.querySelector<T>(sel);
  type Element_ = HTMLElement;
  q('#quit')!.onclick = () => {
    window.clearInterval(ui.timer);
    ui.screen = 'setup';
    render();
  };
  q('#xp')!.onclick = () => act(buyXp(m, 0));
  q('#refresh')!.onclick = () => act(refreshShop(m, 0));
  q('#ready')!.onclick = () => {
    ui.selected = null;
    ui.pickingOffer = null;
    ui.statueMode = null;
    ui.inspect = null;
    ui.error = '';
    const alive = m.players[0].alive;
    const log = resolveRound(m);
    const mine = log.fights.find((f) => f.player === 0);
    if (mine && alive) {
      const result = replayFight(m, mine, true);
      ui.lastResult = { fightIdx: 0, result, frame: 0 };
      playReplay(result);
    } else ui.lastResult = null;
    render();
  };
  q('#closeReplay') && (q('#closeReplay')!.onclick = () => {
    window.clearInterval(ui.timer);
    ui.lastResult = null;
    render();
  });
  q('#replay') && (q('#replay')!.onclick = () => playReplay(ui.lastResult!.result));
  q('#sell') && (q('#sell')!.onclick = () => {
    const r = sellUnit(m, 0, ui.selected!);
    ui.selected = null;
    act(r);
  });
  app.querySelectorAll<HTMLElement>('[data-offer]').forEach((b) => (b.onclick = () => {
    ui.pickingOffer = Number(b.dataset.offer);
    render();
  }));
  app.querySelectorAll<HTMLElement>('[data-cls]').forEach((b) => (b.onclick = () => {
    const c = b.dataset.cls!;
    const offer = ui.pickingOffer!;
    ui.pickingOffer = null;
    if (c === 'cancel') return render();
    act(buyFromShop(m, 0, offer, c as UnitClass));
  }));
  app.querySelectorAll<HTMLElement>('[data-inspect]').forEach((b) => (b.onclick = () => {
    const i = Number(b.dataset.inspect);
    ui.inspect = ui.inspect === i ? null : i;
    ui.lastResult = null;
    render();
  }));
  app.querySelectorAll<HTMLElement>('[data-statue]').forEach((b) => (b.onclick = () => {
    ui.statueMode = Number(b.dataset.statue);
    ui.selected = null;
    render();
  }));
  app.querySelectorAll<HTMLElement>('[data-bench]').forEach((el) => (el.onclick = () => {
    const slot = Number(el.dataset.bench);
    const u = m.players[0].units.find((x) => x.bench === slot);
    if (ui.selected) {
      const r = moveUnit(m, 0, ui.selected, { bench: slot });
      ui.selected = null;
      return act(r);
    }
    ui.selected = u?.uid ?? null;
    render();
  }));
  app.querySelectorAll<SVGElement>('[data-col]').forEach((el) =>
    el.addEventListener('click', () => {
      const hex = { col: Number(el.dataset.col), row: Number(el.dataset.row) };
      if (ui.statueMode !== null) {
        const r = placeStatue(m, 0, ui.statueMode, hex);
        ui.statueMode = null;
        return act(r);
      }
      const u = m.players[0].units.find((x) => x.hex && x.hex.col === hex.col && x.hex.row === hex.row);
      if (ui.selected) {
        const r = moveUnit(m, 0, ui.selected, { hex });
        ui.selected = null;
        return act(r);
      }
      ui.selected = u?.uid ?? null;
      render();
    }),
  );
  void activePlayers;
  void opponentLabel;
}

// ------------------------------------------------------------------ practice tool

const practice = {
  roster: placeholderRoster() as Roster,
  note: '',
  teams: [
    { name: 'Blue (bottom)', units: [], statues: [] },
    { name: 'Red (top)', units: [], statues: [] },
  ] as [CombatTeamInput, CombatTeamInput],
  side: 0 as 0 | 1,
  element: 'Fire' as Element,
  cls: 'Tank' as UnitClass,
  level: 1,
  champions: rollChampions(1) as ChampionRolls,
  seed: '1',
  statueMode: false,
  result: null as CombatResult | null,
  frame: 0,
  timer: 0,
  error: '',
};

function renderPractice(): void {
  const P = practice;
  const ents: BoardEnt[] = [];
  let svg: string;
  if (P.result) {
    const frame = P.result.frames[Math.min(P.frame, P.result.frames.length - 1)];
    svg = boardSvg(frameEnts(frame, P.teams, 0), { clickable: 'none' });
  } else {
    for (const t of [0, 1] as const) {
      for (const u of P.teams[t].units) {
        const { element } = parsePairingKey(u.key);
        ents.push({ hex: t === 0 ? u.hex : rotate(u.hex), label: short(u.key), sub: `L${u.level}`, color: EL_COLOR[element], team: t });
      }
      for (const s of P.teams[t].statues ?? []) ents.push({ hex: t === 0 ? s : rotate(s), label: 'St', color: '#6b5236', team: t, statue: true });
    }
    svg = boardSvg(ents, { clickable: 'all', highlight: (h) => (P.side === 0 ? h.row >= 5 : h.row < 5) && false });
  }
  const traits = P.teams.map((t) => computeTraits(t.units, cfg));
  const frame = P.result ? P.result.frames[Math.min(P.frame, P.result.frames.length - 1)] : null;
  app.innerHTML = `
    ${P.note ? `<div class="banner">${esc(P.note)}</div>` : ''}
    <div class="panel bar">
      <b>1v1 practice</b>
      <label>Placing for <select id="side"><option value="0" ${P.side === 0 ? 'selected' : ''}>Blue (bottom)</option><option value="1" ${P.side === 1 ? 'selected' : ''}>Red (top)</option></select></label>
      <select id="el">${ELEMENTS.map((e) => `<option ${e === P.element ? 'selected' : ''}>${e}</option>`).join('')}</select>
      <select id="cls">${CLASSES.map((c) => `<option ${c === P.cls ? 'selected' : ''}>${c}</option>`).join('')}</select>
      <label>Level <select id="lvl">${Array.from({ length: 10 }, (_, i) => `<option ${i + 1 === P.level ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
      <button id="stat" class="${P.statueMode ? 'sel' : ''}">Statue mode</button>
      <label>Seed <input id="pseed" value="${esc(P.seed)}" size="8"/></label>
      <button class="primary" id="fight">Fight</button>
      <button id="replay" ${P.result ? '' : 'disabled'}>Replay</button>
      <button id="edit" ${P.result ? '' : 'disabled'}>Edit setup</button>
      <button id="reset" class="danger">Reset</button>
      <button id="back">Back</button>
    </div>
    <div class="err">${esc(P.error)}</div>
    <div class="row">
      <div class="panel">${svg}<div class="muted">Click a tile in a team's half to place the selected unit (click it again to remove). Statue mode places Earth Statues.</div></div>
      <div class="col">
        <div class="panel traits"><h2>Blue traits</h2>${traitsHtml(traits[0], frame?.meters[0])}</div>
        <div class="panel traits"><h2>Red traits</h2>${traitsHtml(traits[1], frame?.meters[1])}</div>
        <div class="panel"><h2>Champion rolls</h2><div class="pools">${ELEMENTS.map(
          (e) => `<span>${e}</span><select data-champ="${e}">${CLASSES.map((c) => `<option ${P.champions[e] === c ? 'selected' : ''}>${c}</option>`).join('')}</select>`,
        ).join('')}</div></div>
      </div>
    </div>
    ${P.result ? `<div class="panel">${practiceResult(P.result, frame!)}</div>` : ''}`;
  wirePractice();
}

function practiceResult(res: CombatResult, frame: Frame): string {
  const w = res.winner === null ? `Draw (${res.reason})` : res.winner === 0 ? 'Blue wins' : 'Red wins';
  const ents = res.entities
    .map((e) => `<tr><td>${e.team === 0 ? 'Blue' : 'Red'}</td><td>${esc(e.label)}${e.champion ? ' ★' : ''}</td><td>${e.level}</td><td>${e.alive ? 'alive' : 'dead'}</td><td>${Math.round(e.hp)}/${Math.round(e.maxHp)}</td><td>${Math.round(e.damageDealt)}</td><td>${e.casts}</td></tr>`)
    .join('');
  return `<div class="bar"><b>${w}</b> · ${(res.durationMs / 1000).toFixed(2)}s · survivors ${res.survivors[0]} / ${res.survivors[1]} · t=${(frame.t / 1000).toFixed(1)}s</div>
    <div class="row"><table><tr><th>Team</th><th>Unit</th><th>Lvl</th><th></th><th>HP</th><th>Dmg</th><th>Casts</th></tr>${ents}</table>
    <div class="log" style="flex:1;min-width:300px">${res.log.map((l) => `[${(l.t / 1000).toFixed(2)}] ${esc(l.text)}`).join('<br>')}</div></div>`;
}

function wirePractice(): void {
  const P = practice;
  const q = (s: string) => app.querySelector<HTMLElement>(s)!;
  q('#side').onchange = (e) => (P.side = Number((e.target as HTMLSelectElement).value) as 0 | 1);
  q('#el').onchange = (e) => (P.element = (e.target as HTMLSelectElement).value as Element);
  q('#cls').onchange = (e) => (P.cls = (e.target as HTMLSelectElement).value as UnitClass);
  q('#lvl').onchange = (e) => (P.level = Number((e.target as HTMLSelectElement).value));
  q('#pseed').onchange = (e) => (P.seed = (e.target as HTMLInputElement).value);
  q('#stat').onclick = () => {
    P.statueMode = !P.statueMode;
    render();
  };
  q('#back').onclick = () => {
    window.clearInterval(P.timer);
    ui.screen = 'setup';
    render();
  };
  q('#reset').onclick = () => {
    window.clearInterval(P.timer);
    P.teams[0].units = [];
    P.teams[1].units = [];
    P.teams[0].statues = [];
    P.teams[1].statues = [];
    P.result = null;
    P.error = '';
    render();
  };
  q('#edit').onclick = () => {
    window.clearInterval(P.timer);
    P.result = null;
    render();
  };
  const fight = () => {
    const errs = [...validatePracticeTeam(P.teams[0], { roster: P.roster }), ...validatePracticeTeam(P.teams[1], { roster: P.roster })];
    if (errs.length) {
      P.error = errs.join('; ');
      return render();
    }
    P.error = '';
    P.result = runPractice({ roster: P.roster, teams: P.teams, champions: P.champions, seed: P.seed });
    P.frame = 0;
    window.clearInterval(P.timer);
    const res = P.result;
    P.timer = window.setInterval(() => {
      if (P.result !== res) return window.clearInterval(P.timer);
      P.frame += 1;
      if (P.frame >= res.frames.length - 1) window.clearInterval(P.timer);
      render();
    }, 50);
    render();
  };
  q('#fight').onclick = fight;
  q('#replay').onclick = fight; // same setup + same seed -> identical fight
  app.querySelectorAll<HTMLSelectElement>('[data-champ]').forEach((s) => (s.onchange = () => (P.champions[s.dataset.champ as Element] = s.value as UnitClass)));
  app.querySelectorAll<SVGElement>('[data-col]').forEach((el) =>
    el.addEventListener('click', () => {
      const abs = { col: Number(el.dataset.col), row: Number(el.dataset.row) };
      const side: 0 | 1 = abs.row >= 5 ? 0 : 1;
      const home = side === 0 ? abs : rotate(abs);
      const team = P.teams[side];
      const same = (h: Hex) => h.col === home.col && h.row === home.row;
      const existing = team.units.findIndex((u) => same(u.hex));
      const st = (team.statues ?? []).findIndex(same);
      if (existing >= 0) team.units.splice(existing, 1);
      else if (st >= 0) team.statues!.splice(st, 1);
      else if (P.statueMode) {
        const max = statueCount(computeTraits(team.units, cfg), cfg);
        if ((team.statues ?? []).length >= max) P.error = `Earth tier allows ${max} statue(s) for this team`;
        else (team.statues ??= []).push(home);
      } else {
        const key = pairingKey(P.element, P.cls);
        if (team.units.some((u) => u.key === key)) P.error = `${key} is already on this team`;
        else if (team.units.length >= cfg.player.maxLevel) P.error = 'Max 10 units per side';
        else {
          team.units.push({ key, level: P.level, hex: home });
          P.error = '';
        }
      }
      render();
    }),
  );
  void hexDistance;
}

render();
