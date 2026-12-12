/**
 * Unit portraits: small hand-drawn busts shown on each token's enamel face (box -12..12, clipped to a circle).
 * Real units get their own figure from the designer's description; every other pairing gets a generic figure
 * for its class, tinted by its element. All original vector art.
 */
import type { Element, PairingKey, UnitClass } from '@autochess/engine';
import { EL_COLOR, shade } from './art.ts';

const INK = '#1d140b';
const FL = { core: '#fff0a8', hot: '#ffc93c', mid: '#ff7a2e', deep: '#d8341a' };

type Portrait = (accent: string, glow: string) => string;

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
};

export function hasSpecialPortrait(key: PairingKey): boolean {
  return key in SPECIAL;
}

/** Portrait markup in the -12..12 box. The caller scales it and clips it to the face circle. */
export function portrait(element: Element, cls: UnitClass): string {
  const key = `${element}/${cls}` as PairingKey;
  const c = EL_COLOR[element];
  const fn = SPECIAL[key] ?? GENERIC[cls];
  return fn(shade(c, 0.35), shade(c, 0.65));
}
