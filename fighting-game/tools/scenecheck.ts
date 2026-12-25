// The whole story (acts 1-4 and the silly side quests) played with random choices, reading every text on the way: cards,
// options, films, scenes before and after fights. Reports broken text (undefined, NaN, double
// spaces), cards never reached, scenes shown twice, forced cards with no way out.
// run.sh scenecheck [runs] [dump] (dump = print every distinct text, by card)
// EN=1: every text also goes through the translator; prints what has no English (EN=dump: all pairs)
import './english';
import { tr } from '../src/i18n';
import { newCareer, nextDay, rating, type Career } from '../src/career';
import { actCard, actChoose, actFightDone, actSeen, actFilm, actCheck } from '../src/acts';
import { act1Notes, openNote, act1Pay, callDue, callDone, callScene, type A1Fight } from '../src/act1';
import { act2Fee } from '../src/act2';
import { act3Buttons, act3Act, act3BrFight, act3Sides } from '../src/act3';
import { act5Buttons, act5Act, cargo } from '../src/act5';
import { act4Buttons, act4Act, act4BrFight, townList } from '../src/act4';
import { memeOpen, memeSides } from '../src/memes';
import { brCount } from '../src/bracket';
import { ambushFight, ambushDone, ladder } from '../src/clubs';
import { kidBond, gusSum, gusLedger } from '../src/memory';
import type { SceneSpec } from '../src/cutscenes';
const RUNS = Number(process.argv[2] ?? 60);
const DUMP = process.argv[3] === 'dump';
const seen: Record<string, number> = {};
const texts = new Map<string, Set<string>>();
const bad = new Set<string>();
/** Pace: what the story brought by itself each day (not the notes and side lines he opened). */
const pace: { run: number; day: number; act: number; ids: string[] }[] = [];
const days: Record<number, number> = {};
let RUN = 0;
const ends: Record<string, number> = {};
let locks = 0;
const gusEnds: Record<string, number> = {};
const gusSums: number[] = [];
const plays: Record<string, { n: number; fight: number }> = {};
const outs: Record<string, number> = {};
const sums: [number, number][] = [];
const bonds: number[] = [];
const own: Record<string, number> = {};
// ACT5=1: the act that is still closed for the player.
if (process.env.ACT5) (globalThis as { __act5?: boolean }).__act5 = true;
const LAST = process.env.ACT5 ? 5 : 4;
const act5s: string[] = [];
const act4s: { e: string; wins: number; m: number; memes: number; leak: number; eve: number }[] = [];

