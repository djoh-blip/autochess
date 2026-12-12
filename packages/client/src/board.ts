/**
 * Hex board renderer (SVG). Pure presentation: takes positions and token options, returns markup.
 */
import { BOARD_COLS, BOARD_ROWS, DEPLOY_ROWS, hexToPixel, rotate, type CombatResult, type CombatTeamInput, type Frame, type Hex } from '@autochess/engine';
import { parsePairingKey } from '@autochess/engine';
import { tokenSvg, type TokenOpts } from './art.ts';

export const HEX = 34;
const PAD = 14;

export function hexCenter(h: Hex): { x: number; y: number } {
  const p = hexToPixel(h, HEX);
  return { x: p.x + PAD, y: p.y + PAD + 8 };
}

export interface BoardToken extends Omit<TokenOpts, 'x' | 'y' | 'r'> {
  hex: Hex;
  /** Optional pixel override (used for smooth movement during replays). */
  px?: { x: number; y: number };
  /** Combat entity id (replays only). */
  id?: number;
}

export interface BoardOpts {
  /** Which tiles accept clicks and drops. */
  clickable?: 'home' | 'all' | 'none';
  topLabel?: string;
  bottomLabel?: string;
  /** Dim the enemy half (prep view). */
  dimAway?: boolean;
  /** Extra class on the svg root. */
  cls?: string;
  /** Extra SVG drawn under the tokens (ground effects) and over them (projectiles, numbers). */
  underlay?: string;
  overlay?: string;
}

function hexPoints(cx: number, cy: number, size: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 30);
    return `${(cx + size * Math.cos(a)).toFixed(1)},${(cy + size * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
}

/** Arena backdrop: carved frame, flagstone tiles, rune line and braziers. Static, so cached per option set. */
const bgCache = new Map<string, string>();
function arenaBackground(w: number, h: number, opts: BoardOpts): string {
  const key = `${opts.clickable}|${opts.dimAway}|${opts.topLabel}|${opts.bottomLabel}`;
  const hit = bgCache.get(key);
  if (hit) return hit;
  const split = BOARD_ROWS - DEPLOY_ROWS;
  let s = '';
  // Frame: one dark slab with a single gold edge.
  s += `<rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="16" fill="#100c09" stroke="#b8945a" stroke-width="1.5"/>`;
  s += `<rect x="9" y="9" width="${w - 18}" height="${h - 18}" rx="11" fill="#17120d"/>`;
  // Flagstone tiles: flat, two tones per half, clean mortar lines.
  for (let row = 0; row < BOARD_ROWS; row++)
    for (let col = 0; col < BOARD_COLS; col++) {
      const { x, y } = hexCenter({ col, row });
      const home = row >= split;
      const click = opts.clickable === 'all' || (opts.clickable === 'home' && home);
      const front = row === split || row === split - 1;
      const alt = (col + row) % 2 === 0 ? '' : '-b';
      s += `<polygon class="tile ${home ? 'home' : 'away'}${click ? ' live' : ''}${front ? ' front' : ''}${opts.dimAway && !home ? ' dim' : ''}" points="${hexPoints(x, y, HEX - 1.5)}" fill="url(#tile-${home ? 'home' : 'away'}${alt})" ${click ? `data-col="${col}" data-row="${row}"` : ''}/>`;
    }
  // Line between the halves with a few gold studs.
  const yMid = (hexCenter({ col: 0, row: split - 1 }).y + hexCenter({ col: 0, row: split }).y) / 2;
  s += `<line x1="20" x2="${w - 20}" y1="${yMid}" y2="${yMid}" class="midline"/>`;
  for (let i = 0; i < 5; i++) {
    const x = w / 2 + (i - 2) * ((w - 80) / 4);
    s += `<path class="rune" transform="translate(${x.toFixed(1)},${yMid})" d="M0,-4.5 L3.5,0 L0,4.5 L-3.5,0 Z" fill="#d9b46a"/>`;
  }
  const tag = (y: number, text: string, cls: string) => {
    const tw = text.length * 8 + 26;
    return `<g class="ribbon ${cls}" transform="translate(${w / 2},${y})"><rect x="${-tw / 2}" y="-8" width="${tw}" height="16" rx="8" class="rb-body"/><text class="half-label ${cls}" y="3.6" text-anchor="middle">${text}</text></g>`;
  };
  if (opts.topLabel) s += tag(10, opts.topLabel, 'away');
  if (opts.bottomLabel) s += tag(h - 10, opts.bottomLabel, 'home');
  bgCache.set(key, s);
  return s;
}

export function boardSvg(tokens: BoardToken[], opts: BoardOpts = {}): string {
  const w = Math.sqrt(3) * HEX * (BOARD_COLS + 0.5) + PAD * 2;
  const h = HEX * 1.5 * (BOARD_ROWS - 1) + HEX * 2 + PAD * 2 + 16;
  let s = `<svg class="board ${opts.cls ?? ''}" viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" preserveAspectRatio="xMidYMid meet">`;
  s += arenaBackground(w, h, opts);
  if (opts.underlay) s += `<g class="fx-under">${opts.underlay}</g>`;
  // Draw back rows first so tokens overlap naturally.
  const sorted = [...tokens].sort((a, b) => (a.px?.y ?? hexCenter(a.hex).y) - (b.px?.y ?? hexCenter(b.hex).y));
  for (const t of sorted) {
    const p = t.px ?? hexCenter(t.hex);
    s += tokenSvg({ ...t, x: p.x, y: p.y, r: HEX * (t.summon ? 0.5 : 0.7) });
  }
  if (opts.overlay) s += `<g class="fx-over">${opts.overlay}</g>`;
  return s + '</svg>';
}

