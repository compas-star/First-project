// Act 3 of the main story: «Город» (screenplay = doc tab «Сценарий. Акт 3: Город»). About 100
// days: make a name on the «Городской ринг» (nobody knows of the city championship yet), then
// the poster and 45 days to the championship's final. A story scene at most every 5 days
// (user: let the player play, not watch); fights are the game in between. Тимоха's line is the
// heart of it: the manager's choices quietly add up (`risk`) and decide what Мясник does to him.
// Rich old saves (user: $9000 from before act 3 existed) are robbed in the first days and the
// act starts over, after a flashback of acts 1-2 played as an old tape.
import {
  makeFighter, short, save, classOf, rating, MAX_ROSTER,
  type Career, type CareerFighter, type FightResult, type Tier,
  storyNote,
} from './career';
import { addMood } from './life';
import { story, main, heavy, npc, place, levelOf, giant, retune } from './story';
import { MAP_BY_ID } from './maps';
import { TV } from './arena';
import { partsLeft, storyToll, cannot, DOW, energyOf } from './city';
import { ladder } from './clubs';
import { waited, kid, gus, kirpich, shatun, scar as scarOf, P, homeMap, type A1Fight, type Act1Card } from './act1';
import type { FighterParams } from './config';
import { kidBond, kidCold, kidFeel, kidNotes, kidRemember, kidWrite, decisions } from './memory';
import { GUS_CARDS, gusWeek, gusNote, gusHall, gusLast } from './gus';
import { gusSum } from './memory';
import { OWN_CARDS, ownDue, ownInHall, ownLast } from './own';
import { makeBracket, brMine, brPerson, brDecide, brDay, brTonight, type Bracket } from './bracket';
import type { SceneSpec, SceneLine } from './cutscenes';

export type Ending3 = 'city' | 'final' | 'sold';

export interface Act3 {
  v: 1;
  /** Career day of the act's day 1; 0 while the prologue (the robbery) is still ahead. */
  start: number;
  /** Career day of the robbery (rich saves), 0 = none. */
  rob: number;
  done: string[];
  seen: string[];
  pending: string | null;
  flags: Record<string, number>;
  /** Wins and losses on the «Городской ринг». */
  wins: number;
  losses: number;
  /** The next man of the city ring (kept so the preview and the fight agree). */
  opp?: CareerFighter;
  /** How much power over Тимоха the manager has handed Бархат (hidden), and why. */
  risk: number;
  why: string[];
  /** Career day of the poster (the city championship announced), 0 = not yet. */
  m: number;
  ending?: Ending3;
  /** Кубок Бархата and the city championship. */
  bk?: Bracket;
  ch?: Bracket;
}

/** Days between two story scenes (user: something every 5-6 days, not every other day). */
export const GAP3 = 5;
/** A rich save is robbed down to this (his stash behind the pipe). */
export const STASH = 300;
export const ROB_OVER = 2000;
/** Кубок Бархата: fee and prizes; the city championship's prize. */
export const BK_FEE = 200;
export const BK_PRIZE = [3000, 1000];
export const CH_PRIZE = 8000;
/** Days from the poster to the championship's final; the poster comes no sooner than this act day. */
export const COUNTDOWN = 45;
export const POSTER_AT = 45;
export const POSTER_LATEST = 60;

export const act3 = (c: Career): Act3 | null => c.act3 ?? null;
const did = (a: Act3, id: string) => a.done.includes(id);
/** The act's own day (1 = the first city day: after the robbery, after the sewer). */
const ad = (c: Career, a: Act3) => (a.start && !a.flags.sewer ? c.day - (a.flags.cityDay ?? a.start) + 1 : 0);
const week = (day: number) => Math.floor((day - 1) / 7);
const FRI = 4;
const nextSat = (day: number) => day + ((5 - DOW(day) + 7) % 7);

export const act3Active = (c: Career) => !!c.act3 && !(c.act3.ending && c.act3.done.includes('end'));
/** Wins needed on the city ring: five (seven without Бархат's contract). */
export const need = (a: Act3) => 5 + (a.flags.solo ? 2 : 0);
/** The championship's final (a Saturday), once the poster is up. */
export const finalDay = (a: Act3) => (a.m ? nextSat(a.m + COUNTDOWN) : 0);

/** Begins the act once act 2 is over and its last card closed. */
export function ensureAct3(c: Career): string[] {
  const a2 = c.act2;
  if (c.act3 || !a2?.ending || !a2.done.includes('end')) return [];
  const rich = c.money > ROB_OVER;
  c.act3 = {
    v: 1, start: rich ? 0 : c.day, rob: rich ? c.day + 5 + Math.floor(Math.random() * 6) : 0,
    done: [], seen: [], pending: null, flags: {}, wins: 0, losses: 0, risk: 0, why: [], m: 0,
  };
  if (!rich) begin(c, c.act3);
  ladder(c);
  save(c);
  return ['🎬 Начинается акт 3: «Город»'];
}

/** Day 1 of the city: from the sewer the way up comes first. */
function begin(c: Career, a: Act3): void {
  a.start = c.day;
  if (inSewer(c)) a.flags.sewer = 1;
  else a.flags.cityDay = c.day;
}

const inSewer = (c: Career) => !!c.act2?.flags.sewer;

// ---------- People ----------

function barkhat(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a3barkhat', () => {
    const m = heavy(f, 0.0, 'Бархат «Промоутер» Бархатов', 'boxing', 'barkhat');
    m.height = 1.8;
    m.weight = 92;
    return m;
  }, f);
}
export function stal(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a2stal', () => heavy(f, 0.08, 'Сталь «Наследник» Железнов', 'muaythai', 'nakmuay'), f);
}
export function lis(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a2lis', () => heavy(f, -0.1, 'Лис «Букмекер» Лисин', 'street', 'clerk'), f);
}
export function nik(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a2nik', () => {
    const m = heavy(f, -0.04, 'Николаич «Старая школа» Орлов', 'boxing', 'sovboxer');
    m.weight = 78;
    return m;
  }, f);
}
function robber(c: Career, f: CareerFighter, n: number): CareerFighter {
  return npc(c, story(c), `a3rob${n}`, () => heavy(f, 0.02, n ? 'Капюшон «Второй»' : 'Капюшон «Первый»', 'street', 'velvet'), f);
}
/** The city gangs' men, as they are in the clubs (the same men in the cups). */
const club = (c: Career, id: string) => ladder(c).clubs.find((k) => k.id === id)!;
export const butcher = (c: Career) => club(c, 'velvet').members.find((m) => m.id === club(c, 'velvet').leader) ?? club(c, 'velvet').members[0];
/** Тимоха: the one in the team if he is there, else the boy of the story. */
export function timokha(c: Career): CareerFighter {
  return c.roster.find((x) => x.name.includes('Тимоха')) ?? kid(c);
}
const kidIn = (c: Career) => c.roster.some((x) => x.name.includes('Тимоха'));

/** Home in a scene: the basement, the yard, or the sewer. */
const home = homeMap;
const beltHome = (c: Career) => c.act1?.ending === 'ours';
/** What the story gives ours in the ring: Тимоха as cutman = more wind between rounds. */
const corner = (a: Act3) => (p: FighterParams) => {
  if (a.flags.cutman) p.cardio = (p.cardio ?? 1) * 1.08;
};
const cityRing: Tier = { ...place('ring', 3), name: 'Городской ринг' };

// ---------- Scenes: the prologue (robbery and flashback) ----------

function robberyScene(c: Career, f: CareerFighter): SceneSpec {
  const r1 = robber(c, f, 0);
  const morning = morningScene(c, f);
  return {
    map: MAP_BY_ID.alley, a: P(f, 0), b: P(r1, 1), dist: 3.4, extra: { p: P(robber(c, f, 1), 1), side: -0.8 }, names: { extra: 'Капюшон' },
    lines: [
      { who: null, text: 'Ночь. Дождь. Короткая дорога домой — через подворотню', shot: 'over0', act: (s) => (s.scene!.dist = 2.2) },
      { who: null, text: 'Сзади шаги. Впереди тоже', shot: 'low' },
      { who: 1, text: 'Чемпион, да? Слышали, слышали. При деньгах, говорят.', shot: 'over1' },
      { who: 0, text: 'Проходи мимо.', shot: 'over0' },
      { who: 1, text: 'Так мы и проходим. Просто не с пустыми руками.', shot: 'close1' },
      { who: null, text: 'Удар трубой по затылку', shot: 'close0', dur: 1.6, act: (s) => s.knockDown(s.fighters[0], 'удар сзади', 'timber', 'l') },
      { who: 2, name: 'Голос сверху', text: 'Всё забирай. И цепь сними.', shot: 'low' },
      { who: 2, name: 'Голос сверху', text: 'Хватит. Он нам ещё пригодится.', shot: 'low' },
      { who: null, text: 'Темно', shot: 'low', dur: 1.4 },
    ],
    next: flashback(c, f, morning),
  };
}

/** Acts 1-2 as the fighter lies in the rain: short worn-tape scenes of what this save lived through. */
function flashback(c: Career, f: CareerFighter, after: SceneSpec): SceneSpec {
  const a1 = c.act1;
  const a2 = c.act2;
  const segs: SceneSpec[] = [];
  const me = P(f, 0);
  const alone = (map: SceneSpec['map'], lines: SceneLine[], extra: Partial<SceneSpec> = {}): SceneSpec => ({ map, a: me, b: P(f, 1), dist: 2.4, hide: [false, true], lines, vhs: true, ...extra });
  segs.push(alone(MAP_BY_ID.basement, [
    { who: null, text: 'Подвал. Старый телевизор', shot: 'wide', act: () => (TV.on = true) },
    { who: 'tv', text: 'Ключи теперь твои, малой. Мешок, пояс, долги. Больше у меня ничего нет.', shot: 'tv' },
  ], { names: { tv: 'Михалыч' } }));
  if (a1?.ending === 'ours')
    segs.push({
      map: MAP_BY_ID.basement, a: me, b: P(gus(c, f), 1), dist: 1.6, vhs: true, extra: { p: P(kirpich(c, f), 1) }, names: { extra: 'Кирпич' },
      start: (s) => s.knockDown(s.fighters[1], 'нокаут', 'back', 'r'),
      lines: [{ who: null, text: 'Тридцатое. Гусь на полу. Подвал остался твоим', shot: 'wide' }],
    });
  else if (a1?.ending === 'lost')
    segs.push(alone(MAP_BY_ID.alley, [{ who: null, text: 'Тридцатое. Ключи ушли Гусю. Тренировался во дворе, под дождём', shot: 'wide' }]));
  else if (a1?.ending === 'deal')
    segs.push(alone(MAP_BY_ID.basement, [{ who: null, text: 'Сделка со Шрамом. Пояс Михалыча ушёл на чужую стену', shot: 'wide' }]));
  if (a1?.flags.bkJoin || a1?.flags.bkRespect || a1?.flags.bkWar)
    segs.push({
      map: MAP_BY_ID.alley, a: me, b: P(shatun(c, f), 1), dist: 1.8, vhs: true,
      lines: [{
        who: null, shot: 'over1',
        text: a1.flags.bkJoin ? 'Жилет «Железных коней». Шатун хлопает по плечу: «Ты наш»' : a1.flags.bkRespect ? 'Дуэль с Шатуном. Он протягивает руку: «Уважаю»' : 'Война с «Конями». Фары в глаза, рёв моторов',
      }],
    });
  if ((ladder(c).cupWins ?? 0) > 0)
    segs.push({
      map: MAP_BY_ID.bar, a: me, b: P(f, 1), dist: 2.4, hide: [false, true], vhs: true,
      start: (s) => s.startAction(s.fighters[0], 'victory', { dur: 1e9 }),
      lines: [{ who: null, text: 'Кубок «Подковы». Первый пояс', shot: 'orbit0', act: (_s, fx) => fx.belt(0) }],
    });
  const friends = [kidIn(c) ? 'Тимоха' : '', a2?.flags.mentor ? 'Николаич' : '', a2?.flags.desHelp || (a2 && did2(c, 'd1') && !a2.flags.desCold) ? '«Десант»' : '', a2?.flags.chemOut ? '«Химики» ушли из района' : ''].filter(Boolean);
  if (friends.length)
    segs.push({
      map: MAP_BY_ID.basement, a: me, b: P(timokha(c), 1), dist: 2.2, vhs: true, hide: [false, !kidIn(c)],
      ...(a2?.flags.mentor ? { extra: { p: P(nik(c, f), 1) } } : {}),
      lines: [{ who: null, text: friends.join('. ') + '.', shot: 'wide' }],
    });
  if (a2?.ending)
    segs.push({
      map: MAP_BY_ID.ring, a: me, b: P(stal(c, f), 1), dist: 1.6, vhs: true,
      start: (s) => {
        const [w, l] = a2.ending === 'champ' ? [0, 1] : [1, 0];
        s.knockDown(s.fighters[l], 'нокаут', 'back', 'l');
        s.startAction(s.fighters[w], 'victory', { dur: 1e9 });
      },
      lines: [{ who: null, text: a2.ending === 'champ' ? 'Финал района. Сталь на полу. Пояс района твой' : 'Финал района. «Подвальный — он и есть подвальный». Канализация', shot: 'wide' }],
    });
  segs.push(alone(MAP_BY_ID.basement, [
    { who: 'tv', text: 'Упал — встань. Всё остальное ерунда.', shot: 'tv', act: () => (TV.on = true) },
  ], { names: { tv: 'Михалыч' } }));
  for (let i = 0; i < segs.length; i++) segs[i].next = segs[i + 1] ?? after;
  return segs[0];
}
const did2 = (c: Career, id: string) => !!c.act2?.done.includes(id);

function morningScene(c: Career, f: CareerFighter): SceneSpec {
  const k = timokha(c);
  return {
    map: home(c), a: P(f, 0), b: P(k, 1), dist: 2.2,
    lines: [
      { who: null, text: 'Утро. Голова гудит', shot: 'wide' },
      { who: 1, text: 'Очнулся! Тебя дворник нашёл. Двое суток лежал.', shot: 'over1' },
      { who: 0, text: 'Деньги?', shot: 'over0' },
      { who: 1, text: c.act2?.ending === 'champ' ? 'Всё вынесли. Цепь, пояс района… всё.' : 'Всё вынесли. Цепь, деньги… всё.', shot: 'close1' },
      { who: null, text: 'Только коробку с кассетами не тронули: кому они нужны', shot: 'low' },
      { who: null, text: 'Тайник за трубой. Старая заначка: $300', shot: 'close0' },
      { who: 0, text: 'Ну что. Сначала.', shot: 'close0' },
    ],
  };
}

// ---------- Scenes of chapter 1 ----------

function barkhatScene(c: Career, f: CareerFighter, a: Act3): SceneSpec {
  const lines: SceneLine[] = [
    { who: null, text: '«Подкова». В дверь входит человек в бордовом бархатном пиджаке', shot: 'wide', act: (s) => (s.scene!.dist = 1.8) },
    { who: 1, text: 'Аркадий Бархатов. Можно просто Бархат. Я вожу бои в городе.', shot: 'over1' },
  ];
  if (a.flags.robbed) lines.push({ who: 1, text: 'Слышал, тебя обнесли. Бывает. Голодные дерутся лучше.', shot: 'close1' });
  else if (a.flags.wasSewer) lines.push({ who: 1, text: 'Люблю истории про тех, кто поднялся со дна. Их хорошо продавать.', shot: 'close1' });
  lines.push(
    { who: 1, text: 'Район — это деревня. Город платит настоящие деньги. «Городской ринг», по пятницам.', shot: 'over1' },
    { who: null, text: 'За его спиной молча жуёт жвачку громадный тип. Мясник', shot: 'group' },
    { who: 1, text: 'Подпиши — и я сделаю тебе имя. За скромные сорок процентов.', shot: 'close1' },
    ...(c.act2?.ending === 'champ' ? [{ who: 0 as const, text: 'Меня про вас предупреждали.', shot: 'over0' as const }, { who: 1 as const, text: 'Железнов? Он предупреждает всех. А потом все подписывают.', shot: 'over1' as const }] : []),
    { who: null, text: 'Что ответить?', shot: 'close0', dur: 2 },
  );
  return { map: MAP_BY_ID.bar, a: P(f, 0), b: P(barkhat(c, f), 1), dist: 2.8, extra: { p: P(butcher(c), 1) }, names: { extra: 'Мясник' }, lines };
}

function kidScene(c: Career, f: CareerFighter, lines: SceneLine[], map = home(c)): SceneSpec {
  return { map, a: P(f, 0), b: P(timokha(c), 1), dist: 2.2, lines };
}

/** The first ring fight with Тимоха in the corner (a funny scene: the bucket and the towel). */
function cornerScene(c: Career, f: CareerFighter, opp: CareerFighter): SceneSpec {
  return {
    map: MAP_BY_ID.ring, a: P(f, 0), b: P(opp, 1), dist: 3,
    lines: [
      { who: null, text: '«Городской ринг». Настоящие канаты, настоящий свет', shot: 'wide', act: (s) => (s.scene!.dist = 2.4) },
      { who: 2, name: 'Тимоха', text: 'Так. Вода, полотенце, капа… где капа? А, она у меня во рту.', shot: 'close0' },
      { who: 2, name: 'Тимоха', text: 'Если что — я кидаю ведро! То есть полотенце. Не ведро!', shot: 'close0' },
      { who: 0, text: 'Тимоха. Просто стой рядом.', shot: 'close0' },
    ],
  };
}

// ---------- Fights ----------

/** The next man on the city ring: a city gang's man about our level, a bit better each win. */
export function ringOpp(c: Career, a: Act3, f: CareerFighter): CareerFighter {
  if (a.opp) return a.opp;
  const step = [-3, -1, 1, 2, 3, 4, 5, 6][Math.min(7, a.wins)];
  const want = rating(f) + step + (a.flags.gift === 1 ? -9 : 0) + (a.flags.hard === 1 ? 4 : 0);
  const beaten = new Set(Object.keys(a.flags).filter((k) => k.startsWith('beat_')).map((k) => k.slice(5)));
  const pool = ladder(c).clubs.filter((k) => k.stage === 3).flatMap((k) => k.members.filter((m) => m.id !== k.leader && !beaten.has(m.id)));
  const near = pool.filter((m) => Math.abs(rating(m) - want) < 6).sort((x, y) => Math.abs(rating(x) - want) - Math.abs(rating(y) - want));
  let m = near[0];
  if (!m) {
    m = makeFighter(Math.max(0.02, Math.min(1, (want - 17) / 67)), 0.5, classOf(f));
    m.story = `${m.story} Дерётся на «Городском ринге».`;
  }
  a.opp = m;
  return m;
}

