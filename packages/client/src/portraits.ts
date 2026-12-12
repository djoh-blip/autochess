/**
 * Unit portraits: small hand-drawn busts shown on each token's enamel face (box -12..12, clipped to a circle).
 * Real units get their own figure from the designer's description; every other pairing gets a generic figure
 * for its class, tinted by its element. All original vector art.
 */
import type { Element, PairingKey, UnitClass } from '@autochess/engine';
import { EL_COLOR, shade } from './art.ts';
import { MORE } from './figures.ts';

const INK = '#1d140b';
const FL = { core: '#fff0a8', hot: '#ffc93c', mid: '#ff7a2e', deep: '#d8341a' };

type Portrait = (accent: string, glow: string) => string;

const EL = { core: '#fffbe0', hot: '#ffe95a', mid: '#f2c21a', deep: '#b88a0a' };
const WI = { core: '#effff9', hot: '#c4f5e3', mid: '#7fd6b8', deep: '#3f8f78' };
const IC = { core: '#ffffff', hot: '#dcf2ff', mid: '#9fd4ff', deep: '#4f8fc4' };

/** Lightning bolt from (x,y) going down, height h. */
function bolt(x: number, y: number, h: number, fill: string, flip = 1): string {
  const w = h * 0.32 * flip;
  return `<path d="M${x + w * 0.4},${y} L${x - w * 0.5},${y + h * 0.55} L${x + w * 0.05},${y + h * 0.5} L${x - w * 0.4},${y + h} L${x + w * 0.7},${y + h * 0.38} L${x + w * 0.1},${y + h * 0.42} L${x + w * 0.8},${y} Z" fill="${fill}" stroke="${INK}" stroke-width="0.6" stroke-linejoin="round"/>`;
}

/** Jagged arc between two points (an electric spark line). */
function arc(x1: number, y1: number, x2: number, y2: number, stroke: string, width = 0.9): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const nx = -(y2 - y1) * 0.18;
  const ny = (x2 - x1) * 0.18;
  const d = `M${x1},${y1} L${mx * 0.6 + x1 * 0.4 + nx},${my * 0.6 + y1 * 0.4 + ny} L${mx * 0.6 + x2 * 0.4 - nx},${my * 0.6 + y2 * 0.4 - ny} L${x2},${y2}`;
  return `<path d="${d}" stroke="${INK}" stroke-width="${width + 1.2}" fill="none" stroke-linejoin="bevel"/><path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="none" stroke-linejoin="bevel"/>`;
}

/** Wind swirl: a small spiral centred at (x,y), radius r. */
function swirl(x: number, y: number, r: number, stroke: string, width = 1.1): string {
  const d = `M${x + r},${y} A${r},${r} 0 1 0 ${x},${y + r} A${r * 0.66},${r * 0.66} 0 1 0 ${x + r * 0.33},${y - r * 0.33} A${r * 0.33},${r * 0.33} 0 0 0 ${x},${y}`;
  return `<path d="${d}" stroke="${INK}" stroke-width="${width + 1.2}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="none" stroke-linecap="round"/>`;
}

/** Curved wind streak. */
function streak(x: number, y: number, len: number, stroke: string, width = 1): string {
  return line(`M${x},${y} Q${x + len * 0.5},${y - len * 0.18} ${x + len},${y}`, stroke, width);
}

/** A stroke with a dark outline so pale colours read on the light enamel. */
function line(d: string, stroke: string, width: number): string {
  return `<path d="${d}" stroke="${INK}" stroke-width="${width + 1.3}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="none" stroke-linecap="round"/>`;
}

/** Ice crystal: a long diamond centred at (x,y). */
function crystal(x: number, y: number, w: number, h: number, fill: string, rot = 0): string {
  return `<path transform="translate(${x},${y}) rotate(${rot})" d="M0,${-h / 2} L${w / 2},0 L0,${h / 2} L${-w / 2},0 Z" fill="${fill}" stroke="${INK}" stroke-width="0.6" stroke-linejoin="round"/>`;
}

/** Four-pointed shuriken centred at (x,y). */
function shuriken(x: number, y: number, s: number, fill: string, rot = 0): string {
  const q = s * 0.28;
  return `<g transform="translate(${x},${y}) rotate(${rot})"><path d="M0,${-s} L${q},${-q} L${s},0 L${q},${q} L0,${s} L${-q},${q} L${-s},0 L${-q},${-q} Z" fill="${fill}" stroke="${INK}" stroke-width="0.7" stroke-linejoin="round"/><circle r="${s * 0.22}" fill="${INK}"/></g>`;
}

/** Small flame tongue pointing up, base at (x,y), height h. */
function tongue(x: number, y: number, h: number, w: number, fill: string, lean = 0): string {
  return `<path d="M${x - w},${y} C${x - w},${y - h * 0.5} ${x + lean - w * 0.2},${y - h * 0.7} ${x + lean},${y - h} C${x + lean + w * 0.3},${y - h * 0.6} ${x + w},${y - h * 0.45} ${x + w},${y} Z" fill="${fill}"/>`;
}