// ------------------------------------------------------------------ replays

/** Where a unit is drawn in a frame: part-way along its current step (the engine already reserved the destination). */
function visualPos(e: Frame['entities'][number], flip: boolean): { x: number; y: number } {
  const to = hexCenter(flip ? rotate(e.hex) : e.hex);
  if (!e.from || e.progress === undefined) return to;
  const from = hexCenter(flip ? rotate(e.from) : e.from);
  return { x: from.x + (to.x - from.x) * e.progress, y: from.y + (to.y - from.y) * e.progress };
}

/** Tokens for a combat replay at time `t` (ms), interpolating positions between recorded frames. */
export interface ReplayState {
  tokens: BoardToken[];
  frame: Frame;
  /** Interpolated pixel position of every living entity, by id. */
  pos: Map<number, { x: number; y: number }>;
  /** Frame data of every living entity, by id (status flags, shield...). */
  ents: Map<number, Frame['entities'][number]>;
}

export function replayTokens(res: CombatResult, t: number, flip: boolean): ReplayState {
  const frames = res.frames;
  let i = 0;
  while (i < frames.length - 1 && frames[i + 1].t <= t) i++;
  const a = frames[i];
  const b = frames[Math.min(i + 1, frames.length - 1)];
  const k = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0;
  const byId = new Map(res.entities.map((e) => [e.id, e]));
  const bById = new Map(b.entities.map((e) => [e.id, e]));
  const tokens: BoardToken[] = [];
  const pos = new Map<number, { x: number; y: number }>();
  const ents = new Map<number, Frame['entities'][number]>();
  for (const e of a.entities) {
    if (!e.alive) continue;
    const sum = byId.get(e.id);
    const eb = bById.get(e.id) ?? e;
    const ha = flip ? rotate(e.hex) : e.hex;
    const pa = visualPos(e, flip);
    const pb = visualPos(eb, flip);
    const px = { x: pa.x + (pb.x - pa.x) * k, y: pa.y + (pb.y - pa.y) * k };
    const team = (flip ? 1 - e.team : e.team) as 0 | 1;
    pos.set(e.id, px);
    ents.set(e.id, e);
    if (e.statue || !sum || sum.key === 'Statue') {
      tokens.push({ id: e.id, hex: ha, px, team, statue: true, hp: e.hp / e.maxHp, title: 'Earth Statue' });
      continue;
    }
    if (sum.key === 'Summon' && sum.summon) {
      const owner = byId.get(sum.summon.owner);
      if (!owner || owner.key === 'Statue' || owner.key === 'Summon') continue;
      const { element, cls } = parsePairingKey(owner.key);
      tokens.push({
        id: e.id,
        hex: ha,
        px,
        team,
        element,
        cls,
        summon: sum.summon.kind,
        hp: e.hp / e.maxHp,
        shield: e.shield / e.maxHp,
        title: `${sum.label} (${owner.label})`,
      });
      continue;
    }
    const { element, cls } = parsePairingKey(sum.key);
    tokens.push({
      id: e.id,
      form: e.form,
      poly: e.polymorphed,
      hex: ha,
      px,
      team,
      element,
      cls,
      level: sum.level,
      champion: sum.champion,
      hp: e.hp / e.maxHp,
      shield: e.shield / e.maxHp,
      title: `${sum.label} · Lv ${sum.level}`,
    });
  }
  return { tokens, frame: a, pos, ents };
}

/** Tokens for a locked team setup (before the fight starts). */
export function teamTokens(teams: [CombatTeamInput, CombatTeamInput]): BoardToken[] {
  const out: BoardToken[] = [];
  for (const t of [0, 1] as const) {
    for (const u of teams[t].units) {
      const { element, cls } = parsePairingKey(u.key);
      out.push({ hex: t === 0 ? u.hex : rotate(u.hex), team: t, element, cls, level: u.level, title: `${element} ${cls} · Lv ${u.level}` });
    }
    for (const st of teams[t].statues ?? []) out.push({ hex: t === 0 ? st : rotate(st), team: t, statue: true, title: 'Earth Statue' });
  }
  return out;
}