const purse = (a: Act3) => Math.round([500, 600, 700, 800, 900, 1000, 1000, 1000][Math.min(7, a.wins)] * (1 - (a.flags.cut ?? 0) / 100));

function ringFight(c: Career, a: Act3, f: CareerFighter, midweek: boolean): A1Fight {
  const gift = a.flags.gift === 1;
  let opp = ringOpp(c, a, f);
  // Лис's gift: the man is paid to lie down (slow, soft, no will to win).
  if (gift) {
    opp = JSON.parse(JSON.stringify(opp)) as CareerFighter;
    for (const k of Object.keys(opp.stats) as (keyof CareerFighter['stats'])[]) opp.stats[k] *= k === 'skill' || k === 'evasion' ? 0.4 : 0.7;
    opp.aggression = 0.05;
  }
  let pre: SceneSpec | undefined;
  if (a.flags.kidCorner === 1 && !a.flags.cornerSeen) pre = cornerScene(c, f, opp);
  else if (gift)
    pre = { map: MAP_BY_ID.ring, a: P(f, 0), b: P(opp, 1), dist: 2.4, lines: [
      { who: null, text: 'Соперник не смотрит в глаза. В первом ряду Лис машет рукой', shot: 'over1' },
    ] };
  return {
    opp, tier: cityRing, pre, boost: corner(a),
    title: `Городской ринг${midweek ? ' (вызов)' : ''}: ${short(f)} против ${short(opp)}`,
    after: (c2, f2, r) => {
      a.opp = undefined;
      if (pre && a.flags.kidCorner === 1) a.flags.cornerSeen = 1;
      if (gift) {
        a.flags.gift = 2;
        a.flags.giftDay = c2.day;
      }
      a.flags.hard = 0;
      const pay = r.won ? purse(a) : Math.round(100 * (1 - (a.flags.cut ?? 0) / 100));
      c2.money += pay;
      if (r.won) {
        a.wins++;
        a.flags[`beat_${opp.id}`] = 1;
        f2.record.w++;
        f2.fame += 2;
        addMood(f2, 8);
        const left = need(a) - a.wins;
        return { lines: [`Победа на Городском ринге над ${short(opp)}: +$${pay}${a.flags.cut ? ` (Бархат взял ${a.flags.cut}%)` : ''}. ${left > 0 ? `До имени в городе — ещё ${left}` : 'Город знает твоё имя'}`] };
      }
      a.losses++;
      f2.record.l++;
      addMood(f2, -8);
      return { lines: [`Поражение от ${short(opp)}. За выход +$${pay}. Следующая пятница — новый шанс`] };
    },
  };
}

/** «Подземка»: fights in the old metro tunnel, the way out of the sewer. */
function underFight(c: Career, a: Act3, f: CareerFighter): A1Fight {
  const opp = makeFighter(Math.max(0.02, levelOf(f) - 0.02), 0.5, classOf(f));
  opp.story = `${opp.story} Дерётся в «Подземке».`;
  return {
    opp, tier: { ...place('basement', 0), name: '«Подземка»' }, title: `«Подземка»: ${short(f)} против ${short(opp)}`,
    pre: { map: MAP_BY_ID.basement, a: P(f, 0), b: P(opp, 1), dist: 3, lines: [{ who: null, text: 'Старый тоннель метро. Фонари на рельсах, ставки на ящиках', shot: 'low' }] },
    after: (c2, f2, r) => {
      a.flags.underDay = c2.day;
      if (r.won) {
        a.flags.under = (a.flags.under ?? 0) + 1;
        c2.money += 150;
        f2.fame += 1;
        return { lines: [`«Подземка»: победа, +$150. ${a.flags.under >= 2 ? 'Про тебя заговорили наверху' : 'Ещё одна — и про тебя заговорят наверху'}`] };
      }
      return { lines: ['«Подземка»: поражение. Завтра снова'] };
    },
  };
}

/** Тимоха against Мясник: what happens to him depends on the risk (and on whether we were there). */
function kidFight(c: Career, a: Act3): A1Fight {
  const k = timokha(c);
  const opp = butcher(c);
  return {
    opp, who: k, tier: { ...place('ring', 3), name: 'Разогрев «Городского ринга»' }, title: `Разогрев: Тимоха против ${short(opp)}`,
    pre: {
      map: MAP_BY_ID.ring, a: P(k, 0), b: P(opp, 1), dist: 3, extra: { p: P(barkhat(c, main(c)), 1), side: 1.2 }, names: { extra: 'Бархат' },
      lines: [
        { who: null, text: 'Разогрев «Городского ринга». Тимоха против Мясника', shot: 'wide', act: (s) => (s.scene!.dist = 2.2) },
        { who: 0, text: 'Он же… он же в два раза больше меня.', shot: 'close0' },
        { who: 2, text: 'Деньги любят смелых, мальчик.', shot: 'group' },
        ...(a.flags.present ? [{ who: null, text: 'Ты в углу Тимохи. Полотенце в руке', shot: 'low' as const }] : [{ who: null, text: 'Тебя в зале нет', shot: 'low' as const }]),
      ],
    },
    after: (c2, k2, r) => {
      a.done.push('t6');
      const sev = r.won ? 0 : Math.max(0, a.risk - (a.flags.present ? 1 : 0));
      const hurt = r.won ? 1 : sev <= 1 ? 1 : sev <= 3 ? 2 : 3;
      a.flags.kidHurt = hurt;
      a.flags.hospDay = c2.day;
      const days = [0, 7, 21, 9999][hurt];
      k2.busyFrom = c2.day;
      k2.busyUntil = c2.day + days;
      k2.busyWhat = ['', 'сломан нос', 'рука в гипсе', 'разбито колено'][hurt];
      if (r.won) return { lines: ['Тимоха выстоял против Мясника! Сломан нос, но он победил. Зал ревёт'] };
      return { lines: [
        a.flags.present && hurt < 3 ? 'Ты выбросил полотенце. Тимоху избили' : 'Мясник добивал лежачего',
        ['', 'У Тимохи сломан нос. Через неделю в строю', 'У Тимохи сломана рука: три недели в гипсе', 'Колено Тимохи разбито. Врач: «Ходить будет. Драться — никогда»'][hurt],
      ] };
    },
  };
}

// ---------- Cards ----------

interface Opt {
  /** Starts a played scene (play.ts); its end picks a hidden option of this card. */
  play?: string;
  hidden?: boolean;
  id: string;
  label: string;
  no?: (c: Career, a: Act3, f: CareerFighter) => string | null;
  /** `stay`: the card is not done, it can be opened again (a side line put off). */
  run(c: Career, a: Act3, f: CareerFighter): { lines: string[]; fight?: A1Fight; scene?: SceneSpec; stay?: boolean };
}
interface Card {
  id: string;
  title: string;
  who: string;
  when(c: Career, a: Act3): boolean;
  text(c: Career, a: Act3, f: CareerFighter): string;
  scene?(c: Career, f: CareerFighter, a: Act3): SceneSpec;
  /** Cannot be put off (the screen is blocked until it is dealt with). */
  forced?: boolean;
  /** Days to wait since the last scene, if not GAP3 (what must fit before the championship). */
  gap?: number;
  /** Goes on right from the last scene (does not wait the 5 days). */
  follow?: boolean;
  /** A side line's step: opened only from «Дела в городе». */
  side?: boolean;
  opts: Opt[];
}

/** Бархат is after us: his men come in a few days (card 'hn'). */
function hunt(a: Act3, c: Career): void {
  if (a.flags.hunted) return;
  a.flags.hunted = 1;
  a.flags.huntDay = c.day;
}
/** A step toward what Мясник does to Тимоха. */
function risk(a: Act3, n: number, why: string): void {
  a.risk = Math.max(0, a.risk + n);
  if (n > 0) a.why.push(why);
}

