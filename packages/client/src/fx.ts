/**
 * Combat replay effects: attacks, projectiles, abilities, damage numbers and status visuals.
 * Pure presentation, driven by the engine's recorded FxEvents and frame flags. Times are simulation ms.
 */
import { parsePairingKey, rotate, type CombatResult, type Element, type FxEvent, type Hex, type UnitClass } from '@autochess/engine';
import { EL_COLOR, shade } from './art.ts';
import { HEX, hexCenter, type ReplayState } from './board.ts';

type P = { x: number; y: number };

/** How long each effect stays visible after its event. */
const LIFE: Record<FxEvent['kind'], number> = {
  attack: 700,
  proc: 450,
  castStart: 0, // uses the event's own duration
  cast: 1100,
  hit: 950,
  heal: 950,
  shield: 500,
  status: 0,
  ignite: 350,
  dash: 380,
  knockback: 300,
  zone: 0,
  zonePulse: 450,
  wave: 520,
  buff: 500,
  thunder: 600,
  death: 750,
  bolt: 520,
  strike: 650,
  storm: 0, // uses the event's own duration
  freeze: 0, // uses the event's own duration
};
const MAX_LIFE = 6000;
const R = HEX * 0.7;

const DMG_COLOR = { physical: '#ffb066', magic: '#cf9cff', true: '#ffffff' } as const;

interface Info {
  element: Element | null;
  cls: UnitClass | null;
  ranged: boolean;
}

const infoCache = new WeakMap<CombatResult, Map<number, Info>>();
function infoOf(res: CombatResult): Map<number, Info> {
  let m = infoCache.get(res);
  if (!m) {
    m = new Map();
    const ranged = new Set<number>();
    for (const ev of res.fx) if (ev.kind === 'attack' && ev.ranged) ranged.add(ev.src);
    for (const e of res.entities) {
      if (e.key === 'Statue') m.set(e.id, { element: 'Earth', cls: null, ranged: false });
      else {
        const { element, cls } = parsePairingKey(e.key);
        m.set(e.id, { element, cls, ranged: ranged.has(e.id) });
      }
    }
    infoCache.set(res, m);
  }
  return m;
}

/** First index with t >= value (fx are recorded in time order). */
function lowerBound(fx: FxEvent[], t: number): number {
  let lo = 0;
  let hi = fx.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (fx[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

const ease = (k: number) => 1 - (1 - k) * (1 - k);
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
const f1 = (n: number) => n.toFixed(1);

function hexPts(c: P, size: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 30);
    return `${f1(c.x + size * Math.cos(a))},${f1(c.y + size * Math.sin(a))}`;
  }).join(' ');
}

/** Projectile flight time for a ranged attack between two points. */
function travelMs(a: P, b: P): number {
  return 110 + Math.hypot(b.x - a.x, b.y - a.y) * 1.6;
}

/** A small flame shape centred at 0,0 pointing up, height ~ 2*s. */
function flame(s: number, color: string, phase: number): string {
  const w = s * (0.75 + 0.12 * Math.sin(phase * 1.7));
  const h = s * (1.6 + 0.25 * Math.sin(phase));
  return `<path d="M0,${f1(-h)} C${f1(w * 0.6)},${f1(-h * 0.45)} ${f1(w)},${f1(-h * 0.1)} ${f1(w * 0.7)},${f1(s * 0.45)} C${f1(w * 0.4)},${f1(s * 0.9)} ${f1(-w * 0.4)},${f1(s * 0.9)} ${f1(-w * 0.7)},${f1(s * 0.45)} C${f1(-w)},${f1(-h * 0.1)} ${f1(-w * 0.6)},${f1(-h * 0.45)} 0,${f1(-h)} Z" fill="${color}"/>`;
}

export interface FxLayers {
  under: string;
  over: string;
}

/**
 * Build the effect layers for time `t` and nudge token positions for melee lunges.
 * `st` comes from replayTokens and is modified in place (token pixel offsets).
 */
