// Act 2 of the main story: «Район» (screenplay = doc tab «Сценарий. Акт 2: Район»). About 25
// days after act 1: win the district tournament, whose final is Сталь, Шрам's son. Lose it
// and Шрам has you thrown out of the district: you live in the sewer (user's call). Starts
// for any career whose act 1 is over (old saves too), on the next check.
import { kidRemember, decisions } from './memory';
import { OWN_CARDS, ownDue } from './own';
import { GUS_CARDS } from './gus';
import {
  makeFighter, short, save, classOf, addRel, rating, MAX_ROSTER,
  type Career, type CareerFighter, type FightResult, type Tier,
  storyNote,
} from './career';
import { addMood } from './life';
import { story, main, heavy, npc, place, levelOf } from './story';
import { MAP_BY_ID } from './maps';
import { TV } from './arena';
import { partsLeft, storyToll } from './city';
import { ladder, clubOf } from './clubs';
import { kirpich, scar, kid, gus, shatun, P, homeMap, kidMet, type A1Fight, waited } from './act1';
import { MOVE_BY_ID } from './moves';
import type { SceneSpec, SceneLine } from './cutscenes';

export type Ending2 = 'champ' | 'final' | 'out';

export interface Act2 {
  start: number;
  done: string[];
  seen: string[];
  pending: string | null;
  flags: Record<string, number>;
  ending?: Ending2;
  /** Career day of the tournament's first day. */
  tourDay: number;
  /** Money staked with Лис on ourselves. */
  bet: number;
  /** 2 = the long act (tournament ~40 days in, three Saturdays a week apart). */
  v?: number;
}

/** Days from the start of the act to the quarter-final; semi and final a week apart each. */
export const TOUR_AT = 39;
export const nightOf = (a: Act2, round: 1 | 2 | 3) => a.tourDay + 7 * (round - 1);

export const FEE2 = 300;
export const PRIZE2 = 3000;

export const act2 = (c: Career): Act2 | null => c.act2 ?? null;
const day2 = (c: Career, a: Act2) => c.day - a.start + 1;
const did = (a: Act2, id: string) => a.done.includes(id);
/** Act 2 is what the story cards show now. */
export const act2Active = (c: Career) => !!c.act2 && !(c.act2.ending && c.act2.done.includes('end'));
/** Thrown out of the district: home is the sewer. */
export const inSewer = (c: Career) => !!c.act2?.flags.sewer;

/** Begins the act once act 1 is over, its last card closed and the cup known. */
export function ensureAct2(c: Career): string[] {
  const a1 = c.act1;
  if (c.act2 || !a1?.ending || !a1.done.includes('end')) return [];
  // The district comes after the cup of «Подкова» is won (user: you must win it to move on).
  if (ladder(c).stage < 2) return [];
  if (a1.flags.callDue && !a1.flags.called) return [];
  c.act2 = { start: c.day, done: [], seen: [], pending: null, flags: {}, tourDay: c.day + TOUR_AT, bet: 0, v: 2 };
  save(c);
  return ['🎬 Начинается акт 2: «Район»'];
}

// ---------- People ----------

function stal(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a2stal', () => heavy(f, 0.08, 'Сталь «Наследник» Железнов', 'muaythai', 'nakmuay'), f);
}
/** Friends and foes of the district (story-level copies, at our level). */
function nik(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a2nik', () => {
    const m = heavy(f, -0.04, 'Николаич «Старая школа» Орлов', 'boxing', 'sovboxer');
    m.weight = 78;
    return m;
  }, f);
}
function batya(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a2batya', () => heavy(f, 0.06, 'Батя «Второго августа» Корнеев', 'street', 'vdv'), f);
}
function saper(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a2saper', () => heavy(f, 0.01, 'Сапёр «Без права на ошибку» Лужин', 'kickboxing', 'vdv'), f);
}
function zheka(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a2zheka', () => heavy(f, -0.01, 'Жека «Семки» Пронин', 'street', 'gopnik'), f);
}
function tolyan(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a2tolyan', () => heavy(f, 0.02, 'Толян «Барсетка» Кошкин', 'boxing', 'gopnik'), f);
}
function lis(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a2lis', () => heavy(f, -0.1, 'Лис «Букмекер» Лисин', 'street', 'clerk'), f);
}
/** The district tournament's men: the quarter- and semi-final opponents. */
function rival(c: Career, a: Act2, f: CareerFighter, round: 1 | 2): CareerFighter {
  if (round === 1 && a.flags.kirpichIn) return kirpich(c, f);
  if (round === 2 && c.act1?.flags.kidScar) return kid(c);
  return npc(c, story(c), `a2r${round}`, () => {
    // A man of the district's clubs about our level (not Шрам's first man: he is the final's corner).
    const want = rating(f) + (round === 1 ? -1 : 2);
    const pool = ladder(c).clubs.filter((k) => k.stage === 2).flatMap((k) => k.members.filter((x) => x.id !== k.leader || k.id !== 'iron'));
    const near = pool.filter((x) => Math.abs(rating(x) - want) < 6).sort((x, y) => Math.abs(rating(x) - want) - Math.abs(rating(y) - want));
    if (near.length) return near[Math.floor(Math.random() * Math.min(3, near.length))];
    const m = makeFighter(Math.max(0.02, levelOf(f) + (round === 1 ? -0.02 : 0.03)), 0.5, classOf(f));
    m.story = `${m.story} Заявлен на Турнир района.`;
    return m;
  }, f);
}

const who = (c: Career, m: CareerFighter) => `${short(m)}${clubOf(c, m.id) ? ` (${clubOf(c, m.id)!.name})` : ''}`;
const home = homeMap;
/** The basement is gone (sold or lost in act 1): he lives and trains in the yard. */
const yard = (c: Career) => !!c.act1?.flags.lost;
const kidIn = (c: Career) => c.roster.find((x) => x.name.includes('Тимоха'));
/** Сталь as our choices left him: careless if we swallowed it, wild if we stung him. */
function stalFinal(c: Career, a: Act2, f: CareerFighter): CareerFighter {
  const s = stal(c, f);
  if (!a.flags.stalLax && !a.flags.stalAngry && !a.flags.shoved) return s;
  const st = { ...s.stats };
  if (a.flags.stalLax) {
    st.evasion *= 0.92;
    st.mindSpeed *= 0.95;
  } else {
    st.skill *= 0.94;
    st.strength *= 1.03;
  }
  return { ...s, stats: st, aggression: Math.min(1, s.aggression + (a.flags.stalLax ? -0.1 : 0.2)) };
}
const district: Tier = { ...place('ring', 3), name: 'Турнир района' };

// ---------- Scenes ----------

function poster(c: Career, f: CareerFighter): SceneSpec {
  const lines: SceneLine[] = [
    { who: null, text: 'На стене мокрая афиша: «ТУРНИР РАЙОНА. 8 бойцов. Приз — пояс района и $3000. Взнос $300»', shot: 'wide' },
    { who: null, text: 'Внизу мелко: «При поддержке «Железного кулака»»', shot: 'close0' },
    { who: 0, text: 'Ну конечно.', shot: 'close0' },
  ];
  if (kidIn(c)) lines.push({ who: 2, name: 'Тимоха', text: 'Триста долларов за вход? Это же… это сто пирожков!', shot: 'close0' });
  if (c.act1?.ending === 'lost') lines.push({ who: 0, text: 'Заберу пояс — заберу и подвал.', shot: 'wide' });
  if (c.act1?.ending === 'deal') lines.push({ who: 0, text: 'Две тысячи. А на душе как будто должен.', shot: 'close0' });
  return { map: home(c), a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true], lines };
}

function kirpichDoor(c: Career, f: CareerFighter): SceneSpec {
  return {
    map: home(c), a: P(f, 0), b: P(kirpich(c, f), 1), dist: 3.2,
    lines: [
      { who: null, text: 'Дверь открывается. В проёме — Кирпич с огромной сумкой', shot: 'wide', act: (s) => (s.scene!.dist = 1.8) },
      { who: 1, text: 'Гусь меня отпустил.', shot: 'over1' },
      { who: 1, text: 'Буду держать лапы. Бесплатно.', shot: 'over1' },
      { who: 0, text: 'С чего вдруг?', shot: 'over0' },
      { who: 1, text: 'Ты руку дал.', shot: 'close1' },
      { who: 0, text: 'И всё?', shot: 'over0' },
      { who: 1, text: 'Мне за сорок лет никто не давал. Куда сумку?', shot: 'over1' },
    ],
  };
}

function stalVisit(c: Career, f: CareerFighter): SceneSpec {
  const lines: SceneLine[] = [
    { who: null, text: yard(c) ? 'Во двор заходят двое. Первым — молодой, наглый' : 'Вниз спускаются двое. Первым — молодой, наглый', shot: 'low', act: (s) => (s.scene!.dist = 1.8) },
    { who: 1, text: 'И вот тут отец начинал? Пахнет как в подъезде.', shot: 'group' },
    { who: 2, text: 'Сын, повежливее. Он пока ещё сосед.', shot: 'group' },
    { who: 1, text: 'Ты же подвальный, да? Я тебя в финале подожду. Если дойдёшь.', shot: 'group' },
  ];
  if (kidIn(c)) lines.push({ who: 1, text: 'Эй, малой. У нас в зале кондиционер. Подумай.', shot: 'over1' });
  lines.push({ who: null, text: 'Что ответить?', shot: 'close0', dur: 2 });
  return { map: home(c), a: P(f, 0), b: P(stal(c, f), 1), dist: 3.2, extra: { p: P(scar(c, f), 1) }, names: { extra: 'Шрам' }, lines };
}

