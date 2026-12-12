/**
 * Playtest client. Everything game-related comes from @autochess/engine; this file only renders state and
 * turns clicks and drags into engine actions. Art lives in art.ts, the hex board in board.ts.
 */
import {
  CLASSES,
  DEFAULT_CONFIG,
  ELEMENTS,
  buyFromShop,
  buyXp,
  championCandidates,
  completeRoster,
  computeTraits,
  createMatch,
  fielded,
  fixtureRoster,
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
  totalUnitCost,
  validatePracticeTeam,
  validateRoster,
  xpForLevel,
  type ActionResult,
  type ChampionRolls,
  type CombatResult,
  type CombatTeamInput,
  type Element,
  type FightRecord,
  type Frame,
  type Hex,
  type MatchState,
  type PairingKey,
  type PlayerState,
  type Roster,
  type SeatSetup,
  type TeamTraits,
  type TraitStatus,
  type UnitClass,
} from '@autochess/engine';
import rosterJson from '../../../content/roster.json';
import { EL_COLOR, classIcon, elementDot, tokenDefs, tokenSvg, type TokenOpts } from './art.ts';
import { boardSvg, replayTokens, teamTokens, type BoardToken } from './board.ts';
import { combatFx } from './fx.ts';
import { traitInfo } from './traitInfo.ts';
import { abilityHtml, TRAIT_TEXT } from './unitText.ts';

const cfg = DEFAULT_CONFIG;
const app = document.getElementById('app')!;

