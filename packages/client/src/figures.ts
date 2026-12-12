/**
 * Figures for the Water, Nature, Earth, Magma, Metal, Arcane, Light and Dark units, drawn from the designer's
 * one-line descriptions; plus transformation forms, summons and the Polymorph paper animal.
 * Same rules as portraits.ts: box -12..12, clipped to a circle of radius 11.4, dark ink silhouettes with
 * element-coloured details. All original vector art.
 */
import type { PairingKey } from '@autochess/engine';

export type Figure = () => string;

const INK = '#1d140b';
const WA = { core: '#eef8ff', hot: '#a9d6ff', mid: '#3f82e6', deep: '#1f4f9a' };
const NA = { core: '#efffd8', hot: '#b8ec8a', mid: '#5cbf5c', deep: '#2f7a32', bark: '#7a5230' };
const EA = { core: '#f1e2c6', hot: '#d8b07a', mid: '#b08452', deep: '#6e4c2a' };
const MA = { core: '#fff0a8', hot: '#ffb347', mid: '#e0541c', deep: '#7a1f0c' };
const ME = { core: '#ffffff', hot: '#e3e8ee', mid: '#a9b3be', deep: '#5f6b78' };
const AR = { core: '#f6e6ff', hot: '#dcb0f5', mid: '#b363e0', deep: '#6a2f96' };
const LI = { core: '#ffffff', hot: '#fff6cc', mid: '#f2d36b', deep: '#b8902a' };
const DA = { core: '#e6dcff', hot: '#b9a6ef', mid: '#8a74c8', deep: '#3a2c63', bone: '#efe6cf', venom: '#8be04a' };

/** A stroke with a dark outline so pale colours read on the enamel. */
function line(d: string, stroke: string, width: number): string {
  return `<path d="${d}" stroke="${INK}" stroke-width="${width + 1.3}" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
}
function shape(d: string, fill: string, w = 0.7): string {
  return `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round"/>`;
}
const shoulders = (fill = INK) => `<path d="M-12,13 Q-11.5,2.5 -5,0.5 L5,0.5 Q11.5,2.5 12,13 Z" fill="${fill}"/>`;
const plateShoulders = () => `<path d="M-12,13 L-12,6 Q-11.5,1.5 -6,1 L6,1 Q11.5,1.5 12,6 L12,13 Z" fill="${INK}"/>`;
const greatHelm = (dx = 0) =>
  `<path d="M${-5.6 + dx},1.5 L${-6 + dx},-5.2 Q${-6 + dx},-10.6 ${dx},-11 Q${6 + dx},-10.6 ${6 + dx},-5.2 L${5.6 + dx},1.5 Z" fill="${INK}"/>`;
const hood = () => `<path d="M0,-11.5 Q7.2,-10.5 7.2,-3 Q7.2,2 4,3.2 L-4,3.2 Q-7.2,2 -7.2,-3 Q-7.2,-10.5 0,-11.5 Z" fill="${INK}"/><ellipse cy="-2.4" rx="3.7" ry="3.4" fill="#000"/>`;
const eyes = (c: string, y = -2.8, dx = 0) =>
  `<path d="M${-2.6 + dx},${y} L${-0.8 + dx},${y + 0.4} M${2.6 + dx},${y} L${0.8 + dx},${y + 0.4}" stroke="${c}" stroke-width="1.1" stroke-linecap="round"/>`;
const head = (dx = 0, y = -3.8, r = 4.3) => `<circle cx="${dx}" cy="${y}" r="${r}" fill="${INK}"/>`;
const wizardHat = (dx = 0) =>
  `<path d="M${-7.5 + dx},-4.2 Q${dx},-6.2 ${7.5 + dx},-4.2 L${6.4 + dx},-3 H${-6.4 + dx} Z" fill="${INK}"/><path d="M${-4.6 + dx},-4.8 L${0.5 + dx},-12.5 Q${2.5 + dx},-14 ${4.6 + dx},-12 Q${2.8 + dx},-12.2 ${2 + dx},-11 L${4.6 + dx},-4.8 Z" fill="${INK}"/>`;
const robe = () => `<path d="M-11,13 Q-10,3 -4,1 L4,1 Q10,3 11,13 Z" fill="${INK}"/>`;
const drop = (x: number, y: number, s: number, fill: string) =>
  `<path d="M${x},${y - s} Q${x + s * 0.75},${y} ${x},${y + s * 0.55} Q${x - s * 0.75},${y} ${x},${y - s} Z" fill="${fill}" stroke="${INK}" stroke-width="0.5"/>`;
const wave = (x: number, y: number, w: number, c: string, width = 1) => line(`M${x},${y} q${w / 4},${-w / 5} ${w / 2},0 t${w / 2},0`, c, width);
const leaf = (x: number, y: number, s: number, rot: number, fill: string) =>
  `<path transform="translate(${x},${y}) rotate(${rot})" d="M0,${-s} Q${s * 0.6},0 0,${s} Q${-s * 0.6},0 0,${-s} Z M0,${-s} V${s}" fill="${fill}" stroke="${INK}" stroke-width="0.5"/>`;
const thorn = (x: number, y: number, rot: number, c: string) => `<path transform="translate(${x},${y}) rotate(${rot})" d="M-0.9,0 L0,-2.2 L0.9,0 Z" fill="${c}" stroke="${INK}" stroke-width="0.35"/>`;
const crack = (d: string, c: string) => `<path d="${d}" stroke="${c}" stroke-width="0.9" fill="none" stroke-linejoin="bevel"/>`;
const rays = (x: number, y: number, r1: number, r2: number, n: number, c: string, width = 0.9) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return `<path d="M${(x + Math.cos(a) * r1).toFixed(2)},${(y + Math.sin(a) * r1).toFixed(2)} L${(x + Math.cos(a) * r2).toFixed(2)},${(y + Math.sin(a) * r2).toFixed(2)}" stroke="${c}" stroke-width="${width}" stroke-linecap="round"/>`;
  }).join('');
