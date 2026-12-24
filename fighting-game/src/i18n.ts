// English (user: the Russian audience is smaller). The game's logic keeps its Russian strings;
// what reaches the screen is translated: every text node and title/placeholder in the page is
// looked up as it appears (a MutationObserver), first as a whole, then by patterns for strings
// built from parts (numbers, names). Untranslated Cyrillic is collected in `__i18nMissing` for
// tests. Dictionaries: i18nEn.ts (the sandbox, by hand) and i18nDict.ts (career and story, kept by
// tools/i18n.cjs: a template's holes are {1}, {2}...). Language: localStorage `arena-lang-v1`, else the phone's.
import { DICT } from './i18nDict';
import { EN, EN_RX } from './i18nEn';

export type Lang = 'ru' | 'en';

export const lang: Lang = (() => {
  try {
    const s = localStorage.getItem('arena-lang-v1');
    if (s === 'ru' || s === 'en') return s;
  } catch {
    /* storage unavailable */
  }
  const nav = typeof navigator !== 'undefined' ? navigator.language || '' : 'ru';
  return /^(ru|uk|be|kk)/i.test(nav) ? 'ru' : 'en';
})();

export function setLang(l: Lang): void {
  try {
    localStorage.setItem('arena-lang-v1', l);
  } catch {
    /* storage unavailable */
  }
  location.reload();
}

const CYR = /[А-Яа-яЁё]/;
const cache = new Map<string, string>();
const missing = new Set<string>();
(globalThis as unknown as { __i18nMissing: Set<string> }).__i18nMissing = missing;

/** A Russian string as the player should see it. */
export function tr(s: string): string {
  if (lang === 'ru' || !CYR.test(s)) return s;
  const hit = cache.get(s);
  if (hit !== undefined) return hit;
  // Keep the spaces around it (text nodes next to <b> etc.).
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!;
  const out = m[1] + show(m[2].replace(/\s+/g, ' ')) + m[3];
  if (cache.size > 4000) cache.clear();
  cache.set(s, out);
  return out;
}

/** [text, how many pieces of it have no English]. */
type Done = [string, number];
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const CODE = /^(СЕЙВ|БОЙ|УДАР|КОМБО|БОЙЦЫ|БОЕЦ)\d:/;

/** Texts without holes; also by their lower-case form (labels get lower-cased here and there). */
const exact = new Map<string, string>();
const lower = new Map<string, string>();
interface Pattern {
  rx: RegExp;
  /** The longest fixed piece: a quick test before the regex. */
  key: string;
  to: (parts: string[]) => string;
  weight: number;
}
const patterns: Pattern[] = [];
let ready = false;

function prepare(): void {
  ready = true;
  const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const add = (k: string, to: string) => {
    if (!CYR.test(k)) return;
    if (!/\{\d\}/.test(k)) {
      if (!exact.has(k)) exact.set(k, to);
      return;
    }
    const lits = k.split(/\{\d\}/);
    // An empty part at either end leaves no space behind.
    const n = lits.length - 1;
    let rx = lits.map(esc).join('([\\s\\S]*?)');
    if (lits[n] === '' && lits[n - 1].endsWith(' ')) rx = rx.slice(0, -' ([\\s\\S]*?)'.length) + '(?: ([\\s\\S]*?))?';
    if (lits[0] === '' && lits[1].startsWith(' ')) rx = '(?:([\\s\\S]*?) )?' + rx.slice('([\\s\\S]*?) '.length);
    patterns.push({
      rx: new RegExp('^' + rx + '$'),
      key: lits.reduce((x, y) => (y.trim().length > x.length ? y.trim() : x), ''),
      to: (p) => to.replace(/\{(\d)\}/g, (_, i) => p[Number(i) - 1] ?? '').trim(),
      weight: lits.join('').length,
    });
  };
  for (const src of [EN, DICT]) {
    for (const k in src) {
      const to = src[k];
      add(k, to);
      // "· ушло −3%" also comes apart at the dot; tokens (◆) are drawn in a tag of their own.
      if (/^[·—:.,] /.test(k)) add(k.slice(2), to.replace(/^[·—:.,] ?/, ''));
      const [x, y] = [k.split('◆'), to.split('◆')];
      if (x.length > 1 && x.length === y.length) x.forEach((part, i) => add(part.trim(), y[i].trim()));
    }
  }
  exact.forEach((v, k) => lower.set(k.toLowerCase(), v));
  // The story's people are also called without the nickname, in a fight by it alone: "Жека Пронин", "Стена".
  for (const k in DICT) {
    const a = /^([А-ЯЁ][а-яё-]+) «([^«»]+)» ([А-ЯЁ][а-яё-]+)$/.exec(k);
    const b = a && /^(.+) “([^“”]+)” (.+)$/.exec(DICT[k]);
    if (!a || !b) continue;
    for (const i of [1, 2, 3]) if (!exact.has(a[i])) exact.set(a[i], b[i]);
  }
  for (const [rx, to] of EN_RX) {
    patterns.push({
      rx,
      key: '',
      to: typeof to === 'function' ? (p) => to(...p) : (p) => to.replace(/\$(\d)/g, (_, i) => p[Number(i) - 1] ?? ''),
      weight: rx.source.replace(/\([^)]*\)|[^а-яё ]/gi, '').length,
    });
  }
  // The most specific first: a pattern with much of its own text says more than "{1}: {2}".
  patterns.sort((a, b) => b.weight - a.weight);
}