// Shared gradients for every SVG on the page.
const defsHost = document.createElement('div');
defsHost.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${tokenDefs()}</svg>`;
document.body.prepend(defsHost);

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

// ------------------------------------------------------------------ small helpers

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const unitName = (k: PairingKey) => {
  const { element, cls } = parsePairingKey(k);
  return `${element} ${cls}`;
};
const isElement = (n: string): n is Element => (ELEMENTS as readonly string[]).includes(n);

const HEART = '<svg class="ico" viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.3C1 8.3 3.2 4.5 6.9 4.5c2.1 0 3.5 1.1 5.1 3 1.6-1.9 3-3 5.1-3 3.7 0 5.9 3.8 4.5 7.2C19.5 16.4 12 21 12 21z" fill="#ff5a6e"/></svg>';
const COIN = '<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#f5c542" stroke="#a87b12" stroke-width="2"/><path d="M12 7v10M9 9.5h4.5a1.8 1.8 0 010 3.6H10.5a1.8 1.8 0 000 3.6H15" stroke="#8a6410" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>';

function miniToken(o: Omit<TokenOpts, 'x' | 'y' | 'r'>, size = 52): string {
  return `<svg width="${size}" height="${size}" viewBox="-30 -32 60 60">${tokenSvg({ ...o, x: 0, y: 0, r: 22 })}</svg>`;
}

// ------------------------------------------------------------------ traits

function traitTipBody(x: TraitStatus, tier: number): string {
  const icon = isElement(x.name) ? elementDot(x.name, 14) : classIcon(x.name as UnitClass, 15);
  const info = traitInfo(x.name, cfg);
  const tierRows = info.tiers
    .map((txt, i) => {
      const active = info.cumulative ? i <= tier : i === tier;
      return `<li class="${active ? 'active' : ''}"><b>${x.thresholds[i] ?? ''}</b><span>${esc(txt)}</span></li>`;
    })
    .join('');
  return `<div class="tt-head" style="--tc:${isElement(x.name) ? EL_COLOR[x.name] : '#e9dcc0'}">${icon}<b>${x.name}</b><span>${x.points} pt${x.points === 1 ? '' : 's'}${x.next !== null ? ` · next at ${x.next}` : ''}</span></div>
      <div class="tt-counts">${esc(info.counts)}</div>
      <ul>${tierRows}</ul>
      ${info.note ? `<div class="tt-note">${esc(info.note)}</div>` : ''}
      ${x.note ? `<div class="tt-note">${esc(x.note)}</div>` : ''}`;
}

/** Trait status for the floating trait card: the viewed player's, or an empty team's. */
function traitStatusFor(name: string): TraitStatus | null {
  const m = ui.screen === 'match' ? ui.match : null;
  const t = m ? playerTraits(m, m.players[ui.inspect ?? 0]) : computeTraits([], cfg);
  return (t.byName as Record<string, TraitStatus>)[name] ?? null;
}

function traitRow(x: TraitStatus, tierOverride?: number, extra = ''): string {
  const tier = tierOverride ?? x.tier;
  const on = tier >= 0;
  const icon = isElement(x.name) ? elementDot(x.name, 14) : classIcon(x.name as UnitClass, 15);
  const pips = x.thresholds.map((th, i) => `<span class="pip ${i <= tier ? 'on' : x.points >= th ? 'reach' : ''}">${th}</span>`).join('');
  const color = isElement(x.name) ? EL_COLOR[x.name] : '#cfd6e6';
  const info = traitInfo(x.name, cfg);
  const tierRows = info.tiers
    .map((txt, i) => {
      const active = info.cumulative ? i <= tier : i === tier;
      return `<li class="${active ? 'active' : ''}"><b>${x.thresholds[i] ?? ''}</b><span>${esc(txt)}</span></li>`;
    })
    .join('');
  const tip = `<div class="t-tip" role="tooltip">${traitTipBody(x, tier)}</div>`;
  void tierRows;
  return `<div class="trait ${on ? 'on' : 'off'}" style="--tc:${color}" tabindex="0">${tip}
    <span class="t-icon">${icon}</span>
    <span class="t-name">${x.name}</span>
    <span class="t-pts">${x.points}</span>
    <span class="t-pips">${pips}</span>
    ${extra ? `<span class="t-extra">${esc(extra)}</span>` : ''}
  </div>`;
}

function traitsHtml(t: TeamTraits, meters?: Frame['meters'][0]): string {
  const rows = Object.values(t.byName)
    .filter((x) => x.points > 0 || (t.counts[x.name] ?? 0) > 0)
    .sort((a, b) => b.tier - a.tier || b.points - a.points);
  const rest = meters
    ? ''
    : Object.values(t.byName)
        .filter((x) => !rows.includes(x))
        .sort((a, b) => Number(isElement(b.name)) - Number(isElement(a.name)) || a.name.localeCompare(b.name))
        .map((x) => `<span class="trait-chip" data-trait="${x.name}" tabindex="0">${isElement(x.name) ? elementDot(x.name, 13) : classIcon(x.name as UnitClass, 14)}${x.name}</span>`)
        .join('');
  const allHtml = rest ? `<div class="all-traits"><div class="at-head">${rows.length ? 'Other traits' : 'All traits'} <span>hover for details</span></div><div class="at-grid">${rest}</div></div>` : '';
  if (!rows.length) return `<div class="empty">Field units to light up traits</div>${allHtml}`;
  return rows
    .map((x) => {
      let tier: number | undefined;
      let extra = '';
      if (meters) {
        if (x.name === 'Ice') tier = meters.ice;
        if (x.name === 'Light') tier = meters.light;
        if (x.name === 'Dark') {
          tier = meters.dark;
          extra = `${meters.darkPoints} pts`;
        }
        if (x.name === 'Metal') {
          tier = meters.metal;
          extra = `${meters.metalPoints} pts`;
        }
        if (x.name === 'Wind') extra = `${meters.windStacks} stacks`;
        if (x.name === 'Electric' && meters.thunder) extra = '⚡ struck';
      }
      return traitRow(x, tier, extra);
    })
    .join('') + allHtml;
}

// ------------------------------------------------------------------ drag and drop

interface DragHandlers {
  click(payload: string): void;
  drop(payload: string, target: HTMLElement | null): void;
  ghost(payload: string): string;
}
let dragHandlers: DragHandlers | null = null;
let drag: { payload: string; x: number; y: number; moved: boolean; ghost: HTMLDivElement | null } | null = null;
const DROP_SEL = '[data-col],[data-bench],[data-sell]';

app.addEventListener('pointerdown', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement | SVGElement>('[data-drag]');
  if (!el || e.button !== 0 || !dragHandlers) return;
  drag = { payload: el.dataset.drag!, x: e.clientX, y: e.clientY, moved: false, ghost: null };
  e.preventDefault();
});
window.addEventListener('pointermove', (e) => {
  if (!drag || !dragHandlers) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
    drag.moved = true;
    drag.ghost = document.createElement('div');
    drag.ghost.className = 'drag-ghost';
    drag.ghost.innerHTML = dragHandlers.ghost(drag.payload);
    document.body.appendChild(drag.ghost);
    document.body.classList.add('dragging');
  }
  if (drag.ghost) {
    drag.ghost.style.transform = `translate(${e.clientX - 32}px, ${e.clientY - 34}px)`;
    document.querySelectorAll('.drop-hover').forEach((x) => x.classList.remove('drop-hover'));
    document.elementFromPoint(e.clientX, e.clientY)?.closest(DROP_SEL)?.classList.add('drop-hover');
  }
});
window.addEventListener('pointerup', (e) => {
  if (!drag || !dragHandlers) return;
  const d = drag;
  drag = null;
  // Find the drop target before hiding drag-only zones (like the sell overlay).
  const target = d.moved ? (document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(DROP_SEL) ?? null) : null;
  d.ghost?.remove();
  document.body.classList.remove('dragging');
  document.querySelectorAll('.drop-hover').forEach((x) => x.classList.remove('drop-hover'));
  if (!d.moved) return dragHandlers.click(d.payload);
  dragHandlers.drop(d.payload, target);
});

// ------------------------------------------------------------------ replay player (match + practice)

interface Replay {
  res: CombatResult;
  flip: boolean;
  t: number;
  playing: boolean;
  speed: number;
  last: number;
  raf: number;
  lastMeters: number;
  /** Rebuild the meters panel. */
  meters: (frame: Frame) => string;
  outcome: () => string;
}
let replay: Replay | null = null;

function stopReplay(): void {
  if (replay) cancelAnimationFrame(replay.raf);
  replay = null;
}

function startReplay(res: CombatResult, flip: boolean, meters: Replay['meters'], outcome: Replay['outcome']): void {
  stopReplay();
  replay = { res, flip, t: 0, playing: true, speed: 1, last: performance.now(), raf: 0, lastMeters: -1e9, meters, outcome };
  const r = replay;
  const loop = (now: number) => {
    if (replay !== r) return;
    if (r.playing) {
      r.t = Math.min(r.res.durationMs, r.t + (now - r.last) * r.speed);
      if (r.t >= r.res.durationMs) r.playing = false;
    }
    r.last = now;
    drawReplay();
    r.raf = requestAnimationFrame(loop);
  };
  r.raf = requestAnimationFrame(loop);
}

function replayEnd(): number {
  return replay ? replay.res.durationMs : 0;
}

/** Update only the replay parts of the page (board, clock, meters, outcome). */
function drawReplay(force = false): void {
  const r = replay;
  if (!r) return;
  const host = document.getElementById('board-host');
  if (!host) return;
  const st = replayTokens(r.res, r.t, r.flip);
  const { frame } = st;
  const layers = combatFx(r.res, r.t, r.flip, st);
  host.innerHTML = boardSvg(st.tokens, { clickable: 'none', cls: 'live-fight', underlay: layers.under, overlay: layers.over });
  const clock = document.getElementById('rp-clock');
  if (clock) clock.textContent = `${(r.t / 1000).toFixed(1)}s / ${(r.res.durationMs / 1000).toFixed(1)}s`;
  const scrub = document.getElementById('rp-scrub') as HTMLInputElement | null;
  if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(r.t));
  const play = document.getElementById('rp-play');
  if (play) play.textContent = r.playing ? '❚❚' : '▶';
  const m = document.getElementById('meters-host');
  if (m && (force || (r.t !== r.lastMeters && (Math.abs(r.t - r.lastMeters) > 250 || !r.playing) && !m.matches(':hover')))) {
    m.innerHTML = r.meters(frame);
    r.lastMeters = r.t;
  }
  const over = document.getElementById('rp-outcome');
  if (over) {
    const done = r.t >= r.res.durationMs;
    if (done && !over.innerHTML) over.innerHTML = r.outcome();
    if (!done && over.innerHTML) over.innerHTML = '';
  }
}

function replayControls(extra = ''): string {
  const r = replay!;
  return `<div class="rp-bar">
    <button id="rp-play" class="icon-btn">${r.playing ? '❚❚' : '▶'}</button>
    <input id="rp-scrub" type="range" min="0" max="${replayEnd()}" step="10" value="${Math.round(r.t)}"/>
    <span id="rp-clock" class="clock"></span>
    <span class="speeds">${[1, 2, 4, 8].map((s) => `<button data-speed="${s}" class="chip ${r.speed === s ? 'sel' : ''}">${s}×</button>`).join('')}</span>
    <button id="rp-skip" class="chip">Skip ⏭</button>
    ${extra}
  </div>`;
}

function wireReplayControls(): void {
  const r = replay;
  if (!r) return;
  const play = document.getElementById('rp-play');
  if (play)
    play.onclick = () => {
      if (r.t >= r.res.durationMs) r.t = 0;
      r.playing = !r.playing;
      r.last = performance.now();
    };
  const scrub = document.getElementById('rp-scrub') as HTMLInputElement | null;
  if (scrub)
    scrub.oninput = () => {
      r.t = Number(scrub.value);
      drawReplay(true);
    };
  document.getElementById('rp-skip')!.onclick = () => {
    r.t = r.res.durationMs;
    r.playing = false;
    drawReplay(true);
  };
  app.querySelectorAll<HTMLElement>('[data-speed]').forEach(
    (b) =>
      (b.onclick = () => {
        r.speed = Number(b.dataset.speed);
        app.querySelectorAll('[data-speed]').forEach((x) => x.classList.toggle('sel', x === b));
      }),
  );
  drawReplay(true);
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
  statueMode: null as number | null,
  inspect: null as number | null,
  fight: null as { rec: FightRecord; result: CombatResult } | null,
  showLog: false,
};

// Transient feedback that survives full re-renders: screen fade-in, round banner,
// gold change pulse and the "just bought" glow on a bench slot.
const feel = { screen: '', round: 0, gold: -1, flashUid: '', flashUntil: 0, shop: '', offersRef: null as unknown };

function showRoundBanner(title: string, sub: string, pvp: boolean): void {
  document.querySelector('.round-banner')?.remove();
  const el = document.createElement('div');
  el.className = `round-banner ${pvp ? 'pvp' : 'neutral'}`;
  el.innerHTML = `<div class="rb-inner"><div class="rb-orn"></div><div class="rb-title">${title}</div><div class="rb-sub">${sub}</div><div class="rb-orn"></div></div>`;
  el.addEventListener('animationend', (e) => e.target === el && el.remove());
  document.body.appendChild(el);
}

let toastTimer = 0;
function render(): void {
  dragHandlers = null;
  if (ui.screen !== 'match' || !ui.fight) {
    if (ui.screen !== 'practice' || !practice.result) stopReplay();
  }
  if (ui.screen === 'setup') renderSetup();
  else if (ui.screen === 'match') renderMatch();
  else renderPractice();
  if (feel.screen !== ui.screen) {
    feel.screen = ui.screen;
    (app.firstElementChild as HTMLElement | null)?.classList.add('screen-in');
  }
  const err = ui.screen === 'practice' ? practice.error : ui.error;
  if (err) {
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => document.querySelector('.toast')?.classList.add('gone'), 3000);
  }
}

function toastHtml(msg: string): string {
  return msg ? `<div class="toast">${esc(msg)}</div>` : '';
}

// ------------------------------------------------------------------ setup screen

function renderSetup(): void {
  const { roster, note } = loadRoster(ui.rosterChoice);
  const builds = roster.builds;
  const n = ui.seats - 1;
  while (ui.botBuilds.length < n) ui.botBuilds.push(builds[ui.botBuilds.length % Math.max(1, builds.length)]?.id ?? '');
  while (ui.botLuck.length < n) ui.botLuck.push(cfg.bots.defaultLuck);
  const deco = ELEMENTS.map((e, i) => miniToken({ team: (i % 2) as 0 | 1, element: e, cls: CLASSES[i % CLASSES.length] }, 46)).join('');
  app.innerHTML = `
    <div class="title-screen">
      <div class="logo"><div class="logo-deco">${deco}</div><h1>AUTOCHESS</h1><div class="tag">v0.1 playtest</div></div>
      ${note ? `<div class="banner">${esc(note)}</div>` : ''}
      <div class="menu">
        <div class="card big">
          <h2>Play a match</h2>
          <div class="form">
            <label>Players <select id="seats">${cfg.seats.allowed.map((s) => `<option ${s === ui.seats ? 'selected' : ''}>${s}</option>`).join('')}</select><span class="muted">you + ${n} bots</span></label>
            <label>Seed <input id="seed" value="${esc(ui.seed)}" size="10"/></label>
            <label>Roster <select id="roster">
              <option value="content" ${ui.rosterChoice === 'content' ? 'selected' : ''}>content/roster.json (placeholders while empty)</option>
              <option value="fixture" ${ui.rosterChoice === 'fixture' ? 'selected' : ''}>Test fixtures (dev check only)</option>
            </select></label>
          </div>
          <details class="bots"><summary>Bot opponents (${n})</summary>
            <div class="bot-grid">
            ${Array.from({ length: n }, (_, i) => `<div class="bot-row"><span>Bot ${i + 1}</span>
              <select data-build="${i}">${builds.map((b) => `<option value="${b.id}" ${b.id === ui.botBuilds[i] ? 'selected' : ''}>${esc(b.label)}</option>`).join('') || '<option>(no builds)</option>'}</select>
              <label class="luck">Luck <select data-luck="${i}">${Array.from({ length: 10 }, (_, l) => `<option ${l + 1 === ui.botLuck[i] ? 'selected' : ''}>${l + 1}</option>`).join('')}</select></label></div>`).join('')}
            </div>
          </details>
          <button class="btn-primary huge" id="start">Start match</button>
        </div>
        <div class="card">
          <h2>Practice arena</h2>
          <p class="muted">Build both teams on one board, set levels, place statues, pick Champions and fight with a fixed seed.</p>
          <button class="btn" id="practice">Open practice arena</button>
        </div>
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
    feel.round = 0;
    feel.gold = -1;
    ui.fight = null;
    ui.selected = null;
    ui.inspect = null;
    ui.error = '';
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