export function combatFx(res: CombatResult, t: number, flip: boolean, st: ReplayState): FxLayers {
  const info = infoOf(res);
  const hp = (h: Hex) => hexCenter(flip ? rotate(h) : h);
  const deathAt = new Map<number, P>();
  const start = lowerBound(res.fx, t - MAX_LIFE);
  const end = lowerBound(res.fx, t + 0.001);
  for (let i = start; i < end; i++) {
    const ev = res.fx[i];
    if (ev.kind === 'death') deathAt.set(ev.tgt, hp(ev.at));
  }
  const posOf = (id: number): P | undefined => st.pos.get(id) ?? deathAt.get(id);
  const elColor = (id: number) => {
    const el = info.get(id)?.element;
    return el ? EL_COLOR[el] : '#ffe2a8';
  };
  let under = '';
  let over = '';
  let numbers = '';
  const lunge = new Map<number, P>();
  // Damage numbers on the same target at the same instant are merged (e.g. several Ignite stacks ticking).
  const merged = new Map<string, { ev: Extract<FxEvent, { kind: 'hit' }>; amount: number }>();

  for (let i = start; i < end; i++) {
    const ev = res.fx[i];
    const age = t - ev.t;
    if (LIFE[ev.kind] > 0 && age > LIFE[ev.kind]) continue;
    switch (ev.kind) {
      case 'attack': {
        const a = posOf(ev.src);
        const b = posOf(ev.tgt);
        if (!a || !b) break;
        const col = elColor(ev.src);
        if (ev.ranged) {
          const dur = travelMs(a, b);
          if (age > dur) break;
          const k = age / dur;
          const x = a.x + (b.x - a.x) * k;
          const y = a.y + (b.y - a.y) * k - Math.sin(k * Math.PI) * 10;
          const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
          const srcEl = info.get(ev.src)?.element;
          if (srcEl === 'Electric' && info.get(ev.src)?.cls !== 'Caster') {
            // A short crackling bolt instead of an arrow.
            over += `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(ang)})"><path d="${zigzag(-16, 0, 6, 0, 3.5, ev.t)}" stroke="${col}" stroke-width="4" opacity="0.4" fill="none" filter="url(#glow)"/><path d="${zigzag(-16, 0, 6, 0, 3.5, ev.t)}" stroke="#fffbe0" stroke-width="1.5" fill="none"/></g>`;
          } else if (ev.dmg === 'magic' || info.get(ev.src)?.cls === 'Caster') {
            over += `<circle cx="${f1(x)}" cy="${f1(y)}" r="9" fill="${col}" opacity="0.35" filter="url(#glow)"/><circle cx="${f1(x)}" cy="${f1(y)}" r="4.5" fill="${shade(col, 0.6)}"/>`;
          } else {
            over += `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(ang)})"><path d="M-16,0 H6" stroke="${col}" stroke-width="3" opacity="0.35" stroke-linecap="round" filter="url(#glow)"/><path d="M-14,0 H4" stroke="#f3e6c8" stroke-width="1.6" stroke-linecap="round"/><path d="M4,-3 L10,0 L4,3 Z" fill="#f3e6c8"/></g>`;
          }
        } else {
          // Melee: lunge toward the target, then a slash arc on impact.
          const lk = age < 260 ? Math.sin((age / 260) * Math.PI) : 0;
          if (lk > 0) {
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d = Math.hypot(dx, dy) || 1;
            const amt = Math.min(d * 0.3, 16) * lk;
            lunge.set(ev.src, { x: (dx / d) * amt, y: (dy / d) * amt });
          }
          if (age >= 90 && age < 360) {
            const k = (age - 90) / 270;
            const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
            over += `<g transform="translate(${f1(b.x)},${f1(b.y)}) rotate(${f1(ang + 90)})" opacity="${f1(1 - k)}"><path d="M${-R * 0.9},${-R * 0.2} Q0,${f1(-R * (0.9 + k * 0.3))} ${R * 0.9},${-R * 0.2}" fill="none" stroke="${col}" stroke-width="6" opacity="0.45" filter="url(#glow)"/><path d="M${-R * 0.9},${-R * 0.2} Q0,${f1(-R * (0.9 + k * 0.3))} ${R * 0.9},${-R * 0.2}" fill="none" stroke="#fff6dd" stroke-width="2.2" stroke-linecap="round"/></g>`;
          }
        }
        for (const sid of ev.splash) {
          const p = posOf(sid);
          if (p && age < 400) over += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(R * (0.6 + age / 400))}" fill="none" stroke="${col}" stroke-width="3" opacity="${f1(1 - age / 400)}"/>`;
        }
        break;
      }
      case 'proc': {
        // A crescent wave rolling from the attacker to its target (e.g. Fire Bruiser's Fiery Waves).
        const a = posOf(ev.src);
        const b = posOf(ev.tgt);
        if (!a || !b) break;
        const k = ease(age / LIFE.proc);
        const x = a.x + (b.x - a.x) * k;
        const y = a.y + (b.y - a.y) * k;
        const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        const col = elColor(ev.src);
        over += `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(ang)}) scale(${f1(0.7 + k * 0.6)})" opacity="${f1(1 - k * 0.7)}"><path d="M-6,-16 Q14,0 -6,16 Q4,0 -6,-16 Z" fill="${col}" filter="url(#glow)"/><path d="M-4,-12 Q10,0 -4,12 Q3,0 -4,-12 Z" fill="${shade(col, 0.55)}"/></g>`;
        break;
      }
      case 'castStart': {
        if (age > ev.ms) break;
        const a = posOf(ev.src);
        if (!a) break;
        const col = elColor(ev.src);
        const k = age / Math.max(1, ev.ms);
        over += `<circle cx="${f1(a.x)}" cy="${f1(a.y)}" r="${f1(R + 7)}" fill="none" stroke="${col}" stroke-width="3" stroke-dasharray="${f1(2 * Math.PI * (R + 7) * k)} 999" transform="rotate(-90 ${f1(a.x)} ${f1(a.y)})" opacity="0.9"/>`;
        break;
      }
      case 'cast': {
        const a = posOf(ev.src);
        if (!a) break;
        const col = elColor(ev.src);
        const k = age / LIFE.cast;
        // Rune circle flaring under the caster, and the ability's name rising above it.
        if (age < 650) {
          const kk = age / 650;
          const rr = R * (1 + kk * 0.9);
          under += `<g transform="translate(${f1(a.x)},${f1(a.y + R * 0.35)}) scale(1,0.45)" opacity="${f1(1 - kk)}"><circle r="${f1(rr)}" fill="none" stroke="${col}" stroke-width="3" filter="url(#glow)"/><circle r="${f1(rr * 0.75)}" fill="none" stroke="${shade(col, 0.5)}" stroke-width="1.5" stroke-dasharray="4 5"/></g>`;
        }
        if (ev.label && ev.label !== 'trigger')
          numbers += `<text class="fx-cast" x="${f1(a.x)}" y="${f1(a.y - R - 14 - k * 16)}" text-anchor="middle" fill="${shade(col, 0.45)}" opacity="${f1(k < 0.75 ? 1 : (1 - k) / 0.25)}">${escapeXml(ev.label)}${ev.twice ? ' ×2' : ''}</text>`;
        break;
      }
      case 'hit': {
        const key = `${ev.tgt}|${ev.t}|${ev.tag}|${ev.dmg}`;
        const m = merged.get(key);
        if (m) m.amount += ev.amount;
        else merged.set(key, { ev, amount: ev.amount });
        // Impact flash for abilities.
        if (ev.tag === 'ability' && age < 220) {
          const p = posOf(ev.tgt);
          if (p) over += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(R * (0.5 + age / 300))}" fill="${elColor(ev.src)}" opacity="${f1(0.45 * (1 - age / 220))}" filter="url(#glow)"/>`;
        }
        break;
      }
      case 'heal': {
        if (ev.amount < 1) break;
        const p = posOf(ev.tgt);
        if (!p) break;
        const k = age / LIFE.heal;
        numbers += `<text class="fx-num heal" x="${f1(p.x + 12)}" y="${f1(p.y - 8 - k * 26)}" opacity="${f1(1 - k * k)}">+${Math.round(ev.amount)}</text>`;
        break;
      }
      case 'shield': {
        const p = posOf(ev.tgt);
        if (!p) break;
        const k = age / LIFE.shield;
        over += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(R + 4 + k * 10)}" fill="none" stroke="#fff3c4" stroke-width="${f1(3 * (1 - k))}" opacity="${f1(1 - k)}"/>`;
        break;
      }
      case 'ignite': {
        const p = posOf(ev.tgt);
        if (!p) break;
        const k = age / LIFE.ignite;
        over += `<g transform="translate(${f1(p.x)},${f1(p.y - R * 0.2)}) scale(${f1(0.6 + k)})" opacity="${f1(1 - k)}">${flame(10, '#ff8a3d', k * 6)}</g>`;
        break;
      }
      case 'dash': {
        const a = hp(ev.from);
        const b = hp(ev.to);
        const k = age / LIFE.dash;
        const col = elColor(ev.src);
        over += `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="${col}" stroke-width="${f1(R * 1.2 * (1 - k))}" stroke-linecap="round" opacity="${f1(0.4 * (1 - k))}" filter="url(#glow)"/>`;
        over += `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="${shade(col, 0.6)}" stroke-width="${f1(3 * (1 - k))}" stroke-linecap="round" opacity="${f1(1 - k)}"/>`;
        // Fading afterimage at the start point.
        over += `<circle cx="${f1(a.x)}" cy="${f1(a.y)}" r="${f1(R)}" fill="${col}" opacity="${f1(0.35 * (1 - k))}"/>`;
        const dEl = info.get(ev.src)?.element;
        if (dEl === 'Electric') {
          over += `<path d="${zigzag(a.x, a.y, b.x, b.y, 7, ev.t + Math.floor(age / 60))}" stroke="#fffbe0" stroke-width="${f1(2.2 * (1 - k) + 0.4)}" fill="none" opacity="${f1(1 - k)}"/>`;
        } else
          for (let j = 0; j < 4; j++) {
            const kk = (j + 1) / 5;
            const x = a.x + (b.x - a.x) * kk;
            const y = a.y + (b.y - a.y) * kk;
            if (dEl === 'Wind') over += `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(t / 2 + j * 90)})" opacity="${f1(1 - k)}">${swirlPath(4 + j, shade(col, 0.5))}</g>`;
            else if (dEl === 'Ice') over += `<g transform="translate(${f1(x)},${f1(y - k * 6)}) rotate(${j * 35})" opacity="${f1(1 - k)}">${shard(3 + j * 0.6, 8 + j, '#e8f7ff')}</g>`;
            else over += `<g transform="translate(${f1(x)},${f1(y - k * 10)})" opacity="${f1(1 - k)}">${flame(5 + j, col, t / 60 + j)}</g>`;
          }
        break;
      }
      case 'knockback': {
        const a = hp(ev.from);
        const b = hp(ev.to);
        const k = age / LIFE.knockback;
        over += `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="#fff" stroke-width="3" stroke-dasharray="4 4" opacity="${f1(1 - k)}"/>`;
        break;
      }
      case 'zone': {
        if (age > ev.ms + 300) break;
        const c = hp(ev.center);
        const col = elColor(ev.src);
        const fade = age > ev.ms ? 1 - (age - ev.ms) / 300 : Math.min(1, age / 150);
        const flick = 0.55 + 0.15 * Math.sin(t / 70) + 0.1 * Math.sin(t / 37);
        // Burning ground on every tile of the area.
        for (const h of areaHexes(ev.center, ev.radius)) {
          const p = hp(h);
          under += `<polygon points="${hexPts(p, HEX - 3)}" fill="${col}" opacity="${f1(fade * flick * 0.55)}"/>`;
          under += `<polygon points="${hexPts(p, HEX - 9)}" fill="${shade(col, 0.45)}" opacity="${f1(fade * flick * 0.35)}"/>`;
          for (let j = 0; j < 3; j++) {
            const ox = Math.sin(j * 2.1 + h.col) * 12;
            const oy = Math.cos(j * 1.7 + h.row) * 8;
            over += `<g transform="translate(${f1(p.x + ox)},${f1(p.y + oy + 6)})" opacity="${f1(fade * 0.85)}">${flame(5 + (j % 2) * 2, j === 1 ? shade(col, 0.5) : col, t / 90 + j * 1.3 + h.col)}</g>`;
          }
        }
        under += `<circle cx="${f1(c.x)}" cy="${f1(c.y)}" r="${f1(HEX * (ev.radius * 1.75 + 0.9))}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="6 6" opacity="${f1(fade * 0.6)}"/>`;
        break;
      }
      case 'zonePulse': {
        const c = hp(ev.center);
        const k = age / LIFE.zonePulse;
        const col = elColor(ev.src);
        over += `<circle cx="${f1(c.x)}" cy="${f1(c.y)}" r="${f1(HEX * (0.5 + k * (ev.radius * 1.75 + 0.6)))}" fill="none" stroke="${shade(col, 0.4)}" stroke-width="${f1(6 * (1 - k))}" opacity="${f1(1 - k)}"/>`;
        break;
      }
      case 'wave': {
        const a = posOf(ev.src);
        if (!a) break;
        const k = ease(age / LIFE.wave);
        const col = elColor(ev.src);
        const rr = R + k * HEX * 1.75 * ev.radius;
        over += `<circle cx="${f1(a.x)}" cy="${f1(a.y)}" r="${f1(rr)}" fill="${col}" fill-opacity="${f1(0.12 * (1 - k))}" stroke="${col}" stroke-width="${f1(8 * (1 - k) + 1)}" opacity="${f1(1 - k)}" filter="url(#glow)"/>`;
        over += `<circle cx="${f1(a.x)}" cy="${f1(a.y)}" r="${f1(rr)}" fill="none" stroke="${shade(col, 0.6)}" stroke-width="2" opacity="${f1(1 - k)}"/>`;
        break;
      }
      case 'buff': {
        const p = posOf(ev.tgt);
        if (!p) break;
        const k = age / LIFE.buff;
        const col = elColor(ev.tgt);
        over += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(R * (1 + k * 0.8))}" fill="${col}" opacity="${f1(0.4 * (1 - k))}" filter="url(#glow)"/>`;
        break;
      }
      case 'thunder': {
        const k = age / LIFE.thunder;
        for (const id of ev.targets) {
          const p = posOf(id);
          if (!p) continue;
          let d = `M${f1(p.x + 6)},${f1(p.y - 140)}`;
          for (let j = 1; j <= 6; j++) d += ` L${f1(p.x + (j % 2 ? -8 : 8) * (1 - j / 7))},${f1(p.y - 140 + (140 * j) / 6)}`;
          over += `<path d="${d}" fill="none" stroke="#fff6a8" stroke-width="7" opacity="${f1(0.4 * (1 - k))}" filter="url(#glow)"/><path d="${d}" fill="none" stroke="#ffffff" stroke-width="2.2" opacity="${f1(1 - k)}"/>`;
        }
        break;
      }
      case 'death': {
        const p = hp(ev.at);
        const k = age / LIFE.death;
        const col = elColor(ev.tgt);
        over += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(R * (0.8 + k))}" fill="${col}" opacity="${f1(0.35 * (1 - k))}" filter="url(#glow)"/>`;
        for (let j = 0; j < 8; j++) {
          const a = (j / 8) * Math.PI * 2 + 0.3;
          const dist = R * (0.4 + k * 1.3);
          over += `<circle cx="${f1(p.x + Math.cos(a) * dist)}" cy="${f1(p.y + Math.sin(a) * dist - k * 12)}" r="${f1(3 * (1 - k) + 0.5)}" fill="${shade(col, 0.4)}" opacity="${f1(1 - k)}"/>`;
        }
        if (ev.execute) over += `<path d="M${f1(p.x - R)},${f1(p.y - R)} L${f1(p.x + R)},${f1(p.y + R)} M${f1(p.x + R)},${f1(p.y - R)} L${f1(p.x - R)},${f1(p.y + R)}" stroke="#ff4a5a" stroke-width="${f1(5 * (1 - k))}" opacity="${f1(1 - k)}"/>`;
        break;
      }
      case 'bolt': {
        const a = posOf(ev.src);
        const b = posOf(ev.tgt);
        if (!a || !b) break;
        const col = elColor(info.has(ev.src) && info.get(ev.src)!.element ? ev.src : ev.tgt);
        const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        if (ev.style === 'lightning') {
          // An arc that flickers between the two units. A ricochet waits for the shot that started the chain.
          const lag = chainDelay(res.fx, i, posOf);
          const la = age - lag;
          if (la < 0 || la > 320) break;
          const k = la / 320;
          const seed = ev.t + Math.floor(la / 50);
          over += `<path d="${zigzag(a.x, a.y, b.x, b.y, 9, seed)}" stroke="#ffe95a" stroke-width="${f1(6 * (1 - k) + 1)}" fill="none" opacity="${f1(0.45 * (1 - k))}" filter="url(#glow)"/>`;
          over += `<path d="${zigzag(a.x, a.y, b.x, b.y, 9, seed)}" stroke="#fffbe0" stroke-width="${f1(2 * (1 - k) + 0.6)}" fill="none" opacity="${f1(1 - k * 0.6)}"/>`;
          break;
        }
        const dur = Math.min(LIFE.bolt, travelMs(a, b));
        if (age > dur) break;
        const k = age / dur;
        const x = a.x + (b.x - a.x) * k;
        const y = a.y + (b.y - a.y) * k;
        if (ev.style === 'shuriken') {
          over += `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(age * 1.6)})"><circle r="10" fill="${col}" opacity="0.25" filter="url(#glow)"/>${star(8, '#effff9')}</g>`;
        } else if (ev.style === 'spear') {
          over += `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(ang + 90)})"><path d="M0,-4 V18" stroke="${col}" stroke-width="6" opacity="0.35" filter="url(#glow)"/>${shard(5, 16, '#e8f7ff')}<path d="M0,6 V20" stroke="#9fd4ff" stroke-width="2"/></g>`;
        } else {
          const kk = ease(k);
          over += `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(ang)}) scale(${f1(0.8 + kk * 0.5)})" opacity="${f1(1 - kk * 0.6)}"><path d="M-8,-15 Q12,0 -8,15 Q2,0 -8,-15 Z" fill="${col}" opacity="0.55" filter="url(#glow)"/><path d="M-14,-9 Q0,-4 4,0 M-14,9 Q0,4 4,0" stroke="#effff9" stroke-width="1.4" fill="none" stroke-linecap="round"/></g>`;
        }
        break;
      }
      case 'strike': {
        const c = hp(ev.center);
        const k = age / LIFE.strike;
        const el = info.get(ev.src)?.element;
        const col = elColor(ev.src);
        const tiles = areaHexes(ev.center, ev.radius);
        for (const h of tiles) {
          const p = hp(h);
          under += `<polygon points="${hexPts(p, HEX - 4)}" fill="${col}" opacity="${f1(0.4 * (1 - k))}"/>`;
          if (el === 'Ice') {
            const rise = Math.min(1, age / 140);
            for (let j = 0; j < 3; j++)
              over += `<g transform="translate(${f1(p.x + (j - 1) * 9)},${f1(p.y + 8)}) rotate(${(j - 1) * 18})" opacity="${f1(1 - k)}">${shard(4 + (j % 2) * 1.5, (14 + (j % 2) * 6) * rise, '#e8f7ff', true)}</g>`;
          }
        }
        if (el === 'Electric' && age < 380) {
          // Bolts from the sky onto the area.
          const kk = age / 380;
          const pts = ev.radius === 0 ? [c] : [c, ...tiles.filter((_, i) => (i + ev.t / 10) % 3 === 0).map(hp)];
          for (const p of pts) {
            const d = zigzag(p.x + 8, p.y - 150, p.x, p.y, 10, ev.t + Math.floor(age / 60));
            over += `<path d="${d}" stroke="#ffe95a" stroke-width="7" fill="none" opacity="${f1(0.4 * (1 - kk))}" filter="url(#glow)"/><path d="${d}" stroke="#ffffff" stroke-width="2" fill="none" opacity="${f1(1 - kk)}"/>`;
          }
        }
        if (el === 'Wind') over += `<g transform="translate(${f1(c.x)},${f1(c.y)}) rotate(${f1(age)})" opacity="${f1(1 - k)}">${swirlPath(HEX * (0.6 + k * (ev.radius + 0.5)), '#effff9')}</g>`;
        const rr = HEX * (0.5 + ease(k) * (ev.radius * 1.75 + 0.6));
        over += `<circle cx="${f1(c.x)}" cy="${f1(c.y)}" r="${f1(rr)}" fill="none" stroke="${shade(col, 0.5)}" stroke-width="${f1(5 * (1 - k))}" opacity="${f1(1 - k)}"/>`;
        break;
      }
      case 'storm': {
        if (age > ev.ms + 400) break;
        // A newer storm event from the same caster supersedes this one (refresh).
        let newer = false;
        for (let j = i + 1; j < end; j++) {
          const o = res.fx[j];
          if (o.kind === 'storm' && o.src === ev.src) newer = true;
        }
        if (newer) break;
        const fade = age > ev.ms ? 1 - (age - ev.ms) / 400 : Math.min(1, age / 250);
        const p0 = hexCenter({ col: 0, row: 0 });
        const p1 = hexCenter({ col: 9, row: 9 });
        const w = p1.x - p0.x + HEX * 3;
        const h = p1.y - p0.y + HEX * 2;
        under += `<rect x="${f1(p0.x - HEX * 1.5)}" y="${f1(p0.y - HEX)}" width="${f1(w)}" height="${f1(h)}" fill="#8fe0c6" opacity="${f1(0.07 * fade)}"/>`;
        for (let j = 0; j < 16; j++) {
          const lane = (j * 0.618) % 1;
          const speed = 0.25 + ((j * 7) % 5) * 0.05;
          const pos = ((t * speed) / w + j * 0.37) % 1;
          const x = p0.x - HEX * 1.5 + pos * w;
          const y = p0.y - HEX + lane * h + Math.sin(t / 300 + j) * 6;
          over += `<path d="M${f1(x - 34)},${f1(y)} Q${f1(x - 14)},${f1(y - 7)} ${f1(x)},${f1(y)}" stroke="#effff9" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="${f1(0.55 * fade * Math.sin(pos * Math.PI))}"/>`;
        }
        break;
      }
      case 'freeze': {
        if (age > ev.ms + 250) break;
        const p = posOf(ev.tgt);
        if (!p) break;
        const fade = age > ev.ms ? 1 - (age - ev.ms) / 250 : Math.min(1, age / 120);
        over += `<polygon points="${hexPts(p, R + 9)}" fill="#cfeeff" fill-opacity="${f1(0.38 * fade)}" stroke="#ffffff" stroke-width="2" stroke-opacity="${f1(0.85 * fade)}"/>`;
        over += `<path d="M${f1(p.x - R * 0.7)},${f1(p.y - R * 0.9)} L${f1(p.x - R * 0.2)},${f1(p.y - R * 0.3)} M${f1(p.x + R * 0.4)},${f1(p.y + R * 0.2)} L${f1(p.x + R * 0.8)},${f1(p.y + R * 0.75)}" stroke="#ffffff" stroke-width="1.6" opacity="${f1(0.8 * fade)}"/>`;
        break;
      }
      case 'status':
        break; // drawn from the frame flags below
    }
  }

  // Floating damage numbers.
  for (const { ev, amount } of merged.values()) {
    if (amount < 0.5) continue;
    const ranged = ev.tag === 'basic' && ev.src >= 0 && info.get(ev.src)?.ranged;
    let delay = 0;
    if (ranged) {
      const a = posOf(ev.src);
      const b = posOf(ev.tgt);
      if (a && b) delay = travelMs(a, b);
    }
    const age = t - ev.t - delay;
    if (age < 0 || age > LIFE.hit) continue;
    const p = posOf(ev.tgt);
    if (!p) continue;
    const k = age / LIFE.hit;
    const small = ev.tag === 'ignite';
    const color = small ? '#ff9a4a' : ev.absorbed >= amount ? '#bfe3ff' : DMG_COLOR[ev.dmg];
    const pop = age < 120 ? 1 + 0.35 * (1 - age / 120) : 1;
    const jitter = ((ev.tgt * 7 + Math.round(ev.t / 10)) % 5) * 5 - 10;
    numbers += `<text class="fx-num${small ? ' small' : ''}" x="${f1(p.x + jitter)}" y="${f1(p.y - R * 0.6 - ease(k) * 30)}" fill="${color}" opacity="${f1(k < 0.7 ? 1 : (1 - k) / 0.3)}" transform="scale(1)" style="font-size:${f1((small ? 11 : 15) * pop)}px">${Math.round(amount)}</text>`;
  }

  // Lunges: shift the attacker's token.
  for (const tok of st.tokens) {
    if (tok.id === undefined || !tok.px) continue;
    const l = lunge.get(tok.id);
    if (l) tok.px = { x: tok.px.x + l.x, y: tok.px.y + l.y };
  }

  // Ongoing statuses from frame flags (shield bubble, burning, stun, chill, root, buff aura, casting).
  for (const tok of st.tokens) {
    if (tok.id === undefined || !tok.px) continue;
    const e = st.ents.get(tok.id);
    if (!e) continue;
    const p = tok.px;
    const col = elColor(tok.id);
    if (e.buffed) {
      const fl = 0.5 + 0.2 * Math.sin(t / 80 + tok.id);
      under += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(R + 8)}" fill="${col}" opacity="${f1(fl * 0.45)}" filter="url(#glow)"/>`;
      const bEl = info.get(tok.id)?.element;
      for (let j = 0; j < 5; j++) {
        const a = (j / 5) * Math.PI * 2 + t / 400;
        const x = p.x + Math.cos(a) * (R + 2);
        const y = p.y + Math.sin(a) * (R + 2) * 0.8;
        under += bEl === 'Fire' ? `<g transform="translate(${f1(x)},${f1(y)})">${flame(5, col, t / 70 + j)}</g>` : `<circle cx="${f1(x)}" cy="${f1(y)}" r="2.6" fill="${shade(col, 0.5)}"/>`;
      }
    }
    if (e.shredded) {
      // Broken armour plate: Minor Thunder's shred.
      over += `<g transform="translate(${f1(p.x + R + 1)},${f1(p.y - R * 0.6)})"><path d="M-4,-4 L4,-4 L4,1 Q4,4 0,5.5 Q-4,4 -4,1 Z" fill="#2a2410" stroke="#f2d43a" stroke-width="1"/><path d="M0.6,-4 L-0.8,-0.6 L1,0.4 L-0.4,5" stroke="#f2d43a" stroke-width="0.9" fill="none"/></g>`;
    }
    if (e.shield > 0) {
      over += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(R + 5)}" fill="#fff0b8" fill-opacity="0.12" stroke="#ffe9a8" stroke-width="2" stroke-opacity="${f1(0.55 + 0.25 * Math.sin(t / 120))}"/>`;
      over += `<path d="M${f1(p.x - R * 0.7)},${f1(p.y - R * 0.55)} A${f1(R + 5)},${f1(R + 5)} 0 0 1 ${f1(p.x + R * 0.2)},${f1(p.y - R - 4)}" stroke="#fff" stroke-width="2" fill="none" opacity="0.5"/>`;
    }
    if (e.ignite) {
      const n = Math.min(4, 1 + Math.floor(e.ignite / 2));
      for (let j = 0; j < n; j++) {
        const ox = (j - (n - 1) / 2) * 9;
        over += `<g transform="translate(${f1(p.x + ox)},${f1(p.y + R * 0.55)})" opacity="0.9">${flame(5 + (j % 2), j % 2 ? '#ffd25a' : '#ff6a2a', t / 65 + j * 1.9 + tok.id)}</g>`;
      }
      over += `<g transform="translate(${f1(p.x - R - 2)},${f1(p.y + R * 0.25)})"><circle r="7" fill="#2a1206" stroke="#ff7a2e" stroke-width="1.2"/><text class="fx-stack" text-anchor="middle" dy="0.35em" fill="#ffb27a">${e.ignite}</text></g>`;
    }
    if (e.chilled) over += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(R + 1)}" fill="#bfe6ff" opacity="0.28"/><circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(R + 2)}" fill="none" stroke="#dff3ff" stroke-width="1.5" stroke-dasharray="3 3"/>`;
    if (e.rooted)
      over += `<path d="M${f1(p.x - R)},${f1(p.y + R * 0.7)} q6,-14 12,0 q6,-14 12,0 q6,-14 12,0 q6,-14 12,0" stroke="#6fcf5a" stroke-width="2.5" fill="none"/>`;
    if (e.stunned) {
      for (let j = 0; j < 3; j++) {
        const a = (j / 3) * Math.PI * 2 + t / 160;
        const x = p.x + Math.cos(a) * R * 0.75;
        const y = p.y - R - 6 + Math.sin(a) * 4;
        over += `<path transform="translate(${f1(x)},${f1(y)})" d="M0,-4 L1.2,-1.2 L4,0 L1.2,1.2 L0,4 L-1.2,1.2 L-4,0 L-1.2,-1.2 Z" fill="#ffe36a"/>`;
      }
    }
  }
  return { under, over: over + numbers };
}

