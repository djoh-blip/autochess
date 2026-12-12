/**
 * Placeholder art in a fantasy style: element sigils, class emblems and the unit medallion token.
 * Everything is hand-drawn vector shapes (original, no external assets) so it can be swapped for real art
 * later without touching game logic.
 */
import type { Element, UnitClass } from '@autochess/engine';
import { portrait } from './portraits.ts';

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

const INK = '#1d140b';
const GOLD = '#d9b25f';

// ------------------------------------------------------------------ class emblems (24x24 box centred on 0,0)

/** Each emblem is drawn with `ink`; small engraved details use `paper`. */
type Glyph = (ink: string, paper: string) => string;

function sword(ink: string, paper: string): string {
  return `<path d="M0,-11 L2.1,-8 L2.1,3.5 L-2.1,3.5 L-2.1,-8 Z" fill="${ink}"/>
    <path d="M0,-8 V2.5" stroke="${paper}" stroke-width="0.9"/>
    <path d="M-6,3.5 Q-3,2.6 0,3.4 Q3,2.6 6,3.5 L5.5,5.6 H-5.5 Z" fill="${ink}"/>
    <rect x="-1.1" y="5.6" width="2.2" height="3.8" fill="${ink}"/>
    <circle cy="10.5" r="1.6" fill="${ink}"/>`;
}

export const CLASS_GLYPH: Record<UnitClass, Glyph> = {
  // Heater shield with a cross band and a boss.
  Tank: (ink, paper) => `
    <path d="M0,-11 C4,-9.2 7,-9.4 10,-10.4 L10,-1.5 C10,5.5 5.5,9.2 0,11.6 C-5.5,9.2 -10,5.5 -10,-1.5 L-10,-10.4 C-7,-9.4 -4,-9.2 0,-11 Z" fill="${ink}"/>
    <path d="M0,-8.6 V9 M-7.6,-2.2 H7.6" stroke="${paper}" stroke-width="1.6"/>
    <circle cy="-2.2" r="2.4" fill="${ink}" stroke="${paper}" stroke-width="1.1"/>`,
  // War hammer.
  Bruiser: (ink, paper) => `
    <rect x="-1.3" y="-4" width="2.6" height="14" rx="0.8" fill="${ink}"/>
    <path d="M-9.5,-10 H9.5 V-4.5 L7.5,-2.8 H-7.5 L-9.5,-4.5 Z" fill="${ink}"/>
    <path d="M-5,-9 V-4 M5,-9 V-4" stroke="${paper}" stroke-width="1"/>
    <path d="M-1.3,2 H1.3 M-1.3,4.5 H1.3 M-1.3,7 H1.3" stroke="${paper}" stroke-width="0.8"/>
    <path d="M0,-10 L-2,-12 H2 Z" fill="${ink}"/>`,
  // Curved dagger.
  Assassin: (ink, paper) => `
    <path d="M2.5,-11.5 C7.5,-6 6,0 2,3.2 L-2,3.2 C1.2,0 2.2,-6 2.5,-11.5 Z" fill="${ink}"/>
    <path d="M2.6,-8.5 C4.6,-5 3.8,-1.5 1.2,1.5" stroke="${paper}" stroke-width="0.8" fill="none"/>
    <path d="M-7,2.4 C-5.5,4.4 -3,3.2 0,3.2 C3,3.2 5.5,4.4 7,2.4 L6.4,5.4 C4,5 2,5.4 0,5.4 C-2,5.4 -4,5 -6.4,5.4 Z" fill="${ink}"/>
    <rect x="-1.2" y="5.4" width="2.4" height="4" fill="${ink}"/>
    <path d="M0,9.2 L2.2,11 L0,12.8 L-2.2,11 Z" fill="${ink}"/>`,
  // Two crossed swords.
  Slayer: (ink, paper) => `
    <g transform="rotate(-38) scale(0.95)">${sword(ink, paper)}</g>
    <g transform="rotate(38) scale(0.95)">${sword(ink, paper)}</g>`,
  // Staff crowned with a crystal orb.
  Caster: (ink, paper) => `
    <rect x="-1.1" y="-1.5" width="2.2" height="12.5" rx="0.8" fill="${ink}"/>
    <path d="M-1.1,-1.8 C-5,-3 -5.5,-8 -2.4,-10.6 M1.1,-1.8 C5,-3 5.5,-8 2.4,-10.6" stroke="${ink}" stroke-width="1.7" fill="none" stroke-linecap="round"/>
    <circle cy="-6.2" r="3.4" fill="${ink}"/>
    <path d="M0,-8.6 L0.7,-6.9 L2.4,-6.2 L0.7,-5.5 L0,-3.8 L-0.7,-5.5 L-2.4,-6.2 L-0.7,-6.9 Z" fill="${paper}"/>
    <path d="M7.5,-10 L8.2,-8.4 L9.8,-7.7 L8.2,-7 L7.5,-5.4 L6.8,-7 L5.2,-7.7 L6.8,-8.4 Z M-7.6,1 L-7.1,2.2 L-5.9,2.7 L-7.1,3.2 L-7.6,4.4 L-8.1,3.2 L-9.3,2.7 L-8.1,2.2 Z" fill="${ink}"/>`,
};