function hudHtml(m: MatchState, me: PlayerState): string {
  const next = me.level < m.config.player.maxLevel ? xpForLevel(me.level + 1, m.config) : null;
  const prev = xpForLevel(me.level, m.config);
  const xpFrac = next === null ? 1 : Math.max(0, Math.min(1, (me.xp - prev) / Math.max(1, next - prev)));
  const neutral = m.round <= m.config.rounds.neutralRounds;
  const hpFrac = Math.max(0, me.hp / m.config.player.startHp);
  return `<header class="hud">
    <div class="hud-round"><div class="big">Round ${m.round}</div><div class="small">Stage ${stageOf(m.round, m.config)} · ${neutral ? 'Neutral' : 'PvP'}</div></div>
    <div class="hud-stat hp" title="Health">${HEART}<div><div class="lbl">Health</div><b>${me.hp}</b><div class="bar"><i style="width:${hpFrac * 100}%"></i></div></div></div>
    <div class="hud-stat gold" title="Gold">${COIN}<div><div class="lbl">Gold</div><b>${me.gold}</b> <span class="small">+${projectedInterest(m, me)} interest</span></div></div>
    <div class="hud-stat lvl" title="Player Level">
      <div class="lvl-badge">${me.level}</div>
      <div><div class="lbl">Level</div><div class="small">XP ${me.xp}${next !== null ? ` / ${next}` : ' (max)'}</div><div class="bar xp"><i style="width:${xpFrac * 100}%"></i></div></div>
    </div>
    <div class="hud-stat units" title="Fielded units / allowed"><div><div class="lbl">On board</div><b>${fielded(me).length}<span class="muted"> / ${me.level}</span></b></div></div>
    <div class="hud-spacer"></div>
    <button id="quit" class="btn ghost">Quit</button>
  </header>`;
}