const chain = (pts: [number, number][], c: string) =>
  pts.map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="${i % 2 ? 0.9 : 1.5}" ry="${i % 2 ? 1.5 : 0.9}" fill="none" stroke="${c}" stroke-width="0.8"/>`).join('');

export const MORE: Partial<Record<PairingKey, Figure>> = {
  // ---------------------------------------------------------------- Water
  // "Water spear wielder"
  'Water/Assassin': () => `
    ${shoulders()}
    ${line('M-10,12 L7.6,-7.6', WA.deep, 1.3)}
    ${shape('M7,-7 L11,-11.2 L9.4,-5.4 Z', WA.core)}
    ${hood()}
    <path d="M-6.4,-8 q2.2,-2.6 4.4,-0.4 q2,-2.4 4.2,-0.2" stroke="${WA.hot}" stroke-width="1" fill="none"/>
    ${eyes(WA.hot)}
    ${wave(-11, 9, 8, WA.hot, 0.9)}`,
  // "Water brawler with tidal gauntlets"
  'Water/Bruiser': () => `
    ${shoulders()}
    <path d="M-9.5,7 L-8.6,-1.6 M9.5,7 L8.6,-1.6" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    ${head(0, -4.2, 4.4)}
    ${eyes(WA.hot, -4.6)}
    ${[-1, 1].map((d) => `<g transform="translate(${8.4 * d},-4.2)"><circle r="3.9" fill="${WA.mid}" stroke="${INK}" stroke-width="0.8"/><path d="M${-2.6 * d},0.6 q${1.3 * d},-2.6 ${2.6 * d},-0.4 q${1.2 * d},2 ${2.4 * d},-0.6" stroke="${WA.core}" stroke-width="0.9" fill="none"/></g>`).join('')}
    ${wave(-5, 6, 10, WA.hot, 1)}`,
  // "Water mage with a rain staff"
  'Water/Caster': () => `
    ${robe()}
    <path d="M-3.6,1.2 Q0,6.5 3.6,1.2 Z" fill="${WA.mid}" opacity="0.6"/>
    ${head(-1.4, -2.2, 3.4)}
    <path d="M-3,-2.4 H-2 M-0.8,-2.4 H0.2" stroke="${WA.hot}" stroke-width="1" stroke-linecap="round"/>
    ${wizardHat(-1.4)}
    <path d="M8,13 V-4" stroke="${INK}" stroke-width="1.8"/>
    ${shape('M4.2,-5.2 Q3.6,-8.8 6.8,-8.6 Q7.8,-11 10.2,-9.6 Q12.6,-9.4 11.8,-6.6 Q12.4,-4.4 10,-4.4 H5.6 Q4,-4.4 4.2,-5.2 Z', WA.core)}
    ${drop(5.6, -1.4, 1.2, WA.hot)}${drop(10.4, -0.6, 1.2, WA.hot)}${drop(8, 1.6, 1, WA.hot)}
    <path d="M4,6 Q6,4.6 8,4" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  // "Water swordsman with a flowing blade"
  'Water/Slayer': () => `
    ${line('M-9,12 Q-2,4 3,-2 Q6,-6 9.6,-11', WA.core, 1.8)}
    ${wave(-1, -4, 8, WA.hot, 0.8)}
    ${shoulders()}
    <path d="M-5.2,1.5 L-5.4,-4 Q-5.4,-8.4 0,-8.8 Q5.4,-8.4 5.4,-4 L5.2,1.5 Z" fill="${INK}"/>
    <path d="M-5.4,-6 q2.6,-3.8 5.4,-1.2 q2.8,-2.6 5.4,1.2" stroke="${WA.mid}" stroke-width="1.4" fill="none"/>
    ${eyes(WA.hot, -2.6)}
    <path d="M-8.6,10.4 L-6.2,8" stroke="${WA.deep}" stroke-width="2" stroke-linecap="round"/>`,
  // "Water guardian who plants water bombs"
  'Water/Tank': () => `
    ${plateShoulders()}
    ${greatHelm()}
    <path d="M-4.6,-4.4 H4.6" stroke="${WA.hot}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M0,-11 q-2,-2.2 0.4,-4 q-0.4,1.8 1.4,2.6" fill="${WA.mid}"/>
    <circle cx="5.4" cy="7.2" r="4.6" fill="${WA.mid}" stroke="${INK}" stroke-width="0.9"/>
    <circle cx="4" cy="5.8" r="1.4" fill="${WA.core}" opacity="0.85"/>
    ${line('M8.4,3.6 Q10,1.4 9.2,-0.4', WA.core, 0.8)}
    ${wave(-10.4, 8.6, 8, WA.hot, 0.9)}`,

  // ---------------------------------------------------------------- Nature
  // "Nature scout who transforms into a cougar"
  'Nature/Assassin': () => `
    ${shoulders()}
    ${hood()}
    <path d="M-6.4,-7.6 L-7.6,-12.2 L-3.6,-10.2 Z M6.4,-7.6 L7.6,-12.2 L3.6,-10.2 Z" fill="${INK}"/>
    <path d="M-6.2,-8.6 L-6.8,-11 L-4.6,-9.8 Z M6.2,-8.6 L6.8,-11 L4.6,-9.8 Z" fill="${NA.hot}"/>
    <path d="M-2.8,-3 L-0.8,-2.2 M2.8,-3 L0.8,-2.2" stroke="${NA.hot}" stroke-width="1.2" stroke-linecap="round"/>
    ${line('M-9,4 L-5.6,9 M-7,3.4 L-3.6,8.4 M-5,2.8 L-1.6,7.8', NA.hot, 0.8)}
    ${leaf(7.4, 7, 3, 30, NA.mid)}`,
  // "Nature fighter who transforms into a boar"
  'Nature/Bruiser': () => `
    ${shoulders()}
    <path d="M-9.5,7 L-8.6,-1.6 M9.5,7 L8.6,-1.6" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="-8.6" cy="-3.6" r="2.9" fill="${INK}" stroke="${NA.mid}" stroke-width="0.8"/><circle cx="8.6" cy="-3.6" r="2.9" fill="${INK}" stroke="${NA.mid}" stroke-width="0.8"/>
    ${head(0, -4.2, 4.6)}
    <path d="M-4.2,-7.4 L-6.2,-11 L-2.2,-8.6 Z M4.2,-7.4 L6.2,-11 L2.2,-8.6 Z" fill="${INK}"/>
    ${eyes(NA.hot, -5)}
    ${shape('M-2.6,-1.6 Q-4.6,-1.4 -4.4,-4 Q-3.4,-2.4 -2,-2.6 Z M2.6,-1.6 Q4.6,-1.4 4.4,-4 Q3.4,-2.4 2,-2.6 Z', NA.core, 0.5)}
    ${leaf(-3.6, 6, 2.6, -40, NA.mid)}${leaf(3.6, 6, 2.6, 40, NA.mid)}`,
  // "Nature witch who takes the form of a serpent"
  'Nature/Caster': () => `
    ${robe()}
    <path d="M-1.6,-12 Q5,-11 5,-3.4 Q4.8,1.6 1.8,2.6 L-5,2.6 Q-8.2,1.6 -8.2,-3.4 Q-8.2,-11 -1.6,-12 Z" fill="${INK}"/>
    <ellipse cx="-1.6" cy="-2.6" rx="3.4" ry="3.2" fill="#000"/>
    <path d="M-3.4,-3 L-2.2,-2.6 M0.2,-3 L-1,-2.6" stroke="${NA.hot}" stroke-width="1" stroke-linecap="round"/>
    <path d="M7.6,13 V-4" stroke="${NA.bark}" stroke-width="1.8"/>
    ${line('M7.6,10 C11,8 4.6,5.6 7.6,3.6 C10.6,1.6 4.6,-0.6 7.6,-2.6 C9.4,-3.8 9.6,-6 8,-7.4', NA.mid, 1.5)}
    ${shape('M8,-7.4 Q10.6,-8.6 10.4,-6.4 Q9.6,-5.6 8,-6.2 Z', NA.mid, 0.5)}
    <path d="M10.4,-6.8 L11.6,-7.4 M10.4,-6.6 L11.6,-6" stroke="#d8341a" stroke-width="0.5"/>
    ${leaf(-6.6, -10.2, 2, -30, NA.mid)}`,
  // "Nature hunter who summons thorn plants"
  'Nature/Slayer': () => `
    ${shoulders()}
    <path d="M1,-12 Q7.5,-11 7,-4.5 Q6.5,1 2,2 L-2,2 Q-6,1 -5.5,-4 Q-5,-11 1,-12 Z" fill="${INK}"/>
    ${leaf(5.6, -11, 2.4, 50, NA.mid)}${leaf(2.4, -12.6, 2, 10, NA.hot)}
    <path d="M-3.6,-3.6 L-1.4,-3.2" stroke="${NA.hot}" stroke-width="1.1" stroke-linecap="round"/>
    <g transform="translate(3,0)">
      ${line('M-8.6,-9.5 Q-14,1 -8.6,11.5', NA.bark, 1.6)}
      <path d="M-8.6,-9.5 L-3.2,1 L-8.6,11.5" stroke="#f6e3b0" stroke-width="0.6" fill="none"/>
    </g>
    ${line('M-2,13 C-3,9 1,8 0,5 C-1,2 3,1 2.6,-1', NA.mid, 1.2)}
    ${thorn(-1.4, 9.4, -70, NA.hot)}${thorn(0.8, 6.4, 70, NA.hot)}${thorn(1.4, 2, -60, NA.hot)}`,
  // "Nature guardian who transforms into a bear"
  'Nature/Tank': () => `
    ${plateShoulders()}
    <path d="M-7.4,2 Q-8.4,-7.8 0,-9 Q8.4,-7.8 7.4,2 Z" fill="${NA.bark}" stroke="${INK}" stroke-width="0.8"/>
    <circle cx="-6.2" cy="-8.2" r="2.2" fill="${NA.bark}" stroke="${INK}" stroke-width="0.7"/><circle cx="6.2" cy="-8.2" r="2.2" fill="${NA.bark}" stroke="${INK}" stroke-width="0.7"/>
    ${head(0, -1.6, 3.8)}
    ${eyes(NA.hot, -2.2)}
    <path d="M-3.5,4.4 L3.5,4.4 L3.5,8 Q3.5,11 0,12.6 Q-3.5,11 -3.5,8 Z" fill="${NA.mid}" stroke="${INK}" stroke-width="1"/>
    ${leaf(0, 8.2, 2.4, 0, NA.hot)}`,

  // ---------------------------------------------------------------- Earth
  // "Earth quarry runner with wrapped fists and a single stone knuckle guard"
  'Earth/Assassin': () => `
    ${shoulders()}
    ${head(-0.6, -4, 4.3)}
    <path d="M-5,-5.8 H4" stroke="${EA.hot}" stroke-width="1.6"/>
    ${line('M4,-5.8 Q7,-6 8.6,-3.6', EA.hot, 0.9)}
    ${eyes(EA.core, -3.6, -0.6)}
    <path d="M-9.6,9 L-8,1.4 M8.6,9 L7,1.2" stroke="${INK}" stroke-width="3.8" stroke-linecap="round"/>
    <circle cx="-8" cy="0.2" r="2.6" fill="${EA.core}" stroke="${INK}" stroke-width="0.7"/>
    <path d="M-9.6,-0.6 H-6.4 M-9.8,0.8 H-6.2" stroke="${EA.mid}" stroke-width="0.6"/>
    ${shape('M5,-1.6 L9.6,-2.2 L10.2,1.8 L5.4,2.4 Z', EA.mid)}
    ${crack('M6.6,-1.6 L7.4,0 L6.8,2', EA.deep)}`,
  // "Earth mine breaker in a layered slate apron carrying a square-faced maul"
  'Earth/Bruiser': () => `
    ${line('M-8,8 L6,-6', EA.deep, 1.6)}
    ${shape('M3.8,-11 L10.6,-4.2 L7.4,-1 L0.6,-7.8 Z', EA.mid)}
    ${shoulders()}
    ${head(0, -4.2, 4.3)}
    ${eyes(EA.core, -4.6)}
    ${[0, 1, 2].map((i) => shape(`M${-6 + i * 0.6},${2.6 + i * 3.2} H${6 - i * 0.6} L${5.4 - i * 0.6},${5.4 + i * 3.2} H${-5.4 + i * 0.6} Z`, i % 2 ? EA.deep : '#6f6a66', 0.6)).join('')}`,
  // "Earth surveyor who triggers earthquakes with a folding tripod and stone pendulum"
  'Earth/Caster': () => `
    ${robe()}
    ${head(-1.4, -2.4, 3.4)}
    <path d="M-3,-2.6 H-2 M-0.8,-2.6 H0.2" stroke="${EA.core}" stroke-width="1" stroke-linecap="round"/>
    <path d="M-9.4,-5 Q-1.4,-7.4 6.6,-5 L5.4,-4 H-8.2 Z" fill="${INK}"/>
    <path d="M-4.6,-5.6 Q-1.4,-11 1.8,-5.6 Z" fill="${INK}"/>
    ${line('M8,-6 L4.6,12 M8,-6 L11.4,12 M8,-6 V12', EA.mid, 0.9)}
    ${line('M8,-6 V0.6', EA.core, 0.5)}
    ${shape('M8,0.6 L9.6,3 L8,5.4 L6.4,3 Z', EA.hot)}
    ${crack('M-10,11 L-7,9 L-5,11.4 L-2,9.6', EA.hot)}`,
  // "Earth swordsman with a broad blade and a sliding counterweight"
  'Earth/Slayer': () => `
    ${shape('M-9.6,11 L5.4,-9 L8.4,-6.8 L-6.6,13 Z', EA.core)}
    ${shape('M-1,-0.4 L2.2,-4.6 L4.8,-2.6 L1.6,1.6 Z', EA.deep)}
    ${shoulders()}
    <path d="M-5.2,1.5 L-5.4,-4 Q-5.4,-8.4 0,-8.8 Q5.4,-8.4 5.4,-4 L5.2,1.5 Z" fill="${INK}"/>
    <path d="M-5.4,-5 H5.4" stroke="${EA.mid}" stroke-width="1.4"/>
    ${eyes(EA.core, -2.6)}`,
  // "Earth gatekeeper carrying two slabs that close into a shield"
  'Earth/Tank': () => `
    ${plateShoulders()}
    ${greatHelm()}
    <path d="M-4.6,-4.4 H4.6" stroke="${EA.hot}" stroke-width="1.5" stroke-linecap="round"/>
    ${shape('M-7.4,3 H-0.5 V12.6 H-6.8 Z', '#7c736a')}${shape('M0.5,3 H7.4 L6.8,12.6 H0.5 Z', '#8a8177')}
    ${crack('M-5,4.4 L-3.4,7 L-4.6,9.6', EA.deep)}${crack('M4.6,5 L3.2,7.6 L4.4,10', EA.deep)}
    <path d="M0,3 V12.6" stroke="${EA.hot}" stroke-width="0.8"/>`,

  // ---------------------------------------------------------------- Magma
  // "Magma masked skirmisher who throws a red-hot ring"
  'Magma/Assassin': () => `
    ${shoulders()}
    ${hood()}
    ${shape('M-3.8,-5 Q0,-6.4 3.8,-5 Q4,-0.6 0,1.2 Q-4,-0.6 -3.8,-5 Z', '#3a2a26', 0.6)}
    <path d="M-3,-3.4 L-1,-3 M3,-3.4 L1,-3" stroke="${MA.hot}" stroke-width="1.2" stroke-linecap="round"/>
    ${crack('M0,-6 V-4.4 M-1,-0.6 L0,0.8 L1,-0.6', MA.mid)}
    <circle cx="6.6" cy="7" r="4.4" fill="none" stroke="${MA.mid}" stroke-width="3.6" opacity="0.5"/>
    <circle cx="6.6" cy="7" r="4.4" fill="none" stroke="${INK}" stroke-width="2.8"/>
    <circle cx="6.6" cy="7" r="4.4" fill="none" stroke="${MA.hot}" stroke-width="1.6"/>`,
  // "Magma foundry brawler wielding oversized blacksmith's tongs"
  'Magma/Bruiser': () => `
    ${shoulders()}
    ${head(-1, -4.2, 4.4)}
    ${eyes(MA.hot, -4.6, -1)}
    <path d="M-5.6,-1.2 Q-1,1.4 3.6,-1.2" stroke="${MA.deep}" stroke-width="1.6" fill="none"/>
    ${line('M-2,10 L8,-6.4 M1,11 L10.2,-4.6', ME.deep, 1.2)}
    ${shape('M6.6,-9.6 L11.6,-6.4 L9.6,-3.4 L4.6,-6.6 Z', MA.hot)}
    <path d="M6.8,-7.6 L9.6,-5.8" stroke="${MA.core}" stroke-width="0.8"/>`,
  // "Magma rainmaker who swings a molten crucible on a chain"
  'Magma/Caster': () => `
    ${robe()}
    ${head(-1.4, -2.2, 3.4)}
    <path d="M-3,-2.4 H-2 M-0.8,-2.4 H0.2" stroke="${MA.hot}" stroke-width="1" stroke-linecap="round"/>
    ${wizardHat(-1.4)}
    ${chain(
      [
        [4.4, 4.6],
        [5.8, 3],
        [7, 1.2],
        [8, -0.8],
      ],
      ME.mid,
    )}
    ${shape('M5.4,-2 H11.6 L10.6,2.4 Q8.5,3.6 6.4,2.4 Z', '#3a2a26')}
    <ellipse cx="8.5" cy="-2" rx="3.1" ry="1" fill="${MA.hot}" stroke="${INK}" stroke-width="0.5"/>
    ${drop(10.8, 4.6, 1.1, MA.mid)}${drop(7.4, 6.4, 0.9, MA.hot)}`,
  // "Magma marksman with a smoked-glass visor and a revolving hand cannon"
  'Magma/Slayer': () => `
    ${shoulders()}
    ${head(-0.6, -4, 4.4)}
    ${shape('M-5.2,-6 H4.2 L3.6,-3 H-4.6 Z', '#2b2420', 0.6)}
    <path d="M-4.4,-4.6 H3.4" stroke="${MA.hot}" stroke-width="0.9" opacity="0.9"/>
    <path d="M2,4 L6.6,1.6" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    ${shape('M5,-1 H11 V3 H5 Z', '#4a4440')}
    <circle cx="7.4" cy="1" r="1.9" fill="#2b2420" stroke="${ME.mid}" stroke-width="0.6"/>
    <circle cx="11.2" cy="1" r="1.2" fill="${MA.hot}" stroke="${INK}" stroke-width="0.5"/>`,
  // "Magma guardian whose basalt shell liquefies during combat"
  'Magma/Tank': () => `
    ${shape('M-12,13 L-12,5 L-8,1.4 L-3,2 L0,0.4 L4,2 L8.6,1 L12,5 L12,13 Z', '#3a3230', 0.8)}
    ${shape('M-5.8,2 L-6.6,-4.4 L-3.6,-10 L1,-11.2 L5.6,-8.6 L6.6,-3 L5.6,2 Z', '#2e2725', 0.8)}
    <path d="M-4.4,-4.4 H4.4" stroke="${MA.hot}" stroke-width="1.6" stroke-linecap="round"/>
    ${crack('M-3.6,-10 L-2,-7 L-3,-5.6 M1,-11.2 L2,-8 M-8,1.4 L-6,5 L-8,8 M8.6,1 L6.6,4.6 L8.4,7.4 M0,0.4 L1,4 L-0.6,7 L0.8,10', MA.mid)}
    ${crack('M-2,-7 L-3,-5.6 M-6,5 L-8,8 M1,4 L-0.6,7', MA.hot)}`,

  // ---------------------------------------------------------------- Metal
  // "Metal infiltrator with a reel of razor wire"
  'Metal/Assassin': () => `
    ${shoulders()}
    ${hood()}
    ${eyes(ME.core)}
    <path d="M-5,0.4 H5" stroke="${ME.deep}" stroke-width="1.6"/>
    <circle cx="-6" cy="7.4" r="3.6" fill="${ME.deep}" stroke="${INK}" stroke-width="0.8"/>
    <circle cx="-6" cy="7.4" r="1.2" fill="${INK}"/>
    ${line('M-3,5.6 Q3,3 7,6.6 Q9.6,9 11,6', ME.core, 0.7)}
    ${[[0, 4.4], [4, 4.6], [8, 7.6]].map(([x, y]) => `<path d="M${x - 0.8},${y - 0.8} L${x + 0.8},${y + 0.8} M${x + 0.8},${y - 0.8} L${x - 0.8},${y + 0.8}" stroke="${ME.core}" stroke-width="0.5"/>`).join('')}`,
  // "Metal infantryman with a long billhook"
  'Metal/Bruiser': () => `
    ${line('M-8,12.6 L7.4,-9', '#6e4c2a', 1.3)}
    ${shape('M6,-8.4 L9.2,-12.2 L10.2,-9.4 Q12,-8.6 11,-6.6 Q9.6,-7.8 8.6,-7 Z', ME.hot)}
    ${shoulders()}
    ${head(0, -3.6, 4.2)}
    ${shape('M-7.6,-5 Q0,-7.4 7.6,-5 L5.6,-4 Q4.6,-9.4 0,-9.6 Q-4.6,-9.4 -5.6,-4 Z', ME.mid)}
    ${eyes(ME.core, -3.2)}`,
  // "Metal bellfounder with a tuning hammer"
  'Metal/Caster': () => `
    ${robe()}
    ${head(-2, -3, 3.6)}
    <path d="M-3.6,-3.2 H-2.6 M-1.4,-3.2 H-0.4" stroke="${ME.core}" stroke-width="1" stroke-linecap="round"/>
    ${shape('M-6.6,-6.2 Q-2,-9 2.6,-6.2 L1.8,-5.4 H-5.8 Z', ME.deep)}
    ${shape('M3.4,4.4 Q3.6,-1.6 7.6,-1.8 Q11.6,-1.6 11.8,4.4 Z', '#b88a4a')}
    <circle cx="7.6" cy="5.2" r="1" fill="#b88a4a" stroke="${INK}" stroke-width="0.5"/>
    ${line('M-2,8 L7.2,-8.4', '#6e4c2a', 1)}
    ${shape('M5.6,-10.4 L9.8,-8.2 L8.8,-6.4 L4.6,-8.6 Z', ME.hot)}
    <path d="M12,-1 q1.2,1.6 0,3.2 M13.2,-2 q1.8,2.6 0,5.2" stroke="${ME.core}" stroke-width="0.6" fill="none"/>`,
  // "Metal weapon thrower with a chisel, spike, and crescent blade"
  'Metal/Slayer': () => `
    ${shoulders()}
    <path d="M1,-12 Q7.5,-11 7,-4.5 Q6.5,1 2,2 L-2,2 Q-6,1 -5.5,-4 Q-5,-11 1,-12 Z" fill="${INK}"/>
    <path d="M-3.6,-3.6 L-1.4,-3.2 M2.2,-3.6 L0.6,-3.2" stroke="${ME.core}" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M-5.6,-1 H6.6" stroke="${ME.deep}" stroke-width="1.6"/>
    ${shape('M-10.4,10.6 L-8.6,3.6 L-7.6,3.8 L-8.8,10.8 Z', ME.hot, 0.5)}
    ${shape('M-3.4,12 L-2,3.2 L-0.6,12 Z', ME.mid, 0.5)}
    ${shape('M3.4,4 Q10,4 10.4,10.4 Q7.4,6.8 3.6,7.4 Z', ME.core, 0.5)}`,
  // "Metal warden with a folding cage shield"
  'Metal/Tank': () => `
    ${plateShoulders()}
    ${greatHelm()}
    <path d="M-4.6,-4.4 H4.6" stroke="${ME.core}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M0,-3 V0.6 M-2.2,-1.6 V0.6 M2.2,-1.6 V0.6" stroke="${ME.mid}" stroke-width="0.7"/>
    ${shape('M-6.6,3 H6.6 V10.4 Q0,14 -6.6,10.4 Z', ME.deep, 0.9)}
    <path d="M-4,3 V11.6 M-1.4,3 V12.4 M1.4,3 V12.4 M4,3 V11.6 M-6.6,6.4 H6.6 M-6.6,9.4 H6.6" stroke="${ME.hot}" stroke-width="0.6"/>`,

  // ---------------------------------------------------------------- Arcane
  // "Arcane card thrower with an engraved deck"
  'Arcane/Assassin': () => `
    ${shoulders()}
    ${hood()}
    ${eyes(AR.hot)}
    <path d="M-1.4,-11.2 L0,-13 L1.4,-11.2" stroke="${AR.mid}" stroke-width="0.8" fill="none"/>
    ${[-28, -8, 12].map((r, i) => `<g transform="translate(5.4,8.6) rotate(${r})">${shape('M-2,-6 H2 V0 H-2 Z', i === 1 ? AR.core : AR.hot, 0.6)}<path d="M0,-4.6 L1,-3 L0,-1.4 L-1,-3 Z" fill="${AR.mid}"/></g>`).join('')}
    ${shape('M-9,6 H-4.6 V12 H-9 Z', AR.deep, 0.6)}
    <path d="M-8.4,7 H-5.2" stroke="${AR.hot}" stroke-width="0.6"/>`,
  // "Arcane runesmith with an engraved chain flail"
  'Arcane/Bruiser': () => `
    ${shoulders()}
    ${head(-1, -4.2, 4.4)}
    ${eyes(AR.hot, -4.6, -1)}
    <path d="M-5.4,-7.2 Q-1,-9.6 3.4,-7.2" stroke="${AR.mid}" stroke-width="1.2" fill="none"/>
    <path d="M5,9 L6.6,3" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
    ${chain(
      [
        [7, 1.6],
        [7.8, -0.2],
        [8.6, -2],
      ],
      ME.mid,
    )}
    <circle cx="9.2" cy="-5.6" r="3" fill="${AR.deep}" stroke="${INK}" stroke-width="0.8"/>
    <path d="M9.2,-7.4 V-3.8 M8,-6.6 L10.4,-4.6" stroke="${AR.hot}" stroke-width="0.7"/>
    ${[0, 72, 144, 216, 288].map((a) => `<path transform="translate(9.2,-5.6) rotate(${a})" d="M-0.7,-3 L0,-4.4 L0.7,-3 Z" fill="${ME.hot}"/>`).join('')}`,
  // "Arcane illusionist who folds enchanted paper animals"
  'Arcane/Caster': () => `
    ${robe()}
    ${head(-2, -2.2, 3.4)}
    <path d="M-3.6,-2.4 H-2.6 M-1.4,-2.4 H-0.4" stroke="${AR.hot}" stroke-width="1" stroke-linecap="round"/>
    ${wizardHat(-2)}
    <circle cx="-1.4" cy="-9" r="0.8" fill="${AR.hot}"/>
    <g transform="translate(7,0)">
      ${shape('M-4,0.6 L0,-4.6 L1,0.6 Z', '#f6f1e6', 0.5)}${shape('M1,0.6 L4.4,-3 L2.6,1.6 Z', '#e8e0d0', 0.5)}${shape('M-4,0.6 L-5.6,-1.6 L-3,0.4 Z', '#f6f1e6', 0.5)}
      <path d="M-2,2.6 q1.4,-0.4 2.4,0.4 M-3.6,-4 l0.6,1 M2.8,-5.2 l-0.2,1.2" stroke="${AR.hot}" stroke-width="0.6" fill="none"/>
    </g>
    <path d="M3,6 Q5,4.6 6.4,3" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  // "Arcane marksman with a rotating prism bow"
  'Arcane/Slayer': () => `
    ${shoulders()}
    <path d="M1,-12 Q7.5,-11 7,-4.5 Q6.5,1 2,2 L-2,2 Q-6,1 -5.5,-4 Q-5,-11 1,-12 Z" fill="${INK}"/>
    <path d="M-3.6,-3.6 L-1.4,-3.2" stroke="${AR.hot}" stroke-width="1.1" stroke-linecap="round"/>
    <g transform="translate(3,0)">
      ${line('M-8.6,-9.5 Q-14,1 -8.6,11.5', AR.deep, 1.6)}
      <path d="M-8.6,-9.5 L-3.2,1 L-8.6,11.5" stroke="#f6e3b0" stroke-width="0.6" fill="none"/>
      ${shape('M-12.4,-2 L-9.6,2.6 L-15.2,2.6 Z', AR.core, 0.6)}
      <path d="M-15.6,0.6 L-17,-0.4 M-15.6,1.6 L-17.2,1.8" stroke="${AR.hot}" stroke-width="0.6"/>
    </g>
    <path d="M-0.2,1 Q1.5,2 3,5" stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  // "Arcane guardian carrying a hinged portal frame"
  'Arcane/Tank': () => `
    ${plateShoulders()}
    ${greatHelm(-3)}
    <path d="M-7.6,-4.4 H1.6" stroke="${AR.hot}" stroke-width="1.5" stroke-linecap="round"/>
    <ellipse cx="6" cy="5.6" rx="4.6" ry="6.6" fill="${AR.deep}" stroke="${INK}" stroke-width="1"/>
    <ellipse cx="6" cy="5.6" rx="3.4" ry="5.2" fill="none" stroke="${AR.hot}" stroke-width="0.8"/>
    <path d="M7.6,5.6 A1.6,1.6 0 1 1 6,4 A2.6,2.6 0 1 1 3.4,6.6" stroke="${AR.core}" stroke-width="0.7" fill="none"/>
    <rect x="1" y="2.6" width="1.4" height="2" fill="${ME.mid}" stroke="${INK}" stroke-width="0.4"/><rect x="1" y="7" width="1.4" height="2" fill="${ME.mid}" stroke="${INK}" stroke-width="0.4"/>`,

  // ---------------------------------------------------------------- Light
  // "Light duelist in white plate with a mirrored blade fan"
  'Light/Assassin': () => `
    ${[-60, -35, -10, 15].map((r) => `<g transform="translate(5,9) rotate(${r})">${shape('M-0.9,0 L0,-11 L0.9,0 Z', LI.core, 0.5)}</g>`).join('')}
    ${shoulders('#d9d2c0')}
    <path d="M-12,13 Q-11.5,2.5 -5,0.5 L5,0.5 Q11.5,2.5 12,13" fill="none" stroke="${INK}" stroke-width="0.8"/>
    ${shape('M-5.2,1.5 L-5.4,-4 Q-5.4,-9.4 0,-9.8 Q5.4,-9.4 5.4,-4 L5.2,1.5 Z', '#ece6d6', 0.8)}
    <path d="M-4,-4 H4" stroke="${INK}" stroke-width="1.6"/>
    <path d="M-3.4,-4 H3.4" stroke="${LI.mid}" stroke-width="0.6"/>
    <path d="M0,-9.8 V-12.4" stroke="${LI.deep}" stroke-width="1.2"/>`,
  // "Light crusader carrying a long flanged mace"
  'Light/Bruiser': () => `
    ${line('M-8.6,12 L5.6,-4.4', '#6e4c2a', 1.3)}
    <g transform="translate(7.2,-6.4) rotate(-49)">${shape('M-3.4,-2.4 H3.4 V2.4 H-3.4 Z', LI.mid, 0.6)}<path d="M-3.4,-3.6 V3.6 M0,-3.6 V3.6 M3.4,-3.6 V3.6" stroke="${LI.deep}" stroke-width="1"/></g>
    ${plateShoulders()}
    ${greatHelm()}
    <path d="M-4.6,-4.4 H4.6 M0,-8.4 V0.6" stroke="${LI.mid}" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M-3,5 H3 M0,2.6 V9.6" stroke="${LI.mid}" stroke-width="1.6"/>`,
  // "Light battle cleric with a steel censer"
  'Light/Caster': () => `
    ${robe()}
    <path d="M-3.6,1.2 L0,7 L3.6,1.2" stroke="${LI.mid}" stroke-width="1" fill="none"/>
    <path d="M-1.6,-12 Q5,-11 5,-3.4 Q4.8,1.6 1.8,2.6 L-5,2.6 Q-8.2,1.6 -8.2,-3.4 Q-8.2,-11 -1.6,-12 Z" fill="${INK}"/>
    <ellipse cx="-1.6" cy="-2.6" rx="3.4" ry="3.2" fill="#000"/>
    <path d="M-3.4,-3 L-2.2,-2.7 M0.2,-3 L-1,-2.7" stroke="${LI.hot}" stroke-width="1" stroke-linecap="round"/>
    <path d="M-1.6,-10.6 V-7.6 M-3,-9.2 H-0.2" stroke="${LI.mid}" stroke-width="0.9"/>
    ${line('M4,4 L8,-1.6', ME.mid, 0.6)}
    ${shape('M5.8,-1.6 H10.2 L9.4,2.6 Q8,3.6 6.6,2.6 Z', ME.hot, 0.6)}
    <path d="M6.6,0.6 H9.4" stroke="${INK}" stroke-width="0.5"/>
    <circle cx="8" cy="-4.6" r="1.6" fill="${LI.hot}" opacity="0.7"/><circle cx="9.6" cy="-7.4" r="1.2" fill="${LI.hot}" opacity="0.5"/>`,
  // "Light knight with a lance fitted with a sun lens"
  'Light/Slayer': () => `
    ${line('M-10.4,12.4 L6,-6', '#d9d2c0', 1.6)}
    ${rays(7.8, -7.8, 3.4, 5.4, 8, LI.mid, 0.8)}
    <circle cx="7.8" cy="-7.8" r="2.8" fill="${LI.hot}" stroke="${INK}" stroke-width="0.7"/>
    <circle cx="7.2" cy="-8.4" r="0.9" fill="#fff"/>
    ${shoulders()}
    ${greatHelm(-1)}
    <path d="M-5.4,-4.4 H3.6" stroke="${LI.mid}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M-1,-11 Q-3.6,-13.6 -6.4,-12.4" stroke="${LI.deep}" stroke-width="1.4" fill="none"/>`,
  // "Light sentinel with a stained-glass pavise and a short hammer"
  'Light/Tank': () => `
    ${plateShoulders()}
    ${greatHelm(-3)}
    <path d="M-7.6,-4.4 H1.6" stroke="${LI.mid}" stroke-width="1.5" stroke-linecap="round"/>
    ${shape('M1.6,-2.6 H11 V9.4 Q6.3,13 1.6,9.4 Z', LI.deep, 0.9)}
    <path d="M1.6,-2.6 H6.3 V4 H1.6 Z" fill="#e05a5a" opacity="0.85"/><path d="M6.3,-2.6 H11 V4 H6.3 Z" fill="#4f8fe0" opacity="0.85"/>
    <path d="M1.6,4 H6.3 V11.6 Q3.6,11 1.6,9.4 Z" fill="${LI.mid}" opacity="0.9"/><path d="M6.3,4 H11 V9.4 Q9,11 6.3,11.6 Z" fill="#5cbf5c" opacity="0.85"/>
    <path d="M6.3,-2.6 V11.6 M1.6,4 H11" stroke="${INK}" stroke-width="0.9"/>
    ${line('M-8.6,11 L-4.6,4', '#6e4c2a', 1)}
    ${shape('M-6.4,2.4 L-2.6,4.6 L-3.6,6.2 L-7.4,4 Z', ME.hot, 0.6)}`,

  // ---------------------------------------------------------------- Dark
  // "Dark executioner with a crescent cleaver"
  'Dark/Assassin': () => `
    ${shoulders()}
    <path d="M0,-12 Q6.8,-11.4 6.8,-3.6 L4.6,2.4 L-4.6,2.4 L-6.8,-3.6 Q-6.8,-11.4 0,-12 Z" fill="${INK}"/>
    <path d="M-4,-4.4 Q0,-5.6 4,-4.4 L3.4,-2.2 Q0,-1.4 -3.4,-2.2 Z" fill="#000"/>
    <path d="M-2.6,-3.6 L-1,-3.2 M2.6,-3.6 L1,-3.2" stroke="#d84a5a" stroke-width="1.1" stroke-linecap="round"/>
    ${line('M-7,12 L3,2', '#6e4c2a', 1.1)}
    ${shape('M1.4,3.6 Q4,-3 10.6,-1.6 Q6.4,0.4 6.4,5.6 Q4,3.8 1.4,3.6 Z', ME.hot, 0.6)}
    <path d="M3.6,2.6 Q5.6,-0.4 9,-1.2" stroke="${DA.mid}" stroke-width="0.6" fill="none"/>`,
  // "Dark gaoler with venom-coated chain weights"
  'Dark/Bruiser': () => `
    ${shoulders()}
    ${head(-1, -4.2, 4.4)}
    ${eyes(DA.hot, -4.6, -1)}
    <path d="M-5.4,-1.2 H3.4" stroke="${DA.deep}" stroke-width="1.6"/>
    ${chain(
      [
        [4.4, 3.6],
        [5.8, 2.2],
        [7.2, 0.8],
        [8.6, -0.6],
      ],
      ME.mid,
    )}
    ${shape('M7.4,-1.6 H11.6 L11,3 H8 Z', '#3a3440', 0.6)}
    ${drop(9.6, 5.2, 1.2, DA.venom)}
    <path d="M8,-1 Q9.6,0.2 11.4,-1" stroke="${DA.venom}" stroke-width="0.8" fill="none"/>
    ${shape('M-10,6 L-7.4,6 L-7.8,9.6 L-9.6,9.6 Z', '#3a3440', 0.6)}`,
  // "Dark necromancer carrying a lantern of bone keys"
  'Dark/Caster': () => `
    ${robe()}
    <path d="M-1.6,-12 Q5,-11 5,-3.4 Q4.8,1.6 1.8,2.6 L-5,2.6 Q-8.2,1.6 -8.2,-3.4 Q-8.2,-11 -1.6,-12 Z" fill="${INK}"/>
    <ellipse cx="-1.6" cy="-2.6" rx="3.4" ry="3.2" fill="#000"/>
    <path d="M-3.4,-3 L-2.2,-2.7 M0.2,-3 L-1,-2.7" stroke="${DA.venom}" stroke-width="1" stroke-linecap="round"/>
    ${line('M4.4,5.4 Q6.6,2.6 8,0', ME.mid, 0.5)}
    <circle cx="8" cy="3.6" r="3.6" fill="${DA.venom}" opacity="0.3"/>
    ${shape('M5.8,0.6 H10.2 L9.6,6 H6.4 Z', '#2b2433', 0.7)}
    <path d="M6.8,1.4 V5.4 M8,1.4 V5.4 M9.2,1.4 V5.4" stroke="${DA.venom}" stroke-width="0.6" opacity="0.9"/>
    ${[[5, 8.6], [8, 9.2], [11, 8.4]].map(([x, y]) => `<path d="M${x},${y - 1.6} V${y + 1.6} M${x},${y + 1} h1" stroke="${DA.bone}" stroke-width="0.9"/><circle cx="${x}" cy="${y - 2}" r="0.8" fill="none" stroke="${DA.bone}" stroke-width="0.6"/>`).join('')}`,
  // "Dark sharpshooter with a long bone blowgun"
  'Dark/Slayer': () => `
    ${shoulders()}
    <path d="M1,-12 Q7.5,-11 7,-4.5 Q6.5,1 2,2 L-2,2 Q-6,1 -5.5,-4 Q-5,-11 1,-12 Z" fill="${INK}"/>
    <path d="M-3.6,-4.6 L-1.4,-4.2" stroke="${DA.hot}" stroke-width="1.1" stroke-linecap="round"/>
    ${line('M-1.4,-2 L-12.6,-3.6', DA.bone, 1.4)}
    <path d="M-4.6,-2.4 V-1.4 M-8,-2.9 V-1.9" stroke="${INK}" stroke-width="0.6"/>
    <path d="M-12.4,-5 L-11.8,-2.2" stroke="${DA.venom}" stroke-width="0.6"/>
    <path d="M-2,4 Q-4,4 -5,1.4" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  // "Dark crypt guardian carrying a chained coffin lid"
  'Dark/Tank': () => `
    ${plateShoulders()}
    ${greatHelm(-3)}
    <path d="M-7.6,-4.4 H1.6" stroke="${DA.hot}" stroke-width="1.5" stroke-linecap="round"/>
    ${shape('M5,-3.6 L9.6,-3.6 L11.6,1 L9.8,12.6 H4.8 L3,1 Z', '#3a2f2a', 0.9)}
    <path d="M7.3,0 V8 M5.4,2.6 H9.2" stroke="${DA.bone}" stroke-width="1"/>
    ${chain(
      [
        [-1, 6],
        [0.6, 6.8],
        [2.2, 7.4],
        [3.8, 8],
      ],
      ME.mid,
    )}
    ${chain(
      [
        [-1.4, 10.4],
        [0.4, 10.6],
        [2.2, 10.8],
      ],
      ME.mid,
    )}`,
};

// ------------------------------------------------------------------ transformation forms

/** Figure shown instead of the unit's own while it is transformed. */
export const FORMS: Record<string, Figure> = {
  // Cougar head, ears back, fangs bared.
  cougar: () => `
    ${shape('M-9,-7 L-6.6,-11.6 L-3.6,-7.4 Z M9,-7 L6.6,-11.6 L3.6,-7.4 Z', '#b88a4a')}
    ${shape('M-8.6,-6 Q0,-11.4 8.6,-6 Q9.6,2 5.6,6.6 Q0,9.6 -5.6,6.6 Q-9.6,2 -8.6,-6 Z', '#c89a5a')}
    ${shape('M-3.6,1.6 Q0,0 3.6,1.6 Q3.4,6 0,7.2 Q-3.4,6 -3.6,1.6 Z', '#efd9b0', 0.5)}
    <path d="M-5.4,-3 L-2,-2 M5.4,-3 L2,-2" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M-5,-3 L-2.4,-2.2 M5,-3 L2.4,-2.2" stroke="${NA.hot}" stroke-width="0.8" stroke-linecap="round"/>
    ${shape('M-1.2,0.6 H1.2 L0,2 Z', INK, 0.4)}
    <path d="M-1.6,4.4 L-1.2,6.2 L-0.8,4.4 M0.8,4.4 L1.2,6.2 L1.6,4.4" fill="#fff" stroke="${INK}" stroke-width="0.4"/>
    <path d="M-3.4,2.6 L-7.4,2 M-3.4,3.4 L-7.2,4 M3.4,2.6 L7.4,2 M3.4,3.4 L7.2,4" stroke="${INK}" stroke-width="0.4"/>`,
  // Boar head with tusks and a bristled ridge.
  boar: () => `
    <path d="M-5,-9 L-4,-11.6 L-2,-9.4 L0,-12 L2,-9.4 L4,-11.6 L5,-9" fill="${INK}"/>
    ${shape('M-7.6,-3 L-9.6,-9 L-4.6,-6.6 Z M7.6,-3 L9.6,-9 L4.6,-6.6 Z', '#5a4030')}
    ${shape('M-8,-5 Q0,-11 8,-5 Q9,3 4.6,7.6 H-4.6 Q-9,3 -8,-5 Z', '#6e4c3a')}
    ${shape('M-4,2 Q0,0.6 4,2 Q4.4,6.4 0,7.4 Q-4.4,6.4 -4,2 Z', '#c89a8a', 0.5)}
    <circle cx="-1.4" cy="4" r="0.8" fill="${INK}"/><circle cx="1.4" cy="4" r="0.8" fill="${INK}"/>
    ${shape('M-4.4,4.6 Q-7.6,4 -7,0 Q-6,2.6 -4.4,3 Z M4.4,4.6 Q7.6,4 7,0 Q6,2.6 4.4,3 Z', NA.core, 0.5)}
    <path d="M-4.6,-3 L-2.4,-2.2 M4.6,-3 L2.4,-2.2" stroke="${NA.hot}" stroke-width="1.1" stroke-linecap="round"/>`,
  // Bear head, round ears, heavy brow.
  bear: () => `
    <circle cx="-7" cy="-8" r="3.2" fill="#5a3a22" stroke="${INK}" stroke-width="0.8"/><circle cx="7" cy="-8" r="3.2" fill="#5a3a22" stroke="${INK}" stroke-width="0.8"/>
    <circle cx="-7" cy="-8" r="1.4" fill="#3a2414"/><circle cx="7" cy="-8" r="1.4" fill="#3a2414"/>
    ${shape('M-9,-3 Q-8.6,-11 0,-11 Q8.6,-11 9,-3 Q9.6,6 0,9 Q-9.6,6 -9,-3 Z', '#6a4428')}
    ${shape('M-4.4,1 Q0,-1 4.4,1 Q4.6,6.6 0,7.6 Q-4.6,6.6 -4.4,1 Z', '#b88a5a', 0.5)}
    ${shape('M-1.8,1.6 H1.8 L0,3.4 Z', INK, 0.4)}
    <path d="M-5.6,-4 L-2.2,-3 M5.6,-4 L2.2,-3" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="-3.6" cy="-2.2" r="0.8" fill="${NA.hot}"/><circle cx="3.6" cy="-2.2" r="0.8" fill="${NA.hot}"/>`,
  // Coiled serpent rearing up.
  serpent: () => `
    ${line('M-8,10 Q0,13 8,10 Q11,6 4,6 Q-6,6 -4,1 Q-2,-3 2,-2', NA.mid, 3.2)}
    ${line('M-8,10 Q0,13 8,10 Q11,6 4,6 Q-6,6 -4,1 Q-2,-3 2,-2', NA.hot, 0.8)}
    ${shape('M0,-2.6 Q-1.6,-9.6 4,-10 Q8.6,-9.4 7.4,-5 Q6,-1.4 2,-1.6 Z', NA.mid)}
    <circle cx="3" cy="-7" r="0.9" fill="#ffe36a" stroke="${INK}" stroke-width="0.4"/><circle cx="6" cy="-6.8" r="0.9" fill="#ffe36a" stroke="${INK}" stroke-width="0.4"/>
    <path d="M4.6,-2 L5,0.6 M5,0.6 L4.2,1.8 M5,0.6 L5.8,1.8" stroke="#d8341a" stroke-width="0.6" fill="none"/>`,
  // Basalt shell melting into glowing lava.
  molten: () => `
    ${shape('M-12,13 L-12,5 L-8,1.4 L-3,2 L0,0.4 L4,2 L8.6,1 L12,5 L12,13 Z', MA.mid, 0.8)}
    ${shape('M-5.8,2 L-6.6,-4.4 L-3.6,-10 L1,-11.2 L5.6,-8.6 L6.6,-3 L5.6,2 Z', MA.deep, 0.8)}
    <path d="M-4.4,-4.4 H4.4" stroke="${MA.core}" stroke-width="1.8" stroke-linecap="round"/>
    ${crack('M-3.6,-10 L-2,-7 L-3,-5.6 M1,-11.2 L2,-8 M-8,1.4 L-6,5 L-8,8 M8.6,1 L6.6,4.6 L8.4,7.4 M0,0.4 L1,4 L-0.6,7 L0.8,10', MA.core)}
    ${drop(-6, 10, 1.4, MA.hot)}${drop(5.6, 11, 1.2, MA.hot)}${drop(-1.6, 3.6, 1, MA.core)}`,
};

// ------------------------------------------------------------------ summons and Polymorph

/** Thorn plant: a bulb with jaws and thorny vines (Nature Slayer). */
export const PLANT: Figure = () => `
  ${line('M-9,12 C-7,6 -3,8 -2,3', NA.deep, 1.6)}${line('M9,12 C7,6 3,8 2,3', NA.deep, 1.6)}
  ${thorn(-6.4, 8, -40, NA.hot)}${thorn(6.4, 8, 40, NA.hot)}${thorn(-3.2, 5, -20, NA.hot)}${thorn(3.2, 5, 20, NA.hot)}
  ${leaf(-6, 3, 3, -60, NA.mid)}${leaf(6, 3, 3, 60, NA.mid)}
  ${shape('M-6,-2 Q-6.4,-10 0,-10.6 Q6.4,-10 6,-2 Q3,3.6 0,3.6 Q-3,3.6 -6,-2 Z', '#b0405a')}
  <path d="M-5.6,-4 Q0,-1 5.6,-4" stroke="${INK}" stroke-width="1.4" fill="none"/>
  <path d="M-4.6,-3.4 L-3.8,-1.8 L-3,-3 L-2,-1.4 L-1,-2.8 L0,-1.2 L1,-2.8 L2,-1.4 L3,-3 L3.8,-1.8 L4.6,-3.4" fill="#fff" stroke="${INK}" stroke-width="0.35"/>
  <circle cx="-2" cy="-7.4" r="1" fill="#f2e05a"/><circle cx="2.4" cy="-6.8" r="0.8" fill="#f2e05a"/>`;

/** Skeleton warrior's skull and shoulders (Dark Caster). */
export const SKELETON: Figure = () => `
  <path d="M-11,13 Q-10,4 -4,2.4 L4,2.4 Q10,4 11,13" fill="none" stroke="${DA.bone}" stroke-width="1.4"/>
  ${[5, 7.4, 9.8].map((y) => `<path d="M-6,${y} Q0,${y - 1.6} 6,${y}" stroke="${DA.bone}" stroke-width="1" fill="none"/>`).join('')}
  <path d="M0,2.4 V12.6" stroke="${DA.bone}" stroke-width="1.2"/>
  ${shape('M-5.6,-3 Q-6.4,-11 0,-11.4 Q6.4,-11 5.6,-3 Q5,0 3,0.6 V2.6 H-3 V0.6 Q-5,0 -5.6,-3 Z', DA.bone)}
  <path d="M-4.2,-5.4 Q-2.4,-7.4 -0.8,-5 Q-2.4,-3.2 -4.2,-5.4 Z M4.2,-5.4 Q2.4,-7.4 0.8,-5 Q2.4,-3.2 4.2,-5.4 Z" fill="${INK}"/>
  <circle cx="-2.4" cy="-5.2" r="0.7" fill="${DA.venom}"/><circle cx="2.4" cy="-5.2" r="0.7" fill="${DA.venom}"/>
  ${shape('M-0.8,-2.6 L0,-1 L0.8,-2.6 Z', INK, 0.3)}
  <path d="M-2,0.6 V2.4 M-0.6,0.6 V2.4 M0.6,0.6 V2.4 M2,0.6 V2.4" stroke="${INK}" stroke-width="0.4"/>`;

/** Polymorph: the target is folded into an enchanted paper frog (from the Arcane illusionist's paper animals). */
export const PAPER_FROG: Figure = () => `
  ${shape('M-9,8 L-3,-1 L0,6 Z', '#f6f1e6', 0.6)}${shape('M9,8 L3,-1 L0,6 Z', '#e8e0d0', 0.6)}
  ${shape('M-6,1 L0,-8 L6,1 L0,6 Z', '#fbf7ee', 0.6)}
  ${shape('M-4,-4 L-6.4,-8.4 L-2,-6.4 Z', '#e8e0d0', 0.5)}${shape('M4,-4 L6.4,-8.4 L2,-6.4 Z', '#e8e0d0', 0.5)}
  <circle cx="-4.4" cy="-6.6" r="0.9" fill="${INK}"/><circle cx="4.4" cy="-6.6" r="0.9" fill="${INK}"/>
  <path d="M0,-8 V6 M-6,1 H6" stroke="#c9bfa8" stroke-width="0.5"/>
  ${shape('M-10.4,10.6 L-9,8 L-6.6,9.6 Z M10.4,10.6 L9,8 L6.6,9.6 Z', '#e8e0d0', 0.5)}
  ${[[-9, -9], [9, -10], [-10.6, 2], [10.4, 3]].map(([x, y]) => `<path transform="translate(${x},${y})" d="M0,-1.6 L0.5,-0.5 L1.6,0 L0.5,0.5 L0,1.6 L-0.5,0.5 L-1.6,0 L-0.5,-0.5 Z" fill="${AR.hot}"/>`).join('')}`;