function lisScene(c: Career, f: CareerFighter): SceneSpec {
  return {
    map: MAP_BY_ID.bar, a: P(f, 0), b: P(lis(c, f), 1), dist: 2.2,
    lines: [
      { who: null, text: 'Бар «Подкова». У стойки худой тип в узких очках считает купюры', shot: 'wide' },
      { who: 1, text: 'О, звезда района. Садись. На тебя ставят один к шести. Обидно, да?', shot: 'over1' },
      { who: 0, text: 'Мне всё равно.', shot: 'over0' },
      { who: 1, text: 'Михалыч тоже так говорил. Мой отец ему однажды тоже кое-что предлагал. Ну, это семейное.', shot: 'close1' },
      { who: 1, text: 'А мне нет. Я люблю, когда коэффициент врёт.', shot: 'over1' },
      { who: 1, text: 'Ставишь на себя всё, что есть — выиграешь турнир, получишь вшестеро. Или маленькая просьба: в полуфинале ляжешь — и восемьсот твои сразу.', shot: 'close1' },
    ],
  };
}

function kidFightScene(c: Career, k: CareerFighter, opp: CareerFighter, f: CareerFighter): SceneSpec {
  return {
    map: MAP_BY_ID.roof, a: P(k, 0), b: P(opp, 1), dist: 3, extra: undefined,
    lines: [
      { who: null, text: 'Ночь. Крыша, толпа с телефонами. Первый бой Тимохи', shot: 'wide', act: (s) => (s.scene!.dist = 2.4) },
      { who: 0, text: 'Я не боюсь. Я не боюсь. Я… а если он больше?', shot: 'close0' },
      { who: 2, name: short(f), text: 'Руки вверх, голова вниз.', shot: 'close0' },
      { who: 0, text: 'Это же Михалыча слова! С кассеты!', shot: 'close0' },
      { who: 2, name: short(f), text: 'Теперь мои. Потом будут твои.', shot: 'over0' },
      { who: 0, text: 'Всё. Я пошёл. Если что — маме скажи, что шахматы.', shot: 'close0' },
    ],
  };
}

function tape2(c: Career, f: CareerFighter): SceneSpec {
  return {
    map: MAP_BY_ID.basement, a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true], names: { tv: 'Михалыч' },
    lines: [
      { who: null, text: yard(c) ? 'Тётя Валя пустила в подсобку с телевизором. Кассета «Урок 2»' : 'Кассета «Урок 2»', shot: 'wide', act: () => (TV.on = true) },
      { who: 'tv', text: 'Ноги. Все бьют в голову, а падают от ног. Запомни: дерево рубят снизу.', shot: 'tv' },
      { who: 'tv', text: 'Пояс этот… Восемьдесят девятый год. Финал. Против меня стоял парень, который мне в сыновья годился. Я ему сказал перед боем одну вещь. Зря сказал.', shot: 'tv' },
      { who: null, text: 'Помехи. Запись обрывается', shot: 'tv', act: () => (TV.on = false) },
      { who: 0, text: 'Шрам?', shot: 'close0' },
    ],
  };
}

function weighIn(c: Career, f: CareerFighter): SceneSpec {
  const a = c.act2!;
  const lines: SceneLine[] = [
    { who: null, text: `Взвешивание. Турнир района через ${Math.max(1, a.tourDay - c.day)} дн.`, shot: 'wide', act: (s) => (s.scene!.dist = 0.7) },
    { who: 1, text: 'Подвальный. Ты ещё здесь.', shot: 'over1' },
  ];
  if (a.flags.envelope) lines.push({ who: 1, text: 'Тебя купили дважды. Пояс тебе идёт меньше, чем мне.', shot: 'over1' });
  if (a.flags.shoved) lines.push({ who: null, text: 'Сталь толкает первым. Их растаскивают', shot: 'wide', act: (s) => s.startAction(s.fighters[1], 'attack', { move: MOVE_BY_ID.shove, zone: 'body' }) });
  if (a.flags.stalTalk) lines.push({ who: null, text: 'Сталь на секунду отводит глаза. Про ту ночь он отцу не сказал', shot: 'close1' });
  lines.push({ who: 2, text: `Сынок, не трать слова. Уговор прежний: проиграешь — уходишь из района.${yard(c) ? ' Выиграешь — верну ключи.' : ''}`, shot: 'group' }, { who: null, text: '', shot: 'close0', dur: 1.6 });
  return { map: MAP_BY_ID.ring, a: P(f, 0), b: P(stal(c, f), 1), dist: 2.6, extra: { p: P(scar(c, f), 1) }, names: { extra: 'Шрам' }, lines };
}

function finalFaceoff(c: Career, f: CareerFighter): SceneSpec {
  const a = c.act2!;
  const lines: SceneLine[] = [
    { who: null, text: 'ФИНАЛ ТУРНИРА РАЙОНА', shot: 'wide', act: (s) => (s.scene!.dist = 0.8) },
    { who: 1, text: 'Ну вот и дошёл. Молодец. Дальше не пойдёшь.', shot: 'over1' },
  ];
  if (a.flags.rewound) lines.push({ who: 2, text: 'Он тебе рассказал? Про восемьдесят девятый? Не верь кассетам.', shot: 'group' });
  if (a.flags.promise) lines.push({ who: null, text: 'Шрам смотрит на тебя поверх плеча сына. Ты помнишь, что обещал', shot: 'group' });
  if (kidIn(c)) lines.push({ who: 2, name: 'Тимоха', text: 'Весь двор пришёл! Даже тётя Валя! Она с тазиком!', shot: 'close0' });
  lines.push({ who: 0, text: 'Посмотрим.', shot: 'close0' });
  return { map: MAP_BY_ID.ring, a: P(f, 0), b: P(stal(c, f), 1), dist: 2.6, extra: { p: P(scar(c, f), 1) }, names: { extra: 'Шрам' }, lines };
}

export function ending2Scene(c: Career, f: CareerFighter, e: Ending2): SceneSpec {
  const s = stal(c, f);
  if (e === 'champ')
    return {
      map: MAP_BY_ID.ring, a: P(f, 0), b: P(s, 1), dist: 2.4, extra: { p: P(scar(c, f), 1) }, names: { extra: 'Шрам' },
      start: (sim) => {
        sim.fighters[1].out = true;
        sim.knockDown(sim.fighters[1], 'нокаут', 'back', 'l');
        sim.startAction(sim.fighters[0], 'victory', { dur: 1e9 });
      },
      lines: [
        { who: null, text: 'ЧЕМПИОН РАЙОНА', shot: 'orbit0', act: (_s, fx) => fx.belt(0) },
        { who: 2, text: 'Встань.', shot: 'group' },
        { who: 1, text: 'Отец… я…', shot: 'low' },
        ...(c.act2?.flags.promise
          ? [{ who: null, text: 'Шрам протягивает сыну руку. Потом убирает её в карман', shot: 'low' as const }, { who: 2 as const, text: 'Ты мог добить его. Не добил. Я запомню.', shot: 'group' as const }]
          : [{ who: 2 as const, text: 'Домой можешь не приходить.', shot: 'low' as const }]),
        { who: 2, text: 'Уговор есть уговор: район твой. Но не радуйся. Город — не мой и не твой. Там Бархат.', shot: 'group' },
        { who: 0, text: 'Кто такой Бархат?', shot: 'close0' },
        { who: 2, text: 'Узнаешь. Он сам приходит.', shot: 'group' },
      ],
    };
  return {
    map: MAP_BY_ID.ring, a: P(f, 0), b: P(s, 1), dist: 1.6, extra: { p: P(scar(c, f), 1) }, names: { extra: 'Шрам' },
    start: (sim) => {
      sim.fighters[0].out = true;
      sim.knockDown(sim.fighters[0], 'нокаут', 'back', 'l');
      if (e === 'final') sim.startAction(sim.fighters[1], 'victory', { dur: 1e9 });
    },
    lines: [
      ...(e === 'final' ? [{ who: 1 as const, text: 'Подвальный — он и есть подвальный.', shot: 'top' as const }] : [{ who: null, text: 'Турнир района выиграл Сталь', shot: 'top' as const }]),
      { who: 2, text: 'Уговор помнишь? Проиграл — уходишь. Чтоб утром я тебя тут не видел.', shot: 'low' },
      { who: null, text: 'Хозяева всех комнат в районе вдруг «уже сдали». Шрам обзвонил каждого', shot: 'low' },
      ...(kidIn(c) ? [{ who: 2 as const, name: 'Тимоха', text: 'Я знаю одно место. Там сухо. Почти.', shot: 'low' as const }] : []),
      { who: null, text: 'Люк за прачечной. Теперь твой дом — канализация', shot: 'low' },
    ],
  };
}

// ---------- Fights ----------