function playersHtml(m: MatchState): string {
  const sl = m.shortlists[0];
  const order = [...m.players].sort((a, b) => Number(b.alive) - Number(a.alive) || b.hp - a.hp || (a.placement ?? 99) - (b.placement ?? 99));
  return order
    .map((p) => {
      const maybe = sl?.candidates.includes(p.idx);
      const build = p.kind === 'bot' ? m.roster.builds.find((b) => b.id === p.buildId)?.label : null;
      return `<div class="pcard ${p.idx === 0 ? 'me' : ''} ${p.alive ? '' : 'out'} ${ui.inspect === p.idx ? 'insp' : ''}" ${p.alive && p.idx !== 0 ? `data-inspect="${p.idx}"` : ''} title="${p.idx !== 0 && p.alive ? 'Click to view their board' : ''}">
        <div class="pc-top"><span class="pc-name">${p.idx === 0 ? 'You' : esc(p.name)}</span><span class="pc-lvl">Lv ${p.level}</span></div>
        <div class="bar hp"><i style="width:${Math.max(0, (p.hp / m.config.player.startHp) * 100)}%"></i><span>${p.alive ? p.hp : `#${p.placement}`}</span></div>
        <div class="pc-tags">${maybe ? `<span class="tag-opp">⚔ possible opponent${sl!.ghost ? ' (copy)' : ''}</span>` : ''}${build ? `<span class="pc-build" title="${esc(build)} · luck ${p.luck}">${esc(build.replace(/^\[Placeholder\]\s*/, ''))}</span>` : ''}</div>
      </div>`;
    })
    .join('');
}

function poolsHtml(m: MatchState): string {
  const max = m.config.pool.copiesPerElement;
  return `<div class="pools">${ELEMENTS.map(
    (e) => `<div class="pool" title="${e}: ${m.pool[e]} of ${max} copies left">${elementDot(e, 12)}<span>${e}</span><div class="bar thin"><i style="width:${(m.pool[e] / max) * 100}%;background:${EL_COLOR[e]}"></i></div><b>${m.pool[e]}</b></div>`,
  ).join('')}</div>`;
}

function shopHtml(m: MatchState, me: PlayerState, done: boolean): string {
  const can = me.alive && !done;
  const owned = new Set(me.units.map((u) => u.key));
  const offers = me.offers
    .map((o, i) => {
      const classes = CLASSES.map((c) => {
        const key = pairingKey(o.element, c);
        const price = priceFor(me, key, m.config);
        const own = owned.has(key);
        return `<button class="cls-btn ${own ? 'owned' : ''} ${price > me.gold ? 'poor' : ''}" data-buy="${i}:${c}" data-unit="${key}|1" ${o.used || !can ? 'disabled' : ''}>
          ${classIcon(c, 18)}<span>${price}${own ? '↑' : ''}</span></button>`;
      }).join('');
      return `<div class="offer ${o.used ? 'used' : ''}" style="--ec:${EL_COLOR[o.element]}">
        <div class="offer-head" data-trait="${o.element}">${elementDot(o.element, 16)}<b>${o.element}</b><span class="muted">${m.pool[o.element]} left</span></div>
        <div class="offer-classes">${classes}</div>
        ${o.used ? '<div class="sold">SOLD</div>' : ''}
      </div>`;
    })
    .join('');
  return `<div class="shop">
    <div class="shop-side">
      <button id="xp" class="btn shop-btn" ${!can ? 'disabled' : ''}><b>Level up</b><span>${COIN}${m.config.economy.xpPurchaseCost} · buy XP</span></button>
      <button id="refresh" class="btn shop-btn" ${!can ? 'disabled' : ''}><b>↻ Refresh</b><span>${COIN}${m.config.economy.refreshCost}</span></button>
    </div>
    <div class="offers">${offers || '<span class="muted">No offers</span>'}</div>
    <button class="btn-primary ready" id="ready" ${done ? 'disabled' : ''}>${me.alive ? 'READY' : 'NEXT ROUND'}<span>${me.alive ? 'lock in & fight' : 'spectating'}</span></button>
    <div class="sell-zone" data-sell="1">Drop here to sell</div>
  </div>`;
}

function renderMatch(): void {
  const m = ui.match!;
  const me = m.players[0];
  const done = m.phase === 'done';
  const inspectP = ui.inspect !== null ? m.players[ui.inspect] : null;
  const viewP = inspectP ?? me;
  const traits = playerTraits(m, viewP);
  const statues = statueCount(playerTraits(m, me), m.config);
  const champs = championCandidates(m, viewP);
  const champUids = new Set(champs.map((c) => c.uid));
  const lastLog = m.history[m.history.length - 1];
  const fighting = !!ui.fight && !inspectP;
  if (ui.fight && (!replay || replay.res !== ui.fight.result)) {
    const { rec, result } = ui.fight;
    startReplay(result, rec.side === 1, matchMeters(result, rec.side), () => outcomeHtml(result, rec.side));
  }

  // ---- board
  let boardHtml = '';
  let boardTitle = '';
  if (fighting) {
    boardTitle = `Round ${ui.fight!.rec.round} · You vs ${esc(opponentLabel(m, ui.fight!.rec.opponent))}`;
  } else {
    const tokens: BoardToken[] = [];
    for (const u of fielded(viewP)) {
      const { element, cls } = parsePairingKey(u.key);
      tokens.push({
        hex: u.hex!,
        team: 0,
        element,
        cls,
        level: u.level,
        champion: champUids.has(u.uid),
        selected: u.uid === ui.selected,
        drag: inspectP || done ? undefined : `u:${u.uid}`,
        title: `${unitName(u.key)} · Lv ${u.level}${champUids.has(u.uid) ? ' · Champion' : ''}`,
      });
    }
    if (!inspectP)
      me.statues.slice(0, statues).forEach((h, i) => h && tokens.push({ hex: h, team: 0, statue: true, drag: done ? undefined : `s:${i}`, title: 'Earth Statue' }));
    const placing = !inspectP && (ui.selected !== null || ui.statueMode !== null);
    boardHtml = boardSvg(tokens, {
      clickable: inspectP || done ? 'none' : 'home',
      dimAway: true,
      topLabel: 'ENEMY SIDE',
      bottomLabel: inspectP ? `${esc(inspectP.name.toUpperCase())}'S BOARD` : 'YOUR SIDE',
      cls: placing ? 'placing' : '',
    });
    boardTitle = inspectP ? `Viewing ${esc(inspectP.name)} <button class="chip" id="close-insp">Back to my board</button>` : 'Preparation';
  }

  // ---- under the board: bench + shop, or replay controls
  let dock = '';
  if (fighting) {
    dock = `<div class="panel">${replayControls(`<button id="closeReplay" class="btn-primary">Continue ▸</button>`)}</div>
      ${fightSummaryHtml(ui.fight!.rec)}`;
  } else if (!inspectP) {
    const bench = Array.from({ length: m.config.player.benchSlots }, (_, i) => {
      const u = me.units.find((x) => x.bench === i);
      if (!u) return `<div class="slot" data-bench="${i}"></div>`;
      const { element, cls } = parsePairingKey(u.key);
      return `<div class="slot filled ${u.uid === ui.selected ? 'sel' : ''} ${u.uid === feel.flashUid && Date.now() < feel.flashUntil ? 'pop' : ''}" data-bench="${i}" data-drag="u:${u.uid}" data-unit="${u.key}|${u.level}">${miniToken({ team: 0, element, cls, level: u.level, selected: u.uid === ui.selected }, 54)}</div>`;
    }).join('');
    const sel = ui.selected ? me.units.find((u) => u.uid === ui.selected) : null;
    const statueTray = Array.from({ length: statues }, (_, i) => {
      const placed = !!me.statues[i];
      return `<button class="chip statue-chip ${ui.statueMode === i ? 'sel' : ''}" data-statue="${i}" ${placed ? `data-drag="s:${i}"` : ''}>${miniToken({ team: 0, statue: true }, 26)} Statue ${i + 1}${placed ? '' : ' · place'}</button>`;
    }).join('');
    const hint = sel
      ? `<b>${unitName(sel.key)} Lv ${sel.level}</b> selected: click a tile or bench slot to move it. <button class="chip danger" id="sell">Sell for ${totalUnitCost(sel.level)}g</button>`
      : ui.statueMode !== null
        ? 'Click a tile in your half to place the Earth Statue.'
        : 'Drag units between the board and bench. Drag onto the shop to sell.';
    dock = `<div class="bench-wrap">
        <div class="bench-head"><span class="label">Bench</span><span class="hint">${hint}</span><span class="statues">${statueTray}</span></div>
        <div class="bench">${bench}</div>
      </div>
      ${shopHtml(m, me, done)}`;
  }

  // ---- right column
  const champHtml = champs.length
    ? champs
        .map((c) => {
          const { element, cls } = parsePairingKey(c.key);
          return `<div class="champ">${miniToken({ team: 0, element, cls, level: c.level, champion: true }, 44)}<div><b>${unitName(c.key)}</b><div class="muted">Lv ${c.level}${champs.length > 1 ? ' · tie, seeded pick' : ''}</div></div></div>`;
        })
        .join('')
    : '<div class="empty">No Champion fielded</div>';
  const champRolls = `<div class="champ-grid">${ELEMENTS.map((e) => `<span title="${e} Champion: ${m.champions[e]}">${elementDot(e, 13)}${classIcon(m.champions[e], 14)}</span>`).join('')}</div>`;
  const mine = lastLog?.fights.find((f) => f.player === 0);

  app.innerHTML = `
    <div class="game">
      ${hudHtml(m, me)}
      ${ui.note ? `<div class="banner slim">${esc(ui.note)}</div>` : ''}
      ${toastHtml(ui.error)}
      ${done ? `<div class="banner win">Match over: <b>${m.winner !== null ? esc(m.players[m.winner].name) : 'nobody'}</b> wins.${me.placement ? ` You placed #${me.placement}.` : ''} <button class="chip" id="quit2">Back to menu</button></div>` : ''}
      <main class="arena">
        <aside class="side left">
          <div class="panel"><h3>Players</h3><div class="players">${playersHtml(m)}</div></div>
          ${mine && !fighting ? `<div class="panel last"><h3>Last fight</h3><div class="muted">${esc(mine.summary)}</div>${lastFight && lastFight.rec === mine ? battleReportHtml(lastFight.result, lastFight.result.durationMs, mine.side, mine.side === 0 ? ['You', 'Enemy'] : ['Enemy', 'You'], true) : ''}<button class="chip" id="rewatch">Watch replay</button></div>` : ''}
        </aside>
        <section class="center">
          <div class="board-frame">
            <div class="board-title">${boardTitle}</div>
            <div id="board-host">${boardHtml}</div>
            <div id="rp-outcome"></div>
          </div>
          ${dock}
        </section>
        <aside class="side right">
          <div class="panel"><h3>${fighting ? 'Battle report' : `Traits${inspectP ? ` · ${esc(inspectP.name)}` : ''}`}</h3><div id="meters-host" class="traits">${fighting ? '' : traitsHtml(traits)}</div></div>
          <div class="panel"><h3>Champion</h3>${champHtml}<div class="champ-sub">Champion class per element</div>${champRolls}</div>
          <div class="panel"><h3>Element pools</h3>${poolsHtml(m)}</div>
        </aside>
      </main>
      ${lastLog ? roundLogHtml(lastLog) : ''}
    </div>`;
  wireMatch();
  if (fighting) wireReplayControls();
  // Round-change banner, once per new round while planning.
  if (!fighting && !done && m.round !== feel.round) {
    const first = feel.round === 0;
    feel.round = m.round;
    const neutral = m.round <= m.config.rounds.neutralRounds;
    showRoundBanner(`Round ${m.round}`, `Stage ${stageOf(m.round, m.config)} · ${neutral ? 'Neutral' : 'PvP'}${first ? ' · prepare your army' : ''}`, !neutral);
  }
  // Gold counter pulse when the amount changes.
  if (feel.gold >= 0 && me.gold !== feel.gold) app.querySelector('.hud-stat.gold')?.classList.add(me.gold > feel.gold ? 'gain' : 'spend');
  feel.gold = me.gold;
  // Deal-in animation only when the shop's offers actually change.
  const shopSig = me.offers.map((o) => o.element).join(',');
  if (!fighting && (me.offers !== feel.offersRef || shopSig !== feel.shop)) app.querySelector('.offers')?.classList.add('deal');
  feel.shop = shopSig;
  feel.offersRef = me.offers;
}