const CARDS: Card[] = [
  // --- The prologue of rich saves ---
  {
    id: 'rob', title: 'Подворотня', who: 'Двое в капюшонах',
    when: (c, a) => !!a.rob && c.day >= a.rob,
    forced: true,
    text: () => 'Ночь, дождь. Короткая дорога домой через подворотню. Сзади шаги.',
    scene: (c, f) => robberyScene(c, f),
    opts: [{ id: 'up', label: 'Встать', run: (c, a, f) => {
      const lost = c.money - STASH;
      c.money = STASH;
      a.flags.robbed = 1;
      a.flags.chain = 1;
      f.busyFrom = c.day;
      f.busyUntil = c.day + 2;
      f.busyWhat = 'сотрясение';
      a.rob = 0;
      begin(c, a);
      a.start = c.day + 1;
      if (a.flags.cityDay) a.flags.cityDay = c.day + 1;
      return { lines: [`Ограбили: −$${lost}, цепь${c.act2?.ending === 'champ' ? ' и пояс района' : ''}. Осталась заначка $${STASH}. Сотрясение: 2 дня без тренировок. Акт 3 начинается заново`] };
    } }],
  },
  // --- From the sewer: «Из-под земли» ---
  {
    id: 'u1', title: 'Гусь в тоннеле', who: 'Гусь',
    when: (c, a) => !!a.flags.sewer && !a.rob,
    text: () => 'В канализации светит фонарь. Гусь: «Дожили. Под землёй тоже дерутся — в старом метро. «Подземка», $150 за победу, без раундов».',
    scene: (c, f) => ({
      map: MAP_BY_ID.alley, a: P(f, 0), b: P(gus(c, f), 1), dist: 2.4,
      lines: [
        { who: null, text: 'Канализация. Капает. Луч фонаря', shot: 'low' },
        { who: 1, text: 'Дожили, чемпион. Ну ничего. Под землёй тоже дерутся.', shot: 'over1' },
        { who: 0, text: 'Ты-то тут откуда?', shot: 'over0' },
        { who: 1, text: 'Должников ищу. Хорошие должники всегда живут низко.', shot: 'over1' },
        { who: 1, text: 'Старое метро. «Подземка». Сто пятьдесят за победу, раундов нет. Две победы — и про тебя заговорят наверху.', shot: 'close1' },
      ],
    }),
    opts: [{ id: 'ok', label: 'Пойдём', run: () => ({ lines: ['Открыта «Подземка»: бой раз в день, кнопка на главной. Нужны 2 победы'] }) }],
  },
  {
    id: 'u3', title: 'Наверх', who: 'Тётя Валя',
    when: (c, a) => !!a.flags.sewer && did(a, 'u1') && ((a.flags.under ?? 0) >= 2 || c.day - a.start >= 20),
    follow: true,
    text: () => 'Под крышку люка кто-то просунул записку: «У меня комната над прачечной освободилась. Шрама не боюсь, я Михалыча пережила. Приходи. В.»',
    scene: (_c, f) => ({
      map: MAP_BY_ID.alley, a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true],
      lines: [
        { who: null, text: 'Крышка люка сдвигается. Сверху — свет и запах порошка', shot: 'low' },
        { who: 2, name: 'Тётя Валя', text: 'Вылезай давай. Борщ стынет.', shot: 'close0' },
        { who: 0, text: 'Тёть Валь, Шрам же…', shot: 'close0' },
        { who: 2, name: 'Тётя Валя', text: 'А что Шрам? Я ему в детстве штаны зашивала. Пусть попробует.', shot: 'wide' },
      ],
    }),
    opts: [{ id: 'up', label: 'Наверх', run: (c, a) => {
      if (c.act2) c.act2.flags.sewer = 0;
      a.flags.sewer = 0;
      a.flags.wasSewer = 1;
      a.flags.cityDay = c.day + 1;
      return { lines: ['Выбрался из канализации: комната над прачечной тёти Вали. Район видит в тебе того, кто вернулся'] };
    } }],
  },

  // --- Chapter 1 «Чужой город» ---
  {
    id: 'b1', title: 'Бархатный пиджак', who: 'Бархат',
    when: (c, a) => ad(c, a) >= 1 && !a.flags.sewer,
    text: () => 'В «Подкову» зашёл промоутер Бархат: «Городской ринг» по пятницам, настоящие деньги. Контракт — за 40% гонораров.',
    scene: (c, f, a) => barkhatScene(c, f, a),
    opts: [
      { id: 'sign', label: 'Подписать (40% Бархату)', run: (_c, a) => {
        a.flags.cut = 40;
        return { lines: ['Контракт подписан: 40% гонораров — Бархату. Цель: 5 побед на Городском ринге'] };
      } },
      { id: 'haggle', label: 'Торговаться (25%)', no: (_c, _a, f) => (f.fame < 20 ? 'нужна известность 20' : null), run: (_c, a) => {
        a.flags.cut = 25;
        return { lines: ['Бархат морщится: «Двадцать пять. Ради будущего». Цель: 5 побед на Городском ринге'] };
      } },
      { id: 'solo', label: '«Я сам по себе»', run: (_c, a) => {
        a.flags.solo = 1;
        return { lines: ['Без контракта: деньги все твои, но через отборочные. Цель: 7 побед на Городском ринге'] };
      } },
    ],
  },
  {
    id: 't1', title: 'Возьми меня в город', who: 'Тимоха',
    when: (c, a) => ad(c, a) >= 6,
    text: (c) => `${c.act1?.flags.kidScar && !kidIn(c) ? 'Тимоха ушёл от Шрама и пришёл к тебе. ' : ''}Тимоха собрал сумку: «Возьми меня в город. Буду в углу стоять».`,
    scene: (c, f) => kidScene(c, f, [
      { who: null, text: 'У двери стоит Тимоха с потёртой спортивной сумкой', shot: 'wide' },
      { who: 1, text: 'Возьми меня в город. Я буду в углу стоять. Воду носить. Что угодно.', shot: 'over1' },
      { who: 0, text: 'Там не крыша, Тимоха. Там люди за деньги калечат.', shot: 'over0' },
      { who: 1, text: 'Ну так и ты не один будешь. Ты же меня учил!', shot: 'close1' },
    ]),
    opts: [
      { id: 'take', label: 'Взять в угол', run: (c, a) => {
        a.flags.kidCorner = 1;
        if (!kidIn(c) && c.roster.length < MAX_ROSTER) c.roster.push(kid(c));
        return { lines: ['Тимоха в твоём углу на Городском ринге'] };
      } },
      { id: 'early', label: '«Рано. Качайся»', run: (_c, a) => {
        risk(a, 1, 'Сказал ему: «Рано, качайся»');
        return { lines: ['Тимоха кивает и уходит. Видно — обиделся'] };
      } },
    ],
  },
  {
    id: 's1', title: 'Сталь в баре', who: 'Сталь',
    when: (c, a) => ad(c, a) >= 12,
    text: (c) => (c.act2?.ending === 'champ' ? (c.act2.flags.promise ? 'После финала района Шрам с сыном не разговаривает.' : 'Шрам выгнал сына после поражения в финале района.') + ' Сталь пьёт один в «Подкове»: «Доволен?»' : 'Сталь пьёт один в «Подкове». Отец с ним не разговаривает: «Чемпион района, а дома — чужой». Смотрит на тебя: «Чего уставился?»'),
    scene: (c, f) => ({
      map: MAP_BY_ID.bar, a: P(f, 0), b: P(stal(c, f), 1), dist: 2.2,
      lines: [
        { who: null, text: '«Подкова». Поздно. За стойкой один Сталь', shot: 'wide' },
        { who: 1, text: c.act2?.ending === 'champ' ? (c.act2.flags.promise ? 'Доволен? Отец не орал. Он молчит. Месяц уже молчит.' : 'Доволен? Отец выставил меня за дверь. Сказал — позор семьи.') : 'Чего уставился? Пояс района у меня, а отец всё равно смотрит сквозь меня.', shot: 'over1' },
        { who: 1, text: 'Всю жизнь он воюет с Михалычем. С покойником. А я так, приложение.', shot: 'close1' },
        ...(c.act2?.flags.stalTalk ? [{ who: null, text: 'На его руках — твои бинты. Те самые, с пяти утра', shot: 'close1' as const }, { who: 1 as const, text: 'Не отдам. Привык.', shot: 'over1' as const }] : []),
        { who: 0, text: 'Бармен. Два чая.', shot: 'over0' },
      ],
    }),
    opts: [
      { id: 'gym', label: 'Позвать в свой зал', run: (_c, a) => {
        a.flags.stalFriend = 1;
        if (_c.act2?.flags.stalTalk) a.flags.stalTrue = 1;
        return { lines: ['Сталь долго молчит, потом кивает: «Только без жалости». Спарринг-партнёр: скорость и техника растут на 10% быстрее'] };
      } },
      { id: 'leave', label: 'Уйти', run: () => ({ lines: ['Сталь остаётся один со стаканом'] }) },
      { id: 'mock', label: 'Подколоть', run: (_c, a) => {
        a.flags.stalEnemy = 1;
        a.flags.tapes = 1;
        return { lines: ['«Ещё увидимся», — Сталь швыряет стакан. Говорят, наутро он пошёл к Бархату'] };
      } },
    ],
  },
  {
    id: 't2', title: 'Деньги маме', who: 'Тимоха',
    when: (c, a) => ad(c, a) >= 17,
    text: () => 'Тимоха мнётся: «Мама болеет. Лекарства дорогие. Двести долларов… я отдам».',
    scene: (c, f) => kidScene(c, f, [
      { who: 1, text: 'Слушай… мама болеет. Лекарства — двести долларов. Я отдам. Честно.', shot: 'over1' },
      { who: null, text: 'Он не смотрит в глаза', shot: 'close1' },
      { who: 0, text: 'Она всё ещё думает про шахматы?', shot: 'over0' },
      { who: 1, text: 'Я ей уже разряд выиграл. По шахматам.', shot: 'close1' },
    ]),
    opts: [
      { id: 'give', label: 'Дать $200', no: (c) => (c.money < 200 ? 'нужно $200' : null), run: (c, a) => {
        c.money -= 200;
        a.flags.momPaid = 1;
        addMood(timokha(c), 20);
        return { lines: ['Тимоха сжимает деньги: «Я не забуду»'] };
      } },
      { id: 'later', label: '«Разберёмся потом»', run: (_c, a) => {
        risk(a, 1, 'Не дал денег на лекарства маме');
        return { lines: ['«Ладно», — тихо говорит Тимоха. Деньги ему всё равно нужны'] };
      } },
    ],
  },
  {
    id: 'n1', title: 'Ника', who: 'Ника Соколова',
    when: (c, a) => ad(c, a) >= 22,
    text: () => 'Звонит журналистка Ника Соколова из «Вечернего города»: просит интервью. И говорит про вырезку: «Финал-89. Михалыч — Железнов. Судья потом исчез».',
    scene: (c, f) => ({
      map: home(c), a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true],
      lines: [
        { who: null, text: 'Звонит телефон', shot: 'wide' },
        { who: 2, name: '📞 Ника Соколова', text: 'Добрый вечер. Ника Соколова, «Вечерний город». Хочу про вас написать.', shot: 'close0' },
        { who: 2, name: '📞 Ника Соколова', text: 'И ещё. У меня вырезка: финал восемьдесят девятого. Михалыч — Железнов. Судья потом исчез. Вам это ни о чём не говорит?', shot: 'close0' },
        { who: 0, text: 'Михалыч про это молчал.', shot: 'close0' },
        { who: 2, name: '📞 Ника Соколова', text: 'Вот и мне интересно — почему.', shot: 'wide' },
      ],
    }),
    opts: [
      { id: 'yes', label: 'Дать интервью', run: (_c, a, f) => {
        a.flags.nika = 1;
        f.fame += 3;
        return { lines: ['Интервью в «Вечернем городе». Известность +3. Ника обещает копать дальше'] };
      } },
      { id: 'no', label: 'Отказать', run: () => ({ lines: ['Ника вежливо прощается: «Я всё равно напишу»'] }) },
    ],
  },
  {
    id: 't3', title: '«Разрешаешь?»', who: 'Тимоха',
    when: (c, a) => ad(c, a) >= 27,
    text: () => 'Тимоха сияет: «Бархат позвал меня на разогрев! Триста долларов за бой!» И смотрит на тебя: «Разрешаешь?»',
    scene: (c, f) => kidScene(c, f, [
      { who: 1, text: 'Бархат позвал меня! На разогрев перед Городским рингом! Триста долларов!', shot: 'over1' },
      { who: 0, text: 'У Бархата разогрев — это мясо перед ужином.', shot: 'over0' },
      { who: 1, text: 'Маме на лекарства хватит. На полгода. Ну… разрешаешь?', shot: 'close1' },
      { who: null, text: 'Он впервые спрашивает так, будто ты ему отец', shot: 'close0' },
    ]),
    opts: [
      { id: 'yes', label: 'Разрешить', run: (_c, a) => {
        risk(a, 2, 'Разрешил ему драться у Бархата');
        a.flags.kidBout = 1;
        return { lines: ['Тимоха записан на разогрев. Бархат доволен'] };
      } },
      { id: 'self', label: '«Решай сам»', run: (_c, a) => {
        risk(a, 1, 'Сказал: «Решай сам»');
        a.flags.kidBout = 1;
        return { lines: ['Тимоха решил: он идёт'] };
      } },
      { id: 'no', label: 'Запретить', run: (_c, a) => {
        if (a.risk >= 2) {
          a.flags.kidBout = 1;
          a.flags.secret = 1;
          return { lines: ['Тимоха молча уходит. Ты ещё не знаешь, что он всё равно записался'] };
        }
        addMood(timokha(_c), -10);
        return { lines: ['Тимоха обиделся, но остался. На разогрев он не пойдёт'] };
      } },
    ],
  },
  {
    id: 'l1', title: 'Подарок Лиса', who: 'Лис',
    when: (c, a) => ad(c, a) >= 31,
    text: () => 'Лис в «Подкове»: «Теперь я у Бархата. Следующий бой — соперник ляжет. Подарок. Ты только будешь должен услугу».',
    scene: (c, f) => ({
      map: MAP_BY_ID.bar, a: P(f, 0), b: P(lis(c, f), 1), dist: 2.2,
      lines: [
        { who: null, text: 'Лис за угловым столиком считает купюры', shot: 'wide' },
        { who: 1, text: 'О, звезда. Я теперь у Бархата, знаешь? Растём.', shot: 'over1' },
        { who: 1, text: 'Следующий бой — соперник ляжет. Подарок от фирмы. Ты только будешь должен одну маленькую услугу.', shot: 'close1' },
      ],
    }),
    opts: [
      { id: 'take', label: 'Принять подарок', run: (_c, a) => {
        a.flags.gift = 1;
        a.flags.owe = 1;
        risk(a, 2, 'Взял подарок Лиса — Бархат забрал «услугу» Тимохой');
        return { lines: ['Следующий бой на Городском ринге будет лёгким. Ты должен Бархату услугу'] };
      } },
      { id: 'no', label: 'Отказаться', run: (_c, a) => {
        a.flags.hard = 1;
        return { lines: ['Лис пожимает плечами: «Как знаешь». Следующий соперник будет злым'] };
      } },
    ],
  },
  {
    id: 'l2', title: 'Газета', who: '«Вечерний город»',
    when: (c, a) => a.flags.gift === 2,
    follow: true,
    text: () => 'Утром в «Вечернем городе» фото: ты жмёшь руку Лису. Заголовок: «Договорной бой на Городском ринге?»',
    opts: [{ id: 'ok', label: 'Ясно', run: (c, a, f) => {
      a.flags.gift = 3;
      a.flags.paperScandal = 1;
      f.fame = Math.max(0, f.fame - 5);
      addMood(f, -12);
      if (a.flags.nika) a.flags.nikaCold = 1;
      return { lines: [`Тебя кинули: Лис сам слил фото. Известность −5.${a.flags.nika ? ' Ника тебе больше не верит.' : ''} Бархат держит тебя за горло`] };
    } }],
  },
  {
    id: 't4', title: 'Новые перчатки', who: 'Тимоха',
    when: (c, a) => ad(c, a) >= 38 && !!a.flags.kidBout,
    text: (c, a) => `Тимоха пришёл в фирменных перчатках и куртке с бархатной нашивкой: «Аркадий Геннадьевич сказал, у меня талант».${a.risk >= 3 ? ' На тренировки он больше не ходит.' : ''}`,
    scene: (c, f, a) => kidScene(c, f, [
      { who: null, text: 'Тимоха в новой куртке с бархатной нашивкой', shot: 'wide' },
      { who: 1, text: 'Смотри, какие перчатки! Аркадий Геннадьевич подарил. Сказал — у меня талант.', shot: 'over1' },
      ...(a.risk >= 3 ? [{ who: 1 as const, text: 'А ты меня всё в подвале держишь. Ты мне не отец!', shot: 'close1' as const }] : []),
    ]),
    opts: [
      { id: 'glad', label: 'Порадоваться за него', run: (_c, a) => {
        risk(a, 1, 'Порадовался подаркам Бархата');
        return { lines: ['Тимоха счастлив. Бархат — тоже'] };
      } },
      { id: 'warn', label: 'Предупредить про Бархата', run: () => ({ lines: ['Тимоха слушает. Кажется, задумался'] }) },
      { id: 'pay', label: 'Отдать свои $300: «Только не дерись»', no: (c) => (c.money < 300 ? 'нужно $300' : null), run: (c, a) => {
        c.money -= 300;
        risk(a, -2, '');
        a.flags.kidDoubt = 1;
        return { lines: ['Тимоха смотрит на деньги долго. «Я подумаю». Он сомневается'] };
      } },
      { id: 'mock', label: 'Высмеять', run: (_c, a) => {
        risk(a, 1, 'Высмеял его при всех');
        a.flags.quarrel = 1;
        return { lines: ['Тимоха хлопнул дверью'] };
      } },
    ],
  },
  {
    id: 't5', title: 'Звонок', who: 'Тимоха',
    when: (c, a) => ad(c, a) >= 43 && !!a.flags.kidBout,
    text: (_c, a) => `${a.flags.secret ? 'Ты запретил, но он всё равно записался. ' : ''}Поздно вечером звонит Тимоха: «Мне соперника поменяли. Какой-то Мясник». Голос дрожит.`,
    scene: (c, f) => ({
      map: home(c), a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true],
      lines: [
        { who: null, text: 'Поздно вечером звонит телефон', shot: 'wide' },
        { who: 2, name: '📞 Тимоха', text: 'Это я. Мне соперника поменяли. Завтра. Какой-то… Мясник.', shot: 'close0' },
        { who: 2, name: '📞 Тимоха', text: 'Я его видел. Он на весах не поместился. Весы заменили.', shot: 'close0' },
        { who: 2, name: '📞 Тимоха', text: 'Да ничего, я справлюсь. Наверное.', shot: 'close0' },
        { who: null, text: 'Слышно, как он дышит в трубку и не кладёт её', shot: 'wide' },
      ],
    }),
    opts: [
      { id: 'come', label: 'Приехать на его бой', run: (c, a) => {
        a.flags.present = 1;
        risk(a, -1, '');
        a.flags.boutDay = c.day + 1;
        return { lines: ['Ты будешь в его углу. С полотенцем'] };
      } },
      { id: 'talk', label: 'Отговорить', run: (c, a) => {
        if (a.flags.quarrel && !a.flags.kidDoubt) {
          a.flags.boutDay = c.day + 1;
          return { lines: ['«Ты мне не отец», — и гудки. Он не послушал'] };
        }
        a.flags.kidDone = 1;
        a.flags.kidSafe = 1;
        a.flags.hard = 1;
        return { lines: ['Тимоха долго молчит. Потом: «Ладно. Не пойду». Бархат в ярости: твой следующий соперник на ринге будет злее. Но Тимоха цел'] };
      } },
      { id: 'fine', label: '«Справишься»', run: (c, a) => {
        risk(a, 1, 'Сказал по телефону: «Справишься»');
        a.flags.boutDay = c.day + 1;
        return { lines: ['«Да… справлюсь». Гудки'] };
      } },
    ],
  },
  {
    id: 't6', title: 'Разогрев', who: 'Тимоха и Мясник',
    when: (c, a) => !!a.flags.boutDay && c.day >= a.flags.boutDay,
    forced: true,
    text: () => 'Разогрев «Городского ринга». Тимоха против Мясника.',
    opts: [{ id: 'go', label: 'Смотреть бой', run: (c, a) => ({ lines: [], fight: kidFight(c, a) }) }],
  },
  {
    id: 't7', title: 'Больница', who: 'Тимоха',
    when: (c, a) => did(a, 't6') && c.day > (a.flags.hospDay ?? 0),
    follow: true,
    text: (c, a) => hospitalText(c, a),
    scene: (c, f, a) => hospitalScene(c, f, a),
    opts: [
      { id: 'pay', label: 'Оплатить операцию $600', no: (c, a) => (a.flags.kidHurt === 1 ? 'не нужно' : c.money < 600 ? 'нужно $600' : null), run: (c, a) => {
        c.money -= 600;
        a.flags.opPaid = 1;
        const k = timokha(c);
        if (a.flags.kidHurt === 2) k.busyUntil = Math.max(c.day, k.busyUntil - 7);
        a.flags.kidDone = 1;
        return { lines: [a.flags.kidHurt === 2 ? 'Операция прошла: рука заживёт на неделю быстрее' : 'Операция не вернёт колено. Но Тимоха это запомнит'] };
      } },
      { id: 'sit', label: 'Посидеть с ним', run: (c, a) => {
        a.flags.visits = (a.flags.visits ?? 0) + 1;
        a.flags.kidDone = 1;
        addMood(timokha(c), 10);
        return { lines: ['Ты просидел с ним до ночи. Он так ничего и не сказал'] };
      } },
      { id: 'revenge', label: '«Я найду Мясника»', run: (_c, a) => {
        a.flags.revenge = 1;
        a.flags.kidDone = 1;
        return { lines: ['Мясник будет ждать. Тимоха смотрит в потолок'] };
      } },
    ],
  },
  {
    id: 't8', title: 'Решение Тимохи', who: 'Тимоха',
    when: (c, a) => a.flags.kidHurt === 3 && c.day >= (a.flags.hospDay ?? 0) + 12,
    text: (c, a) => ((a.flags.visits ?? 0) >= 2 || a.flags.opPaid ? 'Тимоха на костылях пришёл в подвал: «Драться не буду. Буду стоять в твоём углу. Катменом. Возьмёшь?»' : 'На двери записка: «Уехал к маме в деревню. Не ищи. Т.»'),
    opts: [{ id: 'ok', label: 'Дальше', run: (c, a) => {
      if ((a.flags.visits ?? 0) >= 2 || a.flags.opPaid) {
        a.flags.cutman = 1;
        return { lines: ['Тимоха — катмен в твоём углу: между раундами ты восстанавливаешься лучше'] };
      }
      a.flags.kidGone = 1;
      c.roster = c.roster.filter((x) => !x.name.includes('Тимоха'));
      if (!c.roster.some((x) => x.id === c.pick)) c.pick = c.roster[0].id;
      return { lines: ['Тимоха уехал. Из команды — навсегда'] };
    } }],
  },
  // Nose or arm: he comes back, and says what he understood.
  {
    id: 't9', title: 'Куртка с нашивкой', who: 'Тимоха', gap: 3,
    when: (c, a) => ((a.flags.kidHurt === 1 && c.day >= (a.flags.hospDay ?? 0) + 8) || (a.flags.kidHurt === 2 && c.day >= (a.flags.hospDay ?? 0) + 22)) && !a.flags.kidGone,
    text: (_c, a) => `Тимоха вернулся: ${a.flags.kidHurt === 2 ? 'гипс сняли вчера' : 'нос теперь чуть набок'}. В руках — бархатная куртка. Спорол с неё нашивку.`,
    scene: (c, f, a) => kidScene(c, f, [
      { who: null, text: a.flags.kidHurt === 2 ? 'Дверь открывает Тимоха. Рука тонкая, белая после гипса' : 'Дверь открывает Тимоха. Нос с горбинкой, как у взрослого', shot: 'wide' },
      { who: 1, text: 'Аркадий Геннадьевич ни разу не позвонил. Ни разу.', shot: 'over1' },
      { who: 1, text: 'Он на тебя через меня давил, да? А я думал — талант.', shot: 'close1' },
      { who: 0, text: 'Талант есть. Просто он тут ни при чём.', shot: 'over0' },
      ...(a.flags.present ? [{ who: 1 as const, text: 'Ты полотенце кинул. Я сначала злился. Спасибо.', shot: 'close1' as const }] : []),
    ]),
    opts: [
      { id: 'back', label: '«Швабра там же»', run: (c, a) => {
        a.flags.kidBack = 1;
        a.flags.kidCorner = 1;
        addMood(timokha(c), 25);
        if (!kidIn(c) && c.roster.length < MAX_ROSTER) c.roster.push(timokha(c));
        return { lines: ['Тимоха снова с тобой. Куртку он отдал дворнику'] };
      } },
      { id: 'fair', label: '«Я тоже виноват»', run: (c, a, f) => {
        a.flags.kidBack = 1;
        a.flags.kidCorner = 1;
        addMood(timokha(c), 35);
        addMood(f, 8);
        if (!kidIn(c) && c.roster.length < MAX_ROSTER) c.roster.push(timokha(c));
        return { lines: ['Молчали минут пять. Потом Тимоха: «Лапы держать?» Он снова с тобой'] };
      } },
    ],
  },
  // Our own fighter's story (own.ts).
  // --- Гусь (gus.ts) ---
  { ...GUS_CARDS.g2, gap: 4, when: (c, a) => ad(c, a) >= 20 && (!a.m || mday(c, a) < 26) },
  { ...GUS_CARDS.g3, gap: 2, when: (c, a) => !!a.flags.sfWon && did(a, 'l3') && !a.flags.sold && c.day < finalDay(a) },
  { ...OWN_CARDS.o1, when: (c, a) => ad(c, a) >= 3 && ownDue(c, 1) },
  { ...OWN_CARDS.o2, when: (c, a) => ad(c, a) >= 14 && ownDue(c, 2, 9) },
  { ...OWN_CARDS.o3, gap: 4, when: (c, a) => mday(c, a) >= 20 && ownDue(c, 3, 9) },
  // Тимоха's notebook: his own list of what the player said and did.
  {
    id: 'tm', title: 'Тетрадь', who: 'Тимоха', gap: 4,
    when: (c, a) => mday(c, a) >= 12 && kidIn(c) && !a.flags.kidGone && kidSettled(a) && kidNotes(c).length >= 3,
    text: (c) => {
      const w = worst(c);
      return `Тимоха забыл на матах тетрадь. На обложке: «Что говорит тренер». Последняя страница про тебя: он ${kidFeel(c)}.${w ? ` Одно место подчёркнуто дважды: «${w.text.replace(/\.$/, '')}»` : ''}`;
    },
    scene: (c, f) => {
      const n = kidNotes(c);
      const good = [...n].sort((x, y) => y.v - x.v)[0];
      const w = worst(c);
      return {
        map: home(c), a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true],
        lines: [
          { who: null, text: 'Ночь. На матах забытая тетрадь в клетку. «Что говорит тренер»', shot: 'wide' },
          { who: null, text: 'Первая страница: «Руки вверх, голова вниз». Подчёркнуто', shot: 'close0' },
          ...(good && good.v > 0 ? [{ who: 2 as const, name: 'Тимоха (тетрадь)', text: good.text, shot: 'close0' as const }] : []),
          ...(w ? [{ who: 2 as const, name: 'Тимоха (тетрадь)', text: w.text, shot: 'close0' as const }] : []),
          { who: null, text: 'Он записывал всё. Каждое твоё слово', shot: 'low' },
          { who: 0, text: 'Я же просто говорил.', shot: 'close0' },
        ],
      };
    },
    opts: [
      { id: 'sorry', label: 'Попросить прощения за подчёркнутое', no: (c) => (worst(c) ? null : 'не про тебя'), run: (c) => {
        const w = worst(c)!;
        w.v = 0;
        addMood(timokha(c), 15);
        return { lines: ['Тимоха покраснел: «Ты читал? Это личное!» Потом взял ручку и зачеркнул строчку', kidWrite(c, 1, 'Извинился. Первый раз в жизни передо мной извинились.')] };
      } },
      { id: 'add', label: 'Дописать: «Тренер тобой гордится»', run: (c) => {
        addMood(timokha(c), 15);
        return { lines: ['Утром тетради на месте не было. Тимоха весь день молчал и улыбался', kidWrite(c, 2, '«Тренер тобой гордится». Почерк его. Я проверил.')] };
      } },
      { id: 'back', label: 'Положить на место', run: () => ({ lines: ['Ты закрыл тетрадь. Некоторые вещи лучше просто знать'] }) },
    ],
  },
  // Бархат answers for the interview or the book.
  {
    id: 'hn', title: 'Чёрные костюмы', who: 'Люди Бархата', gap: 2,
    when: (c, a) => !!a.flags.hunted && c.day >= (a.flags.huntDay ?? c.day) + 3 && !(a.ch && c.day >= a.ch.nights[2] - 2),
    forced: true,
    text: () => 'Вечером дорогу перегораживает чёрная машина. «Аркадий Геннадьевич расстроен. Просил передать лично».',
    scene: (c, f) => ({
      map: MAP_BY_ID.alley, a: P(f, 0), b: P(thugOf(c), 1), dist: 3,
      lines: [
        { who: null, text: 'Чёрная машина встаёт поперёк дороги. Фары в лицо', shot: 'low', act: (s) => (s.scene!.dist = 2.2) },
        { who: 1, text: 'Аркадий Геннадьевич расстроен. Он про тебя хорошее думал.', shot: 'over1' },
        { who: 0, text: 'Пусть напишет опровержение.', shot: 'over0' },
        { who: 1, text: 'Вот. Пишу.', shot: 'close1' },
      ],
    }),
    opts: [{ id: 'talk', label: 'Поговорить по-человечески', play: 'suits', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (_c, a, f) => {
        a.flags.suitsPal = 1;
        addMood(f, 10);
        return { lines: ['Машина уехала. Бархату доложили: «Не нашли». Ты стоял под фонарём'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (c, a, f) => BY.hn.opts.find((x) => x.id === 'fight')!.run(c, a, f) },
      { id: 'fight', label: 'Драться', run: (c, a, f) => ({ lines: [], fight: { opp: thugOf(c), tier: streetTier('Улица'), title: `${short(f)} против человека Бархата`, after: (_c2, f2, r) => {
      a.done.push('hn');
      if (r.won) {
        f2.fame += 3;
        addMood(f2, 8);
        return { lines: ['Машина уехала без водителя — ему пришлось догонять. Весь двор снимал. Известность +3'] };
      }
      f2.energy = Math.max(0, energyOf(f2) - 40);
      addMood(f2, -8);
      return { lines: ['«Опровержение принято». Энергия −40'] };
    } } }) }],
  },
  // Between the championship's quarter- and semi-final.
  {
    id: 'ti', title: 'Титан ест пельмени', who: 'Титан', gap: 2,
    when: (c, a) => !!a.ch && !a.ch.done && c.day >= a.ch.nights[0] + 2 && c.day < a.ch.nights[1],
    text: () => 'Полночь, пельменная. За угловым столом один сидит Титан, чемпион города. Кивает на стул напротив.',
    scene: (c, f) => ({
      map: MAP_BY_ID.bar, a: P(f, 0), b: P(titanOf(c, f), 1), dist: 2.0,
      lines: [
        { who: null, text: 'Полночь. Пельменная почти пустая. Титан ест четвёртую порцию', shot: 'wide' },
        { who: 1, text: 'Садись. Не бойся, я не на работе.', shot: 'over1' },
        { who: 1, text: 'Тридцать один бой. Они падают, а я не чувствую, что попал. Понимаешь?', shot: 'close1' },
        { who: 0, text: 'Понимаю.', shot: 'over0' },
        { who: 1, text: 'Если дойдёшь до меня — не падай просто так. Ладно?', shot: 'close1' },
      ],
    }),
    opts: [
      { id: 'word', label: '«Обещаю честный бой»', run: (_c, a, f) => {
        a.flags.titanWord = 1;
        addMood(f, 8);
        return { lines: ['Титан улыбается и двигает к тебе тарелку. Настроение лучше'] };
      } },
      { id: 'tell', label: 'Рассказать про книгу ставок', no: (_c, a) => (did(a, 'c4b') ? null : 'книги у тебя нет'), run: (_c, a) => {
        a.flags.titanDoubt = 1;
        return { lines: ['Титан перестаёт жевать. «Все тридцать один?» В финале он будет сомневаться в каждом своём ударе'] };
      } },
      { id: 'leave', label: 'Уйти молча', run: () => ({ lines: ['Титан смотрит вслед и доедает один'] }) },
    ],
  },
  {
    id: 'm1', title: 'Афиша', who: 'Бархат', gap: 3,
    when: (c, a) => (a.wins >= need(a) && ad(c, a) >= POSTER_AT && kidSettled(a)) || ad(c, a) >= POSTER_LATEST,
    forced: true,
    text: (c, a) => (a.wins >= need(a) ? 'Бархат собрал полный зал и выходит в ринг с микрофоном: «Чемпионат города! Первый с восемьдесят девятого года!» И называет твоё имя.' : 'Николаич пробил тебе место через старые связи: «Чемпионат города. Первый с восемьдесят девятого. Ты в списке. Последним».'),
    scene: (c, f) => posterScene(c, f),
    opts: [{ id: 'ok', label: 'Дальше', run: (c, a, f) => {
      a.m = c.day;
      if (a.wins < need(a)) a.flags.lastSeed = 1;
      a.bk = makeBk(c, a, f);
      return { lines: [`Объявлен Чемпионат города: финал через ${finalDay(a) - c.day} дн. Восемь бойцов без весовых категорий, приз $8000. Чемпион — Титан`] };
    } }],
  },
  // --- Chapter 2 «Пояс 89-го» (days count from the poster) ---
  {
    id: 'bk1', title: 'Кубок Бархата', who: 'Бархат',
    when: (c, a) => !!a.bk && !a.bk.ours && c.day >= a.bk.nights[0] - 3 && c.day <= a.bk.nights[0],
    follow: true,
    text: (c, a) => `Бархат собирает свой кубок: восемь бойцов города, две субботы (${bkLate(c, a) ? 'первая уже прошла' : a.bk!.nights[0] - c.day <= 0 ? 'первая — сегодня' : `первая — через ${a.bk!.nights[0] - c.day} дн.`}). Взнос $${BK_FEE}, призы $${BK_PRIZE[0]} / $${BK_PRIZE[1]}. Победитель получит в чемпионате слабого соперника.`,
    opts: [
      { id: 'join', label: `Записаться ($${BK_FEE})`, no: (c, a) => (bkLate(c, a) ? 'первый вечер уже прошёл' : c.money < BK_FEE ? `нужно $${BK_FEE}` : null), run: (c, a, f) => {
        c.money -= BK_FEE;
        joinBk(a, f);
        return { lines: ['Ты в сетке Кубка Бархата. В четвертьфинале — его человек'] };
      } },
      { id: 'skip', label: 'Пропустить', run: () => ({ lines: ['Без Кубка Бархата. Посев в чемпионате — как есть'] }) },
    ],
  },
  {
    id: 'c1', title: 'Финал восемьдесят девятого', who: 'Николаич и Шрам',
    when: (c, a) => mday(c, a) >= 5,
    text: () => 'Николаич: «Перед финалом-89 Михалыч сказал Железнову одну фразу. Знают только они двое». Вечером Шрам зовёт к себе: «Он сказал мне — я знаю про ставку. Значит, был в доле. А мой отец сел за долги Старому Лису».',
    scene: (c, f) => scarOffice(c, f),
    opts: [
      { id: 'not', label: '«Михалыч не такой»', run: (_c, a) => {
        a.flags.stood = 1;
        return { lines: [`Шрам усмехается: «Все так говорят».${a.flags.stalEnemy ? '' : ' Сталь смотрит на тебя иначе'}`] };
      } },
      { id: 'quiet', label: 'Промолчать', run: (_c, a) => {
        // Сталь heard you keep quiet for his father's enemy: Бархат gets your tapes from him.
        // (Not if we gave him our wraps that morning in act 2: he remembers.)
        if (a.flags.stalFriend && !a.flags.stalTrue) a.flags.tapes = 1;
        return { lines: [`Шрам кивает: «Вот и молчи».${a.flags.stalFriend ? (a.flags.stalTrue ? ' Сталь ждёт тебя на улице: «Мог бы и заступиться. Ладно. Бинты верну после финала»' : ' Сталь отводит глаза') : ''}`] };
      } },
      { id: 'prove', label: '«Докажу»', run: (c, a) => {
        a.flags.stood = 1;
        a.flags.prove = 1;
        return { lines: [`Шрам: «Докажешь — ${beltHome(c) ? 'приду к тебе в подвал и сам поклонюсь этому поясу' : 'отдам пояс Михалыча'}». Цель главы: правда о 1989-м`] };
      } },
    ],
  },
  {
    id: 'c2', title: 'Осада «Подковы»', who: 'Мясник',
    when: (c, a) => mday(c, a) >= 10,
    text: (c, a) => `Звонит бармен: люди Бархата выкупают «Подкову», громилы у двери.${a.flags.chain ? ' На шее у Мясника — твоя цепь.' : ''}${(a.flags.kidHurt ?? 0) >= 2 ? ' Мясник смеётся над Тимохой.' : ''}`,
    scene: (c, f, a) => siegeScene(c, f, a),
    opts: [
      { id: 'fight', label: 'Защитить бар (два боя)', run: (c, a, f) => ({ lines: [], fight: siegeFight(c, a, f) }) },
      { id: 'allies', label: 'Позвать своих', no: (c, a) => (allies(c, a).length ? null : 'своих нет'), run: (c, a, f) => ({ lines: [`Пришли ${allies(c, a).join(', ')}: громил разогнали. Остался Мясник`], fight: butcherFight(c, a, f) }) },
      { id: 'leave', label: 'Не лезть', run: (_c, a, f) => {
        a.flags.podkovaLost = 1;
        addMood(f, -10);
        return { lines: ['«Подкова» теперь бархатная. Кубок «Подковы» закрыт до конца акта'] };
      } },
    ],
  },
  {
    id: 'c2b', title: 'Мясник', who: 'Мясник', when: () => false, forced: true, follow: true,
    text: () => 'Громила лежит. Из-за стойки выходит Мясник и снимает пиджак.',
    opts: [{ id: 'go', label: 'Драться', run: (c, a, f) => ({ lines: [], fight: butcherFight(c, a, f) }) }],
  },
  {
    id: 'c3', title: 'Записка в поясе', who: 'Михалыч',
    when: (c, a) => mday(c, a) >= 15,
    text: (c, a) => `${beltHome(c) ? (kidIn(c) ? 'Тимоха вытирал пыль и уронил пояс Михалыча. ' : 'Гвоздь не выдержал: пояс Михалыча упал со стены. ') : a.flags.stalFriend ? 'Сталь тайком снял пояс Михалыча со стены отца и принёс тебе. ' : 'Тётя Валя выпросила у Шрама пояс Михалыча — «почистить». '}В подкладке пояса — сложенный листок: «Лис дал 5000, чтобы я лёг. Не лягу. Малому сказал — пусть дерётся честно. М.»`,
    scene: (c, f) => noteScene(c, f),
    opts: [{ id: 'ok', label: 'Дальше', run: (_c, a) => {
      a.flags.note = 1;
      return { lines: ['Записка Михалыча: он не продавал финал. Но Шраму нужна не записка — нужна книга ставок Старого Лиса'] };
    } }],
  },
  {
    id: 'c4', title: 'Старый Лис', who: 'Охрана', gap: 4,
    when: (c, a) => mday(c, a) >= 18,
    text: (_c, a) => `${a.flags.nika && !a.flags.nikaCold ? 'Ника нашла' : 'Николаич нашёл'} Старого Лиса, отца букмекера: загородный дом, у ворот охрана. Книга ставок с 1989 года — у него в сейфе.`,
    opts: [
      { id: 'fight', label: 'Пробиться', run: (c, a, f) => ({ lines: [], fight: guardFight(c, a, f, 0) }) },
      { id: 'sneak', label: 'Через забор, тихо', play: 'fence', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (_c, a) => {
        a.pending = 'c4b';
        return { lines: ['Ты внутри. В кресле у окна старик: «Я уж думал, никто не придёт»'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (c, a, f) => ({ lines: [], fight: guardFight(c, a, f, 0) }) },
      { id: 'pay', label: 'Заплатить охране $500', no: (c) => (c.money < 500 ? 'нужно $500' : null), run: (c, a) => {
        c.money -= 500;
        a.pending = 'c4b';
        return { lines: ['Охранник пересчитал и отвернулся'] };
      } },
      { id: 'gus', label: 'Через Гуся', run: (c, a, f) => {
        if (gusTrue(c)) {
          a.pending = 'c4b';
          return { lines: ['Гусь знает старика с девяностых. Ворота открылись без драки'] };
        }
        a.flags.gusBetray = 1;
        return { lines: ['Гусь ведёт к воротам — и запирает их за твоей спиной. Впереди двое охранников'], fight: guardFight(c, a, f, 1) };
      } },
    ],
  },
  {
    id: 'c4g', title: 'Второй охранник', who: 'Охрана', when: () => false, forced: true, follow: true,
    text: () => 'Первый лежит. Из темноты выходит второй.',
    opts: [{ id: 'go', label: 'Драться', run: (c, a, f) => ({ lines: [], fight: guardFight(c, a, f, 2) }) }],
  },
  {
    id: 'c4b', title: 'Книга', who: 'Старый Лис',
    when: (c, a) => !!a.flags.bookLate && c.day >= a.flags.bookLate,
    follow: true,
    text: (_c, a) => `Старый Лис в инвалидном кресле сам отдаёт книгу: «Мне восемьдесят. Хочу умереть без долгов». В ней 1989 год и все договорные бои Титана. А на полях: «Конверт Михалычу отнёс — Н. Орлов». Николаич.${a.flags.gusBetray ? ' Гусь у ворот прячет глаза: «Долг, малой. Сам знаешь, что такое долг».' : ''}`,
    scene: (c, f) => bookScene(c, f),
    opts: [
      { id: 'expose', label: 'Сказать при Шраме', run: (_c, a) => {
        a.flags.nikSecret = 1;
        a.flags.nikGone = 1;
        return { lines: ['Шрам бьёт Николаича. Тот уходит не оглядываясь. В твоём углу его больше не будет'] };
      } },
      { id: 'private', label: 'Выслушать Николаича наедине', run: (_c, a) => {
        a.flags.nikSecret = 2;
        return { lines: ['«Я был у него секундантом. Сказали — передай, там бинты. Я не знал, что в конверте». Он остаётся — и сам расскажет Шраму'] };
      } },
      { id: 'silent', label: 'Промолчать', run: (_c, a) => {
        a.flags.nikSecret = 3;
        return { lines: ['Ты закрыл книгу. Пока никто не знает'] };
      } },
    ],
  },
  {
    id: 'c5', title: 'Шрам читает', who: 'Шрам',
    gap: 3,
    when: (c, a) => mday(c, a) >= 22 && did(a, 'c4b'),
    text: (c) => `Шрам долго читает. ${beltHome(c) ? 'Потом встаёт' : 'Потом снимает пояс Михалыча со стены и кладёт перед тобой'}: «Тридцать пять лет я ненавидел не того». Кому отдать книгу?`,
    scene: (c, f, a) => scarReads(c, f, a),
    opts: [
      { id: 'scar', label: 'Отдать Шраму', run: (c, a) => {
        a.flags.bookScar = 1;
        if (!beltHome(c)) a.flags.beltBack = 1;
        if (a.flags.nikSecret === 3) a.flags.scarLearns = 1;
        return { lines: [`Шрам — союзник. Финал будут судить честно${a.flags.beltBack ? '. Пояс Михалыча снова твой' : ''}`] };
      } },
      { id: 'nika', label: 'Отдать Нике', run: (_c, a) => {
        a.flags.bookNika = 1;
        hunt(a, _c);
        const cold = !!a.flags.nikaCold || !a.flags.nika;
        a.flags.nikaCold = 0;
        a.flags.nika = 1;
        return { lines: [`${cold ? 'Ника: «После того фото я вам не верила. Теперь верю». ' : ''}Скандал в «Вечернем городе». Финал будут судить честно — но Бархат будет мстить`] };
      } },
      { id: 'keep', label: 'Оставить себе: шантаж Бархата', run: (c, a) => {
        c.money += 2000;
        a.flags.bookKeep = 1;
        return { lines: ['Бархат платит $2000 за молчание. Шрам остаётся врагом. Судьи — бархатные'] };
      } },
    ],
  },
  {
    id: 'c6', title: 'Перед чемпионатом', who: 'Шрам, Сталь, тётя Валя',
    gap: 2,
    when: (c, a) => mday(c, a) >= 28 && (did(a, 'c5') || !did(a, 'c4b')),
    text: (c, a) => c6Text(c, a),
    opts: [
      { id: 'iron', label: 'Готовиться у Шрама', no: (_c, a) => (a.flags.bookScar && !a.flags.scarLearns ? null : 'не про тебя'), run: (c, a) => {
        c.gym = 'iron';
        c.gymUntil = finalDay(a);
        story(c).flags.iron = 1;
        a.flags.ironFree = 1;
        if (!a.flags.valyaSafe) a.flags.sealed = c.day + 7;
        return { lines: [`Лучший зал города бесплатно до финала. ${a.flags.stalEnemy ? 'Лапы держит сам Шрам' : 'Сталь держит лапы'}`] };
      } },
      { id: 'ok', label: 'Дальше', run: (c, a) => {
        if (!a.flags.valyaSafe) a.flags.sealed = c.day + 7;
        if (a.flags.scarLearns) return { lines: ['Шрам узнал про Николаича сам. Ушёл, хлопнув дверью — и от тебя тоже'] };
        return { lines: [`До четвертьфинала — ${Math.max(0, finalDay(a) - 14 - c.day)} дн.`] };
      } },
    ],
  },

  // --- Chapter 3 «Чемпионат города» ---
  {
    id: 'w1', title: 'Взвешивание', who: 'Титан',
    when: (c, a) => !!a.ch && c.day >= a.ch.nights[0] - 2,
    follow: true,
    text: (_c, a) => `Взвешивание. Титан на голову выше, 118 кг. Бархат улыбается в первом ряду.${a.flags.tapes ? ' Рядом с ним стоит Сталь. В руках у Бархата — кассеты с твоими боями.' : ''}${a.flags.bookNika ? ' Журналисты кричат Бархату вопросы про договорные бои.' : ''}`,
    scene: (c, f, a) => weighScene(c, f, a),
    opts: [{ id: 'ok', label: 'Дальше', run: (_c, a) => ({ lines: [a.flags.tapes ? 'Тебя кинули: Титан изучил твои записи. Он будет ждать твоих любимых ударов' : 'Через два дня — четвертьфинал'] }) }],
  },
  {
    id: 'l3', title: 'Последнее предложение', who: 'Лис',
    when: (c, a) => !!a.flags.sfWon,
    follow: true,
    text: (_c, a) => (a.flags.owe ? 'Лис кладёт на стол конверт: «Помнишь подарок? Пора платить услугу. Ляжешь в финале — и вот тебе ещё десять тысяч. Не ляжешь — пеняй на себя».' : 'Лис кладёт на стол конверт: «Десять тысяч. За одно поражение. Титан всё равно сильнее»'),
    opts: [
      { id: 'take', label: 'Взять $10 000', run: (c, a) => {
        c.money += 10000;
        a.flags.sold = 1;
        return { lines: ['+$10 000. В финале ты должен лечь'] };
      } },
      { id: 'no', label: 'Вернуть деньги в лицо', run: (_c, a, f) => {
        addMood(f, 15);

        return { lines: [a.flags.owe ? 'Лис вытирает лицо: «Ну смотри». Люди Бархата будут ждать' : 'Лис пожимает плечами: «Дурак»'] };
      } },
    ],
  },
  {
    id: 'am', title: 'Ночь перед финалом', who: 'Люди Бархата',
    // Nobody breaks the legs of a man who took the money.
    when: (c, a) => !!a.flags.sfWon && did(a, 'l3') && !a.flags.sold && c.day >= finalDay(a) - 1,
    forced: true,
    text: (c, a) => (allies(c, a).length ? `У подъезда стоят ${allies(c, a).join(', ')}. Люди Бархата подъехали, посмотрели — и уехали.` : 'У подъезда трое в чёрных костюмах. «Привет от Бархата».'),
    scene: (c, f, a) => (allies(c, a).length ? alliesScene(c, f, a) : (undefined as unknown as SceneSpec)),
    opts: [
      { id: 'ok', label: 'Спать', no: (c, a) => (allies(c, a).length ? null : 'не про тебя'), run: (_c, _a, f) => {
        addMood(f, 15);
        return { lines: ['Свои стоят кругом. Ты спишь спокойно'] };
      } },
      { id: 'fight', label: 'Драться', no: (c, a) => (allies(c, a).length ? 'не про тебя' : null), run: (c, a, f) => ({ lines: [], fight: thugFight(c, a, f) }) },
    ],
  },
  {
    id: 'fx', title: 'Финал', who: 'Лис',
    when: (c, a) => !!a.flags.sold && c.day >= finalDay(a),
    forced: true,
    text: () => 'Финал. Лис в первом ряду. У тебя в кармане его десять тысяч.',
    opts: [
      { id: 'lay', label: 'Лечь', run: (c, a, f) => {
        const ch = a.ch!;
        const fin = ch.rounds[2]?.[0];
        if (fin) brDecide(c, ch, fin, fin.a === f.id ? fin.b : fin.a, 'ring');
        return finish3(c, a, 'sold', [`Лёг во втором раунде. Зал свистит.${a.flags.kidGone || !kidIn(c) ? '' : ' Тимоха отворачивается'}`]);
      } },
      { id: 'fight', label: 'Драться по-настоящему', run: (_c, a) => {
        a.flags.crossed = 1;
        return { lines: ['Ты выходишь драться. Лис бледнеет'] };
      } },
    ],
  },

  // --- Side lines (user: they start only when the player goes there; «Дела в городе») ---
  {
    id: 'v1', title: 'Прачечная', who: 'Тётя Валя', side: true, when: () => false,
    text: () => 'В прачечной тёти Вали двое в чёрных костюмах: «Охрана. Сто пятьдесят в неделю». Тётя Валя белая как простыня.',
    opts: [
      { id: 'fight', label: 'Выставить их', run: (c, a, f) => ({ lines: [], fight: sideFight(c, a, f, 'v1', club(c, 'velvet').members[3] ?? butcher(c), 'Прачечная', 'Сборщик лежит в корзине с бельём. Тётя Валя: «Пироги по понедельникам — твои»', 'Сборщик сильнее. Тётя Валя платит сама и плачет') }) },
      { id: 'talk', label: 'Встать за прилавок', play: 'laundry', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (_c, a, f) => {
        a.flags.valyaSafe = 1;
        addMood(f, 10);
        return { lines: ['Ушли чистые, без пятна и без адресов. Даже спасибо сказали. Тётя Валя: «Пироги по понедельникам — твои»'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (c, a, f) => BY.v1.opts.find((x) => x.id === 'fight')!.run(c, a, f) },
      { id: 'pay', label: 'Заплатить за неё $150', no: (c) => (c.money < 150 ? 'нужно $150' : null), run: (c, a) => {
        c.money -= 150;
        a.flags.valyaSafe = 1;
        return { lines: ['Ты заплатил. Тётя Валя: «Пироги по понедельникам — твои»'] };
      } },
      { id: 'later', label: 'Вернусь позже', run: () => ({ lines: ['Тётя Валя делает вид, что всё в порядке'], stay: true }) },
    ],
  },
  {
    id: 'k2', title: 'Бой Тимохи', who: 'Тимоха', side: true, when: () => false,
    text: () => 'Тимоха отработал с тобой три вечера. Говорит: «Я готов. Только ты будь в углу».',
    opts: [{ id: 'go', label: 'В угол Тимохи', run: (c, a) => ({ lines: [], fight: kidWinFight(c, a) }) }],
  },
  {
    id: 'tp1', title: 'Кассета Петра Ильича', who: 'Пётр Ильич', side: true, when: () => false,
    text: () => 'Посылка без обратного адреса: кассета «Пётр Ильич. Урок Мише». Тренер Михалыча.',
    scene: (c, f) => tapeScene(c, f, 'Мишенька, голова не мишень. Двигай её до удара, а не после.'),
    opts: [{ id: 'ok', label: 'Отработать', run: (_c, _a, f) => {
      f.stats.evasion = Math.min(f.caps.evasion, f.stats.evasion + 0.01);
      return { lines: ['Урок Петра Ильича: уклоны +1%'] };
    } }],
  },
  {
    id: 'tp2', title: 'Кассета Петра Ильича №2', who: 'Пётр Ильич', side: true, when: () => false,
    text: () => 'Вторая кассета: «Пётр Ильич. Дыхалка».',
    scene: (c, f) => tapeScene(c, f, 'Устал — значит, вдохни. Не рот открывай, а живот. Двенадцать раундов на этом держатся.'),
    opts: [{ id: 'ok', label: 'Отработать', run: (_c, _a, f) => {
      f.stats.cardio = Math.min(f.caps.cardio, f.stats.cardio * 1.02);
      return { lines: ['Урок Петра Ильича: выносливость +2%'] };
    } }],
  },
  {
    id: 'tp3', title: 'Кассета Петра Ильича №3', who: 'Пётр Ильич', side: true, when: () => false,
    text: () => 'Последняя кассета: «Пётр Ильич. Для Миши, когда у него будут свои ученики».',
    scene: (c, f) => tapeScene(c, f, 'Ученик тебя превзойдёт — радуйся. Значит, ты не зря стоял в углу. Береги его, Миша.'),
    opts: [{ id: 'ok', label: 'Отработать', run: (_c, _a, f) => {
      f.stats.skill = Math.min(f.caps.skill, f.stats.skill + 0.01);
      return { lines: ['Урок Петра Ильича: техника +1%'] };
    } }],
  },
  {
    id: 'p2', title: 'Драка у причала', who: '«Порт»', side: true, when: () => false,
    text: () => 'Третья смена в порту. Бригадир Якорь собрал ребят у причала: «Новенький, говорят, боксёр. Ну-ка, Кран, проверь его. Хоть кулаками, хоть мешками».',
    opts: [{ id: 'barge', label: 'Кто быстрее разгрузит баржу', play: 'barge', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (_c, a, f) => {
        a.flags.portFriend = 1;
        f.energy = Math.max(0, energyOf(f) - 25);
        f.fame += 1;
        addMood(f, 8);
        return { lines: ['Кран сидит на мешке и дышит. Якорь: «Свой. «Порт» за тебя». Энергия −25'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (_c, _a, f) => {
        f.energy = Math.max(0, energyOf(f) - 25);
        addMood(f, -4);
        return { lines: ['Кран быстрее. Якорь хлопает по спине, прямо по больному: «Зато честно». Энергия −25'] };
      } },
      { id: 'go', label: 'Выйти против Крана', run: (c, a, f) => ({ lines: [], fight: sideFight(c, a, f, 'p2', club(c, 'port').members[1] ?? club(c, 'port').members[0], 'Причал', 'Кран сидит на кнехте и смеётся. Якорь: «Свой. «Порт» за тебя»', 'Кран сильнее. Якорь: «Ничего, приходи ещё»') }) }],
  },
  {
    id: 'n2', title: 'Интервью', who: 'Ника Соколова', side: true, when: () => false,
    text: () => 'Ника: второе интервью для «Вечернего города». Про подвал, про Михалыча, про город.',
    opts: [{ id: 'ok', label: 'Говорить', run: (_c, a, f) => {
      f.fame += 2;
      a.flags.nikaTalks = (a.flags.nikaTalks ?? 0) + 1;
      return { lines: ['Интервью вышло. Известность +2'] };
    } }],
  },
  {
    id: 'n3', title: 'Большое интервью', who: 'Ника Соколова', side: true, when: () => false,
    text: () => 'Ника: «Большой материал. Разворот. Спонсор уже звонил. Про Бархата будешь говорить?»',
    opts: [
      { id: 'ok', label: 'Только про спорт', run: (_c, a, f) => {
        f.fame += 3;
        a.flags.sponsor = 1;
        return { lines: ['Разворот в газете. Известность +3. Спонсор: +$100 каждый понедельник'] };
      } },
      { id: 'barkhat', label: 'Рассказать про Бархата', run: (_c, a, f) => {
        f.fame += 4;
        a.flags.sponsor = 1;
        hunt(a, _c);
        return { lines: ['Разворот: «Кто платит за бои?» Известность +4, спонсор +$100 в неделю. Бархат в ярости'] };
      } },
    ],
  },
  {
    id: 'r1', title: 'Кирпич хочет на ринг', who: 'Кирпич', side: true, when: () => false,
    text: () => 'Кирпич у стойки «Подковы» мнёт кепку: «Я всю жизнь бил за деньги. Хочу хоть раз — по-честному. Потренируешь?»',
    opts: [
      { id: 'yes', label: '«Потренирую»', run: (c, a) => {
        a.flags.kirpichTrain = c.day;
        return { lines: ['Кирпич тренируется с тобой. Через пять дней — его первый честный бой'] };
      } },
      { id: 'no', label: '«Не моё дело»', run: () => ({ lines: ['Кирпич пожимает плечами и допивает пиво'] }) },
    ],
  },
  {
    id: 'r2', title: 'Первый честный бой Кирпича', who: 'Кирпич', side: true, when: () => false,
    text: () => 'Кирпич выходит на ринг в «Подкове». Первый раз — с перчатками и судьёй.',
    opts: [{ id: 'go', label: 'В угол Кирпича', run: (c, a) => ({ lines: [], fight: kirpichFight(c, a) }) }],
  },
  {
    id: 'dy', title: 'Двор Баяна', who: 'Баян', side: true, when: () => false,
    text: (c) => `Двор-колодец. Баян принимает ставки на ящике: «Ставь на себя, чемпион. Выиграешь — вдвое. Нет денег — запишу в долг».${c.money < 50 ? ' Денег у тебя почти нет.' : ''}`,
    opts: [
      ...[50, 200, 500].map((n) => ({
        id: `s${n}`, label: `Бой, ставка $${n}`, run: (c: Career, a: Act3, f: CareerFighter) => ({ lines: [], fight: yardFight(c, a, f, n) }),
      })),
      { id: 'leave', label: 'Уйти', run: () => ({ lines: ['Баян: «Двор никуда не денется»'], stay: true }) },
    ],
  },
  {
    id: 'dyb', title: 'Баян за долгом', who: 'Баян',
    when: (c, a) => (a.flags.bayanDebt ?? 0) > 0 && c.day >= (a.flags.bayanDay ?? 0) + 7,
    forced: true, follow: true,
    text: (_c, a) => `Баян у двери: «Неделя прошла. $${a.flags.bayanDebt}. Или выйдем во двор».`,
    opts: [
      { id: 'pay', label: 'Отдать долг', no: (c, a) => (c.money < (a.flags.bayanDebt ?? 0) ? 'не хватает денег' : null), run: (c, a) => {
        c.money -= a.flags.bayanDebt!;
        a.flags.bayanDebt = 0;
        a.flags.bayanPaid = (a.flags.bayanPaid ?? 0) + 1;
        return { lines: ['Баян пересчитал: «Приходи ещё»'] };
      } },
      { id: 'fight', label: 'Выйти во двор', run: (c, a, f) => ({ lines: [], fight: bayanFight(c, a, f) }) },
    ],
  },

];

const kidSettled = (a: Act3) => !!a.flags.kidDone || (!a.flags.kidBout && did(a, 't3'));

function hospitalText(c: Career, a: Act3): string {
  const h = a.flags.kidHurt ?? 1;
  if (h < 3) return h === 1 ? 'Тимоха с пластырем на носу: «Ерунда. Заживёт». Но в глаза не смотрит.' : 'Тимоха с рукой в гипсе. Отвернулся к стене.';
  const said = did(a, 't3') && a.why.includes('Разрешил ему драться у Бархата') ? 'Ты же сказал — можно.' : a.flags.owe ? 'Ты же взял их подарок.' : 'Ты же сам сказал — решай сам.';
  return `Тимоха смотрит в потолок: «${said}» Что привело к этому: ${a.why.join('; ')}.`;
}

function hospitalScene(c: Career, f: CareerFighter, a: Act3): SceneSpec {
  const h = a.flags.kidHurt ?? 1;
  return {
    map: home(c), a: P(f, 0), b: P(timokha(c), 1), dist: 1.8,
    start: (s) => {
      if (h >= 3) s.knockDown(s.fighters[1], 'больница', 'back', 'l');
    },
    lines: h >= 3
      ? [
          { who: null, text: 'Больница. Белый свет. Тимоха лежит, нога в гипсе до бедра', shot: 'top' },
          { who: 1, text: hospitalText(c, a).match(/«(.+?)»/)?.[1] ?? '', shot: 'close1' },
          { who: null, text: 'Он больше ничего не говорит', shot: 'low' },
        ]
      : [
          { who: null, text: 'Больница', shot: 'wide' },
          { who: 1, text: h === 1 ? 'Ерунда. Нос — это ерунда.' : 'Три недели. Три недели в гипсе.', shot: 'over1' },
        ],
  };
}

function posterScene(c: Career, f: CareerFighter): SceneSpec {
  const titan = titanOf(c, f);
  return {
    map: MAP_BY_ID.ring, a: P(f, 0), b: P(titan, 1), dist: 3.2, extra: { p: P(barkhat(c, f), 1), side: 1.1 }, names: { extra: 'Бархат' },
    lines: [
      { who: 2, text: 'Дамы и господа! Чемпионат города! Первый с тысяча девятьсот восемьдесят девятого года!', shot: 'group', act: (s) => (s.scene!.dist = 1.6) },
      { who: 2, text: 'Восемь бойцов. Без весовых категорий. Восемь тысяч долларов. И пояс города!', shot: 'group' },
      { who: 2, text: `И среди них — ${short(f)}!`, shot: 'close0' },
      { who: null, text: 'К канатам выходит гигант. Титан, чемпион города', shot: 'low' },
      { who: 1, text: 'Увидимся в финале. Если дойдёшь.', shot: 'over1' },
    ],
  };
}

/** Тимоха stands in our corner at the final: he is with us and has not been let down too often. */
const kidHere = (c: Career, a: Act3) => !a.flags.kidGone && (!!a.flags.cutman || ((!!a.flags.kidCorner || kidIn(c)) && !kidCold(c)));
/** The line that hurt him most, if any. */
const worst = (c: Career) => [...kidNotes(c)].filter((x) => x.v < 0).sort((x, y) => x.v - y.v)[0];

/** Who is there for him tonight, and what it gives (the preview of the final). */
/** The final's judges are clean: the old book came out, or Гусь brought Бархат's own. */
const honest = (a: Act3) => !!(a.flags.bookScar || a.flags.bookNika || a.flags.gusSide);

function finalNote(c: Career, a: Act3): string | undefined {
  const out: string[] = [];
  if (kidHere(c, a) && kidBond(c) >= 4) out.push('Тимоха в углу: выносливость +5%.');
  else if (!kidHere(c, a) && kidIn(c)) out.push('Тимоха не пришёл в угол: слишком часто ты его подводил.');
  const own = ownInHall(c);
  if (own) out.push(`В зале ${own}: выносливость +5%.`);
  const g = gusNote(c);
  if (g) out.push(g);
  return out.join(' ') || undefined;
}

/** The city champion: a head taller, 118 kg, never lost. */
/** `fresh`: a draw is made, he comes in the shape that suits ours of today. */
export function titanOf(c: Career, f: CareerFighter, fresh = false): CareerFighter {
  const make = () => {
    const m = heavy(f, giant(f, 0.01, 118), 'Титан «Чемпион города» Бережной', 'boxing', 'titan');
    m.height = 1.98;
    m.weight = 118;
    m.record = { w: 31, l: 0, ko: 24 };
    return m;
  };
  return retune(npc(c, story(c), 'a3titan', make, f), f, make, fresh ? -99 : 67 * giant(f, 0.01, 118) + 4);
}

// ---------- Chapters 2-3: helpers ----------

/** Days since the poster. */
const mday = (c: Career, a: Act3) => (a.m ? c.day - a.m : -1);

/** Who stands by us: they take the thugs at the siege and guard the door before the final. */
export function allies(c: Career, a: Act3): string[] {
  const a1 = c.act1?.flags ?? {};
  const a2 = c.act2?.flags ?? {};
  const out: string[] = [];
  if ((a1.bkJoin || a1.bkRespect) && !a2.bkWar2) out.push('«Железные кони»');
  if ((c.act2?.done.includes('d1') && !a2.desCold) || a2.desHelp) out.push('«Десант»');
  if (a.flags.portFriend) out.push('«Порт»');
  if (a.flags.bookScar && !a.flags.scarLearns) out.push(a.flags.stalEnemy ? 'Шрам' : 'Шрам со Сталью');
  if (a1.kirpichRespect || a2.kirpichGym) out.push('Кирпич');
  return out;
}

/** Гусь plays straight with us if his ledger says so (gus.ts, memory.ts). */
const gusTrue = (c: Career) => gusSum(c) >= 2;


/** Men of the city and the district about a rating, not yet taken. */
function pickMen(c: Career, f: CareerFighter, n: number, want: number, skip: Set<string>, clubs?: string[]): CareerFighter[] {
  const pool = ladder(c).clubs
    .filter((k) => k.stage >= 2 && (!clubs || clubs.includes(k.id)))
    .flatMap((k) => k.members)
    .filter((m) => !skip.has(m.id) && m.id !== butcher(c).id);
  pool.sort((x, y) => Math.abs(rating(x) - want) - Math.abs(rating(y) - want));
  const out = pool.slice(0, n);
  while (out.length < n) {
    const m = makeFighter(Math.max(0.02, Math.min(1, (want - 17) / 67)), 0.5, classOf(f));
    out.push(m);
  }
  for (const m of out) skip.add(m.id);
  return out;
}

/** Кубок Бархата: two Saturdays (quarter-finals, then the semi-finals and the final the same night). */
function makeBk(c: Career, a: Act3, f: CareerFighter): Bracket {
  const s1 = nextSat(a.m + 10);
  const skip = new Set<string>();
  const vel = pickMen(c, f, 2, rating(f) + 2, skip, ['velvet']);
  const rest = pickMen(c, f, 6, rating(f), skip);
  const order = [vel[0], rest[0], rest[1], rest[2], vel[1], rest[3], rest[4], rest[5]];
  return makeBracket('Кубок Бархата', order, null, [s1, s1 + 7, s1 + 7], [3, 3, 5], []);
}

/** The first night is over, or our place's fight is already decided: too late to sign up. */
const bkLate = (c: Career, a: Act3) => !a.bk || c.day > a.bk.nights[0] || !!a.bk.rounds[0][0].w;

/** Ours takes the place opposite Бархат's first man. */
function joinBk(a: Act3, f: CareerFighter): void {
  const br = a.bk!;
  const out = br.rounds[0][0].b;
  br.men = br.men.filter((m) => m.id !== out);
  br.rounds[0][0].b = f.id;
  br.ours = f.id;
}

/** The championship: eight men, open weight. Our quarter-final rival by the story (the cup of
 * Бархат won = the weakest; Николаич's late place = a strong one; else Мясник if still standing),
 * Сталь in our half if he went over to Бархат, Титан in the other half. */
function makeCh(c: Career, a: Act3, f: CareerFighter): Bracket {
  const F = finalDay(a);
  const skip = new Set<string>([f.id]);
  const titan = titanOf(c, f, true);
  const st = stal(c, f);
  skip.add(titan.id);
  skip.add(st.id);
  const qf = a.flags.bkWon ? pickMen(c, f, 1, rating(f) - 8, skip)[0]
    : a.flags.lastSeed ? pickMen(c, f, 1, rating(f) + 6, skip)[0]
      : !a.flags.butcherBeaten ? butcher(c) : pickMen(c, f, 1, rating(f) + 1, skip)[0];
  skip.add(qf.id);
  const sf = a.flags.stalEnemy ? st : pickMen(c, f, 1, rating(f) + 3, skip, ['october', 'desant', 'uni', 'port'])[0];
  const weak = pickMen(c, f, 1, rating(f) - 6, skip)[0];
  const other = pickMen(c, f, 3, rating(f) + 1, skip);
  const order = [f, qf, sf, weak, other[0], other[1], other[2], titan];
  return makeBracket('Чемпионат города', order, f.id, [F - 14, F - 7, F], [3, 3, 5], [titan.id, ...(a.flags.stalEnemy ? [st.id] : [])]);
}

function streetTier(name: string): Tier {
  return { ...place('alley', 0), name };
}

function siegeFight(c: Career, a: Act3, f: CareerFighter): A1Fight {
  const thug = club(c, 'velvet').members.filter((m) => m.id !== butcher(c).id).sort((x, y) => rating(x) - rating(y))[0];
  return {
    opp: thug, tier: { ...place('bar', 0), name: '«Подкова»' }, title: `Осада «Подковы»: ${short(f)} против ${short(thug)}`,
    after: (_c2, f2, r) => {
      if (r.won) {
        a.pending = 'c2b';
        return { lines: [`${short(thug)} лежит. Но это не всё`] };
      }
      a.done.push('c2');
      a.flags.podkovaLost = 1;
      addMood(f2, -10);
      return { lines: ['Не отбился. «Подкова» теперь бархатная: Кубок «Подковы» закрыт до конца акта'] };
    },
  };
}

function butcherFight(c: Career, a: Act3, f: CareerFighter): A1Fight {
  const b = butcher(c);
  return {
    opp: b, tier: { ...place('bar', 0), name: '«Подкова»' }, title: `${short(f)} против Мясника`,
    pre: { map: MAP_BY_ID.bar, a: P(f, 0), b: P(b, 1), dist: 2.6, lines: [
      { who: 1, text: (a.flags.kidHurt ?? 0) >= 2 ? 'Как там твой малой? Ходит?' : 'Бархат сказал — бар наш. Значит, наш.', shot: 'over1' },
      ...(a.flags.chain ? [{ who: null as null, text: 'На его шее — твоя цепь', shot: 'close1' as const }] : []),
      { who: 0, text: 'Снимай пиджак.', shot: 'close0' },
    ] },
    after: (c2, f2, r) => {
      for (const id of ['c2', 'c2b']) if (!a.done.includes(id)) a.done.push(id);
      if (r.won) {
        a.flags.butcherBeaten = 1;
        f2.fame += 4;
        addMood(f2, 15);
        const lines = ['Мясник на полу. «Подкова» отбита. Известность +4'];
        if (a.flags.chain) {
          a.flags.chain = 0;
          c2.money += 500;
          lines.push(`Ты снимаешь с него свою цепь.${c2.act2?.ending === 'champ' ? ' Пояс района лежит у него в машине.' : ''} И $500 из бардачка: остатки того, что вынесли в подворотне`);
          lines.push('Мясник сквозь зубы: «Думаешь, мы сами придумали? Голодный чемпион дешевле стоит. Это Бархат так сказал». Ограбление заказал Бархат');
          a.flags.knowRob = 1;
        }
        if ((a.flags.kidHurt ?? 0) >= 2) lines.push('Это за Тимоху');
        return { lines };
      }
      a.flags.podkovaLost = 1;
      f2.busyFrom = c2.day;
      f2.busyUntil = Math.max(f2.busyUntil, c2.day + 4);
      f2.busyWhat = 'избит Мясником';
      return { lines: ['Мясник сильнее. «Подкова» теперь бархатная, Кубок «Подковы» закрыт. 4 дня на восстановление'] };
    },
  };
}

function guardFight(c: Career, a: Act3, f: CareerFighter, n: number): A1Fight {
  const g = npc(c, story(c), `a3guard${n === 2 ? 2 : 1}`, () => heavy(f, n === 2 ? 0.05 : 0.02, n === 2 ? 'Охранник «Сейф» Лисин' : 'Охранник «Ворота» Лисин', 'boxing', 'velvet'), f);
  return {
    opp: g, tier: streetTier('Загородный дом'), title: `${short(f)} против ${short(g)}`,
    pre: { map: MAP_BY_ID.alley, a: P(f, 0), b: P(g, 1), dist: 3, lines: [{ who: null, text: n === 1 ? 'Ворота лязгнули за спиной. Гусь по ту сторону' : 'Загородный дом Старого Лиса. Ночь', shot: 'low' }] },
    after: (c2, _f2, r) => {
      // Done either way: without this the card came back a second time after a win.
      for (const id of ['c4', ...(n === 2 ? ['c4g'] : [])]) if (!a.done.includes(id)) a.done.push(id);
      if (r.won) {
        a.pending = n === 1 ? 'c4g' : 'c4b';
        return { lines: [n === 1 ? 'Первый охранник лежит' : 'Охрана лежит. Дверь в дом открыта'] };
      }
      a.flags.bookLate = c2.day + 5;
      return { lines: ['Не пробился. Через несколько дней Старый Лис сам пришлёт за тобой: «Хочу поговорить»'] };
    },
  };
}

/** Бархат's best man after Мясник. */
function thugOf(c: Career): CareerFighter {
  return club(c, 'velvet').members.filter((m) => m.id !== butcher(c).id).sort((x, y) => rating(y) - rating(x))[0];
}

function thugFight(c: Career, a: Act3, f: CareerFighter): A1Fight {
  const thug = thugOf(c);
  return {
    opp: thug, tier: streetTier('У подъезда'), title: `Ночь перед финалом: ${short(f)} против ${short(thug)}`,
    pre: { map: MAP_BY_ID.alley, a: P(f, 0), b: P(thug, 1), dist: 3, lines: [
      { who: null, text: 'У подъезда трое. Двое отходят к машине, третий снимает часы', shot: 'low', act: (s) => (s.scene!.dist = 2.2) },
      { who: 1, text: 'Привет от Бархата. До финала ты дойдёшь хромым.', shot: 'over1' },
      { who: 0, text: 'Часы не потеряй.', shot: 'close0' },
    ] },
    after: (_c2, f2, r) => {
      a.done.push('am');
      if (r.won) {
        addMood(f2, 10);
        return { lines: ['Отбился. Спишь с ножкой стула под рукой'] };
      }
      f2.energy = Math.max(0, energyOf(f2) - 45);
      addMood(f2, -10);
      return { lines: ['Избили у подъезда. На финал выйдешь помятым: энергии почти нет'] };
    },
  };
}

const ROUNDS3 = ['четвертьфинал', 'полуфинал', 'финал'];

/** Our fight of tonight in a bracket of the act (with its scene and what follows). */
export function act3BrFight(c: Career, which: 'bk' | 'ch'): A1Fight | null {
  const a = act3(c);
  const br = a?.[which];
  if (!a || !br) return null;
  const mine = brMine(c, br);
  if (!mine) return null;
  const { m, r } = mine;
  const f = brPerson(c, br, br.ours!);
  let opp = brPerson(c, br, m.a === f.id ? m.b : m.a);
  // He knows now that his thirty-one wins were bought: he hesitates.
  if (a.flags.titanDoubt && opp.name.includes('Титан')) opp = { ...opp, stats: { ...opp.stats, mindSpeed: opp.stats.mindSpeed * 0.92 }, aggression: Math.max(0.2, opp.aggression - 0.15) };
  const fin = which === 'ch' && r === 2;
  if (fin && kidHere(c, a)) addMood(f, 30);
  const tier: Tier = { ...place('ring', br.len[r]), name: br.name };
  const learns = !!a.flags.tapes && (opp.name.includes('Титан') || (!!a.flags.stalEnemy && opp.name.includes('Сталь')));
  return {
    tapes: learns, who: f,
    boost: fin ? (p) => {
      corner(a)(p);
      if (kidHere(c, a) && kidBond(c) >= 4) p.cardio = (p.cardio ?? 1) * 1.05;
      if (ownInHall(c)) p.cardio = (p.cardio ?? 1) * 1.05;
      if (a.flags.gusTea) p.cardio = (p.cardio ?? 1) * 0.88;
      if (a.flags.gusSafe) p.strength *= 1.04;
    } : corner(a),
    note: fin ? finalNote(c, a) : undefined,
    opp, tier, title: `${br.name}, ${ROUNDS3[r]}: ${short(f)} против ${short(opp)}`,
    pre: fin ? finalScene(c, f, opp, a) : {
      map: MAP_BY_ID.ring, a: P(f, 0), b: P(opp, 1), dist: 3,
      lines: [
        { who: null, text: `${br.name}. ${ROUNDS3[r][0].toUpperCase()}${ROUNDS3[r].slice(1)}`, shot: 'wide', act: (s) => (s.scene!.dist = 1.8) },
        ...(opp.name.includes('Сталь') ? [{ who: 1 as const, text: 'Подвальный. Я ждал этого с района.', shot: 'over1' as const }] : []),
        ...(opp.id === butcher(c).id ? [{ who: 1 as const, text: 'Опять ты.', shot: 'over1' as const }] : []),
      ],
    },
    after: (c2, f2, res) => {
      let won = res.won;
      const lines: string[] = [];
      // Бархат's judges: a final won on points is given to Титан unless the book came out.
      if (fin && won && !res.ko && !honest(a)) {
        won = false;
        lines.push('Решение судей… Титан! Зал свистит. Судьи Бархата отдали бой ему');
      }
      lines.push(...brDecide(c2, br, m, won ? f2.id : opp.id, 'ring'));
      if (won) {
        f2.record.w++;
        f2.fame += 2 + r;
      } else f2.record.l++;
      if (which === 'bk') {
        if (won && r === 2) {
          c2.money += BK_PRIZE[0];
          a.flags.bkWon = 1;
          lines.unshift(`🏆 Кубок Бархата твой: +$${BK_PRIZE[0]}. В чемпионате — лучший посев`);
        } else if (!won && r === 2) {
          c2.money += BK_PRIZE[1];
          lines.unshift(`Финал Кубка Бархата проигран: +$${BK_PRIZE[1]}`);
        } else lines.unshift(won ? `Кубок Бархата: ${ROUNDS3[r]} выигран. ${r === 1 ? 'Финал — сегодня же' : 'Через неделю — полуфинал и финал'}` : `Кубок Бархата: вылет в ${r ? 'полуфинале' : 'четвертьфинале'}`);
        return { lines };
      }
      if (!won) {
        a.flags.lostRound = r + 1;
        a.flags.lostTitan = opp.name.includes('Титан') ? 1 : 0;
        if (res.won) a.flags.judges = 1;
        if (r < 2) story(c2).npc.a3beat = opp;
      }
      if (!won) return { robbed: res.won, ...finish3(c2, a, 'final', [`Чемпионат города: поражение — ${ROUNDS3[r]}, ${short(opp)}`, ...lines]) };
      if (r === 1) a.flags.sfWon = 1;
      if (r === 2) return finish3(c2, a, 'city', [`Чемпионат города: ${short(opp)} повержен!`, ...lines]);
      return { lines: [`Чемпионат города: ${ROUNDS3[r]} выигран. Через неделю — ${ROUNDS3[r + 1]}`, ...lines] };
    },
  };
}

function c6Text(c: Career, a: Act3): string {
  const out: string[] = [];
  if (a.flags.scarLearns) out.push('Шрам узнал про Николаича сам — из книги, которую ты ему отдал молча. «Ты знал и молчал». Ушёл, хлопнув дверью.');
  else if (a.flags.bookScar) out.push(a.flags.stalEnemy ? 'Пришёл Шрам, один: «Готовься у нас. Лучший зал города — твой до финала. Сын… сын выбрал Бархата».' : 'Сталь вернулся к отцу. Пришли вдвоём: «Готовься у нас. Лучший зал города — твой до финала».');
  if (a.flags.stalEnemy) out.push('Говорят, Сталь у Бархата готовится к чемпионату. И что Бархат купил кассеты с твоими боями.');
  else if (a.flags.stalFriend && !a.flags.stood) out.push('Сталь куда-то пропадал два дня. Вернулся молчаливый.');
  if (!a.flags.valyaSafe) out.push('Тётя Валя плачет: «Бархатные заставили подписать бумагу». Подвал на неделю опечатан: тренировки −20%.');
  return out.join(' ') || 'До чемпионата считаные дни. Тихо.';
}

/** The act ends: champion of the city, finalist (or out earlier), or sold. */
function finish3(c: Career, a: Act3, e: Ending3, lines: string[]): { lines: string[]; scene?: SceneSpec } {
  if (a.ending) return { lines };
  a.ending = e;
  a.pending = 'end';
  const f = main(c);
  if (e === 'city') {
    c.money += CH_PRIZE;
    f.fame += 10;
    addMood(f, 25);
    const L = ladder(c);
    L.stage = Math.max(L.stage, 4);
    lines.push(`Акт 3: «Чемпион города». +$${CH_PRIZE}, пояс города. Открыта ступень «Страна»`);
  } else if (e === 'final') {
    addMood(f, -10);
    lines.push(`Акт 3: «${(a.flags.lostRound ?? 1) === 3 ? 'Финалист' : 'Выбыл'}». ${a.flags.nikGone ? 'Ты' : 'Николаич'}: «Ещё год». Реванш — на следующем чемпионате`);
  } else {
    addMood(f, -30);
    const hadKid = kidIn(c);
    a.flags.kidGone = 1;
    c.roster = c.roster.filter((x) => !x.name.includes('Тимоха'));
    if (!c.roster.some((x) => x.id === c.pick)) c.pick = c.roster[0].id;
    lines.push(`Акт 3: «Продался». Деньги на столе, подвал пустой.${hadKid ? ' Тимоха ушёл.' : ''} Второй шанс — только на следующем чемпионате`);
  }
  return { lines };
}

// ---------- Chapters 2-3: scenes ----------

function scarOffice(c: Career, f: CareerFighter): SceneSpec {
  const a = act3(c)!;
  // Сталь is there if he came with us, or still lives at his father's (he won the district).
  const son = !a.flags.stalEnemy && (!!a.flags.stalFriend || c.act2?.ending !== 'champ');
  return {
    map: MAP_BY_ID.dojo, a: P(f, 0), b: P(scarOf(c, f), 1), dist: 2.6, ...(son ? { extra: { p: P(stal(c, f), 1), side: 1 }, names: { extra: 'Сталь' } } : {}),
    lines: [
      { who: null, text: beltHome(c) ? '«Железный кулак». Кабинет Шрама. На стене пустой крюк: под пояс, который он так и не получил' : '«Железный кулак». Кабинет Шрама. На стене — пояс Михалыча', shot: 'wide' },
      ...(c.act2?.flags.promise ? [{ who: 1 as const, text: 'Ты сдержал слово тогда, с сыном. Поэтому расскажу. Один раз.', shot: 'over1' as const }] : []),
      { who: 1, text: 'Восемьдесят девятый. Перед гонгом он мне шепнул: «Я знаю про ставку, малой». Знал — значит, был в доле.', shot: 'over1' },
      { who: 1, text: 'Я проиграл честно. А через неделю отца посадили за долги Лису. Старому Лису, отцу этого, в очках. И его люди оставили мне вот это.', shot: 'close1' },
      { who: null, text: 'Шрам проводит пальцем по шраму через бровь', shot: 'close1' },
      { who: 1, text: 'Он учил меня бить джеб. А сам продал финал.', shot: 'close1' },
      ...(son ? [{ who: 2 as const, text: 'Отец… ты мне этого никогда не рассказывал.', shot: 'group' as const }] : []),
      { who: null, text: 'Оба смотрят на тебя', shot: 'close0', dur: 2 },
    ],
  };
}

function siegeScene(c: Career, f: CareerFighter, a: Act3): SceneSpec {
  return {
    map: MAP_BY_ID.bar, a: P(f, 0), b: P(butcher(c), 1), dist: 3, extra: { p: P(club(c, 'velvet').members[1] ?? butcher(c), 1) }, names: { extra: 'Громила' },
    lines: [
      { who: null, text: '«Подкова». Бармен за стойкой бледный. У двери чёрные костюмы', shot: 'wide' },
      { who: 1, text: 'Бар продаётся. Бархат купил. Всех на выход.', shot: 'over1' },
      ...(a.flags.chain ? [{ who: null as null, text: 'На шее у Мясника — твоя цепь', shot: 'close1' as const }] : []),
    ],
  };
}

function noteScene(c: Career, f: CareerFighter): SceneSpec {
  return {
    map: home(c), a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true], names: { tv: 'Михалыч' },
    lines: [
      { who: null, text: 'В подкладке пояса что-то шуршит. Сложенный вчетверо листок', shot: 'close0' },
      { who: 'tv', text: 'Лис дал пять тысяч, чтобы я лёг. Не лягу. Малому сказал — пусть дерётся честно. М.', shot: 'close0' },
      { who: 0, text: '«Я знаю про ставку, малой»…', shot: 'close0' },
      { who: null, text: 'Он не признавался. Он предупреждал. А Шрам тридцать пять лет слышал другое', shot: 'orbit0' },
      { who: 0, text: 'Бумажке он не поверит. Нужна книга.', shot: 'close0', act: (s) => s.gesture(s.fighters[0], 'nod', 1) },
    ],
  };
}

function bookScene(c: Career, f: CareerFighter): SceneSpec {
  const old = npc(c, story(c), 'a3oldfox', () => heavy(f, -0.3, 'Старый Лис «Касса» Лисин', 'street', 'clerk'), f);
  return {
    map: MAP_BY_ID.dojo, a: P(f, 0), b: P(old, 1), dist: 2.2,
    lines: [
      { who: null, text: 'Загородный дом. Старик в кресле у камина', shot: 'wide' },
      { who: 1, text: 'Ты от Михалыча? Он единственный, кто тогда не взял.', shot: 'over1' },
      { who: 0, text: 'А почему все думают, что взял?', shot: 'over0' },
      { who: 1, text: 'Потому что я так сказал. Мне нужен был злой мальчик, а не честный чемпион. Злых проще продавать.', shot: 'close1' },
      { who: 1, text: 'Мне восемьдесят. Хочу умереть без долгов. Бери.', shot: 'close1' },
      { who: null, text: 'Книга ставок. 1989. И свежие страницы, другим почерком: все бои Титана', shot: 'close0' },
      { who: null, text: 'А на полях, карандашом: «Конверт отнёс Н. Орлов». Николаич', shot: 'close0' },
    ],
  };
}

function scarReads(c: Career, f: CareerFighter, a: Act3): SceneSpec {
  return {
    map: MAP_BY_ID.dojo, a: P(f, 0), b: P(scarOf(c, f), 1), dist: 2.4,
    lines: [
      { who: null, text: 'Шрам читает долго. Очень долго', shot: 'close1', dur: 3 },
      { who: 1, text: 'Тридцать пять лет я ненавидел не того.', shot: 'close1' },
      ...(a.flags.nikSecret === 2 && !a.flags.nikGone
        ? [
            { who: 2 as const, name: 'Николаич', text: 'Конверт отнёс я, Серёжа. Я думал — бинты. Потом узнал и всю жизнь молчал.', shot: 'close0' as const },
            { who: null, text: 'Шрам поднимает руку. И опускает', shot: 'close1' as const },
            { who: 1 as const, text: 'Хватит с нас этого года.', shot: 'over1' as const },
          ]
        : []),
      ...(a.flags.nikSecret === 1 ? [{ who: 1 as const, text: 'Орлова я ударил зря. Он тоже был пешкой. Поздно.', shot: 'over1' as const }] : []),
      { who: 1, text: 'Я выкупил его долг, чтобы отобрать подвал. У человека, который за меня отказался от пяти тысяч.', shot: 'close1' },
      { who: 0, text: 'Он бы сказал: руки вверх, голова вниз.', shot: 'over0' },
      { who: null, text: 'Шрам смеётся. Впервые', shot: 'close1' },
    ],
  };
}

function weighScene(c: Career, f: CareerFighter, a: Act3): SceneSpec {
  return {
    map: MAP_BY_ID.ring, a: P(f, 0), b: P(titanOf(c, f), 1), dist: 2.4, extra: { p: P(a.flags.tapes ? stal(c, f) : barkhat(c, f), 1), side: 1.2 }, names: { extra: a.flags.tapes ? 'Сталь' : 'Бархат' },
    lines: [
      { who: null, text: 'Взвешивание. Чемпионат города', shot: 'wide', act: (s) => (s.scene!.dist = 0.8) },
      { who: 1, text: 'Ты маленький. Мне тебя жалко.', shot: 'over1' },
      { who: 0, text: 'Мне говорили, что я подвальный. Маленьким ещё не называли.', shot: 'over0' },
      ...(a.flags.tapes ? [{ who: 2 as const, text: a.flags.stalEnemy ? 'Помнишь «Подкову»? Смешно тебе было. Теперь моя очередь.' : 'Прости. Отец говорил — ты меня кинешь. Я кинул первым.', shot: 'group' as const }] : []),
      ...(a.flags.bookNika ? [{ who: null as null, text: 'Вспышки. «Бархатов, это правда про договорные бои?»', shot: 'low' as const }] : []),
    ],
  };
}

function alliesScene(c: Career, f: CareerFighter, a: Act3): SceneSpec {
  return {
    map: MAP_BY_ID.alley, a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true],
    lines: [
      { who: null, text: 'Ночь перед финалом. У подъезда — свои', shot: 'wide' },
      { who: null, text: allies(c, a).join(' · '), shot: 'low' },
      { who: null, text: 'Чёрная машина Бархата постояла и уехала', shot: 'wide' },
    ],
  };
}

function finalScene(c: Career, f: CareerFighter, opp: CareerFighter, a: Act3): SceneSpec {
  const lines: SceneLine[] = [
    { who: null, text: 'ФИНАЛ ЧЕМПИОНАТА ГОРОДА', shot: 'wide', act: (s) => (s.scene!.dist = 0.9) },
    { who: null, text: `На трибунах знакомые лица: ${['тётя Валя с тазиком', c.act1?.flags.kirpichRespect ? 'Кирпич в пиджаке' : 'дядя Паша с фонариком', ...allies(c, a).filter((x) => x.startsWith('«')).slice(0, 2)].join(', ')}`, shot: 'low' },
  ];
  const g = gusHall(c);
  if (g) lines.push(g);
  const own = ownInHall(c);
  if (own) lines.push({ who: null, text: own === 'Аня' ? 'Первый ряд. Аня с аптечкой на коленях' : own === 'отец' ? 'Первый ряд. Отец в выглаженной рубашке' : c.own?.good ? 'Верхний ряд. Сорок человек держат простыню: «ШЕСТАЯ КРОВАТЬ»' : 'Первый ряд. Санёк в твоей куртке, рукава до колен', shot: 'close0' });
  else if ((c.own?.step ?? 0) >= 3) lines.push({ who: null, text: 'В первом ряду одно место пустое', shot: 'low' });
  if (!kidHere(c, a) && !a.flags.kidGone && kidIn(c)) lines.push({ who: null, text: 'В углу пусто. Тимоха сидит на последнем ряду. Пришёл, но не подошёл', shot: 'low' });
  if (kidHere(c, a))
    lines.push({ who: 2, name: 'Тимоха', text: kidBond(c) >= 6 && (a.flags.kidHurt ?? 0) < 3 ? 'Помнишь, я под окном стоял? Вот. Теперь стою ближе. Бинтую.' : (a.flags.kidHurt ?? 0) >= 3 ? 'Бинтую. Не дёргайся. За нас двоих.' : 'Бинтую. За нас двоих.', shot: 'close0' });
  if (!a.flags.nikGone && c.act2?.flags.mentor) lines.push({ who: 2, name: 'Николаич', text: 'Левое плечо. И не слушай их.', shot: 'close0' });
  if (!opp.name.includes('Титан')) lines.push({ who: null, text: 'Титан выбыл! В финале — другой', shot: 'over1' });
  else lines.push({ who: 1, text: a.flags.titanDoubt ? 'Я прочитал ту книгу. Дай мне хоть одну настоящую.' : a.flags.titanWord ? 'Ты обещал. Не падай просто так.' : 'Тридцать одна победа. Ты будешь тридцать второй.', shot: 'over1' });
  if (a.flags.knowRob) lines.push({ who: 2, text: 'Без обид за подворотню. Бизнес.', shot: 'group' }, { who: 0, text: 'Потом поговорим.', shot: 'close0' });
  return { map: MAP_BY_ID.ring, a: P(f, 0), b: P(opp, 1), dist: 2.6, extra: { p: P(barkhat(c, f), 1), side: 1.3 }, names: { extra: 'Бархат' }, lines };
}

export function ending3Scene(c: Career, f: CareerFighter, e: Ending3): SceneSpec {
  const t = titanOf(c, f);
  const a = act3(c)!;
  if (e === 'city')
    return {
      map: MAP_BY_ID.ring, a: P(f, 0), b: P(t, 1), dist: 2.4, extra: { p: P(a.flags.bookScar && !a.flags.scarLearns ? scarOf(c, f) : a.flags.nikGone ? kirpich(c, f) : nik(c, f), 1) }, names: { extra: a.flags.bookScar && !a.flags.scarLearns ? 'Шрам' : a.flags.nikGone ? 'Кирпич' : 'Николаич' },
      start: (s) => {
        s.fighters[1].out = true;
        s.knockDown(s.fighters[1], 'нокаут', 'back', 'l');
        s.startAction(s.fighters[0], 'victory', { dur: 1e9 });
      },
      lines: [
        { who: null, text: 'ЧЕМПИОН ГОРОДА', shot: 'orbit0', act: (_s, fx) => fx.belt(0) },
        { who: 1, text: a.flags.titanDoubt ? 'Спасибо. Тридцать один раз меня обманывали. Сегодня — нет.' : a.flags.titanWord ? 'Ты слово сдержал. Не упал.' : 'Наконец-то. Настоящий.', shot: 'low' },
        { who: 2, text: a.flags.bookScar && !a.flags.scarLearns ? 'Повесь его рядом с поясом Михалыча. Там как раз есть гвоздь. Я сам забивал, в восемьдесят шестом.' : 'Михалыч бы гордился. Я — горжусь.', shot: 'wide' },
        ...(a.flags.kidGone ? [] : a.flags.cutman ? [{ who: 2 as const, name: 'Тимоха', text: 'Я же говорил — за нас двоих! Кто-нибудь, подержите костыль!', shot: 'orbit0' as const }] : kidIn(c) ? [{ who: 2 as const, name: 'Тимоха', text: 'Мама в зале! Она всё знает! Она сказала — хорошие шахматы!', shot: 'orbit0' as const }] : []),
        ...ownLast(c, true),
        ...(a.flags.crossed ? [{ who: null as null, text: 'Лис в первом ряду рвёт билеты. Его десять тысяч у тебя в кармане', shot: 'low' as const }] : []),
        ...gusLast(c, true),
        ...(honest(a) ? [{ who: null as null, text: 'Бархата уводят из зала двое в форме', shot: 'low' as const }] : []),
        { who: null, text: honest(a) ? 'Телеграмма: «Чемпионат страны. Ждём». Внизу приписка от руки: «Бархат — это ещё не самое страшное»' : 'Телеграмма: «Чемпионат страны. Ждём». И где-то в столице звонит телефон Бархата', shot: 'wide' },
      ],
    };
  const oldMan = a.flags.nikGone ? null : { who: 2 as const, name: 'Николаич', text: 'Ещё год. Слышишь? Михалыч свой первый тоже проиграл.', shot: 'top' as const };
  if (e === 'final' && a.flags.judges)
    return {
      map: MAP_BY_ID.ring, a: P(f, 0), b: P(t, 1), dist: 1.4, extra: { p: P(barkhat(c, f), 1), side: 1.2 }, names: { extra: 'Бархат' },
      lines: [
        { who: null, text: 'Судья смотрит в карточку. Потом на Бархата. Поднимает руку Титана', shot: 'wide' },
        { who: null, text: 'Зал свистит так, что дрожат лампы', shot: 'low' },
        { who: 1, text: 'Я проиграл. Все видели. Я — видел.', shot: 'over1' },
        { who: 2, text: 'Титан, рот закрой. Улыбайся.', shot: 'group' },
        { who: null, text: 'Титан снимает пояс и кладёт его на канвас между вами', shot: 'low' },
        ...ownLast(c, false),
        ...(oldMan ? [oldMan] : []),
      ],
    };
  if (e === 'final') {
    const by = a.flags.lostTitan ? t : a.flags.lostRound ? story(c).npc.a3beat : undefined;
    // Not beaten in the ring at all: he never came out.
    if (!by && !a.flags.lostTitan)
      return {
        map: home(c), a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true],
        lines: [
          { who: null, text: 'В зале трижды назвали твоё имя. Никто не вышел', shot: 'wide' },
          { who: 0, text: 'Я не дошёл.', shot: 'close0' },
          ...(oldMan ? [{ ...oldMan, shot: 'close0' as const }] : []),
        ],
      };
    return {
      map: MAP_BY_ID.ring, a: P(f, 0), b: P(by ?? t, 1), dist: 1.6,
      start: (s) => {
        s.fighters[0].out = true;
        s.knockDown(s.fighters[0], 'нокаут', 'back', 'l');
      },
      lines: [
        a.flags.lostTitan
          ? { who: 1, text: 'Ты первый, с кем мне было страшно.', shot: 'low' }
          : { who: 1, text: 'Дальше пойду я. Без обид, подвальный.', shot: 'low' },
        ...(a.flags.lostTitan ? [{ who: null, text: 'Титан подаёт руку. Зал встаёт', shot: 'low' as const }] : [{ who: null, text: 'Лампы под потолком. Счёт где-то далеко', shot: 'top' as const }]),
        ...(oldMan ? [oldMan] : []),
        ...(kidHere(c, a) && kidIn(c) ? [{ who: 2 as const, name: 'Тимоха', text: 'Я полотенце не кинул. Ты бы мне не простил.', shot: 'top' as const }] : []),
        ...((a.flags.lostRound ?? 1) === 3 ? [...ownLast(c, false), ...gusLast(c, false)] : []),
      ],
    };
  }
  return {
    map: home(c), a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true],
    lines: [
      { who: null, text: 'Деньги на столе. Дома пусто', shot: 'wide' },
      { who: null, text: 'На крючке нет сумки Тимохи. Осталась записка: «Полотенце постирал. Т.»', shot: 'close0' },
      { who: null, text: 'Кассета Михалыча в мусорном ведре. Кто-то туда её положил. Наверное, ты', shot: 'low' },
      { who: 0, text: 'Руки вверх… голова…', shot: 'close0' },
    ],
  };
}

// ---------- Side lines ----------

function tapeScene(c: Career, f: CareerFighter, line: string): SceneSpec {
  return {
    map: MAP_BY_ID.basement, a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true], names: { tv: 'Пётр Ильич' }, vhs: true,
    lines: [
      { who: null, text: 'Старая кассета. Зал восьмидесятых, молодой Михалыч у мешка', shot: 'wide', act: () => (TV.on = true) },
      { who: 'tv', text: line, shot: 'tv' },
    ],
  };
}

/** A fight of a side line: won or lost, the line is done. */
function sideFight(c: Career, a: Act3, f: CareerFighter, id: string, opp: CareerFighter, where: string, win: string, lose: string): A1Fight {
  return {
    opp, tier: { ...place(id === 'p2' ? 'alley' : 'bar', 0), name: where }, title: `${where}: ${short(f)} против ${short(opp)}`,
    after: (_c2, f2, r) => {
      a.done.push(id);
      if (r.won) {
        f2.fame += 2;
        addMood(f2, 8);
        if (id === 'v1') a.flags.valyaSafe = 1;
        if (id === 'p2') a.flags.portFriend = 1;
        return { lines: [win] };
      }
      addMood(f2, -6);
      if (id === 'v1') a.flags.valyaSafe = 1;
      return { lines: [lose] };
    },
  };
}

/** Тимоха's first win: an easy man, ours in his corner. */
function kidWinFight(c: Career, a: Act3): A1Fight {
  const k = timokha(c);
  const opp = makeFighter(Math.max(0.01, levelOf(k) - 0.04), 0.4, classOf(k));
  return {
    opp, who: k, tier: { ...place('bar', 1), name: '«Подкова»' }, title: `Тимоха против ${short(opp)}`,
    pre: kidScene(c, main(c), [
      { who: null, text: '«Подкова». Тимоха третий раз перевязывает бинты', shot: 'wide' },
      { who: 1, text: 'Руки вверх, голова вниз. Руки вверх, голова вниз…', shot: 'close1' },
      { who: 0, text: 'Дыши.', shot: 'over0' },
      { who: 1, text: 'А, точно. Ещё дышать.', shot: 'close1' },
    ], MAP_BY_ID.bar),
    after: (_c2, k2, r) => {
      a.done.push('k2');
      if (r.won) {
        a.flags.kidWin = 1;
        addMood(k2, 30);
        k2.fame += 3;
        return { lines: [`Тимоха победил! ${c.act2?.flags.kidWon ? 'Крыша была не случайностью' : 'Первая победа'}. Он остаётся в команде насовсем — и смотрит на тебя, как ты когда-то на Михалыча`] };
      }
      a.flags.kidTrain = 0;
      return { lines: ['Тимоха проиграл, но не сломался: «Ещё три вечера — и снова»'] };
    },
  };
}

function kirpichFight(c: Career, a: Act3): A1Fight {
  const k = kirpich(c, main(c));
  const opp = makeFighter(Math.max(0.02, levelOf(k) - 0.05), 0.4, classOf(k));
  return {
    opp, who: k, tier: { ...place('bar', 3), name: '«Подкова»' }, title: `Кирпич против ${short(opp)}`,
    after: (_c2, _k2, r) => {
      a.done.push('r2');
      if (r.won) {
        a.flags.kirpichPads = 1;
        return { lines: ['Кирпич выиграл свой первый честный бой. «Теперь лапы тебе держу я. Бесплатно» — сила растёт на 10% быстрее'] };
      }
      return { lines: ['Кирпич проиграл — и улыбается: «Первый раз проиграл честно. Хорошо-то как»'] };
    },
  };
}

/** A fight in Баян's yard with a stake on ourselves (in debt if the money is not there). */
function yardFight(c: Career, a: Act3, f: CareerFighter, stake: number): A1Fight {
  const pool = club(c, 'yard').members;
  const opp = pool[Math.floor(Math.random() * pool.length)];
  a.flags.yardDay = c.day;
  return {
    opp, tier: { ...place('alley', 0), name: 'Двор Баяна' }, title: `Двор Баяна, ставка $${stake}: ${short(f)} против ${short(opp)}`,
    after: (c2, _f2, r) => {
      a.done = a.done.filter((x) => x !== 'dy');
      if (r.won) {
        c2.money += stake;
        return { lines: [`Победа во дворе: +$${stake}`] };
      }
      c2.money -= stake;
      if (c2.money < 0) {
        a.flags.bayanDebt = (a.flags.bayanDebt ?? 0) - c2.money;
        a.flags.bayanDay = c2.day;
        c2.money = 0;
        return { lines: [`Проиграл. Денег не хватило: долг Баяну $${a.flags.bayanDebt}. Через неделю он придёт`] };
      }
      return { lines: [`Проиграл во дворе: −$${stake}`] };
    },
  };
}

function bayanFight(c: Career, a: Act3, f: CareerFighter): A1Fight {
  const b = club(c, 'yard').members.find((m) => m.id === club(c, 'yard').leader) ?? club(c, 'yard').members[0];
  return {
    opp: b, tier: { ...place('alley', 0), name: 'Двор Баяна' }, title: `${short(f)} против Баяна`,
    after: (_c2, f2, r) => {
      if (r.won) {
        a.flags.bayanDebt = 0;
        f2.fame += 2;
        return { lines: ['Баян сплёвывает: «Долг прощён. Ты мне нравишься»'] };
      }
      a.flags.bayanDay = c.day;
      f2.energy = Math.max(0, energyOf(f2) - 40);
      return { lines: ['Баян сильнее. Долг остаётся, через неделю он придёт снова. Энергия −40'] };
    },
  };
}

/** «Дела в городе»: what the player can go and do (side lines start only from here). */
export function act3Sides(c: Career): { id: string; label: string; no: string | null }[] {
  const a = act3(c);
  if (!a || a.ending || !did(a, 'b1') || a.pending) return [];
  const f = main(c);
  const out: { id: string; label: string; no: string | null }[] = [];
  if (!did(a, 'v1')) out.push({ id: 's_v1', label: '🧺 Прачечная тёти Вали', no: null });
  const k = c.roster.find((x) => x.name.includes('Тимоха'));
  if (k && (a.flags.kidHurt ?? 0) < 3 && !a.flags.kidWin && did(a, 't1'))
    out.push({ id: 's_kid', label: `🧒 Вечер с Тимохой в подвале (${a.flags.kidTrain ?? 0}/3)`, no: k.busyUntil > c.day ? 'Тимоха ещё лечится' : a.flags.kidTrainDay === c.day ? 'сегодня уже были' : partsLeft(c, f) < 1 ? 'сегодня уже поздно' : null });
  const tn = ['tp1', 'tp2', 'tp3'].find((x) => !did(a, x));
  if (tn) out.push({ id: 's_tape', label: '📼 Посылка: кассета Петра Ильича', no: a.flags.tapeDay !== undefined && c.day < a.flags.tapeDay + 7 ? `следующая через ${a.flags.tapeDay + 7 - c.day} дн.` : null });
  if (!a.flags.portFriend || did(a, 'p2')) out.push({ id: 's_port', label: `⚓ Смена в порту, $60${did(a, 'p2') ? '' : ` (${a.flags.portShifts ?? 0}/3)`}`, no: a.flags.portDay === c.day ? 'сегодня уже работал' : cannot(c, f, 2, 30) });
  if (a.flags.nika && !a.flags.nikaCold) {
    const n = !did(a, 'n2') ? 'n2' : !did(a, 'n3') ? 'n3' : null;
    if (n) out.push({ id: 's_nika', label: '📰 Интервью Нике', no: a.flags.nikaDay !== undefined && c.day < a.flags.nikaDay + 7 ? `Ника занята ещё ${a.flags.nikaDay + 7 - c.day} дн.` : null });
  }
  if (!did(a, 'r1')) out.push({ id: 's_r1', label: '🧱 Кирпич у стойки «Подковы»', no: a.flags.podkovaLost ? '«Подкова» у Бархата' : null });
  else if (a.flags.kirpichTrain && !did(a, 'r2')) out.push({ id: 's_r2', label: '🧱 Бой Кирпича', no: c.day < a.flags.kirpichTrain + 5 ? `через ${a.flags.kirpichTrain + 5 - c.day} дн.` : null });
  out.push({ id: 's_yard', label: '🎲 Двор Баяна: бой со ставкой', no: a.flags.yardDay === c.day ? 'сегодня уже дрался' : (a.flags.bayanDebt ?? 0) > 0 ? `долг Баяну $${a.flags.bayanDebt}` : cannot(c, f, 1, 20) });
  return out;
}

/** Runs a «Дела в городе» button: a side card opens, or something happens at once. */
function sideAct(c: Career, a: Act3, f: CareerFighter, id: string): { lines: string[] } {
  const open = (card: string) => {
    a.pending = card;
    a.flags.sideOpen = 1;
    return { lines: [] };
  };
  switch (id) {
    case 's_v1':
      return open('v1');
    case 's_kid': {
      a.flags.kidTrain = (a.flags.kidTrain ?? 0) + 1;
      a.flags.kidTrainDay = c.day;
      f.parts = (f.parts ?? 0) + 1;
      if (a.flags.kidTrain >= 3) return open('k2');
      return { lines: [`Вечер с Тимохой: лапы, скакалка, разговоры (${a.flags.kidTrain}/3)`] };
    }
    case 's_tape': {
      a.flags.tapeDay = c.day;
      return open(['tp1', 'tp2', 'tp3'].find((x) => !did(a, x))!);
    }
    case 's_port': {
      a.flags.portDay = c.day;
      c.money += 60;
      f.parts = (f.parts ?? 0) + 2;
      f.energy = Math.max(0, energyOf(f) - 30);
      a.flags.portShifts = (a.flags.portShifts ?? 0) + 1;
      if (a.flags.portShifts >= 3 && !did(a, 'p2')) return open('p2');
      return { lines: ['Смена в порту: +$60. Мешки по сто кило — тоже тренировка'] };
    }
    case 's_nika':
      a.flags.nikaDay = c.day;
      return open(!did(a, 'n2') ? 'n2' : 'n3');
    case 's_r1':
      return open('r1');
    case 's_r2':
      return open('r2');
    case 's_yard':
      return open('dy');
  }
  return { lines: [] };
}

/** Cards that may open more than once. */
const AGAIN = ['dyb', 'dy'];

const BY = Object.fromEntries(CARDS.map((x) => [x.id, x]));

// ---------- What the career calls ----------

/** Saves from when one could sign up after the first fight was counted: a man no longer in the
 * draw had won it. His place goes to the other man of that fight. */
function mendBk(c: Career, br: Bracket): void {
  const m = br.rounds[0][0];
  if (!m.w || m.w === m.a || m.w === m.b) return;
  const gone = m.w;
  for (const x of br.rounds.flat()) {
    if (x.a === gone) x.a = m.a;
    if (x.b === gone) x.b = m.a;
    if (x.w === gone) x.w = m.a;
  }
}

export function act3Check(c: Career): string[] {
  const out = ensureAct3(c);
  const a = act3(c);
  if (a?.bk) mendBk(c, a.bk);
  if (!a || a.pending || (a.ending && did(a, 'end'))) return out;
  if (a.ending) {
    a.pending = 'end';
    return out;
  }
  // A scene every 5 days at most, unless it cannot wait or goes on from the last one.
  const since = c.day - (a.flags.lastCard ?? -99);
  // One story a day; what cannot wait (a tournament night, a fight at the door) still can come.
  const free = a.flags.sceneDay !== c.day;
  const card = CARDS.find((x) => !did(a, x.id) && ((x.forced && x.gap === undefined) || (free && (since >= (x.gap ?? GAP3) || (x.follow && x.gap === undefined)))) && x.when(c, a));
  if (card) {
    a.pending = card.id;
    // A follow-up comes at once but pushes the next scene back too.
    a.flags.lastCard = c.day;
    out.push(`🎬 Сюжет: «${card.title}»`);
  }
  return out;
}

/** Midnight. */
export function act3Day(c: Career): string[] {
  const a = act3(c);
  if (!a) return act3Check(c);
  const out: string[] = [];
  // Тимоха's line needs no fight: settled once the call would have come.
  if (!a.flags.kidBout && did(a, 't3') && !a.flags.kidDone) a.flags.kidDone = 1;
  out.push(...gusWeek(c));
  // Side lines' perks on Mondays: тётя Валя's pies, the sponsor.
  if ((c.day - 1) % 7 === 0) {
    if (a.flags.valyaSafe) {
      main(c).sat = 100;
      out.push('Тётя Валя принесла пирогов: сытость 100');
    }
    if (a.flags.sponsor) {
      c.money += 100;
      out.push('Спонсор заплатил за неделю: +$100');
    }
  }
  // The tournaments: past nights counted, ours unfought = lost.
  if (a.bk && !a.bk.done) {
    const r = brDay(c, a.bk);
    if (r.forfeit) out.push('Не вышел на бой Кубка Бархата — техническое поражение');
  }
  if (a.m && !a.ch && !a.ending && c.day >= finalDay(a) - 17) {
    a.ch = makeCh(c, a, main(c));
    out.push('🏆 Сетка Чемпионата города готова');
  }
  if (a.ch && !a.ch.done && !a.ending) {
    const r = brDay(c, a.ch);
    if (r.forfeit) out.push(...finish3(c, a, 'final', ['Не вышел на бой чемпионата — техническое поражение']).lines);
  }
  out.push(...act3Check(c));
  return out;
}

export function act3Card(c: Career): Act1Card | null {
  const a = act3(c);
  if (!a?.pending) return null;
  const f = main(c);
  if (a.pending === 'end') {
    const e = a.ending!;
    return {
      id: 'end', title: e === 'city' ? 'Чемпион города' : e === 'final' ? ((a.flags.lostRound ?? 1) === 3 ? (a.flags.judges ? 'Украденный финал' : 'Финалист') : 'Чемпионат проигран') : 'Продался', who: e === 'city' ? 'Город' : e === 'final' ? (a.flags.lostTitan ? 'Титан' : 'Чемпионат города') : 'Лис',
      text: e === 'city' ? 'Пояс города твой.' : e === 'final' ? 'Чемпионат города проигран. Будет следующий.' : 'Деньги на столе. Подвал пустой.',
      film: true, watched: a.seen.includes('end'), forced: true,
      opts: [{ id: 'close', label: 'Акт 3 пройден', no: null }],
      sum: decisions(c, 3),
    };
  }
  const card = BY[a.pending];
  const scene = card.scene && !(card.id === 'am' && !allies(c, a).length);
  return {
    id: card.id, title: card.title, who: card.who, text: card.text(c, a, f), forced: !!card.forced || waited(c, a.flags.lastCard),
    film: !!scene, watched: a.seen.includes(card.id),
    opts: card.opts.map((o) => ({ id: o.id, label: o.label, no: o.no?.(c, a, f) ?? null, play: o.play, hidden: o.hidden })).filter((o) => o.no !== 'не про тебя'),
  };
}

export function act3Film(c: Career): SceneSpec | null {
  const a = act3(c);
  if (!a?.pending) return null;
  if (a.pending === 'end') return ending3Scene(c, main(c), a.ending!);
  if (a.pending === 'am' && !allies(c, a).length) return null;
  return BY[a.pending].scene?.(c, main(c), a) ?? null;
}

export function act3Seen(c: Career): void {
  const a = act3(c);
  if (a?.pending && !a.seen.includes(a.pending)) a.seen.push(a.pending);
  save(c);
}

export function act3Choose(c: Career, opt: string): { lines: string[]; fight?: A1Fight; scene?: SceneSpec } {
  const a = act3(c);
  if (!a?.pending) return { lines: [] };
  const f = main(c);
  if (a.pending === 'end') {
    a.done.push('end');
    a.pending = null;
    save(c);
    return { lines: [a.ending === 'city' ? 'Дальше — страна. Продолжение следует' : 'Продолжение следует'] };
  }
  const card = BY[a.pending];
  const o = card.opts.find((x) => x.id === opt);
  if (!o) return { lines: [] };
  const why = o.no?.(c, a, f);
  if (why) return { lines: [why] };
  const id = a.pending;
  a.pending = null;
  const r = o.run(c, a, f);
  a.flags.sceneDay = c.day;
  // Side lines he opened himself do not push the story back.
  if (!a.flags.sideOpen) a.flags.lastCard = c.day;
  a.flags.sideOpen = 0;
  // Баян and his yard come back as often as there is a stake or a debt.
  if (!r.fight && !a.done.includes(id) && !AGAIN.includes(id) && !r.stay) a.done.push(id);
  const mem = kidRemember(c, 3, id, opt);
  if (mem && r.lines.length) r.lines.push(mem);
  c.log.unshift(...r.lines.map((x) => `🎬 ${x}`));
  storyNote(c, r.lines);
  if (!a.pending && !r.fight) act3Check(c);
  save(c);
  return r;
}

export function act3FightDone(c: Career, f: CareerFighter, fight: A1Fight, r: FightResult): { lines: string[]; scene?: SceneSpec } {
  const a = act3(c)!;
  storyToll(f, c.day);
  const res = fight.after(c, f, r);
  if (a.pending && a.pending !== 'end' && a.done.includes(a.pending)) a.pending = null;
  if (!a.pending) act3Check(c);
  c.log.unshift(...res.lines.map((x) => `🎬 ${x}`));
  storyNote(c, res.lines);
  save(c);
  return res;
}

/** Buttons on the goal card: the ring on Fridays, a call-out midweek, «Подземка», a visit. */
export function act3Buttons(c: Career): { id: string; label: string; no: string | null }[] {
  const a = act3(c);
  if (!a || a.ending || !a.start) return [];
  const f = main(c);
  const out: { id: string; label: string; no: string | null }[] = [];
  if (a.pending) {
    // A scene waits on the TV: only the tournament's fight nights stay in sight.
    if (a.bk && brTonight(c, a.bk) >= 0) out.push({ id: 'br_bk', label: `🏆 Кубок Бархата · ${brMine(c, a.bk) ? 'твой бой сегодня!' : 'вечер боёв'}`, no: null });
    if (a.ch && !a.ch.done && brTonight(c, a.ch) >= 0) out.push({ id: 'br_ch', label: `🏆 Чемпионат города · ${brMine(c, a.ch) ? 'твой бой сегодня!' : 'вечер боёв'}`, no: null });
    return out;
  }
  if (a.flags.sewer && did(a, 'u1') && (a.flags.under ?? 0) < 2)
    out.push({ id: 'under', label: '🚇 Бой в «Подземке» ($150)', no: a.flags.underDay === c.day ? 'сегодня уже дрался' : cannot(c, f, 1, 20) });
  if (did(a, 'b1') && !a.m) {
    const fri = DOW(c.day) === FRI;
    const foughtFri = a.flags.friWeek === week(c.day);
    const foughtCh = a.flags.chWeek === week(c.day);
    if (fri) out.push({ id: 'ring', label: `🥊 Городской ринг: ${short(ringOpp(c, a, f))}`, no: foughtFri ? 'на этой неделе уже был' : cannot(c, f, 1, 20) });
    else out.push({ id: 'call', label: `📣 Вызов на ринг: ${short(ringOpp(c, a, f))} (сил больше)`, no: foughtCh ? 'вызов — раз в неделю' : cannot(c, f, 1, 35) });
  }
  if (a.bk && (!a.bk.done || brTonight(c, a.bk) >= 0) && c.day <= a.bk.nights[2])
    out.push({ id: 'br_bk', label: `🏆 Кубок Бархата${a.bk.ours && brMine(c, a.bk) ? ' · твой бой сегодня!' : brTonight(c, a.bk) >= 0 ? ' · вечер боёв' : ''}`, no: null });
  if (a.ch && !a.ch.done)
    out.push({ id: 'br_ch', label: `🏆 Чемпионат города${brMine(c, a.ch) ? ' · твой бой сегодня!' : brTonight(c, a.ch) >= 0 ? ' · вечер боёв' : ''}`, no: null });
  if (act3Sides(c).length) out.push({ id: 'sides', label: `📌 Дела в городе (${act3Sides(c).filter((x) => !x.no).length})`, no: null });
  if ((a.flags.kidHurt ?? 0) >= 2 && !did(a, 't8') && !a.flags.kidGone && c.day > (a.flags.hospDay ?? 0))
    out.push({ id: 'visit', label: '🏥 Навестить Тимоху', no: a.flags.visitDay === c.day ? 'сегодня уже был' : partsLeft(c, f) < 1 ? 'сегодня уже поздно' : null });
  return out;
}

export function act3Act(c: Career, id: string): { lines: string[]; fight?: A1Fight; screen?: 'bk' | 'ch' | 'sides'; opened?: boolean } {
  const a = act3(c);
  if (!a) return { lines: [] };
  const f = main(c);
  if (id.startsWith('s_')) {
    const sb = act3Sides(c).find((x) => x.id === id);
    if (!sb) return { lines: ['Сейчас нельзя'] };
    if (sb.no) return { lines: [sb.no] };
    const r = sideAct(c, a, f, id);
    save(c);
    return { ...r, opened: !!a.pending };
  }
  if (id === 'sides') return { lines: [], screen: 'sides' };
  const b = act3Buttons(c).find((x) => x.id === id);
  if (!b) return { lines: ['Сейчас нельзя'] };
  if (b.no) return { lines: [b.no] };
  if (id === 'under') return { lines: [], fight: underFight(c, a, f) };
  if (id === 'br_bk' || id === 'br_ch') return { lines: [], screen: id === 'br_bk' ? 'bk' : 'ch' };
  if (id === 'ring' || id === 'call') {
    if (id === 'ring') a.flags.friWeek = week(c.day);
    else {
      a.flags.chWeek = week(c.day);
      f.energy = Math.max(0, energyOf(f) - 15);
    }
    save(c);
    return { lines: [], fight: ringFight(c, a, f, id === 'call') };
  }
  if (id === 'visit') {
    a.flags.visitDay = c.day;
    a.flags.visits = (a.flags.visits ?? 0) + 1;
    f.parts = (f.parts ?? 0) + 1;
    addMood(timokha(c), 8);
    if (a.flags.visits <= 3) kidWrite(c, 1, ['Приходил в больницу. С апельсинами.', 'Опять приходил. Апельсины закончились, принёс мандарины.', 'Приходил. Говорили про маму.'][a.flags.visits - 1]);
    save(c);
    const n = a.flags.visits;
    return { lines: [n >= 2 ? 'Тимоха впервые улыбнулся: «Опять ты. Принёс апельсины?»' : 'Посидел с Тимохой. Он молчит, но не отворачивается'] };
  }
  return { lines: [] };
}

export function act3Goal(c: Career): { text: string; debt: number; left: number } | null {
  const a = act3(c);
  if (!a || a.ending) return null;
  if (!a.start) return { text: 'Акт 3 «Город»: осваивайся', debt: 0, left: -1 };
  if (a.flags.sewer) return { text: `Из-под земли: победы в «Подземке» ${a.flags.under ?? 0}/2`, debt: 0, left: -1 };
  if (!a.m) {
    const toFri = (FRI - DOW(c.day) + 7) % 7;
    return { text: `Сделай себе имя: победы на Городском ринге ${a.wins}/${need(a)} · бой по пятницам`, debt: 0, left: toFri };
  }
  const ch = a.ch && c.day >= a.ch.nights[0] ? 'Чемпионат города' : did(a, 'c6') ? 'Перед чемпионатом' : 'Пояс 89-го';
  return { text: `${ch} · финал`, debt: 0, left: finalDay(a) - c.day };
}

/** The city championship's poster is up (the countdown runs). */
export const posterUp = (c: Career) => !!c.act3?.m;
