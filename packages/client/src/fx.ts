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
  cells: 0, // uses the event's own duration
  summon: 1000,
  chain: 0, // uses the event's own duration
  field: 0, // uses the event's own duration
  form: 650,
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
      else if (e.key === 'Summon') {
        const owner = res.entities.find((o) => o.id === e.summon?.owner);
        const el = owner && owner.key !== 'Statue' && owner.key !== 'Summon' ? parsePairingKey(owner.key).element : null;
        m.set(e.id, { element: el, cls: null, ranged: e.summon?.kind === 'plant' });
      } else {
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
        if (ev.regen) break;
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
        if (ev.style === 'beam' || ev.style === 'wire') {
          // Instant: a holy beam of light, or a steel wire lashing out and snapping back.
          const life = ev.style === 'beam' ? 380 : 420;
          if (age > life) break;
          const k = age / life;
          if (ev.style === 'beam') {
            over += `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="#fff2b0" stroke-width="${f1(14 * (1 - k) + 2)}" stroke-linecap="round" opacity="${f1(0.45 * (1 - k))}" filter="url(#glow)"/>`;
            over += `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="#ffffff" stroke-width="${f1(3.5 * (1 - k) + 0.8)}" stroke-linecap="round" opacity="${f1(1 - k * 0.7)}"/>`;
            over += `<g transform="translate(${f1(b.x)},${f1(b.y)}) rotate(${f1(age / 3)})" opacity="${f1(1 - k)}">${star(10 + k * 8, '#fff6cc')}</g>`;
          } else {
            const reach = k < 0.4 ? ease(k / 0.4) : 1 - ease((k - 0.4) / 0.6);
            const x = a.x + (b.x - a.x) * reach;
            const y = a.y + (b.y - a.y) * reach;
            const mx = (a.x + x) / 2 - (y - a.y) * 0.12;
            const my = (a.y + y) / 2 + (x - a.x) * 0.12;
            over += `<path d="M${f1(a.x)},${f1(a.y)} Q${f1(mx)},${f1(my)} ${f1(x)},${f1(y)}" stroke="#1d140b" stroke-width="3.6" fill="none"/><path d="M${f1(a.x)},${f1(a.y)} Q${f1(mx)},${f1(my)} ${f1(x)},${f1(y)}" stroke="#d7dde4" stroke-width="1.6" fill="none"/>`;
            over += `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(ang)})"><path d="M-2,-5 Q6,-5 6,0 Q6,5 -2,5" stroke="#1d140b" stroke-width="3.4" fill="none"/><path d="M-2,-5 Q6,-5 6,0 Q6,5 -2,5" stroke="#eef2f6" stroke-width="1.5" fill="none"/></g>`;
          }
          break;
        }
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
        } else if (ev.style !== 'gust') {
          over += projectile(ev.style, x, y, ang, a, k, age, col);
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
        if (el === 'Magma' && ev.radius > 0) {
          // A meteor crashing down onto the centre, then embers.
          const fall = 220;
          if (age < fall) {
            const kk = age / fall;
            const x = c.x + 70 * (1 - kk);
            const y = c.y - 170 * (1 - kk);
            over += `<line x1="${f1(x + 30)}" y1="${f1(y - 70)}" x2="${f1(x)}" y2="${f1(y)}" stroke="#ffb347" stroke-width="7" stroke-linecap="round" opacity="0.5" filter="url(#glow)"/><circle cx="${f1(x)}" cy="${f1(y)}" r="8" fill="#7a1f0c" stroke="#ffb347" stroke-width="2.5"/>`;
          } else over += embers(c, HEX * (ev.radius + 0.6), (age - fall) / (LIFE.strike - fall), '#ffb347', ev.t);
        }
        if (el === 'Light') {
          // A pillar of light from above.
          const kk = clamp01(age / 500);
          const w = HEX * (0.55 + ev.radius * 1.2) * (1 - kk * 0.6);
          over += `<rect x="${f1(c.x - w / 2)}" y="${f1(c.y - 190)}" width="${f1(w)}" height="190" fill="#fff6cc" opacity="${f1(0.35 * (1 - kk))}" filter="url(#glow)"/><rect x="${f1(c.x - w / 6)}" y="${f1(c.y - 190)}" width="${f1(w / 3)}" height="190" fill="#ffffff" opacity="${f1(0.7 * (1 - kk))}"/>`;
        }
        if (el === 'Earth') {
          // Rocks bursting out of the ground.
          for (let j = 0; j < 7; j++) {
            const a = (j / 7) * Math.PI * 2 + ev.t;
            const d = HEX * (0.3 + ease(k) * (ev.radius + 0.8));
            const lift = Math.sin(k * Math.PI) * 16;
            over += `<path transform="translate(${f1(c.x + Math.cos(a) * d)},${f1(c.y + Math.sin(a) * d * 0.7 - lift)}) rotate(${f1(j * 50 + age / 3)})" d="M-4,3 L-2,-4 L4,-2 L3,4 Z" fill="#b08452" stroke="#1d140b" stroke-width="1" opacity="${f1(1 - k * 0.8)}"/>`;
          }
        }
        if (el === 'Arcane') {
          // Arcane sigils scattering like dealt cards.
          for (let j = 0; j < 6; j++) {
            const a = (j / 6) * Math.PI * 2 + 0.4;
            const d = HEX * (0.2 + ease(k) * (ev.radius * 1.4 + 0.7));
            over += `<g transform="translate(${f1(c.x + Math.cos(a) * d)},${f1(c.y + Math.sin(a) * d)}) rotate(${f1(j * 60 + age / 2)})" opacity="${f1(1 - k)}"><rect x="-4" y="-6" width="8" height="12" rx="1.5" fill="#f6e6ff" stroke="#6a2f96" stroke-width="1.2"/><path d="M0,-3 L2,0 L0,3 L-2,0 Z" fill="#b363e0"/></g>`;
          }
        }
        if (el === 'Dark') {
          // Two crossing shadow slashes.
          const kk = clamp01(age / 300);
          const L = R * 1.2;
          const d = `M${f1(c.x - L)},${f1(c.y - L * kk)} L${f1(c.x + L * (2 * kk - 1))},${f1(c.y + L * (2 * kk - 1))} M${f1(c.x + L)},${f1(c.y - L)} L${f1(c.x + L - 2 * L * kk)},${f1(c.y - L + 2 * L * kk)}`;
          over += `<path d="${d}" stroke="#3a2c63" stroke-width="9" stroke-linecap="round" opacity="${f1(0.6 * (1 - k))}" filter="url(#glow)"/><path d="${d}" stroke="#e6dcff" stroke-width="2" stroke-linecap="round" opacity="${f1(1 - k)}"/>`;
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
      case 'cells': {
        const life = ev.style === 'mark' ? ev.ms + 60 : Math.max(ev.ms, 300);
        if (age > life) break;
        const k = age / life;
        const el = info.get(ev.src)?.element;
        const col = elColor(ev.src);
        const pts = ev.cells.map(hp);
        if (ev.style === 'mark') {
          // A water bomb on each hex: a wobbling bubble with a closing countdown ring.
          for (const p of pts) {
            under += `<polygon points="${hexPts(p, HEX - 3)}" fill="${col}" opacity="${f1(0.25 + 0.3 * k)}" stroke="#eef8ff" stroke-width="2" stroke-dasharray="5 4"/>`;
            const rr = HEX * 0.62;
            over += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(rr)}" fill="none" stroke="#eef8ff" stroke-width="2.5" stroke-dasharray="${f1(2 * Math.PI * rr * (1 - k))} 999" transform="rotate(-90 ${f1(p.x)} ${f1(p.y)})" opacity="0.9"/>`;
            const drop = Math.min(1, age / 220);
            const wob = 1 + 0.08 * Math.sin(t / 60);
            const by = p.y - R - 6 - 70 * (1 - drop) + Math.sin(t / 120) * 2;
            over += `<g transform="translate(${f1(p.x)},${f1(by)}) scale(${f1(wob)},${f1(2 - wob)})"><circle r="15" fill="#3f82e6" opacity="0.35" filter="url(#glow)"/><circle r="11" fill="#3f82e6" stroke="#1d140b" stroke-width="1.6"/><path d="M-6,2 Q0,6 6,2" stroke="#a9d6ff" stroke-width="1.6" fill="none"/><circle cx="-3.6" cy="-3.8" r="3" fill="#eef8ff" opacity="0.9"/></g>`;
            if (drop < 1) over += `<line x1="${f1(p.x)}" y1="${f1(by - 14)}" x2="${f1(p.x)}" y2="${f1(by - 44)}" stroke="#a9d6ff" stroke-width="2" opacity="0.6"/>`;
          }
        } else if (ev.style === 'blast') {
          for (const p of pts) {
            under += `<polygon points="${hexPts(p, HEX - 3)}" fill="${col}" opacity="${f1(0.4 * (1 - k))}"/>`;
            over += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(HEX * (0.3 + ease(k) * 0.8))}" fill="none" stroke="${shade(col, 0.5)}" stroke-width="${f1(5 * (1 - k))}" opacity="${f1(1 - k)}"/>`;
            for (let j = 0; j < 5; j++) {
              const a = (j / 5) * Math.PI * 2 + p.x;
              const d = HEX * (0.2 + ease(k) * 0.8);
              const x = p.x + Math.cos(a) * d;
              const y = p.y + Math.sin(a) * d - Math.sin(k * Math.PI) * 10;
              over +=
                el === 'Metal'
                  ? `<path transform="translate(${f1(x)},${f1(y)}) rotate(${f1(j * 72 + age)})" d="M-1.2,-5 L1.2,-5 L1,5 L-1,5 Z" fill="#a9b3be" stroke="#1d140b" stroke-width="0.8" opacity="${f1(1 - k)}"/>`
                  : `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(3.2 * (1 - k) + 0.6)}" fill="${el === 'Water' ? '#a9d6ff' : shade(col, 0.5)}" opacity="${f1(1 - k)}"/>`;
            }
          }
        } else if (ev.style === 'quake') {
          // Ground shaking: tinted tiles, cracks and jumping stones.
          const q = posOf(ev.src);
          if (q) over += `<circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="${f1(R + ease(k) * HEX * 3)}" fill="none" stroke="#d8b07a" stroke-width="${f1(7 * (1 - k))}" opacity="${f1(0.8 * (1 - k))}"/>`;
          for (const p of pts) {
            const sh = Math.sin(t / 25 + p.x) * 2 * (1 - k);
            under += `<polygon points="${hexPts({ x: p.x + sh, y: p.y }, HEX - 3)}" fill="#b08452" opacity="${f1(0.6 * (1 - k))}" stroke="#f1e2c6" stroke-width="1.5" stroke-opacity="${f1(0.6 * (1 - k))}"/>`;
            under += `<path d="M${f1(p.x - HEX * 0.6)},${f1(p.y - 3)} L${f1(p.x - 6)},${f1(p.y + 4)} L${f1(p.x + 3)},${f1(p.y - 4)} L${f1(p.x + HEX * 0.6)},${f1(p.y + 3)}" stroke="#2a1c0e" stroke-width="3" fill="none" opacity="${f1(1 - k)}"/>`;
            const lift = Math.abs(Math.sin(age / 90 + p.y)) * 9 * (1 - k);
            over += `<path transform="translate(${f1(p.x + 8)},${f1(p.y + 6 - lift)})" d="M-3,2 L-1.5,-3 L3,-1.5 L2,3 Z" fill="#b08452" stroke="#1d140b" stroke-width="0.8" opacity="${f1(1 - k)}"/>`;
          }
        } else {
          // thrust (a jet or spear driving through a line of hexes) and cone (a shockwave fanning out).
          const a = posOf(ev.src);
          if (!a || !pts.length) break;
          const kk = ease(clamp01(age / (life * 0.6)));
          const fade = 1 - clamp01((age - life * 0.6) / (life * 0.4));
          for (const p of pts) under += `<polygon points="${hexPts(p, HEX - 4)}" fill="${col}" opacity="${f1(0.35 * fade)}"/>`;
          if (ev.style === 'cone') {
            const cx = pts.reduce((s2, p) => s2 + p.x, 0) / pts.length;
            const cy = pts.reduce((s2, p) => s2 + p.y, 0) / pts.length;
            const ang = Math.atan2(cy - a.y, cx - a.x);
            const far = Math.max(...pts.map((p) => Math.hypot(p.x - a.x, p.y - a.y))) + HEX * 0.7;
            const rr = R + kk * (far - R);
            const h = Math.PI / 6 + 0.12;
            const p1 = { x: a.x + Math.cos(ang - h) * rr, y: a.y + Math.sin(ang - h) * rr };
            const p2 = { x: a.x + Math.cos(ang + h) * rr, y: a.y + Math.sin(ang + h) * rr };
            const wedge = `M${f1(a.x)},${f1(a.y)} L${f1(p1.x)},${f1(p1.y)} A${f1(rr)},${f1(rr)} 0 0 1 ${f1(p2.x)},${f1(p2.y)} Z`;
            over += `<path d="${wedge}" fill="#e3e8ee" opacity="${f1(0.28 * fade)}" stroke="#ffffff" stroke-width="1.5" stroke-opacity="${f1(0.6 * fade)}"/>`;
            for (let j = 1; j <= 3; j++) {
              const r2 = rr * (j / 3);
              over += `<path d="M${f1(a.x + Math.cos(ang - h) * r2)},${f1(a.y + Math.sin(ang - h) * r2)} A${f1(r2)},${f1(r2)} 0 0 1 ${f1(a.x + Math.cos(ang + h) * r2)},${f1(a.y + Math.sin(ang + h) * r2)}" stroke="#ffffff" stroke-width="${f1(2.6 - j * 0.5)}" fill="none" opacity="${f1(fade * 0.8)}"/>`;
            }
          } else {
            const last = pts[pts.length - 1];
            const x = a.x + (last.x - a.x) * kk;
            const y = a.y + (last.y - a.y) * kk;
            const ang = (Math.atan2(last.y - a.y, last.x - a.x) * 180) / Math.PI;
            const water = el === 'Water';
            over += `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(x)}" y2="${f1(y)}" stroke="${water ? '#3f82e6' : col}" stroke-width="${f1(10 * fade)}" stroke-linecap="round" opacity="${f1(0.45 * fade)}" filter="url(#glow)"/>`;
            over += `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(x)}" y2="${f1(y)}" stroke="${water ? '#eef8ff' : '#f3f3f3'}" stroke-width="${f1(3 * fade)}" stroke-linecap="round" opacity="${f1(fade)}"/>`;
            over += `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(ang)})" opacity="${f1(fade)}"><path d="M-4,-6 L10,0 L-4,6 Q0,0 -4,-6 Z" fill="${water ? '#a9d6ff' : '#e3e8ee'}" stroke="#1d140b" stroke-width="1"/></g>`;
          }
        }
        break;
      }
      case 'summon': {
        const p = posOf(ev.tgt);
        if (!p) break;
        const k = age / LIFE.summon;
        if (ev.summon === 'plant') {
          // Vines curling up out of the ground.
          for (let j = 0; j < 4; j++) {
            const a = (j / 4) * Math.PI * 2 + 0.6;
            const gx = p.x + Math.cos(a) * R * 0.9;
            const gy = p.y + Math.sin(a) * R * 0.5 + 6;
            const g = ease(clamp01(age / 500));
            const tx = gx + Math.cos(a + 1.2) * 10 * g;
            const ty = gy - 22 * g;
            over += `<path d="M${f1(gx)},${f1(gy)} Q${f1(gx + Math.cos(a) * 10)},${f1(gy - 10 * g)} ${f1(tx)},${f1(ty)}" stroke="#2f7a32" stroke-width="3" fill="none" stroke-linecap="round" opacity="${f1(1 - k * 0.8)}"/>`;
            over += `<ellipse cx="${f1(tx)}" cy="${f1(ty)}" rx="3.2" ry="1.8" fill="#b8ec8a" transform="rotate(${f1(-30 + j * 40)} ${f1(tx)} ${f1(ty)})" opacity="${f1(1 - k)}"/>`;
          }
        } else {
          // A grave rift at the corpse and green soul-fire lifting the skeleton out of it.
          const g = ev.from ? hp(ev.from) : p;
          under += `<ellipse cx="${f1(g.x)}" cy="${f1(g.y + 6)}" rx="${f1(R * (0.6 + 0.5 * Math.min(1, age / 200)))}" ry="${f1(R * 0.3)}" fill="#14101f" opacity="${f1(0.8 * (1 - k))}" stroke="#8be04a" stroke-width="1.5"/>`;
          for (let j = 0; j < 6; j++) {
            const x = g.x + (j - 2.5) * 5;
            const y = g.y + 6 - ((age / 6 + j * 17) % 40);
            over += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(2.2 - (j % 2) * 0.6)}" fill="#8be04a" opacity="${f1(0.8 * (1 - k))}"/>`;
          }
          if (ev.from && (g.x !== p.x || g.y !== p.y))
            over += `<line x1="${f1(g.x)}" y1="${f1(g.y)}" x2="${f1(p.x)}" y2="${f1(p.y)}" stroke="#8be04a" stroke-width="2" stroke-dasharray="3 4" opacity="${f1(0.6 * (1 - k))}"/>`;
        }
        break;
      }
      case 'chain': {
        if (age > ev.ms) break;
        const a = st.pos.get(ev.src);
        const b = st.pos.get(ev.tgt);
        if (!a || !b) break;
        // Shadow chain: a dark tether with links along it.
        const sag = 10 + 3 * Math.sin(t / 150);
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2 + sag;
        const d = `M${f1(a.x)},${f1(a.y)} Q${f1(mx)},${f1(my)} ${f1(b.x)},${f1(b.y)}`;
        over += `<path d="${d}" stroke="#3a2c63" stroke-width="7" fill="none" opacity="0.5" filter="url(#glow)"/><path d="${d}" stroke="#8a74c8" stroke-width="3.2" fill="none" stroke-dasharray="5 3" stroke-linecap="round"/>`;
        break;
      }
      case 'field': {
        let until = ev.ms;
        if (ev.style === 'cage')
          for (let j = i + 1; j < res.fx.length && res.fx[j].t <= ev.t + ev.ms; j++) {
            const o = res.fx[j];
            if (o.kind === 'cells' && o.style === 'blast' && o.src === ev.src) {
              until = o.t - ev.t;
              break;
            }
          }
        if (age > until + 250) break;
        const fade = age > until ? 1 - (age - until) / 250 : Math.min(1, age / 200);
        const c = hp(ev.center);
        const tiles = areaHexes(ev.center, ev.radius).map(hp);
        if (ev.style === 'rain') {
          for (const p of tiles) under += `<polygon points="${hexPts(p, HEX - 3)}" fill="#3f82e6" opacity="${f1(0.18 * fade)}"/>`;
          const top = c.y - HEX * (ev.radius * 1.5 + 1.6);
          const span = HEX * (ev.radius * 1.75 + 0.8);
          for (let j = 0; j < 14; j++) {
            const x = c.x - span + ((j * 0.618 * 2 * span) % (2 * span));
            const fall = ((t / 3 + j * 37) % 70) / 70;
            const y = top + 14 + fall * (c.y + span * 0.6 - top - 14);
            over += `<line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x - 2)}" y2="${f1(y + 8)}" stroke="#a9d6ff" stroke-width="1.6" stroke-linecap="round" opacity="${f1(0.8 * fade)}"/>`;
          }
          for (let j = -2; j <= 2; j++)
            over += `<ellipse cx="${f1(c.x + j * span * 0.4)}" cy="${f1(top + Math.abs(j) * 3)}" rx="${f1(span * 0.32)}" ry="${f1(HEX * 0.42)}" fill="${j % 2 ? '#c9dcef' : '#e6eef7'}" stroke="#5f6b78" stroke-width="1" opacity="${f1(0.92 * fade)}"/>`;
        } else if (ev.style === 'cage') {
          // Iron bars rising around the area.
          const rise = ease(clamp01(age / 300));
          for (const p of tiles) under += `<polygon points="${hexPts(p, HEX - 3)}" fill="#5f6b78" opacity="${f1(0.22 * fade)}"/>`;
          const rr = HEX * (ev.radius * 1.75 + 0.85);
          under += `<ellipse cx="${f1(c.x)}" cy="${f1(c.y)}" rx="${f1(rr)}" ry="${f1(rr * 0.9)}" fill="none" stroke="#a9b3be" stroke-width="3" opacity="${f1(fade)}"/>`;
          for (let j = 0; j < 16; j++) {
            const a = (j / 16) * Math.PI * 2;
            const x = c.x + Math.cos(a) * rr;
            const y = c.y + Math.sin(a) * rr * 0.9;
            under += `<line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x)}" y2="${f1(y - 22 * rise)}" stroke="#1d140b" stroke-width="4.2" opacity="${f1(0.85 * fade)}"/><line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x)}" y2="${f1(y - 22 * rise)}" stroke="#d7dde4" stroke-width="2" opacity="${f1(0.85 * fade)}"/>`;
          }
        } else {
          // Smouldering magma ground.
          const flick = 0.5 + 0.15 * Math.sin(t / 80);
          for (const p of tiles) {
            under += `<polygon points="${hexPts(p, HEX - 3)}" fill="#7a1f0c" opacity="${f1(0.45 * fade)}"/><polygon points="${hexPts(p, HEX - 10)}" fill="#e0541c" opacity="${f1(flick * 0.5 * fade)}"/>`;
          }
          over += embers(c, HEX * (ev.radius * 1.6 + 0.6), (age % 900) / 900, '#ffb347', ev.t);
        }
        break;
      }
      case 'form': {
        const p = posOf(ev.tgt);
        if (!p) break;
        const k = age / LIFE.form;
        const molten = ev.form === 'molten';
        // A flourish of leaves (Nature) or embers (Magma) as the unit changes shape.
        over += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(R * (0.8 + k * 0.9))}" fill="none" stroke="${molten ? '#ffb347' : '#b8ec8a'}" stroke-width="${f1(5 * (1 - k))}" opacity="${f1(1 - k)}"/>`;
        for (let j = 0; j < 8; j++) {
          const a = (j / 8) * Math.PI * 2 + k * 2;
          const d = R * (0.6 + k * 1.1);
          const x = p.x + Math.cos(a) * d;
          const y = p.y + Math.sin(a) * d - k * 8;
          over += molten
            ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(2.6 * (1 - k) + 0.6)}" fill="#ffb347" opacity="${f1(1 - k)}"/>`
            : `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="3.6" ry="1.8" fill="#5cbf5c" stroke="#1d140b" stroke-width="0.6" transform="rotate(${f1(j * 45 + age / 2)} ${f1(x)} ${f1(y)})" opacity="${f1(1 - k)}"/>`;
        }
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
    numbers += `<text class="fx-num${small ? ' small' : ''}" x="${f1(p.x + jitter)}" y="${f1(p.y - R * 0.6 - ease(k) * 30)}" fill="${color}" opacity="${f1(k < 0.7 ? 1 : (1 - k) / 0.3)}" transform="scale(1)" style="font-size:${f1((small ? 11 : ev.crit ? 19 : 15) * pop)}px">${Math.round(amount)}${ev.crit ? '!' : ''}</text>`;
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
    if (e.silenced) {
      // A sealed rune: a circle with a bar across.
      const sx = p.x - R * 0.55;
      const sy = p.y - R - 8;
      over += `<g transform="translate(${f1(sx)},${f1(sy)})"><circle r="6" fill="#1d140b" stroke="#dcb0f5" stroke-width="1.4"/><path d="M-3.6,3.6 L3.6,-3.6" stroke="#dcb0f5" stroke-width="1.6"/></g>`;
    }
    if (e.poisoned)
      for (let j = 0; j < 3; j++) {
        const kk = ((t / 700 + j / 3) % 1);
        over += `<circle cx="${f1(p.x + (j - 1) * 8)}" cy="${f1(p.y + R * 0.4 - kk * R * 1.3)}" r="${f1(2.6 - kk)}" fill="#8be04a" stroke="#2f5a10" stroke-width="0.8" opacity="${f1(1 - kk)}"/>`;
      }
    if (e.bleeding)
      for (let j = 0; j < 2; j++) {
        const kk = ((t / 600 + j / 2) % 1);
        const x = p.x + (j ? 7 : -6);
        const y = p.y - R * 0.2 + kk * R;
        over += `<path d="M${f1(x)},${f1(y - 4)} Q${f1(x + 3)},${f1(y)} ${f1(x)},${f1(y + 2)} Q${f1(x - 3)},${f1(y)} ${f1(x)},${f1(y - 4)} Z" fill="#d22a2a" stroke="#1d140b" stroke-width="0.6" opacity="${f1(1 - kk * 0.6)}"/>`;
      }
    if (e.polymorphed && Math.floor(t / 250) % 2 === 0)
      over += `<g transform="translate(${f1(p.x + R * 0.7)},${f1(p.y - R * 0.8)})">${star(4, '#f6e6ff')}</g>`;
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