const memo = new Map<string, Done>();

function show(core: string): string {
  const [t, bad] = piece(core, 0);
  if (bad && !CODE.test(core)) missing.add(core);
  return t.replace(/ ([:,.;])(?=\s|$)/g, '$1');
}

/** Best English of one piece; whatever has none is spelled in Latin letters and counted. */
function piece(s: string, depth: number): Done {
  if (!CYR.test(s) || CODE.test(s)) return [s, 0];
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!;
  const core = m[2];
  let r = memo.get(core);
  if (!r) {
    r = find(core, depth);
    if (memo.size > 6000) memo.clear();
    // A result cut short by the depth limit is not the final word on it.
    if (!r[1] || depth < 3) memo.set(core, r);
  }
  return [m[1] + r[0] + m[3], r[1]];
}

function find(s: string, depth: number): Done {
  if (!ready) prepare();
  const e = exact.get(s);
  if (e !== undefined) return [e, 0];
  const l = lower.get(s.toLowerCase());
  if (l !== undefined) {
    if (s === s.toUpperCase() && /[А-ЯЁ]{2}/.test(s)) return [l.toUpperCase(), 0];
    return [s.charAt(0) === s.charAt(0).toLowerCase() && !/^I\b/.test(l) ? low(l) : l.charAt(0).toUpperCase() + l.slice(1), 0];
  }
  // Quoted without its full stop.
  const stop = exact.get(s + '.');
  if (stop !== undefined) return [stop.replace(/\.(”?)$/, '$1'), 0];
  let best: Done = [latin(s), 1 + s.length / 1000];
  if (depth > 6) return best;
  const consider = (d: Done) => {
    if (d[1] < best[1]) best = d;
    return !d[1];
  };
  const all = (parts: string[], join: string): Done => {
    let bad = 0;
    const t = parts.map((p) => {
      const d = piece(p, depth + 1);
      bad += d[1];
      return d[0];
    });
    return [t.join(join), bad];
  };
  for (const p of patterns) {
    if (p.key && !s.includes(p.key)) continue;
    const r = p.rx.exec(s);
    if (!r) continue;
    let bad = 0;
    const parts = r.slice(1).map((x) => {
      const d = piece(x ?? '', depth + 1);
      bad += d[1];
      return d[0];
    });
    if (consider([p.to(parts), bad])) return best;
  }
  const n = name(s);
  if (n) return [n, 0];
  // "Whole in quotes".
  if (quoted(s)) {
    const d = piece(s.slice(1, -1), depth + 1);
    if (consider([`“${d[0]}”`, d[1]])) return best;
  }
  // An icon, a dash or a sign in front; a remark in brackets behind.
  const icon = /^([^А-Яа-яЁёA-Za-z0-9«“(+−$\s]+ )([\s\S]+)$/.exec(s);
  if (icon && consider(all([icon[1], icon[2]], ''))) return best;
  const num = /^(\d+[.)] )([\s\S]+)$/.exec(s);
  if (num && consider(all([num[1], num[2]], ''))) return best;
  const end = /^([\s\S]*?)(\s*(?:·|✦|◆|→|👑|🏆|✔|⚔))$/.exec(s);
  if (end && consider(all([end[1], end[2]], ''))) return best;
  const colon = s.indexOf(': ');
  if (colon > 0 && colon < 40 && consider(all([s.slice(0, colon), s.slice(colon + 2)], ': '))) return best;
  const dash = s.lastIndexOf(' — ');
  if (dash > 0 && consider(all([s.slice(0, dash), s.slice(dash + 3)], ': '))) return best;
  const front = /^([^А-Яа-яЁёA-Za-z0-9«“(]+)([\s\S]+)$/.exec(s);
  if (front && consider(all([front[1], front[2]], ''))) return best;
  const brackets = /^([\s\S]*\S )\(([^()]*)\)([.,:;!]?)$/.exec(s) ?? /^()\(([^()]*)\)([.,:;!]?)$/.exec(s);
  if (brackets) {
    const [a, b] = [piece(brackets[1], depth + 1), brackets[1] ? piece(`(${brackets[2]})`, depth + 1) : inside(piece(brackets[2], depth + 1))];
    if (consider([`${a[0]}${b[0]}${brackets[3]}`, a[1] + b[1]])) return best;
  }
  for (const sep of [' · ', '\n', ' | ', ' / ', '; ']) {
    if (s.includes(sep) && consider(all(s.split(sep), sep))) return best;
  }
  // Several sentences: each on its own (no look-behind: old iPhones cannot parse it).
  const sent = s.match(/[\s\S]+?(?:[.!?…]+[»)]*(?=\s|$)|$)/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
  if (sent.length > 1) {
    // Runs of sentences may be one text of the dictionary: try the longest first.
    for (let cut = sent.length - 1; cut > 0; cut--) {
      const head = sent.slice(0, cut).join(' ');
      if (!s.startsWith(head)) continue;
      const a = piece(head, depth + 1);
      if (a[1]) continue;
      const b = piece(s.slice(head.length).trim(), depth + 1);
      if (consider([a[0] + ' ' + b[0], b[1]])) return best;
    }
    if (consider(all(sent, ' '))) return best;
  }
  for (const sep of [' → ', ', ', ': ', ' — ', ' и ', ' + ', ' ']) {
    if (!s.includes(sep)) continue;
    const parts = s.split(sep);
    if (sep === ' ' && parts.length > 4) continue;
    if (consider(all(parts, sep === ' и ' ? ' and ' : sep === ' — ' ? ': ' : sep))) return best;
  }
  const tail = /^(.*?)([.,:;!?…)]+)$/.exec(s) ?? /^([(+−-]+)(.*)$/.exec(s);
  if (tail && tail[1] && tail[2]) consider(all([tail[1], tail[2]], ''));
  return best;
}

const inside = (d: Done): Done => [`(${d[0]})`, d[1]];

/** «...» around the whole text (others may be inside). */
function quoted(s: string): boolean {
  if (s[0] !== '«' || s[s.length - 1] !== '»') return false;
  let d = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '«') d++;
    else if (s[i] === '»' && !--d && i < s.length - 1) return false;
  }
  return !d;
}