function fightSummaryHtml(rec: FightRecord): string {
  return `<div class="panel fight-sum"><b>${esc(rec.summary)}</b></div>`;
}

function roundLogHtml(log: MatchState['history'][0]): string {
  const rows = log.players
    .map(
      (p) => `<tr><td><b>${esc(p.name)}</b></td><td>${p.build ? esc(p.build) : ''}${p.luck ? ` / L${p.luck}` : ''}</td><td>${p.income}+${p.interestPaid}</td>
      <td>${p.spent.units}/${p.spent.xp}/${p.spent.refresh}</td><td>${p.level}</td><td>${esc(p.board.join(', '))}</td><td>${esc(p.activeTraits.join(', '))}</td>
      <td>${esc(p.champion ?? '-')}</td><td>${esc(p.opponent)}</td><td>${(p.combatMs / 1000).toFixed(1)}s</td><td>${p.enemySurvivors}</td><td class="${p.damageTaken ? 'neg' : ''}">-${p.damageTaken} → ${p.hpAfter}</td></tr>`,
    )
    .join('');
  return `<details class="panel results" ${ui.showLog ? 'open' : ''}><summary>Round ${log.round} scoreboard and logs</summary>
    <div class="table-wrap"><table><tr><th>Player</th><th>Build/Luck</th><th>Income+Int</th><th>Spent u/xp/rr</th><th>Lvl</th><th>Board</th><th>Traits</th><th>Champion</th><th>Opponent</th><th>Length</th><th>Enemy surv.</th><th>Damage</th></tr>${rows}</table></div>
    <div class="log">${log.players.filter((p) => p.botPurchases).map((p) => `${esc(p.name)}: ${esc(p.botPurchases!.join('; ') || 'none')}`).join('<br>')}<br><br>
      Pools at lock: ${ELEMENTS.map((e) => `${e} ${log.poolsAtLock[e]}`).join(' · ')}</div></details>`;
}

// ------------------------------------------------------------------ unit info card

function activeRoster(): Roster {
  return ui.screen === 'practice' ? practice.roster : (ui.match?.roster ?? practice.roster);
}

function unitCardHtml(key: PairingKey, level: number): string {
  const { element, cls } = parsePairingKey(key);
  const def = activeRoster().units.find((u) => u.element === element && u.cls === cls);
  const mult = (level + 3) / 4;
  const head = `<div class="uc-head">${miniToken({ team: 0, element, cls, level }, 46)}<div><div class="uc-name">${def?.label ?? `${element} ${cls}`}</div>
    <div class="uc-tags">${elementDot(element, 12)}<span>${element}</span>${classIcon(cls, 13)}<span>${cls}</span><span class="uc-lvl">Level ${level}</span></div>
    ${def?.description ? `<div class="uc-desc">${esc(def.description)}</div>` : ''}</div></div>`;
  if (!def || def.placeholder) return `${head}<div class="uc-note">Placeholder: this unit does nothing in combat yet.</div>`;
  const stat = (label: string, v: string, cls2 = '') => `<div class="uc-stat ${cls2}"><span>${label}</span><b>${v}</b></div>`;
  const cd = def.cooldownMs > 0 ? `${(def.startCooldownMs / 1000).toFixed(1).replace('.0', '')}s, then every ${(def.cooldownMs / 1000).toFixed(1).replace('.0', '')}s` : def.ability.kind === 'passive' ? 'Passive' : '—';
  const stats = `<div class="uc-stats">
    ${stat('Health', String(Math.round(def.health * mult)), 'hp')}
    ${stat('Attack Power', String(Math.round(def.attackPower * mult)), 'ap')}
    ${stat('Armor', String(def.armor))}
    ${stat('Magic Resist', String(def.magicResist))}
    ${stat('Attack Speed', def.attackSpeed.toFixed(2))}
    ${stat('Range', `${def.range} hex${def.range === 1 ? '' : 'es'}`)}
  </div>`;
  const text = abilityHtml(element, cls, level, esc);
  const ability = `<div class="uc-ab"><div class="uc-ab-head"><b>${esc(def.ability.label ?? "Ability")}</b><span>${def.ability.kind === 'passive' ? 'Passive' : `Cast at ${cd}`}</span></div>${text ?? '<p class="muted">No description in the design document yet.</p>'}</div>`;
  return head + stats + ability;
}

const cardEl = document.createElement('div');
cardEl.className = 'unit-card';
document.body.appendChild(cardEl);
let cardKey = '';

function unitAtPoint(x: number, y: number): string | null {
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  if (!el || document.body.classList.contains('dragging')) return null;
  const direct = el.closest<HTMLElement>('[data-unit]');
  if (direct && !(direct instanceof SVGElement)) return direct.dataset.unit ?? null;
  // Board tokens ignore the pointer, so find the nearest token under it.
  const svg = el.closest('svg.board') as SVGSVGElement | null;
  if (!svg) return null;
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const pt = new DOMPoint(x, y).matrixTransform(ctm.inverse());
  let best: string | null = null;
  let bestD = 26 * 26;
  svg.querySelectorAll<SVGGElement>('g.token[data-unit]').forEach((g) => {
    const m = /translate\(([-\d.]+),([-\d.]+)\)/.exec(g.getAttribute('transform') ?? '');
    if (!m) return;
    const d = (Number(m[1]) - pt.x) ** 2 + (Number(m[2]) - pt.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = g.getAttribute('data-unit');
    }
  });
  return best;
}

function traitAtPoint(x: number, y: number): string | null {
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  return el?.closest<HTMLElement>('[data-trait]')?.dataset.trait ?? null;
}

document.addEventListener('pointermove', (ev) => {
  const trait = ev.pointerType === 'mouse' ? traitAtPoint(ev.clientX, ev.clientY) : null;
  const key = trait ? `trait:${trait}` : ev.pointerType === 'mouse' ? unitAtPoint(ev.clientX, ev.clientY) : null;
  if (!key) {
    cardEl.classList.remove('show');
    cardKey = '';
    return;
  }
  if (key !== cardKey) {
    if (trait) {
      const st = traitStatusFor(trait);
      cardEl.innerHTML = st ? `<div class="trait-card">${traitTipBody(st, st.tier)}</div>` : '';
    } else {
      const [k, lvl] = key.split('|');
      cardEl.innerHTML = unitCardHtml(k as PairingKey, Number(lvl) || 1);
    }
    cardKey = key;
  }
  cardEl.classList.add('show');
  const w = cardEl.offsetWidth;
  const h = cardEl.offsetHeight;
  let x = ev.clientX + 18;
  let y = ev.clientY + 14;
  if (x + w > window.innerWidth - 8) x = ev.clientX - w - 18;
  if (y + h > window.innerHeight - 8) y = Math.max(8, window.innerHeight - h - 8);
  cardEl.style.transform = `translate(${x}px, ${y}px)`;
});
document.addEventListener('pointerdown', () => cardEl.classList.remove('show'));