/**
 * Delay before a lightning bolt from one unit to another should show: if its source was just hit by a ranged
 * attack (or by another bolt) at the same instant, wait for that to arrive first.
 */
function chainDelay(fx: FxEvent[], i: number, posOf: (id: number) => P | undefined): number {
  const ev = fx[i] as Extract<FxEvent, { kind: 'bolt' }>;
  for (let j = i - 1; j >= 0 && fx[j].t === ev.t; j--) {
    const o = fx[j];
    if (o.kind === 'attack' && o.ranged && o.tgt === ev.src) {
      const a = posOf(o.src);
      const b = posOf(o.tgt);
      return a && b ? travelMs(a, b) : 0;
    }
    if (o.kind === 'bolt' && o.style === 'lightning' && o.tgt === ev.src) return chainDelay(fx, j, posOf) + 140;
  }
  return 0;
}

/** A jagged lightning path between two points; `seed` changes the jitter so it flickers over time. */
function zigzag(x1: number, y1: number, x2: number, y2: number, amp: number, seed: number): string {
  const n = 6;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  let d = `M${f1(x1)},${f1(y1)}`;
  for (let i = 1; i < n; i++) {
    const k = i / n;
    const j = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
    const off = ((j - Math.floor(j)) * 2 - 1) * amp;
    d += ` L${f1(x1 + dx * k + nx * off)},${f1(y1 + dy * k + ny * off)}`;
  }
  return `${d} L${f1(x2)},${f1(y2)}`;
}