/** "Имя «Кличка» Фамилия" and "Имя Фамилия": known words by the dictionary, others in Latin letters. */
function name(s: string): string | null {
  const w = (x: string) => exact.get(x) ?? latin(x);
  const m = /^([А-ЯЁ][а-яё-]+) «([^«»]+)»(?: ([А-ЯЁ][а-яё-]+))?$/.exec(s);
  if (m) return `${w(m[1])} “${w(m[2])}”${m[3] ? ' ' + w(m[3]) : ''}`;
  const t = /^([А-ЯЁ][а-яё-]+) ([А-ЯЁ][а-яё-]+)$/.exec(s);
  return t && exact.has(t[1]) ? `${w(t[1])} ${w(t[2])}` : null;
}

const ABC: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
/** A name the player typed, or a word nobody translated. */
function latin(s: string): string {
  return s.replace(/[А-Яа-яЁё]/g, (c) => {
    const l = c.toLowerCase();
    const t = ABC[l] ?? c;
    return c === l ? t : t.charAt(0).toUpperCase() + t.slice(1);
  });
}
const ATTRS = ['title', 'placeholder', 'aria-label'];

function walk(n: Node): void {
  if (n.nodeType === 3) {
    const v = n.nodeValue;
    if (v && CYR.test(v)) {
      const t = tr(v);
      if (t !== v) n.nodeValue = t;
    }
    return;
  }
  if (n.nodeType !== 1) return;
  const el = n as Element;
  if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'TEXTAREA') return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v && CYR.test(v)) {
      const t = tr(v);
      if (t !== v) el.setAttribute(a, t);
    }
  }
  for (let c = el.firstChild; c; c = c.nextSibling) walk(c);
}

/** Translates the page now and everything added or changed later. */
export function startTranslation(): void {
  if (lang === 'ru') return;
  document.documentElement.lang = 'en';
  document.title = tr(document.title);
  walk(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') walk(m.target);
      else if (m.type === 'attributes') walk(m.target);
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