// ------------------------------------------------------------------ battle report

type StatTab = 'dealt' | 'taken' | 'support';
interface UnitStats { dealt: number; taken: number; support: number }
const STAT_TABS: [StatTab, string, string][] = [
  ['dealt', 'Damage', 'Damage dealt'],
  ['taken', 'Tanked', 'Damage taken, including damage absorbed by shields'],
  ['support', 'Support', 'Healing and shielding given to allies or self'],
];
let statTab: StatTab = 'dealt';
let lastFight: { rec: FightRecord; result: CombatResult } | null = null;

function unitStats(res: CombatResult, t: number): Map<number, UnitStats> {
  const m = new Map<number, UnitStats>();
  const get = (id: number) => m.get(id) ?? (m.set(id, { dealt: 0, taken: 0, support: 0 }), m.get(id)!);
  for (const f of res.fx) {
    if (f.t > t) break;
    if (f.kind === 'hit') {
      const v = f.amount + f.absorbed;
      get(f.src).dealt += v;
      get(f.tgt).taken += v;
    } else if (f.kind === 'heal' || f.kind === 'shield') get(f.src).support += f.amount;
  }
  return m;
}

const fmt = (n: number) => (n >= 10000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));

function battleReportHtml(res: CombatResult, t: number, mySide: 0 | 1 | null, names: [string, string], compact = false): string {
  const stats = unitStats(res, t);
  const ents = res.entities.filter((e) => e.key !== 'Statue');
  const alive = new Map<number, boolean>();
  const frame = res.frames.length ? res.frames[Math.min(res.frames.length - 1, Math.max(0, res.frames.findIndex((f) => f.t > t) - 1))] ?? res.frames[res.frames.length - 1] : null;
  for (const fe of frame?.entities ?? []) alive.set(fe.id, fe.alive);
  const val = (id: number) => stats.get(id)?.[statTab] ?? 0;
  const max = Math.max(1, ...ents.map((e) => val(e.id)));
  const teamOrder: (0 | 1)[] = (mySide === 1 ? [1, 0] : [0, 1]).slice(0, compact ? 1 : 2) as (0 | 1)[];
  const groups = teamOrder
    .map((team, gi) => {
      const rows = ents
        .filter((e) => e.team === team)
        .sort((a, b) => val(b.id) - val(a.id) || a.id - b.id)
        .map((e) => {
          const v = val(e.id);
          let tok: string;
          let name: string;
          if (e.key === 'Summon') {
            tok = `<span class="br-sum">✦</span>`;
            name = esc(e.label);
          } else {
            const { element, cls } = parsePairingKey(e.key as PairingKey);
            tok = miniToken({ team: gi === 0 ? 0 : 1, element, cls, level: e.level, champion: e.champion }, 26);
            name = `${element} ${cls}`;
          }
          const dead = alive.get(e.id) === false;
          return `<div class="br-row ${dead ? 'dead' : ''}" ${e.key !== 'Summon' ? `data-unit="${e.key}|${e.level}"` : ''}>
            ${tok}<div class="br-main"><div class="br-top"><span class="br-name">${name}</span><b>${fmt(v)}</b></div>
            <div class="br-bar"><i class="${statTab}" style="width:${((v / max) * 100).toFixed(1)}%"></i></div></div></div>`;
        })
        .join('');
      const total = ents.filter((e) => e.team === team).reduce((a, e) => a + val(e.id), 0);
      return `<div class="br-group"><div class="mg-head ${gi === 0 ? 'you' : 'them'}">${esc(names[team])}<span>${fmt(total)}</span></div>${rows || '<div class="empty">No units</div>'}</div>`;
    })
    .join('');
  const tabs = STAT_TABS.map(([k, label, tip]) => `<button class="br-tab ${statTab === k ? 'sel' : ''}" data-stat-tab="${k}" title="${tip}">${label}</button>`).join('');
  return `<div class="br"><div class="br-tabs">${tabs}</div>${groups}</div>`;
}

document.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-stat-tab]');
  if (!b) return;
  statTab = b.dataset.statTab as StatTab;
  if (replay) drawReplay(true);
  else render();
});

function matchMeters(res: CombatResult, side: 0 | 1) {
  const them = (1 - side) as 0 | 1;
  return (frame: Frame) =>
    `${battleReportHtml(res, replay?.t ?? res.durationMs, side, side === 0 ? ['You', 'Enemy'] : ['Enemy', 'You'])}
     <div class="meter-group"><div class="mg-head you">Your traits</div>${traitsHtml(res.traits[side], frame.meters[side])}</div>
     <div class="meter-group"><div class="mg-head them">Enemy traits</div>${traitsHtml(res.traits[them], frame.meters[them])}</div>
     <details class="combat-log"><summary>Combat log (${res.log.length})</summary><div class="log">${res.log.map((l) => `[${(l.t / 1000).toFixed(2)}] ${esc(l.text)}`).join('<br>') || 'Nothing happened.'}</div></details>`;
}

function outcomeHtml(res: CombatResult, mySide: 0 | 1 | null, labels?: [string, string]): string {
  let title: string;
  let cls: string;
  if (res.winner === null) {
    title = 'DRAW';
    cls = 'draw';
  } else if (mySide === null) {
    title = `${labels![res.winner]} WINS`;
    cls = res.winner === 0 ? 'win' : 'loss';
  } else {
    title = res.winner === mySide ? 'VICTORY' : 'DEFEAT';
    cls = res.winner === mySide ? 'win' : 'loss';
  }
  const why = res.reason === 'timeout' ? 'Time ran out' : res.reason === 'mutualWipe' ? 'Both teams fell' : 'Team wiped';
  const s = mySide ?? 0;
  return `<div class="outcome ${cls}"><div class="o-title">${title}</div><div class="o-sub">${why} · ${(res.durationMs / 1000).toFixed(1)}s · survivors ${res.survivors[s]} vs ${res.survivors[(1 - s) as 0 | 1]}</div></div>`;
}

function showFight(rec: FightRecord): void {
  const m = ui.match!;
  const result = replayFight(m, rec, true);
  ui.fight = { rec, result };
  lastFight = { rec, result };
  ui.inspect = null;
  render();
}

