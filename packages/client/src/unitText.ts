/**
 * Unit ability descriptions, taken from the design document (content/units-and-traits.md)
 * so the wording stays Djordje's. Formulas in backticks are shown with the unit's level
 * filled in: `(12 * (Unit Level + 3) / 4 + 30% * Attack Power)` at level 1 reads "12 + 30% Attack Power".
 */
import type { Element, UnitClass } from '@autochess/engine';
import doc from '../../../content/units-and-traits.md?raw';

/** Ability paragraphs by "Element Class". */
const TEXT = new Map<string, string>();
/** Trait effect text by trait name, from the design tables. */
export const TRAIT_TEXT = new Map<string, string>();

(function parse() {
  let element = '';
  let cls = '';
  let buf: string[] = [];
  let inUnits = false;
  const flush = () => {
    if (element && cls && buf.length) TEXT.set(`${element} ${cls}`, buf.join('\n\n').trim());
    buf = [];
  };
  for (const raw of doc.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (line.startsWith('## ')) {
      flush();
      inUnits = line.slice(3).trim() === 'Units';
      element = cls = '';
      continue;
    }
    if (!inUnits) {
      // Trait tables: | Name | Thresholds | Effect |
      const m = /^\|\s*([A-Z][a-z]+)\s*\|[^|]*\|\s*(.+?)\s*\|$/.exec(line);
      if (m && m[1] !== 'Trait') TRAIT_TEXT.set(m[1], m[2]);
      continue;
    }
    if (line.startsWith('### ')) {
      flush();
      element = line.slice(4).trim();
      cls = '';
      continue;
    }
    if (line.startsWith('#### ')) {
      flush();
      cls = line.slice(5).trim();
      continue;
    }
    if (!cls || line.startsWith('|')) continue;
    if (line.trim()) buf.push(line.trim());
  }
  flush();
})();

export function hasAbilityText(element: Element, cls: UnitClass): boolean {
  return TEXT.has(`${element} ${cls}`);
}

const STAT_SHORT: Record<string, string> = {
  'Attack Power': 'Attack Power',
  'Magic Power': 'Magic Power',
  'Max Health': 'Max Health',
};

const round = (n: number) => (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1));

/** Evaluate a plain arithmetic string (digits, + - * / and brackets only). */
function evalArith(s: string): number | null {
  if (!/^[\d\s.+\-*/()]+$/.test(s)) return null;
  try {
    // eslint-disable-next-line no-new-func
    const v = Function(`"use strict";return (${s});`)() as unknown;
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** Split on top-level " + ". */
function terms(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (depth === 0 && s.startsWith(' + ', i)) {
      out.push(cur);
      cur = '';
      i += 2;
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out;
}

/** Render one backtick formula for a given unit level. */
export function renderFormula(src: string, level: number): string {
  let s = src.trim().replace(/,(\d)/g, '.$1');
  const mult = (level + 3) / 4;
  s = s.replace(/\(Unit Level \+ 3\) \/ 4/g, String(mult)).replace(/Unit Level/g, String(level));
  // Strip one pair of wrapping brackets.
  if (s.startsWith('(') && s.endsWith(')')) {
    let depth = 0;
    let wraps = true;
    for (let i = 0; i < s.length - 1; i++) {
      if (s[i] === '(') depth++;
      if (s[i] === ')') depth--;
      if (depth === 0) {
        wraps = false;
        break;
      }
    }
    if (wraps) s = s.slice(1, -1);
  }
  // Fold bracketed numeric pieces such as "(24 + 6 * 5)%" into a number.
  for (let i = 0; i < 3; i++) s = s.replace(/\(([^()]*)\)(%?)/g, (m, inner: string, pc: string) => {
    const v = evalArith(inner);
    return v === null ? m : `${round(v)}${pc}`;
  });
  const whole = evalArith(s.replace(/%/g, ''));
  if (whole !== null && !/%/.test(s)) return round(whole);
  if (whole !== null && /%\s*$/.test(s)) return `${round(whole)}%`;
  const parts = terms(s).map((t) => {
    const tt = t.trim();
    const n = evalArith(tt);
    if (n !== null) return round(n);
    // "30% * Attack Power" -> "30% Attack Power"
    const pm = /^([\d.]+)%\s*\*\s*(.+)$/.exec(tt);
    if (pm) return `${round(Number(pm[1]))}% ${STAT_SHORT[pm[2]] ?? pm[2]}`;
    const pct = /^\((.+)\)%$/.exec(tt);
    if (pct) {
      const v = evalArith(pct[1]);
      if (v !== null) return `${round(v)}%`;
    }
    return tt.replace(/ \* /g, ' × ');
  });
  return parts.join(' + ');
}

/** Ability description as HTML for a unit at a level, or null if the document has none. */
export function abilityHtml(element: Element, cls: UnitClass, level: number, esc: (s: string) => string): string | null {
  const text = TEXT.get(`${element} ${cls}`);
  if (!text) return null;
  return text
    .split('\n\n')
    .map((p) => {
      const html = p
        .split('`')
        .map((seg, i) =>
          i % 2 === 1
            ? `<b class="formula">${esc(renderFormula(seg, level))}</b>`
            : esc(seg)
                .replace(/\(([^()]*Unit Level[^()]*)\)(%?)/g, (_m, inner: string, pc: string) => renderFormula(`(${inner})${pc}`, level))
                .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
                .replace(/(\d),(\d)/g, '$1.$2'),
        )
        .join('');
      return `<p>${html}</p>`;
    })
    .join('');
}