export function classIcon(cls: UnitClass, size = 16, color = '#e9dcc0'): string {
  return `<svg class="cls-icon" width="${size}" height="${size}" viewBox="-12.5 -12.5 25 25">${CLASS_GLYPH[cls](color, '#141019')}</svg>`;
}

// ------------------------------------------------------------------ element sigils (24x24 box centred on 0,0)

export const ELEMENT_SIGIL: Record<Element, Glyph> = {
  Fire: (ink, paper) => `
    <path d="M0.5,-11.5 C3,-6.5 8,-4 7.5,2.5 C7.2,8 3.8,11.5 0,11.5 C-3.8,11.5 -7.5,8.3 -7.5,3 C-7.5,-1.5 -4.6,-3.2 -3.6,-6.6 C-2.4,-3.6 -1.2,-2.6 0,-2.4 C1.2,-5.4 0.6,-8.6 0.5,-11.5 Z" fill="${ink}"/>
    <path d="M0,1 C1.8,3 3.6,4.6 3.2,7.2 C2.9,9 1.6,10 0,10 C-1.7,10 -3.2,8.8 -3.2,7 C-3.2,5 -1.4,3.8 0,1 Z" fill="${paper}"/>`,
  Electric: (ink) => `<path d="M3.5,-11.5 L-6.5,1.2 H-0.6 L-3.4,11.5 L7.2,-2 H1.4 L4.6,-11.5 Z" fill="${ink}"/>`,
  Wind: (ink) => `<g fill="none" stroke="${ink}" stroke-width="2.2" stroke-linecap="round">
    <path d="M-10.5,-4 H3.5 A3.6,3.6 0 1 0 -0.1,-7.6"/>
    <path d="M-10.5,1 H7 A3.6,3.6 0 1 1 3.4,4.6"/>
    <path d="M-8.5,6.2 H0.5"/></g>`,
  Ice: (ink) => {
    let s = `<g stroke="${ink}" stroke-width="1.8" stroke-linecap="round" fill="none">`;
    for (const a of [0, 60, 120]) s += `<g transform="rotate(${a})"><path d="M0,-11 V11 M-3,-8.5 L0,-5.8 L3,-8.5 M-3,8.5 L0,5.8 L3,8.5"/></g>`;
    return s + '</g>';
  },
  Water: (ink, paper) => `
    <path d="M0,-11.5 C4,-5.5 8.2,-1.2 8.2,3.6 A8.2,8.2 0 0 1 -8.2,3.6 C-8.2,-1.2 -4,-5.5 0,-11.5 Z" fill="${ink}"/>
    <path d="M-4.6,3.4 A4.8,4.8 0 0 0 -1.2,8" stroke="${paper}" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
  Nature: (ink, paper) => `
    <path d="M-9.5,10 C-11,-2 -2.5,-10.5 10.5,-10.5 C10.5,2.5 2,10.6 -9.5,10 Z" fill="${ink}"/>
    <path d="M-9.5,10 L6,-5.5 M-3.5,4 L-3.5,-1.5 M0.5,0 L0.5,-4.8 M-3.5,4 L2,4 M0.5,0 L5,0" stroke="${paper}" stroke-width="1.1" stroke-linecap="round"/>`,
  Earth: (ink, paper) => `
    <path d="M-11.5,9.5 L-4.5,-3.5 L-1,2 L4,-9 L11.5,9.5 Z" fill="${ink}"/>
    <path d="M4,-9 L6.3,-3.4 L4.6,-4.6 L3,-2.8 L1.8,-4.2 Z M-4.5,-3.5 L-3,-0.7 L-4.6,-1.6 L-5.8,-1 Z" fill="${paper}"/>`,
  Magma: (ink, paper) => `
    <path d="M-11.5,10.5 L-4.5,-1.5 H-2 L-1,0.5 L1,-1.5 H4.5 L11.5,10.5 Z" fill="${ink}"/>
    <path d="M-0.4,0.4 L-1.8,5 L0.6,4 L-0.6,9" stroke="${paper}" stroke-width="1.3" fill="none" stroke-linejoin="round"/>
    <circle cx="-3" cy="-6" r="1.6" fill="${ink}"/><circle cx="2.5" cy="-8.5" r="2" fill="${ink}"/><circle cx="6" cy="-4.6" r="1.3" fill="${ink}"/>`,
  Metal: (ink, paper) => `
    <path d="M-11,-6.5 H9 C9,-3 5.5,-0.8 2.4,-0.8 V3 H5.5 V6.2 H-5.5 V3 H-2.4 V-0.8 C-6.6,-0.8 -10.4,-3 -11,-6.5 Z" fill="${ink}"/>
    <rect x="-7.5" y="6.2" width="15" height="3.4" rx="0.6" fill="${ink}"/>
    <path d="M-8,-5 H6" stroke="${paper}" stroke-width="0.9"/>`,
  Arcane: (ink) => `
    <circle r="9.6" fill="none" stroke="${ink}" stroke-width="1.6"/>
    <path d="M0,-7.8 L2,-2 L7.8,0 L2,2 L0,7.8 L-2,2 L-7.8,0 L-2,-2 Z" fill="${ink}"/>
    <circle cx="6.8" cy="-6.8" r="1.2" fill="${ink}"/><circle cx="-6.8" cy="6.8" r="1.2" fill="${ink}"/><circle cx="6.8" cy="6.8" r="1.2" fill="${ink}"/><circle cx="-6.8" cy="-6.8" r="1.2" fill="${ink}"/>`,
  Light: (ink) => {
    let s = `<circle r="4.6" fill="${ink}"/>`;
    for (let i = 0; i < 8; i++) s += `<path transform="rotate(${i * 45})" d="M0,-11.5 L1.8,-6.8 H-1.8 Z" fill="${ink}"/>`;
    return s;
  },
  Dark: (ink) => `
    <path d="M3.5,-10.5 A10.5,10.5 0 1 0 3.5,10.5 A8,8 0 1 1 3.5,-10.5 Z" fill="${ink}"/>
    <path d="M7.5,-4.5 L8.3,-2.6 L10.2,-1.8 L8.3,-1 L7.5,0.9 L6.7,-1 L4.8,-1.8 L6.7,-2.6 Z" fill="${ink}"/>`,
};

/** Small element gem: the element's colour with its sigil engraved in dark ink. */
export function elementDot(el: Element, size = 12): string {
  return `<svg class="el-dot" width="${size}" height="${size}" viewBox="-13 -13 26 26" aria-label="${el}"><circle r="12.5" fill="url(#g-${el})" stroke="${INK}" stroke-width="1"/><g transform="scale(0.72)">${ELEMENT_SIGIL[el](INK, shade(EL_COLOR[el], 0.4))}</g></svg>`;
}

/** Element sigil on its own, coloured in the element's colour (for larger displays). */
export function elementSigil(el: Element, size = 18): string {
  return `<svg class="el-sigil" width="${size}" height="${size}" viewBox="-12.5 -12.5 25 25">${ELEMENT_SIGIL[el](EL_COLOR[el], '#141019')}</svg>`;
}

export const TEAM_COLOR = ['#5cc8ff', '#ff6464'] as const;

/** Gradient defs shared by every SVG on the page. */
export function tokenDefs(): string {
  let s = '<defs>';
  for (const [el, c] of Object.entries(EL_COLOR))
    s += `<radialGradient id="g-${el}" cx="38%" cy="30%" r="78%"><stop offset="0" stop-color="${shade(c, 0.55)}"/><stop offset="0.5" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -0.55)}"/></radialGradient>`;
  s += `<linearGradient id="g-rim" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#f6dc93"/><stop offset="0.45" stop-color="#b8863a"/><stop offset="0.7" stop-color="#7a5320"/><stop offset="1" stop-color="#d9b25f"/></linearGradient>`;
  s += `<linearGradient id="g-stone" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9c9486"/><stop offset="0.6" stop-color="#6b6457"/><stop offset="1" stop-color="#3e3a33"/></linearGradient>`;
  s += `<linearGradient id="tile-home" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#4a5753"/><stop offset="0.55" stop-color="#36423f"/><stop offset="1" stop-color="#252d2b"/></linearGradient>`;
  s += `<linearGradient id="tile-home-b" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#455250"/><stop offset="0.55" stop-color="#323d3b"/><stop offset="1" stop-color="#222927"/></linearGradient>`;
  s += `<linearGradient id="tile-away" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#5a4438"/><stop offset="0.55" stop-color="#433228"/><stop offset="1" stop-color="#2c211b"/></linearGradient>`;
  s += `<linearGradient id="tile-away-b" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#544036"/><stop offset="0.55" stop-color="#3e2e25"/><stop offset="1" stop-color="#281e18"/></linearGradient>`;
  s += `<linearGradient id="ar-frame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3826"/><stop offset="0.5" stop-color="#2c2117"/><stop offset="1" stop-color="#3a2b1d"/></linearGradient>`;
  s += `<radialGradient id="ar-ground" cx="50%" cy="50%" r="70%"><stop offset="0" stop-color="#2a231a"/><stop offset="1" stop-color="#15100b"/></radialGradient>`;
  s += `<radialGradient id="ar-vignette" cx="50%" cy="50%" r="72%"><stop offset="0.65" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></radialGradient>`;
  s += `<radialGradient id="ar-fireglow"><stop offset="0" stop-color="#ffb347" stop-opacity="0.45"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient>`;
  s += `<linearGradient id="g-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e2216"/><stop offset="1" stop-color="#170f09"/></linearGradient>`;
  s += `<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000" flood-opacity="0.6"/></filter>`;
  s += `<clipPath id="face-clip"><circle r="11.4"/></clipPath>`;
  s += `<radialGradient id="g-vig" cx="50%" cy="45%" r="55%"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient>`;
  s += `<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>`;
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