/** After a won night: the corridor, and whoever waits there. */
function winScene(c: Career, a: Act2, f: CareerFighter, opp: CareerFighter, round: 1 | 2): SceneSpec {
  const back = round === 2 && opp.name.includes('Тимоха');
  const kir = round === 1 && !!a.flags.kirpichIn;
  const k = kidIn(c);
  const lines: SceneLine[] = back
    ? [
        { who: null, text: 'Раздевалка. Тимоха стоит в дверях в чёрно-золотых трусах', shot: 'wide' },
        { who: 1, text: 'Там правда кондиционер. А поговорить не с кем.', shot: 'over1' },
        { who: 1, text: 'Шрам сказал — после проигрыша можно не приходить. Можно я… к вам?', shot: 'close1' },
        { who: 0, text: 'Ведро и швабра в углу.', shot: 'over0' },
        { who: 1, text: 'Есть!', shot: 'close1' },
      ]
    : kir
      ? [
          { who: null, text: 'Кирпич сидит на канатах, дышит', shot: 'low' },
          { who: 1, text: 'Второй раз. Значит, не случайно.', shot: 'over1' },
          { who: 0, text: 'Ты левую опускаешь. Перед каждым правым.', shot: 'over0' },
          { who: 1, text: '…Спасибо. Мне никто не говорил.', shot: 'close1' },
        ]
      : round === 1
        ? [
            { who: null, text: 'Коридор за рингом. У стены стоит Сталь и медленно хлопает', shot: 'wide' },
            { who: 1, text: 'Неплохо для подвала. Осталось двое. Второй — я.', shot: 'over1' },
            { who: 0, text: 'Я умею считать.', shot: 'over0' },
          ]
        : [
            { who: null, text: 'Полуфинал позади. Зал не расходится, скандирует твоё имя', shot: 'orbit0' },
            { who: null, text: 'Наверху, за стеклом, стоит Шрам. Он не хлопает', shot: 'low' },
            k ? { who: 2, name: 'Тимоха', text: 'Финал! Мы в финале! Можно я поору?', shot: 'close0' } : { who: 0, text: 'Ещё один.', shot: 'close0' },
          ];
  return { map: MAP_BY_ID.ring, a: P(f, 0), b: P(back || kir ? opp : stal(c, f), 1), dist: 2.2, hide: [false, !back && !kir && round === 2], lines };
}

function tourFight(c: Career, a: Act2, f: CareerFighter, round: 1 | 2 | 3): A1Fight {
  const opp = round === 3 ? stalFinal(c, a, f) : rival(c, a, f, round);
  const name = ['', 'Четвертьфинал', 'Полуфинал', 'Финал'][round];
  let pre: SceneSpec;
  if (round === 3) {
    pre = finalFaceoff(c, f);
    if (a.flags.mentor) pre.lines.splice(1, 0, { who: null, text: 'В твоём углу — Николаич в красной майке «Октября». Шепчет: «Левое плечо. И не слушай их»', shot: 'close0' });
  } else if (round === 2 && opp.name.includes('Тимоха'))
    pre = { map: MAP_BY_ID.ring, a: P(f, 0), b: P(opp, 1), dist: 2.2, lines: [
      { who: null, text: 'Полуфинал. Из чужого угла выходит худой пацан в чёрно-золотом', shot: 'wide' },
      { who: 1, text: 'Вы меня не взяли. А они взяли.', shot: 'over1' },
      { who: 0, text: 'Тимоха…', shot: 'close0' },
      { who: 1, text: 'Руки вверх, голова вниз. Я в окно видел.', shot: 'close1' },
    ] };
  else if (round === 1 && a.flags.kirpichIn)
    pre = { map: MAP_BY_ID.ring, a: P(f, 0), b: P(opp, 1), dist: 2.2, lines: [
      { who: null, text: 'Турнир района. Четвертьфинал. Кирпич в перчатках — первый раз в жизни', shot: 'wide' },
      { who: 1, text: 'Реванш.', shot: 'close1' },
      { who: 0, text: 'Без Гуся?', shot: 'over0' },
      { who: 1, text: 'Для себя.', shot: 'close1' },
    ] };
  else {
    const k = clubOf(c, opp.id);
    pre = { map: MAP_BY_ID.ring, a: P(f, 0), b: P(opp, 1), dist: 3, lines: [
      { who: null, text: `Турнир района. ${name}. Свет, канаты, полный зал`, shot: 'wide', act: (s) => (s.scene!.dist = 1.9) },
      { who: null, text: k ? `В том углу — ${short(opp)}, ${k.name}. Весь клуб встал` : `В том углу — ${short(opp)}. Ни клуба, ни знакомых`, shot: 'over1' },
      { who: 1, text: round === 1 ? 'Чемпион подвала? Тут потолки повыше.' : 'До финала один шаг. Мой.', shot: 'over1' },
      { who: 0, text: round === 1 ? 'Падать тоже выше.' : 'Проходи. Если сможешь.', shot: 'close0' },
    ] };
  }
  return {
    opp, tier: round === 3 ? { ...district, rules: { ...district.rules, rounds: 5 } } : district, title: `Турнир района, ${name.toLowerCase()}: ${short(f)} против ${short(opp)}`, pre,
    after: (c2, f2, r) => {
      a.done.push(`t${round}`);
      if (round === 2 && a.flags.fix && !a.flags.fixLay && r.won) a.flags.lisEnemy = 1;
      if (!r.won) return finish(c2, a, round === 3 ? 'final' : 'out', [`${name}: поражение от ${short(opp)}`]);
      f2.fame += round;
      if (round === 3) return finish(c2, a, 'champ', [`Финал: Сталь повержен!`]);
      const lines = [`${name}: победа над ${short(opp)}. ${round === 1 ? 'Через неделю, в субботу, — полуфинал' : 'Через неделю — финал против Стали'}`];
      const scene = winScene(c2, a, f2, opp, round);
      // The boy we once sent away asks to come back after losing to us.
      if (opp.name.includes('Тимоха') && c2.act1) {
        c2.act1.flags.kidScar = 0;
        c2.act1.flags.kid = 1;
        a.flags.kidBack = 1;
        if (!kidIn(c2) && c2.roster.length < MAX_ROSTER) c2.roster.push(kid(c2));
        lines.push('Тимоха ушёл от Шрама и теперь с тобой');
      }
      return { lines, scene };
    },
  };
}