function fireBurst(x: number, y: number, s: number): string {
  return (
    tongue(x, y + s * 0.6, s * 2.2, s * 0.9, FL.deep, -s * 0.2) +
    tongue(x, y + s * 0.6, s * 1.7, s * 0.65, FL.mid, s * 0.15) +
    tongue(x, y + s * 0.6, s * 1.1, s * 0.4, FL.hot) +
    `<circle cx="${x}" cy="${y + s * 0.2}" r="${s * 0.28}" fill="${FL.core}"/>`
  );
}

// ------------------------------------------------------------------ generic class figures

const GENERIC: Record<UnitClass, Portrait> = {
  // Knight in a great helm behind a heater shield.
  Tank: (a, g) => `
    <path d="M-12,13 L-12,6 Q-11.5,1.5 -6,1 L6,1 Q11.5,1.5 12,6 L12,13 Z" fill="${INK}"/>
    <circle cx="-8.5" cy="4.2" r="0.9" fill="${a}"/><circle cx="8.5" cy="4.2" r="0.9" fill="${a}"/>
    <path d="M-5.6,1.5 L-6,-5.2 Q-6,-10.6 0,-11 Q6,-10.6 6,-5.2 L5.6,1.5 Z" fill="${INK}"/>
    <path d="M-4.6,-4.4 H4.6" stroke="${g}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M0,-3 V0.6 M-2.2,-1.6 V0.6 M2.2,-1.6 V0.6" stroke="${a}" stroke-width="0.7"/>
    <path d="M0,-11 Q-1.5,-13.5 1.5,-15" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M-3.5,4 L3.5,4 L3.5,8 Q3.5,11 0,12.6 Q-3.5,11 -3.5,8 Z" fill="${a}" stroke="${INK}" stroke-width="1"/>`,
  // Topknot brawler with raised fists.
  Bruiser: (a, g) => `
    <path d="M-12,13 Q-12.5,2.5 -5,0.5 L5,0.5 Q12.5,2.5 12,13 Z" fill="${INK}"/>
    <path d="M-9.5,6 L-8.6,-2.5 M9.5,6 L8.6,-2.5" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="-8.6" cy="-3.6" r="2.9" fill="${INK}" stroke="${a}" stroke-width="0.8"/>
    <circle cx="8.6" cy="-3.6" r="2.9" fill="${INK}" stroke="${a}" stroke-width="0.8"/>
    <circle cy="-4.2" r="4.4" fill="${INK}"/>
    <circle cy="-9.6" r="1.8" fill="${INK}"/>
    <path d="M-2.2,-4.6 L-0.8,-4.1 M2.2,-4.6 L0.8,-4.1" stroke="${g}" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M-5,5.5 H5" stroke="${a}" stroke-width="1.6"/>`,
  // Hooded figure, eyes glinting, dagger across the chest.
  Assassin: (a, g) => `
    <path d="M-12,13 Q-10.5,2 -5.5,-0.5 L5.5,-0.5 Q10.5,2 12,13 Z" fill="${INK}"/>
    <path d="M0,-11.5 Q7.2,-10.5 7.2,-3 Q7.2,2 4,3.2 L-4,3.2 Q-7.2,2 -7.2,-3 Q-7.2,-10.5 0,-11.5 Z" fill="${INK}"/>
    <ellipse cy="-2.4" rx="3.7" ry="3.4" fill="#000"/>
    <path d="M-2.6,-3 L-0.7,-2.5 M2.6,-3 L0.7,-2.5" stroke="${g}" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M-6,10 L5.5,3.2" stroke="${a}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M-6.6,8.6 L-5,11.4" stroke="${a}" stroke-width="1.4"/>`,
  // Wizard in a pointed hat with a staff and orb.
  Caster: (a, g) => `
    <path d="M-11,13 Q-10,3 -4,1 L4,1 Q10,3 11,13 Z" fill="${INK}"/>
    <path d="M-3.6,1.2 Q0,6.5 3.6,1.2 Z" fill="${a}" opacity="0.6"/>
    <circle cy="-2.2" r="3.4" fill="${INK}"/>
    <path d="M-1.6,-2.4 H-0.6 M0.6,-2.4 H1.6" stroke="${g}" stroke-width="1" stroke-linecap="round"/>
    <path d="M-7.5,-4.2 Q0,-6.2 7.5,-4.2 L6.4,-3 H-6.4 Z" fill="${INK}"/>
    <path d="M-4.6,-4.8 L0.5,-12.5 Q2.5,-14 4.6,-12 Q2.8,-12.2 2,-11 L4.6,-4.8 Z" fill="${INK}"/>
    <path d="M9,13 V-4" stroke="${INK}" stroke-width="1.6"/>
    <circle cx="9" cy="-6" r="2.6" fill="${g}" opacity="0.5"/><circle cx="9" cy="-6" r="1.6" fill="${shade(g, 0.6)}"/>`,
  // Horned helm warrior with a greatsword over the shoulder.
  Slayer: (a, g) => `
    <path d="M-8.8,12 L7.2,-11" stroke="${a}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M-7.6,7.6 L-4.2,10" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    <path d="M-12,13 Q-11.5,2 -5,0.5 L5,0.5 Q11.5,2 12,13 Z" fill="${INK}"/>
    <path d="M-5.2,1.5 L-5.4,-4 Q-5.4,-8.4 0,-8.8 Q5.4,-8.4 5.4,-4 L5.2,1.5 Z" fill="${INK}"/>
    <path d="M-5,-5 Q-9,-5.5 -8.4,-10 Q-7,-7.4 -4.6,-7.2 Z M5,-5 Q9,-5.5 8.4,-10 Q7,-7.4 4.6,-7.2 Z" fill="${a}" stroke="${INK}" stroke-width="0.7"/>
    <path d="M-3.8,-2.6 L-0.8,-2 M3.8,-2.6 L0.8,-2" stroke="${g}" stroke-width="1.2" stroke-linecap="round"/>`,
};