function wireMatch(): void {
  const m = ui.match!;
  const me = m.players[0];
  const q = (sel: string) => app.querySelector<HTMLElement>(sel);
  const quit = () => {
    stopReplay();
    ui.screen = 'setup';
    render();
  };
  q('#quit')!.onclick = quit;
  q('#quit2') && (q('#quit2')!.onclick = quit);
  q('#xp') && (q('#xp')!.onclick = () => act(buyXp(m, 0)));
  q('#refresh') && (q('#refresh')!.onclick = () => act(refreshShop(m, 0)));
  q('#ready') &&
    (q('#ready')!.onclick = () => {
      ui.selected = null;
      ui.statueMode = null;
      ui.inspect = null;
      ui.error = '';
      const alive = me.alive;
      const log = resolveRound(m);
      const mine = log.fights.find((f) => f.player === 0);
      if (mine && alive) showFight(mine);
      else {
        ui.fight = null;
        render();
      }
    });
  q('#closeReplay') &&
    (q('#closeReplay')!.onclick = () => {
      stopReplay();
      ui.fight = null;
      render();
    });
  q('#rewatch') &&
    (q('#rewatch')!.onclick = () => {
      const mine = m.history[m.history.length - 1]?.fights.find((f) => f.player === 0);
      if (mine) showFight(mine);
    });
  q('#close-insp') &&
    (q('#close-insp')!.onclick = () => {
      ui.inspect = null;
      render();
    });
  q('#sell') &&
    (q('#sell')!.onclick = () => {
      const r = sellUnit(m, 0, ui.selected!);
      ui.selected = null;
      act(r);
    });
  const details = app.querySelector<HTMLDetailsElement>('details.results');
  if (details) details.ontoggle = () => (ui.showLog = details.open);
  app.querySelectorAll<HTMLElement>('[data-buy]').forEach(
    (b) =>
      (b.onclick = () => {
        const [i, c] = b.dataset.buy!.split(':');
        const before = new Map(me.units.map((u) => [u.uid, u.level]));
        const r = buyFromShop(m, 0, Number(i), c as UnitClass);
        const got = me.units.find((u) => before.get(u.uid) !== u.level);
        if (r.ok && got) {
          feel.flashUid = got.uid;
          feel.flashUntil = Date.now() + 700;
        }
        act(r);
      }),
  );
  app.querySelectorAll<HTMLElement>('[data-inspect]').forEach(
    (b) =>
      (b.onclick = () => {
        const i = Number(b.dataset.inspect);
        stopReplay();
        ui.fight = null;
        ui.inspect = ui.inspect === i ? null : i;
        ui.selected = null;
        render();
      }),
  );
  app.querySelectorAll<HTMLElement>('[data-statue]').forEach(
    (b) =>
      (b.onclick = () => {
        const i = Number(b.dataset.statue);
        ui.statueMode = ui.statueMode === i ? null : i;
        ui.selected = null;
        render();
      }),
  );
  if (ui.fight || ui.inspect !== null) return;

  // Click-to-move: empty bench slots and tiles.
  const unitAtHex = (hex: Hex) => me.units.find((x) => x.hex && x.hex.col === hex.col && x.hex.row === hex.row);
  app.querySelectorAll<HTMLElement>('.slot:not(.filled)').forEach(
    (el) =>
      (el.onclick = () => {
        if (!ui.selected) return;
        const r = moveUnit(m, 0, ui.selected, { bench: Number(el.dataset.bench) });
        ui.selected = null;
        act(r);
      }),
  );
  app.querySelectorAll<SVGElement>('[data-col]').forEach((el) =>
    el.addEventListener('click', () => {
      const hex = { col: Number(el.dataset.col), row: Number(el.dataset.row) };
      if (ui.statueMode !== null) {
        const r = placeStatue(m, 0, ui.statueMode, hex);
        ui.statueMode = null;
        return act(r);
      }
      if (ui.selected) {
        const r = moveUnit(m, 0, ui.selected, { hex });
        ui.selected = null;
        return act(r);
      }
      ui.selected = unitAtHex(hex)?.uid ?? null;
      render();
    }),
  );

  // Drag and drop (and click on a token to select / swap).
  dragHandlers = {
    ghost(p) {
      if (p.startsWith('s:')) return miniToken({ team: 0, statue: true }, 64);
      const u = me.units.find((x) => x.uid === p.slice(2));
      if (!u) return '';
      const { element, cls } = parsePairingKey(u.key);
      return miniToken({ team: 0, element, cls, level: u.level }, 64);
    },
    click(p) {
      if (p.startsWith('s:')) {
        ui.statueMode = Number(p.slice(2));
        ui.selected = null;
        return render();
      }
      const uid = p.slice(2);
      if (ui.selected && ui.selected !== uid) {
        const other = me.units.find((x) => x.uid === uid)!;
        const r = moveUnit(m, 0, ui.selected, other.hex ? { hex: other.hex } : { bench: other.bench! });
        ui.selected = null;
        return act(r);
      }
      ui.selected = ui.selected === uid ? null : uid;
      ui.statueMode = null;
      render();
    },
    drop(p, target) {
      ui.selected = null;
      ui.statueMode = null;
      if (!target) return render();
      const t = target;
      if (p.startsWith('s:')) {
        if (t.dataset.col === undefined) return render();
        return act(placeStatue(m, 0, Number(p.slice(2)), { col: Number(t.dataset.col), row: Number(t.dataset.row) }));
      }
      const uid = p.slice(2);
      if (t.dataset.sell) return act(sellUnit(m, 0, uid));
      if (t.dataset.bench !== undefined) return act(moveUnit(m, 0, uid, { bench: Number(t.dataset.bench) }));
      if (t.dataset.col !== undefined) return act(moveUnit(m, 0, uid, { hex: { col: Number(t.dataset.col), row: Number(t.dataset.row) } }));
      render();
    },
  };
}

// ------------------------------------------------------------------ practice arena

const practice = {
  roster: placeholderRoster() as Roster,
  note: '',
  teams: [
    { name: 'Blue (bottom)', units: [], statues: [] },
    { name: 'Red (top)', units: [], statues: [] },
  ] as [CombatTeamInput, CombatTeamInput],
  element: 'Fire' as Element,
  cls: 'Tank' as UnitClass,
  level: 1,
  champions: rollChampions(1) as ChampionRolls,
  seed: '1',
  statueMode: false,
  result: null as CombatResult | null,
  error: '',
};