/** One unit token as an SVG group: a gilded medallion with the element's enamel and the class emblem. */
export function tokenSvg(o: TokenOpts): string {
  const ring = o.selected ? '#ffd54a' : TEAM_COLOR[o.team];
  const attrs = o.drag ? ` data-drag="${o.drag}" class="token draggable"` : ' class="token"';
  const r = o.r;
  let s = `<g${attrs} transform="translate(${o.x.toFixed(1)},${o.y.toFixed(1)})"${o.faded ? ' opacity="0.35"' : ''}>`;
  if (o.title) s += `<title>${o.title}</title>`;
  s += `<ellipse cx="0" cy="${r * 0.88}" rx="${r * 0.9}" ry="${r * 0.3}" fill="#000" opacity="0.45"/>`;
  if (o.statue) {
    // Carved standing stone with a glowing rune.
    const w = r * 0.62;
    s += `<path d="M${-w},${r * 0.95} L${-w * 0.92},${-r * 0.45} Q${-w * 0.6},${-r * 1.05} 0,${-r * 1.08} Q${w * 0.7},${-r * 1.0} ${w * 0.95},${-r * 0.4} L${w},${r * 0.95} Z" fill="url(#g-stone)" stroke="${ring}" stroke-width="2" filter="url(#soft)"/>`;
    s += `<path d="M${-w * 0.55},${-r * 0.35} Q0,${-r * 0.5} ${w * 0.5},${-r * 0.3}" stroke="#2b2620" stroke-width="1" fill="none" opacity="0.6"/>`;
    s += `<g transform="translate(0,${r * 0.15}) scale(${(r / 30).toFixed(3)})"><path d="M0,-11 V11 M0,-4 L-6,-9 M0,-4 L6,-9 M0,4 L-5,9 M0,4 L5,9" stroke="#f0b35a" stroke-width="5" stroke-linecap="round" filter="url(#glow)" opacity="0.7"/><path d="M0,-11 V11 M0,-4 L-6,-9 M0,-4 L6,-9 M0,4 L-5,9 M0,4 L5,9" stroke="#ffe2a8" stroke-width="2" stroke-linecap="round"/></g>`;
  } else if (o.element && o.cls) {
    // Team aura, gilded rim, enamel face, emblem.
    s += `<circle r="${r + 1.5}" fill="none" stroke="${ring}" stroke-width="${o.selected ? 5 : 3.5}" opacity="0.55" filter="url(#glow)"/>`;
    s += `<circle r="${r + 1}" fill="none" stroke="${ring}" stroke-width="${o.selected ? 3 : 2}"/>`;
    s += `<circle r="${r}" fill="url(#g-rim)" filter="url(#soft)"/>`;
    s += `<circle r="${r - 3.6}" fill="url(#g-${o.element})" stroke="#3a2610" stroke-width="1.2"/>`;
    s += `<circle r="${r - 5.4}" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="1"/>`;
    s += `<path d="M${-(r - 6)},${-r * 0.15} A${r - 6},${r - 6} 0 0 1 ${r - 6},${-r * 0.15}" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="2.5"/>`;
    // Portrait of the unit, clipped to the enamel face.
    const k = (r - 3.6) / 11.4;
    s += `<g transform="scale(${k.toFixed(3)})"><g clip-path="url(#face-clip)">${portrait(o.element, o.cls)}</g><circle r="11.4" fill="url(#g-vig)"/></g>`;
    // Class emblem badge (bottom-left).
    const cr = r * 0.34;
    s += `<g transform="translate(${(-r * 0.76).toFixed(1)},${(r * 0.72).toFixed(1)})"><circle r="${cr}" fill="${INK}" stroke="${GOLD}" stroke-width="1.2"/><g transform="scale(${((cr * 0.8) / 12).toFixed(3)})">${CLASS_GLYPH[o.cls]('#efe0bd', INK)}</g></g>`;
    // Element sigil badge (top-left).
    const br = r * 0.36;
    s += `<g transform="translate(${(-r * 0.74).toFixed(1)},${(-r * 0.74).toFixed(1)})"><circle r="${br}" fill="url(#g-${o.element})" stroke="${GOLD}" stroke-width="1.3"/><g transform="scale(${((br * 0.72) / 12).toFixed(3)})">${ELEMENT_SIGIL[o.element](INK, shade(EL_COLOR[o.element], 0.4))}</g></g>`;
    if (o.level) {
      // Level on a small heraldic shield (bottom-right).
      const sx = r * 0.74;
      const sy = r * 0.7;
      const k2 = (r * 0.4) / 10;
      s += `<g transform="translate(${sx.toFixed(1)},${sy.toFixed(1)})"><path transform="scale(${k2.toFixed(3)})" d="M0,-11 C3.5,-9.5 6.5,-9.5 9.5,-10.5 L9.5,-1 C9.5,5.5 5,9 0,11 C-5,9 -9.5,5.5 -9.5,-1 L-9.5,-10.5 C-6.5,-9.5 -3.5,-9.5 0,-11 Z" fill="${INK}" stroke="${GOLD}" stroke-width="${(1.4 / k2).toFixed(2)}"/>`;
      s += `<text y="${-r * 0.02}" dy="0.35em" text-anchor="middle" font-size="${r * 0.44}" font-weight="700" fill="#f6e3b0" class="lvl-num">${o.level}</text></g>`;
    }
    if (o.champion)
      s += `<g transform="translate(0,${-r - 5}) scale(${(r / 24).toFixed(2)})"><path d="M-10,5 L-11.5,-6 L-5,-1 L0,-10 L5,-1 L11.5,-6 L10,5 Z" fill="url(#g-rim)" stroke="#5a3c0c" stroke-width="1.2"/><rect x="-10" y="4" width="20" height="3" fill="#b8863a" stroke="#5a3c0c" stroke-width="1"/><circle cy="-3" r="1.8" fill="#e0405a"/><circle cx="-6" cy="0" r="1.2" fill="#4fa0ff"/><circle cx="6" cy="0" r="1.2" fill="#4fa0ff"/></g>`;
  }
  if (o.hp !== undefined) {
    const w = r * 1.7;
    const y = -r - (o.champion ? 18 : 10);
    s += `<rect x="${-w / 2 - 1.5}" y="${y - 1.5}" width="${w + 3}" height="8" rx="2" fill="${INK}" stroke="#6b5330" stroke-width="1"/>`;
    s += `<rect x="${-w / 2}" y="${y}" width="${(w * Math.max(0, Math.min(1, o.hp))).toFixed(1)}" height="5" rx="1.5" fill="${o.team === 0 ? '#4fd27a' : '#ff5a5a'}"/>`;
    if (o.shield) s += `<rect x="${-w / 2}" y="${y}" width="${(w * Math.min(1, o.shield)).toFixed(1)}" height="2" fill="#e8f2ff" opacity="0.9"/>`;
  }
  if (o.status) s += `<text x="${-r}" y="${r}" font-size="${r * 0.55}" fill="#fff">${o.status}</text>`;
  return s + '</g>';
}