function kidFight(c: Career, a: Act2, f: CareerFighter): A1Fight | null {
  const k = c.roster.find((x) => x.name.includes('Тимоха'));
  if (!k) return null;
  const opp = makeFighter(Math.max(0.01, levelOf(k) - 0.01), 0.5, classOf(k));
  return {
    opp, who: k, tier: { ...place('roof', 1), name: 'Крыша' }, title: `Первый бой Тимохи: против ${short(opp)}`, pre: kidFightScene(c, k, opp, f),
    after: (c2, k2, r) => {
      a.done.push('s6');
      if (r.won) {
        addMood(k2, 30);
        k2.fame += 2;
        a.flags.kidWon = 1;
        return { lines: ['Тимоха победил! Он светится. Известность +2'] };
      }
      return { lines: ['Тимоха проиграл и плачет в полотенце. Боец: «Михалыч говорил: проигрывают все. Встают не все». Тимоха остаётся'] };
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
  no?: (c: Career, a: Act2, f: CareerFighter) => string | null;
  run(c: Career, a: Act2, f: CareerFighter): { lines: string[]; fight?: A1Fight; scene?: SceneSpec };
}
interface Card {
  id: string;
  title: string;
  who: string;
  when(c: Career, a: Act2): boolean;
  text(c: Career, a: Act2, f: CareerFighter): string;
  scene?(c: Career, f: CareerFighter, a: Act2): SceneSpec;
  /** A fight that cannot be put off (the screen is blocked until it is fought). */
  forced?: boolean;
  opts: Opt[];
}

const CARDS: Card[] = [
  {
    id: 's0', title: 'После Кубка', who: 'Шрам и Сталь',
    when: () => true,
    text: () => 'Кубок «Подковы» твой. У стойки ждут Шрам и молодой парень с его глазами — сын, Сталь. Новый уровень: район.',
    scene: (c, f) => ({
      map: MAP_BY_ID.bar, a: P(f, 0), b: P(stal(c, f), 1), dist: 3, extra: { p: P(scar(c, f), 1) }, names: { extra: 'Шрам' },
      lines: [
        { who: null, text: 'Ночь после Кубка. Подвал «Подковы» пустеет', shot: 'wide', act: (s) => (s.scene!.dist = 1.8) },
        { who: 2, text: 'Кубок «Подковы». Мило. Михалыч тоже начинал с этой дыры.', shot: 'group' },
        { who: 2, text: 'Знакомься: мой сын. Через сорок дней Турнир района. Там не байкеры, там мои люди.', shot: 'group' },
        { who: 1, text: 'Чемпион подвала. Звучит как диагноз.', shot: 'over1' },
        { who: 2, text: `Предлагаю уговор. Выиграешь — район твой, ${yard(c) ? 'и ключи от подвала верну' : 'и я больше не спускаюсь в твой подвал'}.`, shot: 'group' },
        { who: 2, text: 'Проиграешь — собираешь вещи и уходишь с моих улиц. Насовсем.', shot: 'group' },
        { who: 0, text: 'По рукам.', shot: 'close0' },
        { who: null, text: 'Рука у Шрама сухая и холодная', shot: 'close1' },
      ],
    }),
    opts: [{ id: 'ok', label: 'Дальше', run: (c, a) => ({ lines: [`Акт 2 «Район». Цель — Турнир района через ${a.tourDay - c.day} дн. Уговор со Шрамом: выиграешь — район твой${yard(c) ? ' и подвал тоже' : ''}, проиграешь — уходишь из района`] }) }],
  },
  {
    id: 's1', title: 'Афиша', who: 'Район',
    when: (c, a) => day2(c, a) >= 3,
    text: (c, a) => `На стене афиша: Турнир района через ${a.tourDay - c.day} дн. Три субботы: четвертьфинал, полуфинал, финал. Приз — пояс района и $3000. Взнос $300.`,
    scene: poster,
    opts: [{ id: 'ok', label: 'Дальше', run: () => ({ lines: ['Цель: выиграть Турнир района. Взнос $300 — до турнира. Проиграешь — по уговору уходишь из района'] }) }],
  },
  {
    id: 's2', title: 'Кирпич у двери', who: 'Кирпич',
    when: (c, a) => day2(c, a) >= 5,
    text: (c) => (c.act1?.flags.kirpichRespect ? 'Кирпич пришёл с сумкой лап: «Буду держать лапы. Бесплатно».' : 'На афише турнира среди восьми фамилий — Кирпичёв. Гусь передал через пацанов: «Кирпич хочет реванша».'),
    scene: (c, f) => (c.act1?.flags.kirpichRespect ? kirpichDoor(c, f) : (undefined as unknown as SceneSpec)),
    opts: [
      { id: 'in', label: '«Заходи»', no: (c) => (c.act1?.flags.kirpichRespect ? null : 'Кирпич не придёт'), run: (_c, a) => {
        a.flags.kirpichGym = 1;
        return { lines: ['Кирпич держит лапы: сила на тренировках растёт на 10% быстрее до конца акта'] };
      } },
      { id: 'no', label: '«Мне не нужна охрана»', no: (c) => (c.act1?.flags.kirpichRespect ? null : 'Кирпич не придёт'), run: (_c, a) => {
        a.flags.kirpichIn = 1;
        return { lines: ['Кирпич пожимает плечами и уходит. Записался на турнир сам'] };
      } },
      { id: 'ok', label: 'Ясно', no: (c) => (c.act1?.flags.kirpichRespect ? 'он стоит у двери' : null), run: (_c, a) => {
        a.flags.kirpichIn = 1;
        return { lines: ['Кирпич — твой соперник в четвертьфинале. И он злой'] };
      } },
    ],
  },
  {
    id: 's3', title: 'Подвальный', who: 'Сталь и Шрам',
    when: (c, a) => day2(c, a) >= 10,
    text: () => 'Шрам с сыном зашли посмотреть, где ты тренируешься. Сталь — фаворит турнира и называет тебя «подвальным».',
    scene: stalVisit,
    opts: [
      { id: 'quiet', label: 'Промолчать', run: (_c, a) => {
        a.flags.stalLax = 1;
        return { lines: ['Сталь ухмыляется. Он тебя недооценивает'] };
      } },
      { id: 'reach', label: '«Я дойду»', run: (_c, a, f) => {
        f.fame += 2;
        a.flags.stalAngry = 1;
        return { lines: ['Сталь злится. Известность +2'] };
      } },
      { id: 'shove', label: 'Толкнуть его', run: (c, a, f) => {
        a.flags.shoved = 1;
        addRel(c, f, stal(c, f), -60);
        return { lines: ['Толчок! Вас растаскивают. Шрам: «Ты об этом пожалеешь». Теперь вы со Сталью заклятые враги'] };
      } },
    ],
  },
  {
    id: 's4', title: 'Записка', who: 'Тётя Валя',
    when: (c, a) => day2(c, a) >= 15,
    text: (c) =>
      c.act1?.ending === 'deal'
        ? 'Шрам прислал конверт: $500 и фото Михалыча с поясом. «Бонус. Чтобы ты не передумал».'
        : c.act1?.ending === 'lost'
          ? 'Во дворе поставили забор и табличку «Частная территория. Железный кулак». Тренироваться негде.'
          : 'Под дверью записка: «Ребятки, приходил мужчина в пиджаке. Предлагает за подвал втрое. Платите $200 в неделю — или съезжайте к первому числу. В.»',
    opts: [
      { id: 'pay', label: 'Заплатить вперёд $400', no: (c) => (c.act1?.ending !== 'ours' ? 'не про тебя' : c.money < 400 ? 'нужно $400' : null), run: (c, _a, f) => {
        c.money -= 400;
        f.sat = 100;
        addMood(f, 8);
        return { lines: ['Тётя Валя: «Мужчине в пиджаке я сказала — занято». И таз пирожков: сытость 100, настроение лучше'] };
      } },
      { id: 'talk', label: 'Поговорить с тётей Валей', no: (c) => (c.act1?.ending !== 'ours' ? 'не про тебя' : null), run: (_c, a) => {
        a.flags.valya = 1;
        return { lines: ['«Михалыч мне двадцать лет полы чинил задаром. Ладно. Но выиграешь турнир — повесишь пояс у меня в прачечной»'] };
      } },
      { id: 'fence', label: 'Перелезать через забор', no: (c) => (c.act1?.ending !== 'lost' ? 'не про тебя' : null), run: () => ({ lines: ['Тренируешься дальше, через забор. Сторож Шрама делает вид, что не заметил'] }) },
      { id: 'guard', label: 'Подружиться со сторожем ($30 на чай)', no: (c) => (c.act1?.ending !== 'lost' ? 'не про тебя' : c.money < 30 ? 'нужно $30' : null), run: (c, a) => {
        c.money -= 30;
        a.flags.yardPal = 1;
        return { lines: ['Сторож дядя Паша тоже ходил к Михалычу. Дал ключ от бытовки с гирями: тренировки во дворе почти как в зале (−10% вместо −20%)'] };
      } },
      { id: 'take', label: 'Взять конверт', no: (c) => (c.act1?.ending !== 'deal' ? 'не про тебя' : null), run: (c, a, f) => {
        c.money += 500;
        addMood(f, -10);
        a.flags.envelope = 1;
        return { lines: ['+$500. На душе гаже'] };
      } },
      { id: 'return', label: 'Вернуть конверт', no: (c) => (c.act1?.ending !== 'deal' ? 'не про тебя' : null), run: (_c, _a, f) => {
        addMood(f, 15);
        f.stats.skill = Math.min(f.caps.skill, f.stats.skill + 0.01);
        return { lines: ['Фото Михалыча оставил себе. Смотришь на него перед тренировкой'] };
      } },
      { id: 'gus', label: 'Позвать Гуся', no: (c) => (c.act1?.flags.gusAlly ? null : 'Гусь тебе не друг'), run: (_c, a) => {
        a.flags.gusUsed = 1;
        return { lines: ['Гусь: «Мужчину в пиджаке я знаю. Поговорю». Всё уладилось'] };
      } },
    ],
  },
  {
    id: 's5', title: 'Лис', who: 'Лис',
    when: (c, a) => day2(c, a) >= 22,
    text: () => 'Букмекер Лис в «Подкове»: поставить на себя (выигрыш вшестеро) или лечь в полуфинале за $800.',
    scene: lisScene,
    opts: [
      { id: 'bet', label: 'Поставить на себя (до $1000)', no: (c) => (c.money < 50 ? 'нужно хотя бы $50' : null), run: (c, a) => {
        a.bet = Math.min(1000, c.money);
        c.money -= a.bet;
        return { lines: [`Ставка $${a.bet} на себя. Выиграешь турнир — получишь $${a.bet * 6}`] };
      } },
      { id: 'fix', label: '«Лягу в полуфинале»', run: (c, a) => {
        c.money += 800;
        a.flags.fix = 1;
        return { lines: ['+$800 сразу. Перед полуфиналом Лис будет в зале'] };
      } },
      { id: 'no', label: '«Я не играю»', run: () => ({ lines: ['Лис улыбается: «Все так говорят. До первого счёта за свет»'] }) },
    ],
  },
  {
    id: 's6', title: 'Первый бой Тимохи', who: 'Тимоха',
    when: (c, a) => c.day !== a.flags.lastCard && day2(c, a) >= 25 && c.roster.some((x) => x.name.includes('Тимоха')),
    text: () => 'Тимоха выходит на свой первый бой на крыше. Ты в его углу.',
    forced: true,
    opts: [{ id: 'go', label: 'В угол Тимохи', run: (c, a, f) => {
      const ft = kidFight(c, a, f);
      if (!ft) {
        a.done.push('s6');
        return { lines: ['Тимохи нет в команде'] };
      }
      return { lines: [], fight: ft };
    } }],
  },
  {
    id: 's7', title: 'Кассета «Урок 2»', who: 'Михалыч (кассета)',
    when: (c, a) => day2(c, a) >= 31,
    text: () => 'Нашлась ещё одна кассета. Михалыч про удары по ногам — и про финал 1989 года.',
    scene: tape2,
    opts: [
      { id: 'train', label: 'Тренироваться по кассете (часть дня)', no: (c, _a, f) => (partsLeft(c, f) < 1 ? 'сегодня уже нет времени' : null), run: (_c, _a, f) => {
        f.craft ??= { hands: 0, legs: 0 };
        f.craft.legs = Math.min(1, f.craft.legs + 0.08);
        f.stats.evasion = Math.min(f.caps.evasion, f.stats.evasion + 0.02);
        f.parts = (f.parts ?? 0) + 1;
        return { lines: ['Урок Михалыча: Ноги +8%, Уклоны +2%'] };
      } },
      { id: 'rewind', label: 'Перемотать назад', no: (c) => (c.act1?.flags.scarSecret ? null : 'нечего искать'), run: (_c, a) => {
        a.flags.rewound = 1;
        return { lines: ['На секунду видно: молодой Шрам в 89-м стоит в углу ринга'] };
      } },
      { id: 'later', label: 'Отложить', run: () => ({ lines: ['Кассета лежит у телевизора'] }) },
    ],
  },
  {
    id: 's8', title: 'Взвешивание', who: 'Сталь',
    when: (c, a) => day2(c, a) >= 36,
    text: (_c, a) => `Взвешивание перед турниром. ${a.flags.fee ? 'Ты в списках.' : 'Взнос ещё не заплачен — $300, иначе тебя не допустят!'}`,
    scene: weighIn,
    opts: [{ id: 'ok', label: 'Дальше', run: (c, a) => ({ lines: [`Турнир через ${a.tourDay - c.day} дн.`] }) }],
  },
  {
    id: 't1', title: 'Турнир района: четвертьфинал', who: 'Арена района',
    when: (c, a) => c.day >= a.tourDay,
    forced: true,
    text: (c, a, f) => `Сегодня Турнир района. Четвертьфинал против ${who(c, rival(c, a, f, 1))}.${a.flags.fee ? '' : ` Взнос $${FEE2} не заплачен!`}`,
    opts: [
      { id: 'go', label: 'На бой', no: (c, a) => (!a.flags.fee ? (c.money >= FEE2 ? 'сначала взнос' : `нет $${FEE2} на взнос`) : null), run: (c, a, f) => ({ lines: [], fight: tourFight(c, a, f, 1) }) },
      { id: 'fee', label: `Заплатить взнос $${FEE2}`, no: (c, a) => (a.flags.fee ? 'уже заплачен' : c.money < FEE2 ? 'не хватает денег' : null), run: (c, a) => {
        c.money -= FEE2;
        a.flags.fee = 1;
        a.pending = 't1';
        return { lines: ['Взнос заплачен. На бой!'] };
      } },
      { id: 'cant', label: 'Не допустили', no: (c, a) => (a.flags.fee || c.money >= FEE2 ? 'ты в игре' : null), run: (c, a) => finish(c, a, 'out', ['Без взноса тебя не пустили. Турнир прошёл без тебя']) },
    ],
  },
  {
    id: 'tfix', title: 'Лис в зале', who: 'Лис',
    when: (c, a) => did(a, 't1') && !!a.flags.fix && !a.flags.fixDecided && c.day >= nightOf(a, 2),
    forced: true,
    text: () => 'Лис сидит в первом ряду и смотрит на тебя. Ты обещал лечь в полуфинале.',
    opts: [
      { id: 'lay', label: 'Лечь', run: (c, a) => {
        a.flags.fixDecided = 1;
        a.flags.fixLay = 1;
        a.done.push('t2');
        return finish(c, a, 'out', ['Лёг в третьем раунде. Лис доволен. Шрам смеётся']);
      } },
      { id: 'fight', label: 'Драться по-настоящему', run: (_c, a) => {
        a.flags.fixDecided = 1;
        return { lines: ['Лис этого не забудет'] };
      } },
    ],
  },
  {
    id: 't2', title: 'Турнир района: полуфинал', who: 'Арена района',
    when: (c, a) => did(a, 't1') && (!a.flags.fix || !!a.flags.fixDecided) && c.day >= nightOf(a, 2),
    forced: true,
    text: (c, a, f) => `Полуфинал против ${who(c, rival(c, a, f, 2))}.`,
    opts: [{ id: 'go', label: 'На бой', run: (c, a, f) => ({ lines: [], fight: tourFight(c, a, f, 2) }) }],
  },
  {
    id: 't3', title: 'Турнир района: финал', who: 'Сталь',
    when: (c, a) => did(a, 't2') && c.day >= nightOf(a, 3),
    forced: true,
    text: () => 'Финал. Сталь. Шрам у его угла.',
    opts: [{ id: 'go', label: 'На бой', run: (c, a, f) => ({ lines: [], fight: tourFight(c, a, f, 3) }) }],
  },

  // --- Friends and the war with «Химики» (act 2, long) ---
  {
    id: 'f1', title: 'Николаич', who: 'Старый тренер «Октября»',
    when: (c, a) => day2(c, a) >= 8,
    text: (c) => `${yard(c) ? 'Во двор зашёл' : 'В подвал спустился'} старик в красной майке «Красного Октября». Знал Михалыча. Предлагает держать тебе лапы по вечерам.`,
    scene: (c, f) => ({
      map: home(c), a: P(f, 0), b: P(nik(c, f), 1), dist: 2.4,
      lines: [
        { who: null, text: yard(c) ? 'Вечер. У турника стоит старик в красной майке' : 'Вечер. По лестнице спускается старик в красной майке', shot: 'low' },
        { who: 1, text: 'Я Михалыча знал. Мы с ним полжизни на одном ринге проторчали.', shot: 'over1' },
        { who: 1, text: 'Видел тебя на Кубке. Левое плечо открываешь, как он. Приходи в «Октябрь» по вечерам — подержу лапы. Бесплатно.', shot: 'over1' },
        { who: 0, text: 'С чего такая доброта?', shot: 'close0' },
        { who: null, text: 'Старик почему-то смотрит в сторону', shot: 'close1' },
        { who: 1, text: 'Должен я Михалычу. Давно. Ему уже не отдать — отдам тебе.', shot: 'close1' },
        { who: 1, text: 'Да и Шрам у меня лучшего ученика увёл. Хочу посмотреть, как ему прилетит.', shot: 'over1' },
      ],
    }),
    opts: [
      { id: 'learn', label: 'Учиться у Николаича', run: (_c, a, f) => {
        a.flags.mentor = 1;
        f.craft ??= { hands: 0, legs: 0 };
        f.craft.hands = Math.min(1, f.craft.hands + 0.06);
        f.stats.skill = Math.min(f.caps.skill, f.stats.skill + 0.01);
        return { lines: ['Николаич теперь в твоём углу. Руки +6%, техника +1%. На финале он будет рядом'] };
      } },
      { id: 'no', label: '«Спасибо, я сам»', run: () => ({ lines: ['Николаич пожимает плечами: «Дверь открыта»'] }) },
    ],
  },
  {
    id: 'h1', title: '«Химики» на рынке', who: '«Химики»',
    when: (c, a) => day2(c, a) >= 12,
    text: () => 'На рынке появились пацаны в чёрных спортивках: каждый грузчик теперь платит им $10 со смены. Говорят, их кормит Шрам.',
    scene: (c, f) => ({
      map: MAP_BY_ID.alley, a: P(f, 0), b: P(zheka(c, f), 1), dist: 3,
      lines: [
        { who: null, text: 'Рынок. За ящиками сидят на корточках трое в спортивках', shot: 'wide', act: (s) => (s.scene!.dist = 2.0) },
        { who: 1, text: 'О, чемпион подвала. С тебя десятка со смены. Рынок теперь наш.', shot: 'over1' },
        { who: 1, text: 'Не нравится — иди жалуйся Шраму. Он нам и платит.', shot: 'close1' },
      ],
    }),
    opts: [
      { id: 'fight', label: '«Рынок не ваш»', run: (c, a, f) => ({ lines: [], fight: streetFight(c, a, f, 'h1', zheka(c, f), [
        { who: 1, text: 'Ну, сам напросился.', shot: 'over1' },
      ], 'Жека убегает, теряя кепку. Рынок аплодирует. Теперь «Химики» точат на тебя зуб', 'Жека сильнее. «Химики» смеются: десятка со смены остаётся') }) },
      { id: 'talk', label: 'Поднять рынок', play: 'market', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (_c, a, f) => {
        a.flags.marketUnion = 1;
        f.fame += 2;
        addMood(f, 8);
        return { lines: ['Сорок человек с ящиками и баба Зина с половником. Жека вспомнил, что он тут проездом. Известность +2. Но «Химики» запомнили, кто это начал'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (_c, a) => {
        a.flags.chemTax = 1;
        return { lines: ['Рынок разошёлся по местам. Жека хлопает в ладоши: «Красиво говорил». Десятка со смены остаётся'] };
      } },
      { id: 'pay', label: 'Платить десятку', run: (_c, a) => {
        a.flags.chemTax = 1;
        return { lines: ['Рынок платит тебе на $10 меньше за смену, пока «Химики» здесь'] };
      } },
    ],
  },
  {
    id: 'd1', title: '«Десант»', who: 'Батя',
    when: (c, a) => day2(c, a) >= 15,
    text: (c) => `${yard(c) ? 'Во двор' : 'В подвал'} зашёл Батя, лидер «Десанта», в тельняшке. Его мужики спорят, кто сильнее — ты или их Сапёр. Предлагает спарринг, без злобы.`,
    scene: (c, f) => ({
      map: home(c), a: P(f, 0), b: P(batya(c, f), 1), dist: 2.6,
      lines: [
        { who: null, text: yard(c) ? 'Во двор входит гора. Тельняшка, берет, кулаки как кувалды' : 'Дверь распахивается. Тельняшка, берет, кулаки как кувалды', shot: 'low' },
        { who: 1, text: 'Здорово, чемпион. Я Батя, «Десант». Мои мужики спорят на ящик пива — ты или наш Сапёр.', shot: 'over1' },
        { who: 1, text: 'И ещё. «Химики» на нашей улице тоже борзеют. Шрамовы шавки. Нам такие соседи не нравятся.', shot: 'close1' },
      ],
    }),
    opts: [
      { id: 'spar', label: 'Спарринг с Сапёром', run: (c, a, f) => ({ lines: [], fight: streetFight(c, a, f, 'd1', saper(c, f), [
        { who: 1, text: 'Без злобы. Но и без поддавков.', shot: 'over1' },
      ], 'Сапёр жмёт руку: «Уважаю». Батя: «Если «Химики» полезут — свистни. «Десант» рядом»', 'Сапёр сильнее, но Батя доволен: «Не сдулся. Если «Химики» полезут — свистни»') }) },
      { id: 'no', label: '«Не до того»', run: (_c, a) => {
        a.flags.desCold = 1;
        return { lines: ['Батя: «Ну, как знаешь». Уходит'] };
      } },
    ],
  },
  {
    id: 'h2', title: 'Два звонка', who: '«Химики»',
    when: (c, a) => did(a, 'h1') && day2(c, a) >= 18,
    text: (c, a) => `Половина четвёртого ночи. Звонит телефон${kidIn(c) ? '. И сразу второй — Тимохин' : ', и одновременно стучат по трубе сверху'}. «Химики» пришли ${a.flags.marketUnion ? 'за смелость рынка' : 'отвечать'} — сразу в двух местах.`,
    scene: (c, f) => ({
      map: home(c), a: P(f, 0), b: P(f, 1), dist: 2.2, hide: [false, true],
      lines: [
        { who: null, text: 'Ночь. Телефон звонит так, будто знает, что случилось', shot: 'wide' },
        { who: 2, name: '📞 Баба Зина', text: 'Горим, сынок! Они ящики подожгли! Рустам с ведром, а ведро дырявое!', shot: 'close0' },
        kidIn(c)
          ? { who: 2, name: '📞 Тимоха', text: 'Это я. Я в твоём углу ночую. Они ломают дверь. Их трое. Я за матами лежу.', shot: 'close0' }
          : { who: 2, name: '📞 Тётя Валя', text: 'Они твою дверь ломают! Я им в окно тазом — а толку!', shot: 'close0' },
        { who: 0, text: 'Чёрт.', shot: 'close0' },
      ],
    }),
    opts: [
      { id: 'go', label: 'Выбежать на улицу', play: 'night', run: () => ({ lines: [] }) },
      { id: 'home', label: '', hidden: true, run: (c, a, f) => {
        const ft = streetFight(c, a, f, 'h2', tolyan(c, f), [
          { who: null, text: kidIn(c) ? 'Дверь на одной петле. Тимоха с шваброй стоит перед коробкой кассет' : 'Дверь на одной петле. Коробка с кассетами ещё цела', shot: 'wide', act: (s) => (s.scene!.dist = 2.0) },
          { who: 1, text: 'О, хозяин. А мы тут убираемся.', shot: 'over1' },
        ], 'Толян вылетел вместе с дверью. Дом цел', 'Толян сильнее, но шум поднял весь двор, и они ушли. Дом цел');
        return { lines: [], fight: { ...ft, tier: { ...ft.tier, map: home(c).id }, pre: { ...ft.pre!, map: home(c) }, after: (c2, f2, r) => {
          a.flags.nightHome = 1;
          a.flags.chemTax = 1;
          const res = ft.after(c2, f2, r);
          return { ...res, lines: [...res.lines, 'Рынок выгорел наполовину: −$10 со смены, пока «Химики» в районе. Баба Зина ничего не сказала. Лучше бы сказала'] };
        } } };
      } },
      { id: 'market', label: '', hidden: true, run: (c, a, f) => {
        a.flags.nightMarket = 1;
        const lost = Math.min(c.money, 80);
        c.money -= lost;
        if (c.act1) c.act1.flags.marketFriend = 1;
        f.fame += 2;
        return { lines: [`Тушили до утра: вёдра, рассол, шампанское с третьего прилавка. Рынок этого не забудет: платит на $10 больше. Известность +2`, `${kidIn(c) ? 'А дома разгром. У Тимохи подбит глаз. «Ничего. Кассеты целые, я на них лежал»' : 'А дома разгром. Кассеты целы: их не заметили'}. Новый мешок и дверь −$${lost}`] };
      } },
      { id: 'desant', label: '', hidden: true, run: (_c, a, f) => {
        a.flags.desHelp = 1;
        addMood(f, 8);
        return { lines: ['Батя тушил рынок в одном тапке, но успел. А к тебе Толян, увидев тельняшки, даже не вошёл. Целы и рынок, и дом. Батя: «Сёма хочет разговора — будет честный. Один на один»'] };
      } },
      { id: 'late', label: '', hidden: true, run: (c, a, f) => {
        a.flags.chemTax = 1;
        const lost = Math.min(c.money, 80);
        c.money -= lost;
        addMood(f, -12);
        return { lines: [`Пока ты стоял с двумя трубками, всё кончилось. Рынок выгорел: −$10 со смены. Дома разгром: −$${lost}`] };
      } },
    ],
  },
  {
    id: 'h3', title: 'Сёма «Хим»', who: 'Сёма «Хим»',
    when: (c, a) => did(a, 'h2') && day2(c, a) >= 28,
    forced: true,
    text: (_c, a) => `Сёма «Хим», лидер «Химиков», вызвал тебя во двор у химзавода.${a.flags.desHelp ? ' «Десант» стоит кругом: бой будет честным.' : ''} Победишь — «Химики» уйдут из района.`,
    opts: [{ id: 'fight', label: 'Во двор', run: (c, a, f) => ({ lines: [], fight: { ...streetFight(c, a, f, 'h3', chem(c, f), [
      { who: null, text: 'Двор у химзавода. Кругом чёрные спортивки', shot: 'wide', act: (s) => (s.scene!.dist = 2.0) },
      ...(a.flags.desHelp ? [{ who: null, text: 'За ними — тельняшки «Десанта». Батя курит: «Один на один, пацаны»', shot: 'low' as const }] : []),
      { who: 1, text: 'Шрам сказал — ты сломаешься. Проверим.', shot: 'over1' },
    ], 'Сёма сидит на асфальте и смеётся сквозь кровь: «Ладно. Уходим. Шраму сам скажешь»', 'Сёма сильнее. «Химики» остаются в районе'), after: (c2, f2, r) => {
      a.done.push('h3');
      if (r.won) {
        a.flags.chemOut = 1;
        a.flags.chemTax = 0;
        f2.fame += 4;
        addMood(f2, 10);
        return { lines: ['«Химики» уходят из района: рынок снова платит полностью, заказа Шрама перед турниром не будет. Известность +4'] };
      }
      f2.energy = Math.max(0, (f2.energy ?? 80) - 40);
      addMood(f2, -10);
      return { lines: ['Сёма сильнее. «Химики» остаются — и перед турниром придут снова. Энергия −40'] };
    } } }) }],
  },
  // --- Гусь (gus.ts) ---
  { ...GUS_CARDS.g1, when: (c, a) => day2(c, a) >= 7 },
  // --- Our own fighter's story (own.ts) ---
  { ...OWN_CARDS.o1, when: (c, a) => day2(c, a) >= 2 && ownDue(c, 1) },
  { ...OWN_CARDS.o2, when: (c, a) => day2(c, a) >= 19 && ownDue(c, 2, 9) },
  // --- The boy at the window, if act 1 ended before he came ---
  {
    id: 'kd', title: 'Пацан у окна', who: 'Тимоха',
    when: (c, a) => day2(c, a) >= 4 && !kidMet(c) && !c.act1?.flags.kidScar,
    text: () => 'Худой пацан вторую неделю ходит за тобой и повторяет удары в воздух. Просится в команду.',
    scene: (c, f) => ({
      map: home(c), a: P(f, 0), b: P(kid(c), 1), dist: 2.6,
      lines: [
        { who: null, text: 'Утро. За спиной кто-то сопит и бьёт воздух', shot: 'wide' },
        { who: 0, text: 'Ты кто?', shot: 'over0' },
        { who: 1, text: 'Тимоха. Я на всех ваших боях был. На Кубке на трубе висел! Возьмите меня, а? Денег нет, но я всё буду делать.', shot: 'over1' },
        { who: 0, text: 'А мать что говорит?', shot: 'over0' },
        { who: 1, text: 'Мама болеет. Она думает, я на шахматах.', shot: 'close1' },
      ],
    }),
    opts: [
      { id: 'take', label: '«Заходи»', no: (c) => (c.roster.length >= MAX_ROSTER ? 'команда полна' : null), run: (c) => {
        c.roster.push(kid(c));
        if (c.act1) c.act1.flags.kid = 1;
        return { lines: ['Тимоха в команде'] };
      } },
      { id: 'home', label: '«Иди домой, пацан»', run: (c) => {
        if (c.act1) c.act1.flags.kidScar = 1;
        return { lines: ['Пацан ушёл. Говорят, его подобрал Шрам'] };
      } },
    ],
  },
  // --- Between the tournament's Saturdays ---
  {
    id: 'x1', title: 'Пять утра', who: 'Сталь',
    when: (c, a) => did(a, 't1') && !did(a, 't2') && c.day >= nightOf(a, 1) + 3,
    text: () => 'Пять утра. Во дворе «Железного кулака» Сталь один бьёт бетонную стену. Без бинтов. Он тебя заметил.',
    scene: (c, f) => ({
      map: MAP_BY_ID.alley, a: P(f, 0), b: P(stal(c, f), 1), dist: 2.8,
      lines: [
        { who: null, text: 'Пять утра. Пробежка. За забором глухие удары', shot: 'low' },
        { who: null, text: 'Сталь бьёт стену. Костяшки в кровь', shot: 'wide' },
        { who: 1, text: 'Чего уставился? Отец сказал: проиграю — я ему не сын.', shot: 'over1' },
        { who: 0, text: 'Так и сказал?', shot: 'over0' },
        { who: 1, text: 'Он всегда говорит то, что думает. В этом вся беда.', shot: 'close1' },
      ],
    }),
    opts: [
      { id: 'wraps', label: 'Отдать ему свои бинты', run: (_c, a, f) => {
        a.flags.stalTalk = 1;
        addMood(f, 6);
        return { lines: ['Сталь долго смотрит на бинты. «Это ничего не меняет». Но берёт'] };
      } },
      { id: 'go', label: 'Побежать дальше', run: () => ({ lines: ['Удары за спиной ещё долго не стихали'] }) },
      { id: 'sting', label: '«Стена сильнее»', run: (_c, a, f) => {
        a.flags.stalAngry = 1;
        a.flags.stalLax = 0;
        f.fame += 1;
        return { lines: ['Сталь орёт вслед. В финале он будет злым — и неосторожным. Известность +1'] };
      } },
    ],
  },
  {
    id: 'x2', title: 'Шрам без пиджака', who: 'Шрам',
    when: (c, a) => did(a, 't2') && !did(a, 't3') && c.day >= nightOf(a, 2) + 2,
    text: () => 'Ночью пришёл Шрам. Один, без охраны. Просит — первый раз в жизни.',
    scene: (c, f) => ({
      map: home(c), a: P(f, 0), b: P(scar(c, f), 1), dist: 2.4,
      lines: [
        { who: null, text: 'Полночь. Шрам один, без машины и без охраны', shot: 'wide' },
        { who: 1, text: 'Я видел твой полуфинал. Ты дерёшься, как он. До конца.', shot: 'over1' },
        { who: 0, text: 'И?', shot: 'over0' },
        { who: 1, text: 'Сын хороший боец. Но он не умеет сдаваться. Я не научил.', shot: 'close1' },
        { who: 1, text: 'Если он ляжет — не добивай. Я тебя никогда ни о чём не просил.', shot: 'close1' },
        { who: null, text: 'Что ответить?', shot: 'close0', dur: 2 },
      ],
    }),
    opts: [
      { id: 'yes', label: '«Не добью. Слово»', run: (_c, a, f) => {
        a.flags.promise = 1;
        addMood(f, 6);
        return { lines: ['Шрам кивает и уходит. На пороге: «Он бы тоже так ответил»'] };
      } },
      { id: 'why', label: '«Что было в восемьдесят девятом?»', run: (_c, a) => {
        a.flags.asked89 = 1;
        return { lines: ['«Я проиграл финал человеку, который меня вырастил. А потом узнал, сколько этот финал стоил». Больше он не сказал ничего'] };
      } },
      { id: 'no', label: '«На ринге поговорим»', run: (_c, a) => {
        a.flags.cold = 1;
        return { lines: ['Лицо Шрама снова каменное: «Я так и думал»'] };
      } },
    ],
  },
  {
    id: 'lx', title: 'Восемьсот долларов', who: 'Человек Лиса',
    when: (c, a) => !!a.flags.lisEnemy && did(a, 't2') && !did(a, 't3') && c.day >= nightOf(a, 2) + 4,
    forced: true,
    text: () => 'Ты взял у Лиса $800, чтобы лечь, и не лёг. У подъезда стоит его человек с тетрадкой: «Восемьсот. Или выйдем».',
    scene: (c, f) => ({
      map: MAP_BY_ID.alley, a: P(f, 0), b: P(debtor(c, f), 1), dist: 2.8,
      lines: [
        { who: null, text: 'Подъезд. Человек в кожаном плаще сверяется с тетрадкой', shot: 'wide' },
        { who: 1, text: 'Полуфинал. Восемьсот. Лечь. Не лёг. Всё верно?', shot: 'over1' },
        { who: 0, text: 'Передумал.', shot: 'over0' },
        { who: 1, text: 'Бывает. Тогда — назад. Или я запишу по-другому.', shot: 'close1' },
      ],
    }),
    opts: [
      { id: 'pay', label: 'Вернуть $800', no: (c) => (c.money < 800 ? 'нужно $800' : null), run: (c, a) => {
        c.money -= 800;
        a.flags.lisEnemy = 0;
        return { lines: ['Он вычеркнул строчку: «Приятно иметь дело с честным человеком»'] };
      } },
      { id: 'fight', label: 'Выйти', run: (c, a, f) => ({ lines: [], fight: streetFight(c, a, f, 'lx', debtor(c, f), [
        { who: 1, text: 'Тетрадку подержи. Не помни.', shot: 'over1' },
      ], 'Человек Лиса поднял тетрадку и ушёл хромая. Деньги твои', 'Он забрал своё: и деньги, и пару зубов') }) },
    ],
  },
  // --- «Железные кони» after act 1 ---
  {
    id: 'k1', title: 'Жилетка «Коней»', who: 'Шатун',
    when: (c, a) => !!c.act1?.flags.bkJoin && day2(c, a) >= 7,
    text: () => 'Шатун: «Ты наш. Выйди на Турнир района в жилетке «Коней» — $300 сразу и пиво до конца жизни».',
    opts: [
      { id: 'yes', label: 'Выйти в жилетке', run: (c, a) => {
        c.money += 300;
        a.flags.vest = 1;
        return { lines: ['+$300. «Кони» будут орать громче всех. Шрам морщится'] };
      } },
      { id: 'no', label: '«Я выйду сам за себя»', run: (_c, a) => {
        a.flags.bkWar2 = 1;
        return { lines: ['Шатун долго молчит: «Ну смотри». «Кони» обиделись'] };
      } },
    ],
  },
  {
    id: 'k2', title: 'Предупреждение', who: 'Шатун',
    when: (c, a) => !a.flags.chemOut && !!(c.act1?.flags.bkRespect || (c.act1?.flags.bkJoin && !a.flags.bkWar2)) && c.day >= a.tourDay - 3,
    text: () => 'Ночью у подъезда глушит мотор Шатун: «Шрам заплатил «Химикам», чтоб тебя покалечили до турнира. Завтра. Мы будем рядом, но драться — тебе».',
    opts: [{ id: 'ok', label: 'Готовиться', run: (c, a) => {
      a.flags.chemDay = c.day + 1;
      return { lines: ['Завтра придут «Химики». «Кони» прикроют, если что'] };
    } }],
  },
  {
    id: 'k3', title: '«Химики»', who: 'Сёма «Хим»',
    when: (c, a) => !a.flags.chemOut && !did(a, 't1') && (a.flags.chemDay ? c.day >= a.flags.chemDay : c.day >= a.tourDay - 2),
    forced: true,
    text: () => 'У подъезда пацаны в чёрных спортивках. Впереди Сёма «Хим»: «Ничего личного. Шрам заказал тебя до турнира».',
    opts: [{ id: 'run', label: 'Уходить дворами', play: 'yards', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (_c, _a, f) => {
        addMood(f, 6);
        return { lines: ['Дверь подъезда за спиной. Ни одного синяка перед турниром. Собака до утра гоняла «Химиков» по району'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (c, a, f) => BY.k3.opts.find((x) => x.id === 'fight')!.run(c, a, f) },
      { id: 'fight', label: 'Драться', run: (c, a, f) => ({ lines: [], fight: streetFight(c, a, f, 'k3', chem(c, f), [
      { who: null, text: a.flags.chemDay ? 'Вечер. Чёрные спортивки с полосками. За углом рычат «Кони»' : 'Вечер. Чёрные спортивки с полосками. За углом никого', shot: 'low', act: (s) => (s.scene!.dist = 2.2) },
      { who: 1, text: 'Ничего личного, подвальный. Заказ.', shot: 'over1' },
      { who: 0, text: 'Шрам сам не смог?', shot: 'over0' },
      { who: 1, text: 'Шрам в пиджаке. Ему нельзя пачкаться.', shot: 'close1' },
    ], a.flags.chemDay ? 'Сёма лежит. «Кони» выкатываются из-за угла: «Передайте Шраму — заказ не выполнен»' : 'Сёма лежит. Остальные переглянулись и вспомнили про дела', a.flags.chemDay ? 'Сёма сильнее. «Кони» отогнали «Химиков», но ты весь в синяках' : 'Сёма сильнее. Прохожие вызвали милицию, но ты весь в синяках') }) }],
  },
  {
    id: 'k4', title: 'Реванш «Коней»', who: 'Шатун',
    when: (c, a) => !!((c.act1?.flags.bkWar && !c.act1.flags.bkRespect && !c.act1.flags.bkJoin) || a.flags.bkWar2) && !did(a, 't1') && c.day >= a.tourDay - 1,
    forced: true,
    text: () => 'Ночь перед турниром. Мотоциклы кругом. Шатун снимает шлем: «Шрам тут ни при чём. Это наше. Один на один».',
    opts: [{ id: 'fight', label: 'Драться', run: (c, a, f) => ({ lines: [], fight: streetFight(c, a, f, 'k4', shatun(c, f), [
      { who: null, text: 'Ночь перед турниром. Фары бьют в глаза', shot: 'low', act: (s) => (s.scene!.dist = 2.2) },
      { who: 1, text: 'Шрам тут ни при чём. Это наше.', shot: 'over1' },
      { who: 0, text: 'Давно пора.', shot: 'close0' },
    ], 'Шатун на асфальте. Протягивает руку: «Всё. Мир. Удачи на турнире»', 'Шатун сильнее. «Кони» уезжают. До турнира — с синяками') }) }],
  },
];

/** A street fight of act 2 (the bikers, the hired «Химики»): a loss leaves him tired before the tournament. */
function streetFight(c: Career, a: Act2, f: CareerFighter, id: string, opp: CareerFighter, lines: SceneLine[], win: string, lose: string): A1Fight {
  return {
    opp, tier: { ...place('alley', 0), name: 'Улица' }, title: `${short(f)} против ${short(opp)}`,
    pre: { map: MAP_BY_ID.alley, a: P(f, 0), b: P(opp, 1), dist: 3.2, lines },
    after: (c2, f2, r) => {
      a.done.push(id);
      if (r.won) {
        f2.fame += 3;
        addMood(f2, 8);
        if (id === 'k4') a.flags.bkWar2 = 0;
        return { lines: [`${win}. Известность +3`] };
      }
      if (id === 'h1') a.flags.chemTax = 1;
      if (id === 'lx') c2.money = Math.max(0, c2.money - 800);
      // A friendly sparring costs nothing more than the fight itself.
      if (id === 'd1') return { lines: [lose] };
      f2.energy = Math.max(0, (f2.energy ?? 80) - 40);
      addMood(f2, -10);
      // Beaten up on the eve: it still hurts on the tournament's first night (act2Day).
      if (id === 'k3' || id === 'k4') a.flags.beaten = c2.day;
      return { lines: [`${lose}. Энергия −40`] };
    },
  };
}
/** Лис's man with the notebook (he took $800 to lie down and did not). */
function debtor(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a2debt', () => heavy(f, 0, 'Счетовод «Тетрадка» Плюхин', 'boxing', 'clerk'), f);
}
function chem(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a2chem', () => heavy(f, 0.03, 'Сёма «Хим» Химичев', 'street', 'gopnik'), f);
}

const BY = Object.fromEntries(CARDS.map((x) => [x.id, x]));

/** The act ends. Losing = thrown out of the district into the sewer. */
function finish(c: Career, a: Act2, e: Ending2, lines: string[]): { lines: string[]; scene?: SceneSpec } {
  if (a.ending) return { lines };
  a.ending = e;
  a.pending = 'end';
  const f = main(c);
  if (e === 'champ') {
    c.money += PRIZE2;
    f.fame += 8;
    addMood(f, 20);
    const L = ladder(c);
    L.stage = Math.max(L.stage, 3);
    lines.push(`Акт 2: «Чемпион района». +$${PRIZE2}, пояс района. Открыт город`);
    if (a.bet) {
      c.money += a.bet * 6;
      lines.push(`Лис платит по ставке: +$${a.bet * 6}`);
    }
    if (c.act1?.flags.lost) {
      lines.push('Шрам по уговору отдаёт ключи от подвала: ты снова дома');
      c.act1.flags.lost = 0;
    }
    if (a.flags.valya) {
      f.fame += 2;
      lines.push('Пояс района висит у тёти Вали в прачечной, как обещал. Она водит к нему подруг. Известность +2');
    }
  } else {
    a.flags.sewer = 1;
    addMood(f, -20);
    lines.push(`Акт 2: «${e === 'final' ? 'Финалист' : 'Вылет'}». Уговор есть уговор: ты уходишь из района. Теперь ты живёшь в канализации. Квартплаты нет, но тренироваться тяжелее (−20%)`);
    if (a.bet) lines.push(`Ставка $${a.bet} у Лиса сгорела`);
  }
  return { lines };
}

// ---------- What the career calls ----------

export function act2Check(c: Career): string[] {
  const out = ensureAct2(c);
  const a = act2(c);
  if (a) migrate(c, a);
  if (!a || a.pending || (a.ending && did(a, 'end'))) return out;
  if (a.ending) {
    a.pending = 'end';
    return out;
  }
  // Every 2-3 days at most, unless it cannot wait (the tournament, a fight at the door).
  const rest = c.day - (a.flags.lastCard ?? -99) < 2;
  const card = CARDS.find((x) => !did(a, x.id) && (!rest || x.forced || x.id === 's8') && x.when(c, a));
  if (card) {
    a.pending = card.id;
    a.flags.lastCard = c.day;
    out.push(`🎬 Сюжет: «${card.title}»`);
  }
  return out;
}

/** Midnight. Day-1 tournament fights left unfought are lost. */
export function act2Day(c: Career): string[] {
  const a = act2(c);
  if (!a) return act2Check(c);
  migrate(c, a);
  const out: string[] = [];
  if (c.day === a.tourDay && a.flags.beaten && c.day - a.flags.beaten <= 2) {
    const f = main(c);
    f.energy = Math.min(f.energy ?? 80, 50);
    out.push('Синяки после ночной драки ещё болят: на турнир выходишь с половиной сил');
  }
  // A tournament night passed without our fight: that is the end of it.
  for (const r of [1, 2, 3] as const) {
    if (a.ending || did(a, `t${r}`)) continue;
    if (r > 1 && !did(a, `t${r - 1}`)) break;
    if (c.day > nightOf(a, r)) {
      if (a.pending === `t${r}` || a.pending === 'tfix') a.pending = null;
      out.push(...finish(c, a, 'out', ['Не вышел на бой турнира — техническое поражение']).lines);
    }
    break;
  }
  out.push(...act2Check(c));
  return out;
}

/** Saves from the short act (tournament 23 days in, all in two days): the tournament moves on
 * to leave room for the new chapters; nothing already played changes. */
function migrate(c: Career, a: Act2): void {
  if (a.v === 2) return;
  a.v = 2;
  if (!a.ending && !did(a, 't1')) a.tourDay = Math.max(a.tourDay, c.day + 21);
  if (!did(a, 's0')) a.done.push('s0');
}

export function act2Card(c: Career) {
  const a = act2(c);
  if (!a?.pending) return null;
  const f = main(c);
  if (a.pending === 'end') {
    const e = a.ending!;
    return {
      id: 'end', title: e === 'champ' ? 'Чемпион района' : 'Выселен из района', who: e === 'champ' ? 'Шрам' : 'Сталь и Шрам',
      text: e === 'champ' ? 'Пояс района твой. Шрам смотрит на сына, лежащего на ринге.' : 'Уговор был честный: проиграл — уходишь из района. Дом теперь — канализация.',
      film: true, watched: a.seen.includes('end'), forced: true,
      opts: [{ id: 'close', label: e === 'champ' ? 'Акт 2 пройден' : 'Жить дальше', no: null }],
      sum: decisions(c, 2),
    };
  }
  const card = BY[a.pending];
  const scene = card.scene && !(card.id === 's2' && !c.act1?.flags.kirpichRespect);
  return {
    id: card.id, title: card.title, who: card.who, text: card.text(c, a, f), forced: !!card.forced || waited(c, a.flags.lastCard),
    film: !!scene, watched: a.seen.includes(card.id),
    opts: card.opts.map((o) => ({ id: o.id, label: o.label, no: o.no?.(c, a, f) ?? null, play: o.play, hidden: o.hidden })).filter((o) => o.no !== 'не про тебя'),
  };
}

export function act2Film(c: Career): SceneSpec | null {
  const a = act2(c);
  if (!a?.pending) return null;
  const f = main(c);
  if (a.pending === 'end') return ending2Scene(c, f, a.ending!);
  const card = BY[a.pending];
  if (card.id === 's2' && !c.act1?.flags.kirpichRespect) return null;
  return card.scene?.(c, f, a) ?? null;
}

export function act2Seen(c: Career): void {
  const a = act2(c);
  if (a?.pending && !a.seen.includes(a.pending)) a.seen.push(a.pending);
  save(c);
}

export function act2Choose(c: Career, opt: string): { lines: string[]; fight?: A1Fight; scene?: SceneSpec } {
  const a = act2(c);
  if (!a?.pending) return { lines: [] };
  const f = main(c);
  if (a.pending === 'end') {
    a.done.push('end');
    a.pending = null;
    save(c);
    return { lines: [a.ending === 'champ' ? 'Район твой. Впереди город' : 'Ниже падать некуда. Значит, теперь только вверх'] };
  }
  const card = BY[a.pending];
  const o = card.opts.find((x) => x.id === opt);
  if (!o) return { lines: [] };
  const why = o.no?.(c, a, f);
  if (why) return { lines: [why] };
  const id = a.pending;
  a.pending = null;
  const r = o.run(c, a, f);
  a.flags.lastCard = c.day;
  if (!r.fight && !a.done.includes(id) && !(id === 't1' && opt === 'fee')) a.done.push(id);
  if (id === 't1' && opt === 'fee') a.pending = 't1';
  const mem = kidRemember(c, 2, id, opt);
  if (mem && r.lines.length) r.lines.push(mem);
  c.log.unshift(...r.lines.map((x) => `🎬 ${x}`));
  storyNote(c, r.lines);
  // A fight: the next card waits for its result (act2FightDone).
  if (!a.pending && !r.fight) act2Check(c);
  save(c);
  return r;
}

export function act2FightDone(c: Career, f: CareerFighter, fight: A1Fight, r: FightResult): { lines: string[]; scene?: SceneSpec } {
  const a = act2(c)!;
  storyToll(f, c.day);
  const res = fight.after(c, f, r);
  if (a.pending && a.pending !== 'end' && a.done.includes(a.pending)) a.pending = null;
  if (!a.pending) act2Check(c);
  c.log.unshift(...res.lines.map((x) => `🎬 ${x}`));
  storyNote(c, res.lines);
  save(c);
  return res;
}

/** Pays the tournament fee early. */
export function act2Fee(c: Career): string {
  const a = act2(c);
  if (!a || a.ending) return 'Нет турнира';
  if (a.flags.fee) return 'Взнос уже заплачен';
  if (c.money < FEE2) return `Нужно $${FEE2}`;
  c.money -= FEE2;
  a.flags.fee = 1;
  save(c);
  return 'Взнос $300 заплачен: ты в списках Турнира района';
}

export function act2Goal(c: Career): { text: string; debt: number; left: number; fee?: number } | null {
  const a = act2(c);
  if (!a || a.ending) return null;
  const next = [1, 2, 3].map((r) => nightOf(a, r as 1 | 2 | 3)).find((d, i) => !did(a, `t${i + 1}`) && d >= c.day) ?? a.tourDay;
  const ch = c.day >= a.tourDay ? 'Турнир района' : did(a, 'h1') && !did(a, 'h3') ? 'Война с «Химиками»' : did(a, 'h3') ? 'Перед турниром' : 'Новый уровень';
  return { text: `${ch} · следующий бой турнира`, debt: 0, left: next - c.day, fee: a.flags.fee ? 0 : FEE2 };
}

export { gus };
