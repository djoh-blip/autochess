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

/** Small deterministic hash so decorations stay put between renders. */
function rnd(a: number, b: number, salt = 0): number {
  let h = (a * 374761393 + b * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Arena backdrop: carved frame, flagstone tiles, rune line and braziers. Static, so cached per option set. */
const bgCache = new Map<string, string>();
function arenaBackground(w: number, h: number, opts: BoardOpts): string {
  const key = `${opts.clickable}|${opts.dimAway}|${opts.topLabel}|${opts.bottomLabel}`;
  const hit = bgCache.get(key);
  if (hit) return hit;
  const split = BOARD_ROWS - DEPLOY_ROWS;
  let s = '';
  // Frame: bronze-edged stone with an inner trench.
  s += `<rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="20" fill="url(#ar-frame)" stroke="#8a6a3a" stroke-width="2"/>`;
  s += `<rect x="7" y="7" width="${w - 14}" height="${h - 14}" rx="15" fill="none" stroke="#e3c27a" stroke-opacity="0.25" stroke-width="1"/>`;
  s += `<rect x="11" y="11" width="${w - 22}" height="${h - 22}" rx="12" fill="url(#ar-ground)" stroke="#000" stroke-opacity="0.7" stroke-width="2"/>`;
  s += `<rect x="11" y="11" width="${w - 22}" height="${h - 22}" rx="12" fill="url(#ar-vignette)"/>`;
  // Pebbles and grass tufts in the gaps between tiles.
  for (let i = 0; i < 70; i++) {
    const x = 18 + rnd(i, 1) * (w - 36);
    const y = 18 + rnd(i, 2) * (h - 36);
    if (rnd(i, 3) < 0.6) s += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(1 + rnd(i, 4) * 2).toFixed(1)}" ry="${(0.8 + rnd(i, 5) * 1.2).toFixed(1)}" fill="#5a4c3a" opacity="0.5"/>`;
    else s += `<path d="M${x.toFixed(1)},${y.toFixed(1)} l-2,-4 M${x.toFixed(1)},${y.toFixed(1)} l0.5,-5 M${x.toFixed(1)},${y.toFixed(1)} l2.5,-3.5" stroke="#4d5a32" stroke-width="1" opacity="0.55"/>`;
  }
  // Corner ornaments.
  const corner = (x: number, y: number, sx: number, sy: number) =>
    `<g transform="translate(${x},${y}) scale(${sx},${sy})" class="ar-corner"><path d="M0,26 V8 Q0,0 8,0 H26" fill="none" stroke="#e3c27a" stroke-width="2"/><path d="M5,20 V10 Q5,5 10,5 H20" fill="none" stroke="#a8864a" stroke-width="1"/><path d="M0,0 l6,6 l-6,6 l-6,-6 Z" transform="translate(9,9) scale(0.55)" fill="#e3c27a"/></g>`;
  s += corner(4, 4, 1, 1) + corner(w - 4, 4, -1, 1) + corner(4, h - 4, 1, -1) + corner(w - 4, h - 4, -1, -1);
  // Flagstone tiles.
  for (let row = 0; row < BOARD_ROWS; row++)
    for (let col = 0; col < BOARD_COLS; col++) {
      const { x, y } = hexCenter({ col, row });
      const home = row >= split;
      const click = opts.clickable === 'all' || (opts.clickable === 'home' && home);
      const front = row === split || row === split - 1;
      const tone = rnd(col, row, 7);
      s += `<polygon class="tile ${home ? 'home' : 'away'}${click ? ' live' : ''}${front ? ' front' : ''}${opts.dimAway && !home ? ' dim' : ''}" points="${hexPoints(x, y, HEX - 2)}" fill="url(#tile-${home ? 'home' : 'away'}${tone < 0.33 ? '-b' : ''})" ${click ? `data-col="${col}" data-row="${row}"` : ''}/>`;
      s += `<polygon class="tile-bevel" points="${hexPoints(x, y - 0.8, HEX - 5)}"/>`;
      if (rnd(col, row, 11) < 0.22) {
        const a = rnd(col, row, 12) * Math.PI * 2;
        const dx = Math.cos(a), dy = Math.sin(a);
        s += `<path class="tile-crack" d="M${(x - dx * 12).toFixed(1)},${(y - dy * 12).toFixed(1)} l${(dx * 8 + dy * 3).toFixed(1)},${(dy * 8 - dx * 3).toFixed(1)} l${(dx * 9 - dy * 2).toFixed(1)},${(dy * 9 + dx * 2).toFixed(1)}"/>`;
      }
      if (rnd(col, row, 13) < 0.12) s += `<circle cx="${(x + (rnd(col, row, 14) - 0.5) * 30).toFixed(1)}" cy="${(y + (rnd(col, row, 15) - 0.5) * 26).toFixed(1)}" r="${(3 + rnd(col, row, 16) * 3).toFixed(1)}" class="tile-moss"/>`;
    }
  // Rune line between the halves.
  const yMid = (hexCenter({ col: 0, row: split - 1 }).y + hexCenter({ col: 0, row: split }).y) / 2;
  s += `<line x1="22" x2="${w - 22}" y1="${yMid}" y2="${yMid}" class="rune-glow"/>`;
  s += `<line x1="22" x2="${w - 22}" y1="${yMid}" y2="${yMid}" class="midline"/>`;
  const n = 13;
  for (let i = 0; i < n; i++) {
    const x = 44 + ((w - 88) * i) / (n - 1);
    s +=
      i % 2 === 0
        ? `<g transform="translate(${x.toFixed(1)},${yMid})" class="rune"><path d="M0,-6.5 L4.5,0 L0,6.5 L-4.5,0 Z" fill="#2a1c0e" stroke="#e3b860" stroke-width="1.2"/><path d="M0,-3 L2,0 L0,3 L-2,0 Z" fill="#ffd98a"/></g>`
        : `<g transform="translate(${x.toFixed(1)},${yMid})" class="rune"><path d="M0,-4.5 L1,-1 L4.5,0 L1,1 L0,4.5 L-1,1 L-4.5,0 L-1,-1 Z" fill="#e3b860"/></g>`;
  }
  // Braziers at both ends of the rune line.
  const brazier = (x: number) =>
    `<g transform="translate(${x},${yMid})" class="brazier"><ellipse cy="14" rx="9" ry="2.5" fill="#000" opacity="0.5"/><path d="M-7,-2 H7 L4,8 H-4 Z" fill="#5a4026" stroke="#e3c27a" stroke-width="1"/><path d="M-2,8 L-4,13 M2,8 L4,13" stroke="#8a6a3a" stroke-width="1.6"/><g class="flame"><path d="M0,-18 C5,-11 7,-6 4,-2 H-4 C-7,-6 -4,-10 0,-18 Z" fill="#ff8a2a"/><path d="M0,-12 C3,-8 3,-5 1.5,-2 H-1.5 C-3,-5 -2,-8 0,-12 Z" fill="#ffe28a"/></g><circle r="22" cy="-6" fill="url(#ar-fireglow)"/></g>`;
  s += brazier(14) + brazier(w - 14);
  // Ribbon labels.
  const ribbon = (y: number, text: string, cls: string) => {
    const tw = text.length * 9 + 34;
    return `<g class="ribbon ${cls}" transform="translate(${w / 2},${y})"><path d="M${-tw / 2 - 10},-8 H${tw / 2 + 10} L${tw / 2 + 4},0 L${tw / 2 + 10},8 H${-tw / 2 - 10} L${-tw / 2 - 4},0 Z" class="rb-tail"/><rect x="${-tw / 2}" y="-9" width="${tw}" height="18" rx="2" class="rb-body"/><text class="half-label ${cls}" y="4" text-anchor="middle">${text}</text></g>`;
  };
  if (opts.topLabel) s += ribbon(12, opts.topLabel, 'away');
  if (opts.bottomLabel) s += ribbon(h - 12, opts.bottomLabel, 'home');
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
    s += tokenSvg({ ...t, x: p.x, y: p.y, r: HEX * 0.7 });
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
    const { element, cls } = parsePairingKey(sum.key);
    tokens.push({
      id: e.id,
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
