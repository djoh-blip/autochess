/**
 * Placeholder art: element colours, class glyphs and the unit token. Everything here is simple vector
 * shapes so it can be swapped for real art later without touching game logic.
 */
import type { Element, UnitClass } from '@autochess/engine';

export const EL_COLOR: Record<Element, string> = {
  Fire: '#ef5a3c',
  Electric: '#f2d43a',
  Wind: '#8fe0c6',
  Ice: '#9fd4ff',
  Water: '#3f82e6',
  Nature: '#5cbf5c',
  Earth: '#b08452',
  Magma: '#d4471a',
  Metal: '#a9b3be',
  Arcane: '#b363e0',
  Light: '#fff2b8',
  Dark: '#6a55a0',
};

/** Lighter/darker shades for gradients. */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))));
  const r = f(n >> 16);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** Class glyphs drawn in a 20x20 box centred on 0,0. */
export const CLASS_PATH: Record<UnitClass, string> = {
  // shield
  Tank: 'M0,-9 L8,-6 L7,3 Q4,8 0,10 Q-4,8 -7,3 L-8,-6 Z',
  // hammer
  Bruiser: 'M-8,-9 H8 V-2 H2 V9 H-2 V-2 H-8 Z',
  // dagger
  Assassin: 'M0,-10 L3,1 L5,1 L5,3 L1.5,3 L1.5,9 L-1.5,9 L-1.5,3 L-5,3 L-5,1 L-3,1 Z',
  // crossed blades
  Slayer: 'M-9,-8 L-7,-10 L9,7 L7,9 Z M7,-10 L9,-8 L-7,9 L-9,7 Z M-10,6 L-6,10 M10,6 L6,10',
  // four-point star
  Caster: 'M0,-10 L2.6,-2.6 L10,0 L2.6,2.6 L0,10 L-2.6,2.6 L-10,0 L-2.6,-2.6 Z',
};

export function classIcon(cls: UnitClass, size = 16, color = 'currentColor'): string {
  return `<svg class="cls-icon" width="${size}" height="${size}" viewBox="-11 -11 22 22"><path d="${CLASS_PATH[cls]}" fill="${color}" stroke="${color}" stroke-width="0.6" stroke-linejoin="round"/></svg>`;
}

export function elementDot(el: Element, size = 12): string {
  return `<span class="el-dot" style="width:${size}px;height:${size}px;background:radial-gradient(circle at 35% 30%, ${shade(EL_COLOR[el], 0.45)}, ${EL_COLOR[el]} 60%, ${shade(EL_COLOR[el], -0.35)})"></span>`;
}

export const TEAM_COLOR = ['#5cc8ff', '#ff6464'] as const;

/** Gradient defs shared by every board (one radial gradient per element). */
export function tokenDefs(): string {
  let s = '<defs>';
  for (const [el, c] of Object.entries(EL_COLOR))
    s += `<radialGradient id="g-${el}" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="${shade(c, 0.5)}"/><stop offset="0.55" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -0.45)}"/></radialGradient>`;
  s += `<radialGradient id="g-stone" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#b8a68a"/><stop offset="1" stop-color="#5b4b37"/></radialGradient>`;
  s += `<linearGradient id="tile-home" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#25394a"/><stop offset="1" stop-color="#1b2a38"/></linearGradient>`;
  s += `<linearGradient id="tile-away" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2530"/><stop offset="1" stop-color="#2c1c25"/></linearGradient>`;
  s += `<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000" flood-opacity="0.55"/></filter>`;
  return s + '</defs>';
}

export interface TokenOpts {
  x: number;
  y: number;
  r: number;
  element?: Element;
  cls?: UnitClass;
  level?: number;
  team: 0 | 1;
  statue?: boolean;
  selected?: boolean;
  champion?: boolean;
  hp?: number; // 0..1, shows bar
  shield?: number;
  status?: string;
  /** Drag payload; makes the token grabbable. */
  drag?: string;
  title?: string;
  faded?: boolean;
}