/** Ability projectiles for the later elements, drawn at (x,y) heading `ang` degrees; `k` is flight progress. */
function projectile(style: string, x: number, y: number, ang: number, a: P, k: number, age: number, col: string): string {
  const at = (inner: string, rot = ang) => `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(rot)})">${inner}</g>`;
  switch (style) {
    case 'water': {
      // A lashing whip of water from the caster to the head of the wave.
      const mx = (a.x + x) / 2 + Math.sin(age / 40) * 8;
      const my = (a.y + y) / 2 - 12;
      return `<path d="M${f1(a.x)},${f1(a.y)} Q${f1(mx)},${f1(my)} ${f1(x)},${f1(y)}" stroke="#3f82e6" stroke-width="7" fill="none" stroke-linecap="round" opacity="0.55"/><path d="M${f1(a.x)},${f1(a.y)} Q${f1(mx)},${f1(my)} ${f1(x)},${f1(y)}" stroke="#eef8ff" stroke-width="2" fill="none" stroke-linecap="round"/>` + at(`<circle r="5" fill="#a9d6ff" stroke="#1d140b" stroke-width="1"/>`);
    }
    case 'ring':
      // A spinning ring: molten rock (Magma Assassin) or a steel chakram (Metal Slayer's blade), in the thrower's colour.
      return at(`<circle r="9" fill="none" stroke="${col}" stroke-width="6" opacity="0.4" filter="url(#glow)"/><circle r="8" fill="none" stroke="#1d140b" stroke-width="4.4"/><circle r="8" fill="none" stroke="${shade(col, 0.35)}" stroke-width="2.4" stroke-dasharray="6 3"/>`, age * 1.4);
    case 'magma':
      return at(`<path d="M-26,0 H-4" stroke="#ffb347" stroke-width="6" opacity="0.4" stroke-linecap="round" filter="url(#glow)"/><circle r="6.5" fill="#7a1f0c" stroke="#ffb347" stroke-width="2"/><circle cx="1.5" cy="-1.5" r="2.2" fill="#fff0a8"/>`);
    case 'missile': {
      // An arcane bolt trailing sparkles.
      let tr = '';
      for (let j = 1; j <= 3; j++) tr += `<g transform="translate(${-j * 8},${f1(Math.sin(age / 50 + j) * 3)})" opacity="${f1(1 - j * 0.28)}">${star(2.5, '#dcb0f5')}</g>`;
      return at(`${tr}<circle r="9" fill="#b363e0" opacity="0.35" filter="url(#glow)"/><path d="M-6,0 L0,-5 L7,0 L0,5 Z" fill="#f6e6ff" stroke="#6a2f96" stroke-width="1.2"/>`);
    }
    case 'dart':
      // A thorn (Nature) or a steel spike (Metal).
      return at(`<path d="M-14,0 H2" stroke="${col}" stroke-width="3" opacity="0.4" stroke-linecap="round"/><path d="M-8,-2 L8,0 L-8,2 Z" fill="${shade(col, 0.3)}" stroke="#1d140b" stroke-width="1"/>`);
    case 'orb':
      return at(`<circle r="10" fill="#fff2b0" opacity="0.45" filter="url(#glow)"/><circle r="5" fill="#ffffff" stroke="#f2d36b" stroke-width="1.5"/>`, 0);
    case 'grave': {
      // A wailing shadow-skull wisp.
      return at(`<path d="M-24,0 Q-14,-7 -4,0 Q-14,7 -24,0 Z" fill="#3a2c63" opacity="0.6"/><circle r="8" fill="#3a2c63" opacity="0.45" filter="url(#glow)"/><circle r="5.5" fill="#efe6cf" stroke="#1d140b" stroke-width="1"/><circle cx="1.5" cy="-1.8" r="1.2" fill="#1d140b"/><circle cx="1.5" cy="1.8" r="1.2" fill="#1d140b"/>`);
    }
    default:
      return at(`<circle r="5" fill="${col}"/>`);
  }
}

/** Embers rising and spreading from `c` within radius `r`; `k` is 0..1. */
function embers(c: P, r: number, k: number, color: string, seed: number): string {
  let s = '';
  for (let j = 0; j < 10; j++) {
    const a = Math.sin(seed * 0.013 + j * 2.4) * Math.PI;
    const d = r * (0.2 + 0.8 * ((j * 0.37) % 1)) * (0.5 + 0.5 * k);
    s += `<circle cx="${f1(c.x + Math.cos(a) * d)}" cy="${f1(c.y + Math.sin(a) * d * 0.7 - k * 20)}" r="${f1(2.4 * (1 - k) + 0.6)}" fill="${color}" opacity="${f1(1 - k)}"/>`;
  }
  return s;
}