const pairs = new Map<string, string>();
const en = (t: string) => {
  for (const x of t.split(/<[^>]*>/)) if (/[а-яё]/i.test(x) && !pairs.has(x)) pairs.set(x, tr(x));
};
function text(at: string, t: string, quiet = false): void {
  if (process.env.EN) {
    const m = /^\[([^\]]+)\] ([\s\S]*)$/.exec(t) ?? /^> ([\s\S]*?)(?: \| ([\s\S]*))?$/.exec(t) ?? /^(.+) \|\| (.+)$/.exec(t);
    for (const x of m ? m.slice(1) : [t]) if (x) en(x);
  }
  if (/undefined|NaN|null|\[object|\$\{|\.\.(?!\.)|  | \.|«»|\$-/.test(t) || (!t && !quiet)) bad.add(`${at}: ${t || '(пусто)'}`);
  if (!texts.has(at)) texts.set(at, new Set());
  texts.get(at)!.add(t);
}
function film(at: string, s: SceneSpec | null | undefined): void {
  for (let x = s ?? undefined; x; x = x.next) {
    if (!x.map) bad.add(`${at}: no map`);
    if (!x.lines.length) bad.add(`${at}: empty film`);
    for (const l of x.lines) {
      const name = l.name ?? (l.who === 0 ? x.a.name : l.who === 1 ? x.b.name : l.who === 2 ? x.names?.extra : l.who === 'tv' ? x.names?.tv : '—');
      if (!name) bad.add(`${at}: a line with no speaker: ${l.text}`);
      if (l.who === 1 && x.hide?.[1]) bad.add(`${at}: a hidden man speaks: ${l.text}`);
      if (l.who === 2 && !x.extra && !l.name) bad.add(`${at}: no third man: ${l.text}`);
      if (/1$|group/.test(l.shot) && x.hide?.[1]) bad.add(`${at}: camera on a hidden man: ${l.text}`);
      text(at, `[${name}] ${l.text}`, true);
      if (!l.text && !(l.dur && l.who === null)) bad.add(`${at}: empty line`);
    }
  }
}
function fight(c: Career, at: string, ft: A1Fight | undefined): void {
  if (!ft) return;
  const f = ft.who ?? c.roster[0];
  text(at, ft.title);
  if (ft.note) text(at, ft.note);
  film(`${at} до боя`, ft.pre);
  // WIN=1: ours wins nearly everything, so the last scenes of act 3 get read too.
  const won = Math.random() < (process.env.WIN ? 0.94 : 1 / (1 + Math.exp((rating(ft.opp) - rating(f)) / 8)));
  const res = actFightDone(c, f, ft, { won, ko: Math.random() < 0.6, reason: 'нокаут', trauma: 0, body: 0, broken: 0 } as never);
  for (const l of res.lines) text(at, l);
  film(`${at} после боя`, res.scene);
}
function cards(c: Career): void {
  for (let k = 0; k < 16; k++) {
    if (ambushFight(c)) {
      ambushDone(c, c.roster[0], true);
      continue;
    }
    const card = actCard(c);
    if (!card) return;
    const act = c.memes?.pending === card.id ? 0 : c.act5 && !c.act5.done.includes('end') ? 5 : c.act4 && !c.act4.done.includes('end') ? 4 : c.act3 && !c.act3.done.includes('end') ? 3 : c.act2 && !c.act2.done.includes('end') ? 2 : 1;
    const at = `${act}:${card.id}`;
    seen[at] = (seen[at] ?? 0) + 1;
    const own = card.play || c.act3?.flags.sideOpen || (act === 1 && /^(tp|v|j|w|r|s7)/.test(card.id));
    if (!own && act && !card.id.startsWith('r_')) {
      const last = pace[pace.length - 1];
      if (last && last.run === RUN && last.day === c.day && last.act === act) last.ids.push(card.id);
      else pace.push({ run: RUN, day: c.day, act, ids: [card.id] });
    }
    text(at, `${card.title} || ${card.who}`);
    text(at, card.text);
    for (const x of card.sum ?? []) text(`${at} итоги`, x);
    if (card.sum) sums.push([act, card.sum.length]);
    if (card.film) {
      const s = actFilm(c);
      if (!s) bad.add(`${at}: card says film, none there`);
      film(at, s);
      actSeen(c);
    }
    const all = actCard(c)!.opts;
    for (const o of all) text(at, `> ${o.label}${o.no ? ` | ${o.no}` : ''}`);
    const opts = all.filter((o) => !o.no);
    if (!opts.length) {
      if (card.forced) locks++;
      return;
    }
    const o = card.play?.time && Math.random() < 0.15 ? { id: 'late' } : opts[Math.floor(Math.random() * opts.length)];
    const pl = c.play && card.play ? { ...c.play } : null;
    if (card.play?.say) text(at, card.play.say);
    const r = actChoose(c, o.id);
    // A play stays on its card: the same day may show it several times.
    if (pl && !c.play) {
      const w = (plays[pl.id] ??= { n: 0, fight: 0 });
      w.n++;
      if (r.fight) w.fight++;
      for (const l of r.lines) outs[`${pl.id}: ${l.slice(0, 40)}`] = (outs[`${pl.id}: ${l.slice(0, 40)}`] ?? 0) + 1;
    }
    for (const l of r.lines) text(at, l);
    fight(c, at, r.fight);
  }
}
for (let run = 0; run < RUNS; run++) {
  RUN = run;
  const c = newCareer();
  const strong = run % 3 !== 0;
  for (let d = 0; d < (LAST === 5 ? 520 : 430) && !(LAST === 5 ? c.act5?.ending && c.act5.done.includes('end') : c.act4?.ending && c.act4.done.includes('end')); d++) {
    c.incidents = [];
    const an = c.act5 ? 5 : c.act4 ? 4 : c.act3 ? 3 : c.act2 && !c.act2.done.includes('end') ? 2 : !c.act1?.ending ? 1 : 0;
    days[an] = (days[an] ?? 0) + 1;
    if (strong) for (const f of c.roster) for (const k of Object.keys(f.stats) as (keyof typeof f.stats)[]) f.stats[k] = f.caps[k];
    if (c.act1?.ending) ladder(c).stage = Math.max(ladder(c).stage, 2);
    if (c.act1) c.act1.flags.job_site = c.act1.flags.job_market = 3;
    if (callDue(c)) {
      film('звонок', callScene(c));
      callDone(c);
    }
    actCheck(c);
    cards(c);
    const nt = act1Notes(c);
    if (nt.length && Math.random() < 0.3 && !openNote(c, nt[0].id)) cards(c);
    if (c.act3) {
      for (const w of ['bk', 'ch'] as const) {
        const br = c.act3[w];
        if (!br) continue;
        for (let k = 0; k < 3; k++) {
          brCount(c, br);
          fight(c, `3:${w}`, act3BrFight(c, w) ?? undefined);
        }
      }
      cards(c);
      const b = act3Buttons(c).filter((x) => !x.no && !x.id.startsWith('br_') && x.id !== 'sides');
      if (b.length && Math.random() < 0.7) {
        const r = act3Act(c, b[Math.floor(Math.random() * b.length)].id);
        for (const l of r.lines) text('3:кнопки', l);
        fight(c, '3:кнопки', r.fight);
      }
      const sd = act3Sides(c).filter((x) => !x.no);
      if (sd.length && Math.random() < 0.4) {
        const r = act3Act(c, sd[Math.floor(Math.random() * sd.length)].id);
        for (const l of r.lines) text('3:дела', l);
      }
      cards(c);
    }
    if (c.act4) {
      const br = c.act4.ch;
      if (br) for (let k = 0; k < 3; k++) {
        brCount(c, br);
        const ft = act4BrFight(c);
        fight(c, `4:чемпионат`, ft ?? undefined);
        cards(c);
      }
      for (const x of act4Buttons(c)) text('4:кнопки', `> ${x.label}${x.no ? ` | ${x.no}` : ''}`);
      const tr4 = townList(c).filter((x) => !x.no);
      if (tr4.length && Math.random() < 0.6) {
        const t = tr4[Math.floor(Math.random() * tr4.length)];
        text('4:поезд', t.name), text('4:поезд', t.what), text('4:поезд', t.opp.name);
        for (const l of act4Act(c, `go_${t.id}`).lines) text('4:поезд', l);
        cards(c);
      }
    }
    if (c.act5) {
      for (const x of act5Buttons(c)) text('5:кнопки', `> ${x.label}${x.no ? ` | ${x.no}` : ''}`);
      for (const x of cargo(c).names) text('5:груз', x);
      if (act5Buttons(c).some((x) => !x.no) && Math.random() < 0.6) {
        for (const l of act5Act(c, 'lift').lines) text('5:лифт', l);
        cards(c);
      }
    }
    if (c.act2 && !actCard(c) && Math.random() < 0.3) {
      const ms = memeSides(c).filter((x) => !x.no);
      for (const x of ms) text('0:дела', x.label);
      if (ms.length && !memeOpen(c, ms[Math.floor(Math.random() * ms.length)].id)) cards(c);
    }
    if (Math.random() < 0.3) act1Pay(c, 100);
    if (c.act2 && Math.random() < 0.3) act2Fee(c);
    c.money += 90;
    for (const f of c.roster) {
      if (f.busyUntil < c.day + 100) f.busyUntil = Math.min(f.busyUntil, c.day + 1);
      f.energy = 100;
    }
    nextDay(c, true);
  }
  if (process.env.EN) {
    for (const x of c.log) en(typeof x === 'string' ? x : (x as { text: string }).text);
    for (const x of c.world ?? []) (en(x.name), en(x.story));
  }
  const e = `${c.act1?.ending}/${c.act2?.ending}/${c.act3?.ending ?? '-'}/${c.act4?.ending ?? '-'}`;
  if (c.act5) act5s.push([c.act5.ending ?? 'НЕ КОНЧИЛСЯ', c.act5.wins, `сил ${c.act5.powers.length}`, `груз ${cargo(c).n}`, `дней ${c.day - c.act5.start}`, c.act5.flags.name ? 'имя' : '-'].join('/'));
  if (c.act4) act4s.push({ e: c.act4.ending ?? 'НЕ КОНЧИЛСЯ', wins: c.act4.wins, m: c.act4.m ? c.act4.m - c.act4.start + 1 : 0, memes: c.memes?.done.length ?? 0, leak: c.act4.flags.leak, eve: c.act4.flags.eveBy ?? 0 });
  ends[e] = (ends[e] ?? 0) + 1;
  bonds.push(kidBond(c));
  const gk = c.act3?.done.includes('g3') ? Object.keys(c.act3.flags).filter((k) => /^gus(Side|Safe|Tea|Gone|Caught)$/.test(k) && c.act3!.flags[k]).join('+') : 'no g3';
  gusEnds[gk] = (gusEnds[gk] ?? 0) + 1;
  gusSums.push(gusSum(c));
  for (const x of gusLedger(c)) text('гусь', x.text);
  const o = `${c.own?.why}:${c.own?.step}${c.own?.hall ? ' in the hall' : ''}`;
  own[o] = (own[o] ?? 0) + 1;
}
console.log('endings', ends, 'softlocks', locks);
console.log('cards seen', Object.entries(seen).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, n]) => `${k}×${n}`).join(' '));
console.log('act 4', act4s.map((x) => Object.values(x).join('/')).join('  '), '(end/towns/draw day/memes/who sold/eve)');
if (LAST === 5) console.log('act 5', act5s.join('  '));
for (const act of LAST === 5 ? [1, 2, 3, 4, 5] : [1, 2, 3, 4]) {
  const d = pace.filter((x) => x.act === act);
  const gaps = d.slice(1).flatMap((x, i) => (x.run === d[i].run ? [x.day - d[i].day] : []));
  const combos: Record<string, number> = {};
  for (const x of d) if (x.ids.length > 1) combos[x.ids.join('+')] = (combos[x.ids.join('+')] ?? 0) + 1;
  console.log(`act ${act}: ${(days[act] / RUNS).toFixed(0)} days, story on ${(d.length / RUNS).toFixed(1)} of them, gap ${(gaps.reduce((x, y) => x + y, 0) / gaps.length).toFixed(1)}, next day ${gaps.filter((g) => g === 1).length}/${gaps.length}, several a day: ${Object.entries(combos).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, n]) => `${k}×${n}`).join(' ')}`);
}
console.log('plays', plays);
console.log('Гусь', gusEnds, gusSums.sort((x, y) => x - y).join(' '));
if (DUMP) console.log(outs);
console.log('summary lines (least per act)', (LAST === 5 ? [1, 2, 3, 4, 5] : [1, 2, 3, 4]).map((n) => Math.min(...sums.filter((x) => x[0] === n).map((x) => x[1]))).join(' '), '| Тимоха bond', bonds.sort((x, y) => x - y).join(' '), '| own', own);
console.log(`broken texts: ${bad.size}`);
for (const b of [...bad].slice(0, 60)) console.log('  ', b);
if (DUMP) for (const [k, t] of [...texts].sort(([x], [y]) => (x < y ? -1 : 1))) console.log(`\n### ${k}\n${[...t].join('\n')}`);

if (process.env.EN) {
  const miss = [...(globalThis as unknown as { __i18nMissing: Set<string> }).__i18nMissing];
  console.log(`English: ${pairs.size} texts, ${miss.length} with something untranslated`);
  for (const m of miss.slice(0, 400)) console.log('  ', m, '\n      =>', tr(m));
  if (process.env.EN === 'dump') for (const [a, b] of pairs) console.log(`${a}\n   ${b}`);
}