/** One unit token as an SVG group. */
export function tokenSvg(o: TokenOpts): string {
  const ring = o.selected ? '#ffd54a' : TEAM_COLOR[o.team];
  const attrs = o.drag ? ` data-drag="${o.drag}" class="token draggable"` : ' class="token"';
  let s = `<g${attrs} transform="translate(${o.x.toFixed(1)},${o.y.toFixed(1)})"${o.faded ? ' opacity="0.35"' : ''}>`;
  if (o.title) s += `<title>${o.title}</title>`;
  s += `<ellipse cx="0" cy="${o.r * 0.85}" rx="${o.r * 0.85}" ry="${o.r * 0.28}" fill="#000" opacity="0.4"/>`;
  if (o.statue) {
    const r = o.r * 0.8;
    s += `<path d="M${-r * 0.7},${r} L${-r * 0.55},${-r * 0.6} L0,${-r} L${r * 0.55},${-r * 0.6} L${r * 0.7},${r} Z" fill="url(#g-stone)" stroke="${ring}" stroke-width="2" filter="url(#soft)"/>`;
    s += `<path d="M${-r * 0.3},${-r * 0.2} L${r * 0.3},${-r * 0.2} M${-r * 0.35},${r * 0.3} L${r * 0.35},${r * 0.3}" stroke="#3b2f22" stroke-width="2"/>`;
  } else if (o.element && o.cls) {
    s += `<circle r="${o.r}" fill="url(#g-${o.element})" stroke="${ring}" stroke-width="${o.selected ? 3.5 : 2.5}" filter="url(#soft)"/>`;
    s += `<circle r="${o.r - 4}" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="1"/>`;
    const k = (o.r * 1.05) / 11;
    s += `<g transform="scale(${k.toFixed(3)})"><path d="${CLASS_PATH[o.cls]}" fill="#0b0d12" fill-opacity="0.78" stroke="#0b0d12" stroke-opacity="0.78" stroke-width="0.8" stroke-linejoin="round"/></g>`;
    if (o.level) {
      const bx = o.r * 0.72;
      const by = o.r * 0.72;
      s += `<circle cx="${bx}" cy="${by}" r="${o.r * 0.38}" fill="#12151c" stroke="${ring}" stroke-width="1.5"/>`;
      s += `<text x="${bx}" y="${by}" dy="0.35em" text-anchor="middle" font-size="${o.r * 0.48}" font-weight="700" fill="#fff">${o.level}</text>`;
    }
    if (o.champion) s += `<path transform="translate(0,${-o.r - 4}) scale(${(o.r / 26).toFixed(2)})" d="M-9,4 L-10,-6 L-4,-1 L0,-9 L4,-1 L10,-6 L9,4 Z" fill="#ffd54a" stroke="#7a5a00" stroke-width="1.2"/>`;
  }
  if (o.hp !== undefined) {
    const w = o.r * 1.7;
    const y = -o.r - (o.champion ? 16 : 9);
    s += `<rect x="${-w / 2 - 1}" y="${y - 1}" width="${w + 2}" height="7" rx="2" fill="#0b0d12"/>`;
    s += `<rect x="${-w / 2}" y="${y}" width="${(w * Math.max(0, Math.min(1, o.hp))).toFixed(1)}" height="5" rx="1.5" fill="${o.team === 0 ? '#4fd27a' : '#ff5a5a'}"/>`;
    if (o.shield) s += `<rect x="${-w / 2}" y="${y}" width="${(w * Math.min(1, o.shield)).toFixed(1)}" height="2" fill="#e8f2ff" opacity="0.9"/>`;
  }
  if (o.status) s += `<text x="${-o.r}" y="${o.r}" font-size="${o.r * 0.55}" fill="#fff">${o.status}</text>`;
  return s + '</g>';
}