function renderPractice(): void {
  const P = practice;
  const traits = P.teams.map((t) => computeTraits(t.units, cfg));
  const fighting = !!P.result;
  if (P.result && (!replay || replay.res !== P.result)) {
    const res = P.result;
    startReplay(res, false, practiceMeters(res), () => outcomeHtml(res, null, ['BLUE', 'RED']));
  }
  const tokens: BoardToken[] = teamTokens(P.teams).map((t) => {
    // Drag payload: team:index (units) or team:s:index (statues), in each team's own coordinates.
    const team = P.teams[t.team];
    const home = t.team === 0 ? t.hex : rotate(t.hex);
    const same = (h: Hex) => h.col === home.col && h.row === home.row;
    const idx = t.statue ? (team.statues ?? []).findIndex(same) : team.units.findIndex((u) => same(u.hex));
    return { ...t, drag: `${t.team}:${t.statue ? 's' : 'u'}:${idx}` };
  });
  const brush = P.statueMode ? miniToken({ team: 0, statue: true }, 64) : miniToken({ team: 0, element: P.element, cls: P.cls, level: P.level }, 64);
  app.innerHTML = `
    <div class="game">
      <header class="hud">
        <div class="hud-round"><div class="big">Practice arena</div><div class="small">1v1 · seed ${esc(P.seed)}</div></div>
        <div class="hud-spacer"></div>
        <button id="back" class="btn ghost">Back to menu</button>
      </header>
      ${P.note ? `<div class="banner slim">${esc(P.note)}</div>` : ''}
      ${toastHtml(P.error)}
      <main class="arena">
        <aside class="side left">
          <div class="panel palette">
            <h3>Unit brush</h3>
            <div class="brush">${brush}<div><b>${P.statueMode ? 'Earth Statue' : `${P.element} ${P.cls}`}</b><div class="muted">${P.statueMode ? 'needs Earth tier' : `Level ${P.level}`}</div></div></div>
            <div class="sub">Element</div>
            <div class="swatches">${ELEMENTS.map((e) => `<button class="swatch ${e === P.element && !P.statueMode ? 'sel' : ''}" data-el="${e}" title="${e}">${elementDot(e, 14)}<span>${e}</span></button>`).join('')}</div>
            <div class="sub">Class</div>
            <div class="classes">${CLASSES.map((c) => `<button class="cls-pick ${c === P.cls && !P.statueMode ? 'sel' : ''}" data-cls="${c}" title="${c}">${classIcon(c, 18)}<span>${c}</span></button>`).join('')}</div>
            <div class="sub">Level</div>
            <div class="stepper"><button class="chip" id="lvl-dn">−</button><b>${P.level}</b><button class="chip" id="lvl-up">+</button></div>
            <button id="stat" class="chip ${P.statueMode ? 'sel' : ''}" style="margin-top:8px">${miniToken({ team: 0, statue: true }, 22)} Statue brush</button>
            <p class="muted small">Click an empty tile in either half to place. Click a unit to remove it, or drag it to move. Drag it off the board to remove.</p>
          </div>
        </aside>
        <section class="center">
          <div class="board-frame">
            <div class="board-title">${fighting ? 'Blue vs Red' : 'Set up both teams'}</div>
            <div id="board-host">${fighting ? '' : boardSvg(tokens, { clickable: 'all', topLabel: 'RED TEAM', bottomLabel: 'BLUE TEAM' })}</div>
            <div id="rp-outcome"></div>
          </div>
          <div class="panel">${
            fighting
              ? replayControls('<button id="edit" class="btn">Edit setup</button>')
              : `<div class="rp-bar"><label>Seed <input id="pseed" value="${esc(P.seed)}" size="8"/></label><span class="muted">${P.teams[0].units.length} blue · ${P.teams[1].units.length} red</span><span class="hud-spacer"></span><button id="reset" class="btn danger">Clear board</button><button class="btn-primary" id="fight">FIGHT</button></div>`
          }</div>
          ${fighting ? practiceResult(P.result!) : ''}
        </section>
        <aside class="side right">
          <div class="panel"><h3>${fighting ? 'Battle report' : 'Traits'}</h3><div id="meters-host" class="traits">${
            fighting ? '' : `<div class="meter-group"><div class="mg-head you">Blue</div>${traitsHtml(traits[0])}</div><div class="meter-group"><div class="mg-head them">Red</div>${traitsHtml(traits[1])}</div>`
          }</div></div>
          <div class="panel"><h3>Champion class per element</h3><div class="champ-rolls">${ELEMENTS.map(
            (e) => `<label>${elementDot(e, 12)}<span>${e}</span><select data-champ="${e}">${CLASSES.map((c) => `<option ${P.champions[e] === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>`,
          ).join('')}</div></div>
        </aside>
      </main>
    </div>`;
  wirePractice();
}

function practiceResult(res: CombatResult): string {
  const ents = res.entities
    .map(
      (e) =>
        `<tr class="${e.alive ? '' : 'dead'}"><td><span class="team-dot t${e.team}"></span>${e.team === 0 ? 'Blue' : 'Red'}</td><td>${esc(e.label)}${e.champion ? ' ★' : ''}</td><td>${e.level}</td><td>${e.alive ? 'alive' : 'down'}</td><td>${Math.round(e.hp)}/${Math.round(e.maxHp)}</td><td>${Math.round(e.damageDealt)}</td><td>${e.casts}</td></tr>`,
    )
    .join('');
  return `<details class="panel results"><summary>Fight details</summary><div class="table-wrap"><table><tr><th>Team</th><th>Unit</th><th>Lvl</th><th></th><th>HP</th><th>Dmg</th><th>Casts</th></tr>${ents}</table></div></details>`;
}

function practiceMeters(res: CombatResult) {
  return (frame: Frame) =>
    `${battleReportHtml(res, replay?.t ?? res.durationMs, null, ['Blue', 'Red'])}
     <div class="meter-group"><div class="mg-head you">Blue traits</div>${traitsHtml(res.traits[0], frame.meters[0])}</div>
     <div class="meter-group"><div class="mg-head them">Red</div>${traitsHtml(res.traits[1], frame.meters[1])}</div>
     <details class="combat-log"><summary>Combat log (${res.log.length})</summary><div class="log">${res.log.map((l) => `[${(l.t / 1000).toFixed(2)}] ${esc(l.text)}`).join('<br>') || 'Nothing happened.'}</div></details>`;
}

function wirePractice(): void {
  const P = practice;
  const q = (s: string) => app.querySelector<HTMLElement>(s);
  const set = (f: () => void) => () => {
    f();
    render();
  };
  q('#back')!.onclick = () => {
    stopReplay();
    P.result = null;
    ui.screen = 'setup';
    render();
  };
  app.querySelectorAll<HTMLElement>('[data-el]').forEach((b) => (b.onclick = set(() => ((P.element = b.dataset.el as Element), (P.statueMode = false)))));
  app.querySelectorAll<HTMLElement>('[data-cls]').forEach((b) => (b.onclick = set(() => ((P.cls = b.dataset.cls as UnitClass), (P.statueMode = false)))));
  q('#lvl-dn')!.onclick = set(() => (P.level = Math.max(1, P.level - 1)));
  q('#lvl-up')!.onclick = set(() => (P.level = Math.min(10, P.level + 1)));
  q('#stat')!.onclick = set(() => (P.statueMode = !P.statueMode));
  app.querySelectorAll<HTMLSelectElement>('[data-champ]').forEach((s) => (s.onchange = () => (P.champions[s.dataset.champ as Element] = s.value as UnitClass)));

  if (P.result) {
    q('#edit')!.onclick = () => {
      stopReplay();
      P.result = null;
      render();
    };
    wireReplayControls();
    return;
  }

  q('#pseed')!.onchange = (e) => (P.seed = (e.target as HTMLInputElement).value);
  q('#reset')!.onclick = set(() => {
    for (const t of P.teams) {
      t.units = [];
      t.statues = [];
    }
    P.error = '';
  });
  q('#fight')!.onclick = () => {
    const errs = [...validatePracticeTeam(P.teams[0], { roster: P.roster }), ...validatePracticeTeam(P.teams[1], { roster: P.roster })];
    if (errs.length) {
      P.error = errs.join('; ');
      return render();
    }
    P.error = '';
    P.result = runPractice({ roster: P.roster, teams: P.teams, champions: P.champions, seed: P.seed });
    render();
  };

  const toHome = (abs: Hex): { side: 0 | 1; home: Hex } => {
    const side: 0 | 1 = abs.row >= cfg.board.rows - cfg.board.deployRows ? 0 : 1;
    return { side, home: side === 0 ? abs : rotate(abs) };
  };
  const occupied = (team: CombatTeamInput, h: Hex) => team.units.some((u) => u.hex.col === h.col && u.hex.row === h.row) || (team.statues ?? []).some((s) => s.col === h.col && s.row === h.row);

  app.querySelectorAll<SVGElement>('[data-col]').forEach((el) =>
    el.addEventListener('click', () => {
      const { side, home } = toHome({ col: Number(el.dataset.col), row: Number(el.dataset.row) });
      const team = P.teams[side];
      if (occupied(team, home)) return;
      if (P.statueMode) {
        const max = statueCount(computeTraits(team.units, cfg), cfg);
        if ((team.statues ?? []).length >= max) P.error = `Earth tier allows ${max} statue(s) for this team`;
        else (team.statues ??= []).push(home), (P.error = '');
      } else {
        const key = pairingKey(P.element, P.cls);
        if (team.units.some((u) => u.key === key)) P.error = `${unitName(key)} is already on this team`;
        else if (team.units.length >= cfg.player.maxLevel) P.error = `Max ${cfg.player.maxLevel} units per side`;
        else {
          team.units.push({ key, level: P.level, hex: home });
          P.error = '';
        }
      }
      render();
    }),
  );

  const parse = (p: string) => {
    const [t, kind, i] = p.split(':');
    return { team: Number(t) as 0 | 1, statue: kind === 's', i: Number(i) };
  };
  dragHandlers = {
    ghost(p) {
      const d = parse(p);
      if (d.statue) return miniToken({ team: d.team, statue: true }, 64);
      const u = P.teams[d.team].units[d.i];
      const { element, cls } = parsePairingKey(u.key);
      return miniToken({ team: d.team, element, cls, level: u.level }, 64);
    },
    click(p) {
      const d = parse(p);
      if (d.statue) P.teams[d.team].statues!.splice(d.i, 1);
      else P.teams[d.team].units.splice(d.i, 1);
      P.error = '';
      render();
    },
    drop(p, target) {
      const d = parse(p);
      const team = P.teams[d.team];
      const t = target;
      if (!t || t.dataset.col === undefined) {
        // Dropped off the board: remove.
        if (d.statue) team.statues!.splice(d.i, 1);
        else team.units.splice(d.i, 1);
        return render();
      }
      const { side, home } = toHome({ col: Number(t.dataset.col), row: Number(t.dataset.row) });
      if (side !== d.team) {
        P.error = 'Units stay in their own half';
        return render();
      }
      if (!occupied(team, home)) {
        if (d.statue) team.statues![d.i] = home;
        else team.units[d.i] = { ...team.units[d.i], hex: home };
        P.error = '';
      }
      render();
    },
  };
}

render();