// ------------------------------------------------------------------ named units (from the designer's descriptions)

const SPECIAL: Partial<Record<PairingKey, Portrait>> = {
  // "Fire dagger wielder with a burning cloak"
  'Fire/Assassin': () => `
    <path d="M-12,13 Q-10.5,2 -5.5,-0.5 L5.5,-0.5 Q10.5,2 12,13 Z" fill="${INK}"/>
    ${[-10, -6.5, -3, 0.5, 4, 7.5, 10.5].map((x, i) => tongue(x, 13.5, 4 + (i % 3) * 1.6, 1.9, i % 2 ? FL.mid : FL.deep, i % 2 ? 0.6 : -0.6)).join('')}
    ${tongue(-8.6, 3.5, 3.6, 1.4, FL.mid, -0.8)}${tongue(8.6, 3.5, 3.6, 1.4, FL.mid, 0.8)}
    <path d="M0,-11.5 Q7.2,-10.5 7.2,-3 Q7.2,2 4,3.2 L-4,3.2 Q-7.2,2 -7.2,-3 Q-7.2,-10.5 0,-11.5 Z" fill="${INK}"/>
    <path d="M0,-11.5 Q-2,-14 1.5,-15.5 Q0.5,-13.5 3,-12.2 Z" fill="${FL.mid}"/>
    <ellipse cy="-2.4" rx="3.7" ry="3.4" fill="#000"/>
    <path d="M-2.6,-3 L-0.7,-2.5 M2.6,-3 L0.7,-2.5" stroke="${FL.hot}" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M-6.5,10.5 L5.5,2.6" stroke="${FL.hot}" stroke-width="3" stroke-linecap="round" opacity="0.5"/>
    <path d="M-6.5,10.5 L5.5,2.6" stroke="${FL.core}" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M-7.2,8.9 L-5.4,11.9" stroke="${INK}" stroke-width="1.6"/>`,
  // "Fire dancer who attacks with fiery waves"
  'Fire/Bruiser': () => `
    <path d="M-11,9 C-6,4 -9,-3 -3,-5 C2,-7 5,-2 10,-6" stroke="${FL.deep}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    <path d="M-11,9 C-6,4 -9,-3 -3,-5 C2,-7 5,-2 10,-6" stroke="${FL.hot}" stroke-width="1.2" fill="none" stroke-linecap="round"/>
    <path d="M-7,13 Q-6,4 -2.6,2 L2.6,2 Q6,4 7,13 Z" fill="${INK}"/>
    <path d="M-2.4,3 Q-6.5,-2 -7.5,-9.5 M2.4,3 Q7.5,2 10.5,-1.5" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    ${fireBurst(-7.6, -10.8, 1.5)}${fireBurst(10.6, -2.6, 1.4)}
    <circle cx="0.4" cy="-3" r="3.3" fill="${INK}"/>
    <path d="M-2.4,-5 Q2,-8.5 7.5,-4.6 Q4.5,-4.6 3.4,-3.2 Q6.6,-2 8,1 Q3.5,-0.5 2,-1.2 Z" fill="${FL.mid}"/>
    <path d="M-1.2,-3.2 H0 M1.2,-3.2 H2.2" stroke="${FL.hot}" stroke-width="0.9" stroke-linecap="round"/>
    <path d="M-9,13 C-6,9 -2,12 1,9 C4,6 8,9 11,6" stroke="${FL.mid}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  // "Fire mage with a burning orb"
  'Fire/Caster': () => `
    <path d="M-11,13 Q-10,3 -4,1 L4,1 Q10,3 11,13 Z" fill="${INK}"/>
    <path d="M-11,13 Q-9,8 -6,9.5 M11,13 Q8.5,8.5 6,10" stroke="${FL.deep}" stroke-width="1.2" fill="none"/>
    <circle cx="-1.4" cy="-2.2" r="3.4" fill="${INK}"/>
    <path d="M-3,-2.4 H-2 M-0.8,-2.4 H0.2" stroke="${FL.hot}" stroke-width="1" stroke-linecap="round"/>
    <path d="M-8.8,-4.2 Q-1.4,-6.2 6,-4.2 L5,-3 H-7.8 Z" fill="${INK}"/>
    <path d="M-6,-4.8 L-1,-12.5 Q1,-14 3.2,-12 Q1.3,-12.2 0.5,-11 L3.2,-4.8 Z" fill="${INK}"/>
    <circle cx="-0.6" cy="-12.4" r="0.9" fill="${FL.hot}"/>
    <path d="M4,6 Q7.5,4.5 8,1" stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <circle cx="8" cy="-2" r="4.6" fill="${FL.mid}" opacity="0.45"/>
    ${fireBurst(8, -4.2, 1.6)}
    <circle cx="8" cy="-1.2" r="2.4" fill="${FL.hot}"/><circle cx="7.4" cy="-1.8" r="1" fill="${FL.core}"/>`,
  // "Fire archer with a short fire bow"
  'Fire/Slayer': () => `
    <path d="M-12,13 Q-11,3 -4,1 L5,1 Q11,3 12,13 Z" fill="${INK}"/>
    <path d="M1,-12 Q7.5,-11 7,-4.5 Q6.5,1 2,2 L-2,2 Q-6,1 -5.5,-4 Q-5,-11 1,-12 Z" fill="${INK}"/>
    <path d="M6.5,-8 Q10,-10.5 11,-14 Q11.5,-10 8.5,-7" fill="${FL.mid}"/>
    <path d="M-3.6,-3.6 L-1.4,-3.2" stroke="${FL.hot}" stroke-width="1.1" stroke-linecap="round"/>
    <g transform="translate(3,0)">
      <path d="M-8.6,-9.5 Q-14,1 -8.6,11.5" stroke="${FL.deep}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path d="M-8.6,-9.5 Q-14,1 -8.6,11.5" stroke="${FL.hot}" stroke-width="0.9" fill="none"/>
      <path d="M-8.6,-9.5 L-3.2,1 L-8.6,11.5" stroke="#f6e3b0" stroke-width="0.6" fill="none"/>
      <path d="M-3.2,1 L-14,1" stroke="#f6e3b0" stroke-width="1.1"/>
      ${fireBurst(-13.2, 0.4, 1.3)}
    </g>
    <path d="M-0.2,1 Q1.5,2 3,5" stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  // "Fire knight who fights and shields himself with fiery hands"
  'Fire/Tank': () => `
    <path d="M-12,13 L-12,6 Q-11.5,1.5 -6,1 L6,1 Q11.5,1.5 12,6 L12,13 Z" fill="${INK}"/>
    <path d="M-5.6,1.5 L-6,-5.2 Q-6,-10.6 0,-11 Q6,-10.6 6,-5.2 L5.6,1.5 Z" fill="${INK}"/>
    ${tongue(0, -10.4, 5.2, 2.2, FL.deep, 0.8)}${tongue(0, -10.4, 3.6, 1.3, FL.hot, 0.4)}
    <path d="M-4.6,-4.4 H4.6" stroke="${FL.hot}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M0,-3 V0.6" stroke="${FL.mid}" stroke-width="0.8"/>
    <path d="M-10,12 L-8.6,2.4 M10,12 L8.6,2.4" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/>
    <circle cx="-8.6" cy="0.8" r="3.8" fill="${FL.mid}" opacity="0.5"/><circle cx="8.6" cy="0.8" r="3.8" fill="${FL.mid}" opacity="0.5"/>
    ${fireBurst(-8.6, 0.2, 1.7)}${fireBurst(8.6, 0.2, 1.7)}
    <path d="M-10.4,2.4 Q-8.6,4.8 -6.8,2.4 M6.8,2.4 Q8.6,4.8 10.4,2.4" stroke="${INK}" stroke-width="1.8" fill="none"/>`,
  // "Electric fighter with a sword"
  'Electric/Assassin': () => `
    <path d="M-12,13 Q-11,2.5 -5,0.5 L5,0.5 Q11,2.5 12,13 Z" fill="${INK}"/>
    <circle cy="-3.4" r="4.4" fill="${INK}"/>
    <path d="M-4.6,-5 L-6.4,-9.4 L-3,-7.4 L-2,-11.4 L0.4,-8 L2.6,-11.6 L3.2,-7.4 L6.4,-9.2 L4.6,-5 Z" fill="${INK}"/>
    <path d="M-5.2,-9.8 L-3,-7.4 M2.6,-11.6 L3.2,-7.4" stroke="${EL.mid}" stroke-width="0.7"/>
    <path d="M-2.4,-3.6 L-0.8,-3.2 M2.4,-3.6 L0.8,-3.2" stroke="${EL.hot}" stroke-width="1.1" stroke-linecap="round"/>
    ${line('M-5.6,8.6 L7.6,-8', EL.core, 1.8)}
    ${line('M-8.4,7.2 L-4.6,10.4', EL.deep, 1.4)}
    <path d="M-7.6,10.8 L-6,9.3" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    ${bolt(4.2, -10.4, 5, EL.core)}`,
  // "Electric monk who channels lightning"
  'Electric/Bruiser': () => `
    <path d="M-12,13 Q-12,2.5 -5,0.5 L5,0.5 Q12,2.5 12,13 Z" fill="${INK}"/>
    <path d="M-4,1 L0,6 L4,1" stroke="${EL.deep}" stroke-width="1.2" fill="none"/>
    ${[-5.5, -3, -0.5, 2, 4.5].map((x, i) => `<circle cx="${x}" cy="${2.2 + Math.abs(i - 2) * -0.6 + 1.4}" r="0.7" fill="${EL.mid}"/>`).join('')}
    <circle cy="-4.4" r="4.4" fill="${INK}"/>
    <circle cx="-1.6" cy="-7.4" r="1.2" fill="${EL.core}" opacity="0.25"/>
    <path d="M-2.2,-4.4 Q-1.4,-3.6 -0.6,-4.4 M0.6,-4.4 Q1.4,-3.6 2.2,-4.4" stroke="${EL.hot}" stroke-width="0.8" fill="none" stroke-linecap="round"/>
    <path d="M-9.5,11 Q-9,5 -3,7.4 M9.5,11 Q9,5 3,7.4" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M-2.2,8.6 L0,3.6 L2.2,8.6 Z" fill="${INK}"/>
    <circle cy="4.2" r="3.2" fill="${EL.mid}" opacity="0.4"/>
    ${arc(0, 3.6, -8, -7, EL.core, 1)}${arc(0, 3.6, 8, -7, EL.core, 1)}`,
  // "Electric wizard with a large staff"
  'Electric/Caster': () => `
    <path d="M-11,13 Q-10,3 -4,1 L4,1 Q10,3 11,13 Z" fill="${INK}"/>
    <path d="M-3.6,1.2 Q0,6.5 3.6,1.2 Z" fill="${EL.mid}" opacity="0.55"/>
    <circle cx="-1.6" cy="-2.2" r="3.4" fill="${INK}"/>
    <path d="M-3.2,-2.4 H-2.2 M-1,-2.4 H0" stroke="${EL.hot}" stroke-width="1" stroke-linecap="round"/>
    <path d="M-9,-4.2 Q-1.6,-6.2 5.8,-4.2 L4.8,-3 H-8 Z" fill="${INK}"/>
    <path d="M-6.2,-4.8 L-1.2,-12.5 Q0.8,-14 3,-12 Q1.1,-12.2 0.3,-11 L3,-4.8 Z" fill="${INK}"/>
    <path d="M-4.4,-6.2 L-1.6,-6.4 L-3,-8" stroke="${EL.mid}" stroke-width="0.7" fill="none"/>
    <path d="M7.6,13 V-4" stroke="${INK}" stroke-width="2.2"/>
    <path d="M5.4,-4 Q7.6,-8 9.8,-4 Z" fill="${INK}"/>
    ${bolt(7.4, -10.4, 7, EL.core)}
    <path d="M4,6 Q6,4 7.6,3" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  // "Electric fighter who shoots lightning bolts from his hands"
  'Electric/Slayer': () => `
    <path d="M-12,13 Q-11.5,2.5 -5,0.5 L4,0.5 Q9,2 10,6 L10,13 Z" fill="${INK}"/>
    <path d="M-3.4,-2 L-3.6,-5 Q-3.6,-9.4 1,-9.4 Q5.4,-9 5.2,-4.6 L4.8,0.8 L-2.6,0.8 Z" fill="${INK}"/>
    <path d="M-3.4,-6 L-6.6,-6.6 L-3.6,-8.4 M4.6,-8.2 L7,-11 L5.6,-7.4" stroke="${INK}" stroke-width="1.2" fill="none"/>
    <path d="M0.6,-4.2 L3.4,-4" stroke="${EL.hot}" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M3,4 L7.6,0.4" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="8" cy="0" r="2.1" fill="${EL.core}" stroke="${INK}" stroke-width="0.8"/>
    ${arc(8, 0, 9.6, -8.6, EL.core, 1.1)}${arc(8, 0, 11, 4, EL.core, 0.9)}`,
  // "Electric knight with a large hammer"
  'Electric/Tank': () => `
    <path d="M-12,13 L-12,6 Q-11.5,1.5 -6,1 L6,1 Q11.5,1.5 12,6 L12,13 Z" fill="${INK}"/>
    <path d="M-6.2,1.5 L-6.6,-5.2 Q-6.6,-10.6 -0.6,-11 Q5.4,-10.6 5.4,-5.2 L5,1.5 Z" fill="${INK}"/>
    <path d="M-5.2,-4.4 H4" stroke="${EL.hot}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M-0.6,-11 L-1.6,-13.6 L0.4,-12.8 L-0.2,-15.4" stroke="${EL.mid}" stroke-width="1" fill="none"/>
    <path d="M-10,12 L5.6,-4.6" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    <g transform="translate(6,-5) rotate(-45)">
      <rect x="-5.4" y="-3" width="10.8" height="6" rx="1" fill="${INK}" stroke="${EL.deep}" stroke-width="0.9"/>
      ${bolt(-0.8, -2.6, 5.2, EL.core)}
    </g>
    <path d="M-3.5,4 L3.5,4 L3.5,8 Q3.5,11 0,12.6 Q-3.5,11 -3.5,8 Z" fill="${EL.mid}" stroke="${INK}" stroke-width="1"/>`,

  // "Wind assassin who attacks with shurikens"
  'Wind/Assassin': () => `
    <path d="M-12,13 Q-10.5,2 -5.5,-0.5 L5.5,-0.5 Q10.5,2 12,13 Z" fill="${INK}"/>
    <path d="M0,-11 Q6.8,-10.4 6.8,-3.4 Q6.8,1.6 3.6,2.8 L-3.6,2.8 Q-6.8,1.6 -6.8,-3.4 Q-6.8,-10.4 0,-11 Z" fill="${INK}"/>
    <path d="M-6.8,-5.6 H6.8" stroke="${WI.deep}" stroke-width="1.8"/>
    ${line('M6.6,-5.6 Q9,-7 10.6,-5.4', WI.deep, 1.1)}${line('M6.6,-5 Q8.6,-3.6 10,-1.6', WI.deep, 1.1)}
    <path d="M-2.8,-2.8 L-0.8,-2.4 M2.8,-2.8 L0.8,-2.4" stroke="${WI.core}" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M-5,0 H5" stroke="${INK}" stroke-width="2.4"/>
    ${shuriken(-6.4, 6.6, 3.8, WI.core, 15)}${shuriken(5.6, 7.6, 2.8, WI.hot, -10)}`,
  // "Wind sword wielder"
  'Wind/Bruiser': () => `
    <path d="M-12,13 Q-12,2.5 -5,0.5 L5,0.5 Q12,2.5 12,13 Z" fill="${INK}"/>
    <circle cy="-4" r="4.2" fill="${INK}"/>
    <path d="M-4.2,-6 Q-6.8,-10 -2,-9.2 Q0,-12.4 3,-9.6 Q6.6,-10.2 4.2,-6 Z" fill="${INK}"/>
    ${line('M-4,-7.4 Q-7,-8 -9.4,-5.8', WI.deep, 1)}
    <path d="M-2.2,-4.2 L-0.7,-3.8 M2.2,-4.2 L0.7,-3.8" stroke="${WI.core}" stroke-width="1.1" stroke-linecap="round"/>
    ${line('M7.2,7.6 L8.4,-9.6', WI.core, 1.8)}
    ${line('M4.8,7.6 L9.4,8', WI.deep, 1.4)}
    <path d="M7.1,8.4 L6.9,11" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    <path d="M2,7 Q5,6 7,9" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    ${streak(-10.6, 5, 4.6, WI.hot, 0.9)}`,
  // "Wind mage with a spiral staff"
  'Wind/Caster': () => `
    <path d="M-11,13 Q-10,3 -4,1 L4,1 Q10,3 11,13 Z" fill="${INK}"/>
    <path d="M-1.6,-11.6 Q5.4,-10.8 5.2,-3.2 Q5,1.6 2,2.6 L-5.2,2.6 Q-8.4,1.6 -8.4,-3.2 Q-8.4,-10.6 -1.6,-11.6 Z" fill="${INK}"/>
    <path d="M-1.6,-11.6 Q-4,-13.6 -7.6,-12.6" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <ellipse cx="-1.6" cy="-2.6" rx="3.4" ry="3.2" fill="#000"/>
    <path d="M-3.4,-3 L-2.2,-2.7 M0.2,-3 L-1,-2.7" stroke="${WI.core}" stroke-width="1" stroke-linecap="round"/>
    <path d="M7.4,13 V-3.4" stroke="${INK}" stroke-width="1.8"/>
    ${swirl(7.4, -6.6, 3.2, WI.core, 1.3)}
    <path d="M4,6 Q6,4.6 7.4,4" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  // "Wind skirmisher with a crossbow"
  'Wind/Slayer': () => `
    <path d="M-12,13 Q-11,3 -4,1 L5,1 Q11,3 12,13 Z" fill="${INK}"/>
    <path d="M-0.6,-11 Q5.6,-10.4 5.6,-4 Q5.4,0.8 2,1.8 L-3,1.8 Q-6.4,0.8 -6.4,-4 Q-6.4,-10.4 -0.6,-11 Z" fill="${INK}"/>
    <path d="M-6.6,-6.4 Q-0.6,-9.4 5.8,-6.4" stroke="${WI.mid}" stroke-width="1.2" fill="none"/>
    ${line('M5.4,-6.6 Q8,-8.4 10,-6.6', WI.deep, 1)}
    <path d="M-2.8,-3.6 L-1,-3.2 M2.2,-3.6 L0.6,-3.2" stroke="${WI.core}" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M-10,5.4 H9.6" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M-10,5.4 H9.6" stroke="${WI.deep}" stroke-width="0.8"/>
    ${line('M5.6,-0.6 Q8.8,5.4 5.6,11.4', WI.core, 1.5)}
    <path d="M5.6,-0.6 L3,5.4 L5.6,11.4" stroke="${WI.core}" stroke-width="0.6" fill="none"/>
    <path d="M8.6,4.2 L10.4,5.4 L8.6,6.6 Z" fill="${WI.core}" stroke="${INK}" stroke-width="0.6"/>`,
  // "Wind guardian with a circular shield"
  'Wind/Tank': () => `
    <path d="M-12,13 L-12,6 Q-11.5,1.5 -6,1 L6,1 Q11.5,1.5 12,6 L12,13 Z" fill="${INK}"/>
    <path d="M-5.6,1.5 L-6,-5.2 Q-6,-10.6 0,-11 Q6,-10.6 6,-5.2 L5.6,1.5 Z" fill="${INK}"/>
    <path d="M-4.6,-4.4 H4.6" stroke="${WI.hot}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M0,-11 Q3.6,-14 7.6,-12.4 Q4.6,-12 3.6,-10.2" fill="${WI.deep}"/>
    <circle cx="0" cy="7.6" r="6.6" fill="${INK}" stroke="${WI.mid}" stroke-width="1.3"/>
    <circle cx="0" cy="7.6" r="4.6" fill="none" stroke="${WI.deep}" stroke-width="0.6"/>
    ${swirl(0, 7.6, 3, WI.hot, 1.2)}`,

  // "Ice assassin with frost daggers"
  'Ice/Assassin': () => `
    <path d="M-12,13 Q-10.5,2 -5.5,-0.5 L5.5,-0.5 Q10.5,2 12,13 Z" fill="${INK}"/>
    <path d="M0,-11.5 Q7.2,-10.5 7.2,-3 Q7.2,2 4,3.2 L-4,3.2 Q-7.2,2 -7.2,-3 Q-7.2,-10.5 0,-11.5 Z" fill="${INK}"/>
    <path d="M-3.6,-10.6 L-2.6,-12.8 L-1.4,-11.2 L0,-13.6 L1.4,-11.2 L2.6,-12.8 L3.6,-10.6" fill="${IC.deep}"/>
    <ellipse cy="-2.4" rx="3.7" ry="3.4" fill="#000"/>
    <path d="M-2.6,-3 L-0.7,-2.5 M2.6,-3 L0.7,-2.5" stroke="${IC.core}" stroke-width="1.1" stroke-linecap="round"/>
    ${crystal(-4.6, 6.4, 2.6, 10, IC.core, 40)}${crystal(4.6, 6.4, 2.6, 10, IC.core, -40)}
    <path d="M-8.6,10.6 L-6.6,8.4 M8.6,10.6 L6.6,8.4" stroke="${IC.deep}" stroke-width="2" stroke-linecap="round"/>`,
  // "Ice bruiser with frost gauntlets"
  'Ice/Bruiser': () => `
    <path d="M-12,13 Q-12.5,2.5 -5,0.5 L5,0.5 Q12.5,2.5 12,13 Z" fill="${INK}"/>
    <path d="M-9.5,7 L-8.6,-1.6 M9.5,7 L8.6,-1.6" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <circle cy="-4.2" r="4.4" fill="${INK}"/>
    <path d="M-2.2,-4.6 L-0.8,-4.1 M2.2,-4.6 L0.8,-4.1" stroke="${IC.core}" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M-3.4,-0.6 Q0,1.4 3.4,-0.6" stroke="${IC.mid}" stroke-width="0.9" fill="none"/>
    ${[-1, 1].map((d) => `<g transform="translate(${8.6 * d},-4.4)">
      <rect x="-3.6" y="-3.4" width="7.2" height="6.8" rx="2" fill="${IC.deep}" stroke="${INK}" stroke-width="0.8"/>
      <path d="M-2.2,-3.2 V-0.8 M0,-3.2 V-0.8 M2.2,-3.2 V-0.8" stroke="${IC.core}" stroke-width="0.7"/>
      ${crystal(-1.6 * d, -4.8, 1.6, 3.8, IC.core, -20 * d)}${crystal(1.4 * d, -5, 1.4, 3.2, IC.core, 15 * d)}
    </g>`).join('')}
    <path d="M-5,5.5 H5" stroke="${IC.deep}" stroke-width="1.6"/>`,
  // "Ice mage with a crystal staff"
  'Ice/Caster': () => `
    <path d="M-11,13 Q-10,3 -4,1 L4,1 Q10,3 11,13 Z" fill="${INK}"/>
    <path d="M-3.6,1.2 Q0,6.5 3.6,1.2 Z" fill="${IC.mid}" opacity="0.55"/>
    <path d="M-1.6,-12 Q5,-11 5,-3.4 Q4.8,1.6 1.8,2.6 L-5,2.6 Q-8.2,1.6 -8.2,-3.4 Q-8.2,-11 -1.6,-12 Z" fill="${INK}"/>
    <ellipse cx="-1.6" cy="-2.6" rx="3.4" ry="3.2" fill="#000"/>
    <path d="M-3.4,-3 L-2.2,-2.7 M0.2,-3 L-1,-2.7" stroke="${IC.core}" stroke-width="1" stroke-linecap="round"/>
    <path d="M7.4,13 V-3" stroke="${INK}" stroke-width="1.8"/>
    ${crystal(5.4, -4.6, 1.8, 4.4, IC.deep, -30)}${crystal(9.4, -4.6, 1.8, 4.4, IC.deep, 30)}
    ${crystal(7.4, -6.8, 3.2, 8, IC.core)}
    <path d="M4,6 Q6,4.6 7.4,4" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  // "Ice spear wielder"
  'Ice/Slayer': () => `
    ${line('M-10.4,13 L6.4,-6.2', IC.deep, 1.4)}
    ${crystal(7.6, -7.6, 3, 7.4, IC.core, 41)}
    <path d="M-12,13 Q-11.5,2 -5,0.5 L5,0.5 Q11.5,2 12,13 Z" fill="${INK}"/>
    <path d="M-5.2,1.5 L-5.4,-4 Q-5.4,-8.4 0,-8.8 Q5.4,-8.4 5.4,-4 L5.2,1.5 Z" fill="${INK}"/>
    <path d="M-4.4,-7.2 L-3.6,-10.6 L-2,-8.4 L0,-11.6 L2,-8.4 L3.6,-10.6 L4.4,-7.2 Z" fill="${IC.deep}"/>
    <path d="M-3.8,-2.6 L-0.8,-2 M3.8,-2.6 L0.8,-2" stroke="${IC.core}" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M-3,8.6 L0.2,5.2" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`,
  // "Ice guardian in frozen armor"
  'Ice/Tank': () => `
    <path d="M-12,13 L-12,6 Q-11.5,1.5 -6,1 L6,1 Q11.5,1.5 12,6 L12,13 Z" fill="${INK}"/>
    ${crystal(-8.8, 0.6, 2.8, 7, IC.core, -25)}${crystal(-6.6, 0, 1.8, 5, IC.deep, -10)}
    ${crystal(8.8, 0.6, 2.8, 7, IC.core, 25)}${crystal(6.6, 0, 1.8, 5, IC.deep, 10)}
    <path d="M-5.6,1.5 L-6,-5.2 Q-6,-10.6 0,-11 Q6,-10.6 6,-5.2 L5.6,1.5 Z" fill="${INK}" stroke="${IC.deep}" stroke-width="0.6"/>
    ${crystal(0, -11.4, 2.4, 5, IC.core)}
    <path d="M-4.6,-4.4 H4.6" stroke="${IC.core}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M0,-3 V0.6 M-2.2,-1.6 V0.6 M2.2,-1.6 V0.6" stroke="${IC.mid}" stroke-width="0.7"/>
    <path d="M-6,4 L6,4 L4.6,11 L0,13 L-4.6,11 Z" fill="${IC.deep}" stroke="${INK}" stroke-width="0.8"/>
    <path d="M-3,5.6 L-1,9 L0,6.4 L1.2,9.6 L3,5.6" stroke="${IC.core}" stroke-width="0.7" fill="none"/>`,
};

export function hasSpecialPortrait(key: PairingKey): boolean {
  return key in SPECIAL || key in MORE;
}

/** Portrait markup in the -12..12 box. The caller scales it and clips it to the face circle. */
export function portrait(element: Element, cls: UnitClass): string {
  const key = `${element}/${cls}` as PairingKey;
  const c = EL_COLOR[element];
  const more = MORE[key];
  if (!SPECIAL[key] && more) return more();
  const fn = SPECIAL[key] ?? GENERIC[cls];
  return fn(shade(c, 0.35), shade(c, 0.65));
}