/** A small spiral (wind) centred at 0,0 with radius r. */
function swirlPath(r: number, stroke: string): string {
  return `<path d="M${f1(r)},0 A${f1(r)},${f1(r)} 0 1 0 0,${f1(r)} A${f1(r * 0.66)},${f1(r * 0.66)} 0 1 0 ${f1(r * 0.33)},${f1(-r * 0.33)}" stroke="${stroke}" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="0.9"/>`;
}

/** An ice shard centred at 0,0 pointing up (or rising from its base with `fromBase`). */
function shard(w: number, h: number, fill: string, fromBase = false): string {
  const y0 = fromBase ? 0 : h / 2;
  return `<path d="M0,${f1(y0 - h)} L${f1(w / 2)},${f1(y0 - h * 0.35)} L0,${f1(y0)} L${f1(-w / 2)},${f1(y0 - h * 0.35)} Z" fill="${fill}" stroke="#9fd4ff" stroke-width="0.8"/>`;
}

/** Four-pointed throwing star centred at 0,0. */
function star(s: number, fill: string): string {
  const q = s * 0.28;
  return `<path d="M0,${-s} L${q},${-q} L${s},0 L${q},${q} L0,${s} L${-q},${q} L${-s},0 L${-q},${-q} Z" fill="${fill}" stroke="#3f8f78" stroke-width="0.8"/><circle r="${f1(s * 0.22)}" fill="#1d140b"/>`;
}

function areaHexes(center: Hex, radius: number): Hex[] {
  const out: Hex[] = [];
  // Odd-r offset -> cube, enumerate the cube ball, back to offset.
  const cx = center.col - (center.row - (center.row & 1)) / 2;
  const cz = center.row;
  for (let dx = -radius; dx <= radius; dx++)
    for (let dz = Math.max(-radius, -dx - radius); dz <= Math.min(radius, -dx + radius); dz++) {
      const x = cx + dx;
      const z = cz + dz;
      const col = x + (z - (z & 1)) / 2;
      if (col >= 0 && col < 10 && z >= 0 && z < 10) out.push({ col, row: z });
    }
  return out;
}

function escapeXml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

/** Recorded effects exist only for replays made with recordFrames. */
export function hasFx(res: CombatResult): boolean {
  return Array.isArray(res.fx) && res.fx.length > 0;
}
void clamp01;
