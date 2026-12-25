// Act 4 of the main story: «Страна» (about 60 days). The telegram of act 3's end leads to the
// television show «Кулак страны»: the producer Вольский («Режиссёр») writes the fights as a script,
// and has been writing ours for a long time. The play is a tour by train: six towns, each with a road
// scene, its own champion and rule; then the country's championship (8 men, three Saturdays).
// The champion in a mask is Данила, Михалыч's son, whom the old man passed over when he left the keys
// to us: the final is about the basement, not the belt. Choices of acts 1-3 decide who sold our story
// to the television, and the silly side quests (memes.ts) help on the night before the final.
import {
  short, save, rating, MAX_ROSTER, storyNote,
  type Career, type CareerFighter, type FightResult,
} from './career';
import { addMood } from './life';
import { story, main, heavy, npc, place } from './story';
import { MAP_BY_ID, type MapId } from './maps';
import { TV } from './arena';
import { storyToll, cannot, DOW, energyOf } from './city';
import { ladder } from './clubs';
import { waited, gus, P, homeMap, type A1Fight, type Act1Card } from './act1';
import { titanOf, timokha, stal, nik, lis } from './act3';
import type { FighterParams } from './config';
import { kidBond, kidCold, kidRemember, kidWrite, gusMood, decisions } from './memory';
import { ownInHall } from './own';
import { catName } from './memes';
import { makeBracket, brMine, brPerson, brDecide, brDay, brTonight, ROUND_NAME, type Bracket } from './bracket';
import type { SceneSpec, SceneLine } from './cutscenes';

export type Ending4 = 'country' | 'final' | 'script';

export interface Act4 {
  v: 1;
  start: number;
  done: string[];
  seen: string[];
  pending: string | null;
  flags: Record<string, number>;
  /** Towns won. */
  wins: number;
  /** Career day of the championship's draw, 0 = not yet. */
  m: number;
  ending?: Ending4;
  ch?: Bracket;
}

/** Days between two story scenes. */
export const GAP4 = 5;
/** Towns to win for the championship; the draw comes by this act day anyway. */
export const NEED4 = 4;
export const DRAW_LATEST = 48;
/** The train goes every third day; the ticket. */
const TRAIN_EVERY = 3;
const TICKET = 50;
export const COUNTRY_PRIZE = 20000;
const LAY = 25000;

export const act4 = (c: Career): Act4 | null => c.act4 ?? null;
const did = (a: Act4, id: string) => a.done.includes(id);
const ad = (c: Career, a: Act4) => c.day - a.start + 1;
const nextSat = (day: number) => day + ((5 - DOW(day) + 7) % 7);
const kidIn = (c: Career) => c.roster.some((x) => x.name.includes('Тимоха'));
export const act4Active = (c: Career) => !!c.act4 && !(c.act4.ending && c.act4.done.includes('end'));

export function ensureAct4(c: Career): string[] {
  if (c.act4 || !c.act3?.ending || !c.act3.done.includes('end')) return [];
  c.act4 = { v: 1, start: c.day + 1, done: [], seen: [], pending: null, flags: {}, wins: 0, m: 0 };
  save(c);
  return ['🎬 Начинается акт 4: «Страна»'];
}

// ---------- People ----------

function volsky(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a4vol', () => {
    const m = heavy(f, -0.2, 'Эдуард «Режиссёр» Вольский', 'street', 'clerk');
    m.height = 1.76;
    return m;
  }, f);
}
/** The country's champion: nobody has seen his face. He boxes the way Михалыч taught. */
export function maskOf(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a4mask', () => {
    const m = heavy(f, 0.1, 'Маска «Чемпион страны»', 'boxing', 'ninja');
    m.record = { w: 40, l: 0, ko: 29 };
    m.story = 'Чемпион страны. Лица никто не видел, голоса не слышал. В анкете прочерк.';
    return m;
  }, f);
}
/** The same man without the mask. */
export const danila = (c: Career, f: CareerFighter): CareerFighter => ({ ...maskOf(c, f), name: 'Данила', skin: 'sovboxer' });
/** The man who fights under our name in towns we have never seen. */
export function double(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a4dbl', () => {
    const m = JSON.parse(JSON.stringify(f)) as CareerFighter;
    m.id = 'a4dbl';
    m.name = 'Геннадий «Тоже Подвальный»';
    m.story = 'Двойник. Актёр кукольного театра, списан по росту.';
    for (const k of Object.keys(m.stats) as (keyof CareerFighter['stats'])[]) m.stats[k] *= k === 'skill' ? 0.86 : 0.96;
    m.gamePlan = [];
    return m;
  }, f);
}
function guard(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a4guard', () => heavy(f, 0.02, 'Каскадёр «Дубль Два» Рогов', 'kickboxing', 'velvet'), f);
}

// ---------- The tour ----------

interface Town {
  id: string;
  name: string;
  /** The champion's own line on the fight screens. */
  bio: string;
  /** What the poster promises (shown on the button's card). */
  what: string;
  map: MapId;
  rounds: number;
  k: number;
  man(f: CareerFighter): CareerFighter;
  road: string;
  opts: { label: string; say: string; p?: (p: FighterParams) => void; cost?: number; pay?: number; energy?: number; mood?: number }[];
  lines: SceneLine[];
  won: string;
  lost: string;
}

export const TOWNS: Town[] = [
  {
    id: 'cheese', bio: 'Двадцать лет на сырном комбинате. Пресс его уважает.', name: 'Сыроград', what: 'комбинат, бой в заводской столовой', map: 'bar', rounds: 3, k: 1,
    man: (f) => heavy(f, -0.03, 'Гоша «Маслобойня» Сырников', 'boxing', 'worker'),
    road: 'Плацкарт. Соседи разложили на столике курицу, яйца и всю свою жизнь. Дядя Коля едет в Сыроград двадцать лет и знает про Гошу всё, но рассказывает с начала. С детского сада.',
    opts: [
      { label: 'Слушать дядю Колю до утра', say: 'К рассвету выяснилось: Гоша бережёт левый бок. Уронил на него сыр, в девяносто первом', p: (p) => { p.strength *= 1.06; }, energy: -15 },
      { label: 'Съесть курицу и спать', say: 'Курица была великолепна. Верхняя полка — нет', p: (p) => { p.cardio = (p.cardio ?? 1) * 1.06; } },
      { label: 'Сыграть с дядей Колей в дурака ($40)', say: 'Ты проиграл сорок долларов и выиграл уважение вагона', cost: 40, mood: 10 },
    ],
    lines: [
      { who: 1, text: 'Я на комбинате пресс рукой подменяю. Когда он устаёт.', shot: 'over1' },
      { who: 0, text: 'Пресс устаёт?', shot: 'over0' },
      { who: 1, text: 'Рядом со мной — да.', shot: 'close1' },
    ],
    won: 'Комбинат выдал приз: голову сыра весом с Тимоху. Проводница взяла за неё отдельный билет',
    lost: 'Пресс не устал. Устал ты. Реванш — следующим поездом',
  },
  {
    id: 'oil', bio: 'Вахтовик. Улыбался один раз, в отпуске.', name: 'Нефтеюг', what: 'бой на крыше вахты, без раундов, платят в полтора раза больше', map: 'roof', rounds: 0, k: 1.5,
    man: (f) => heavy(f, 0.0, 'Факел «Вахта» Мамонтов', 'street', 'docker'),
    road: 'Минус тридцать. В вагоне один обогреватель и сорок вахтовиков. Обогреватель стоит у бригадира. Бригадир едет без улыбки шестой месяц.',
    opts: [
      { label: 'Рассказать бригадиру анекдот', say: 'Бригадир улыбнулся. Вагон не поверил. Обогреватель переехал к тебе', p: (p) => { p.bodySpeed *= 1.02; } },
      { label: 'Греться отжиманиями', say: 'К трём часам ночи отжимался весь вагон. Стёкла запотели', p: (p) => { p.strength *= 1.04; }, energy: -12 },
      { label: 'Терпеть', say: 'Ты терпел. Сосед накрыл тебя тулупом и сказал: «Герой». Без уважения сказал', energy: -8 },
    ],
    lines: [
      { who: null, text: 'Крыша вахты. Внизу факел, вокруг тайга и каски', shot: 'wide' },
      { who: 1, text: 'Раундов нет. Гонг украли. Бьёмся, пока смена не кончится.', shot: 'over1' },
      { who: 0, text: 'А когда кончится?', shot: 'over0' },
      { who: 1, text: 'В марте.', shot: 'close1' },
    ],
    won: 'Каски летят вверх и падают обратно, это ошибка. Мамонтов: «Приезжай на вахту. Нам такие нужны. Нам любые нужны»',
    lost: 'Смена кончилась раньше тебя. Реванш — следующим поездом',
  },
  {
    id: 'fog', bio: 'Водит корабли на слух. Дерётся так же.', name: 'Туманск', what: 'порт, туман такой, что соперника слышно раньше, чем видно', map: 'alley', rounds: 3, k: 1,
    man: (f) => heavy(f, 0.01, 'Лоцман «Гудок» Туманов', 'muaythai', 'docker'),
    road: 'Поезд стоит в тумане второй час. Машинист вышел посмотреть, есть ли рельсы. По вагону ходит старушка и предлагает всем угадать, какой сегодня день.',
    opts: [
      { label: 'Закрыть глаза и слушать вагон', say: 'Ты слышал, как в пятом купе врут. К бою слух — как у кота', p: (p) => { p.mindSpeed *= 1.12; } },
      { label: 'Пойти помочь машинисту', say: 'Рельсы нашлись. Машинист дал дёрнуть гудок. Детская мечта закрыта', mood: 15 },
      { label: 'Угадывать день со старушкой', say: 'Вторник. Она выиграла у тебя пятый раз. Был четверг', p: (p) => { p.skill *= 1.02; }, cost: 10 },
    ],
    lines: [
      { who: null, text: 'Причал. Туман. Где-то рядом кто-то снимает бушлат', shot: 'low' },
      { who: 1, text: 'Я тут.', shot: 'low' },
      { who: 0, text: 'Где?', shot: 'close0' },
      { who: 1, text: 'Вот и я думаю: где ты.', shot: 'over1' },
    ],
    won: 'Туман рассеялся как раз вовремя: весь порт увидел, кто стоит. До этого болели на слух',
    lost: 'Ты так и не понял, откуда прилетело. Реванш — следующим поездом',
  },
  {
    id: 'sci', bio: 'Доцент кафедры ударных процессов. Каждый бой сначала решает на доске.', name: 'Академгород', what: 'бой в спортзале института, соперник всё рассчитал', map: 'dojo', rounds: 3, k: 1.1,
    man: (f) => {
      const m = heavy(f, 0.02, 'Доцент «Интеграл» Лямбдин', 'karate', 'student');
      m.stats.mindSpeed *= 1.1;
      m.aggression = 0.3;
      return m;
    },
    road: 'В купе трое физиков спорят, сколько весит твой удар. На салфетке уже формулы. Один просит ударить его портфель. Для науки.',
    opts: [
      { label: 'Ударить портфель', say: 'Портфель улетел в коридор. «Погрешность двести процентов!» — радуются физики. Завтра Доцент получит неверные цифры', p: (p) => { p.strength *= 1.08; } },
      { label: '«А что он не посчитает?»', say: '«Глупость, — сказал самый старый. — Глупость не считается». Ты записал', p: (p) => { p.aggression = Math.min(1, p.aggression + 0.2); p.mindSpeed *= 1.05; } },
      { label: 'Попросить их помолчать', say: 'Они замолчали и стали спорить письменно. Скрип карандашей до утра', energy: -10 },
    ],
    lines: [
      { who: 1, text: 'Вероятность вашей победы — одиннадцать процентов.', shot: 'over1' },
      { who: 0, text: 'А если с левой?', shot: 'close0' },
      { who: 1, text: '…Тринадцать.', shot: 'close1' },
    ],
    won: 'Доцент лежит и диктует: «Запишите. Модель неполная». Институт просит разрешения назвать твоим именем погрешность',
    lost: 'Одиннадцать процентов — это и правда немного. Реванш — следующим поездом',
  },
  {
    id: 'zone', bio: 'Его не существует. Склад существует, но об этом тоже нельзя.', name: 'Сосновка-17', what: 'города нет на карте, бой в клетке, зрители в погонах', map: 'cage', rounds: 3, k: 1.3,
    man: (f) => heavy(f, 0.03, 'Прапорщик «Склад» Тайный', 'mma', 'vdv'),
    road: 'Станции Сосновка-17 не существует. Поезд на ней стоит четыре минуты. В вагон входит человек в штатском: «Вы ничего не видели». Ты и правда ничего не видел. Он расстроился.',
    opts: [
      { label: '«Я на бой»', say: '«На какой бой?» — «На секретный». Он уважительно отвернулся', p: (p) => { p.skill *= 1.02; } },
      { label: 'Обменять тушёнку на пропуск', say: 'Две банки — и тебя везут на бой с мигалкой. Мигалка от светофора', cost: 20, mood: 8, p: (p) => { p.cardio = (p.cardio ?? 1) * 1.05; } },
      { label: 'Идти через лес', say: 'Лес оказался полигоном. Ты теперь очень быстро бегаешь', energy: -20, p: (p) => { p.bodySpeed *= 1.04; } },
    ],
    lines: [
      { who: 1, text: 'Боя не было. Вас тут не было. Меня зовут никак.', shot: 'over1' },
      { who: 0, text: 'На афише написано «Прапорщик Тайный».', shot: 'close0' },
      { who: 1, text: 'Опять. Я же просил не писать.', shot: 'close1' },
    ],
    won: 'Победа. В протоколе вместо имени — чёрная полоса. Прапорщик выписал со склада валенки: «Их тоже не было»',
    lost: 'Поражения не было. Так и записали. Но болит. Реванш — следующим поездом',
  },
  {
    id: 'stone', bio: 'Дал обет молчания двенадцать лет назад. Никто не помнит, почему. Он не говорит.', name: 'Белые Камни', what: 'монастырь в горах, самый сильный соперник турне, 5 раундов', map: 'dojo', rounds: 5, k: 1.2,
    man: (f) => {
      const m = heavy(f, 0.07, 'Тихон «Обет» Молчанов', 'karate', 'karateka');
      m.stats.evasion *= 1.05;
      return m;
    },
    road: 'Дальше поезд не идёт, дальше шестьсот ступеней. На каждой сотой сидит монах и метёт. Метёт ту же ступень, что и вчера.',
    opts: [
      { label: 'Взять вторую метлу', say: 'Ты подмёл сто ступеней. Монах впервые за год сказал слово. Слово было «криво»', p: (p) => { p.skill *= 1.04; p.mindSpeed *= 1.05; }, energy: -15 },
      { label: 'Бежать наверх', say: 'Шестьсот ступеней за четыре минуты. Наверху дали воды и второй раз не дали', p: (p) => { p.cardio = (p.cardio ?? 1) * 1.08; }, energy: -20 },
      { label: 'Спросить дорогу', say: 'Он показал вверх. Вопросов больше не осталось. Ни одного. Вообще', mood: 12 },
    ],
    lines: [
      { who: null, text: 'Двор монастыря. Снег. Тихон кланяется', shot: 'wide' },
      { who: 0, text: 'Правила какие?', shot: 'over0' },
      { who: null, text: 'Тихон молчит. Двенадцать лет', shot: 'close1' },
      { who: 0, text: 'Понял.', shot: 'close0' },
    ],
    won: 'Тихон встал, поклонился и сказал: «Ой». Двенадцать лет молчания. Монахи смотрят на тебя с укором',
    lost: 'Тихон помог тебе встать. Молча. Это было обиднее всего. Реванш — следующим поездом',
  },
];
const TOWN = Object.fromEntries(TOWNS.map((t) => [t.id, t])) as Record<string, Town>;
/** A town's champion, made once. */
const champ = (c: Career, f: CareerFighter, t: Town) => npc(c, story(c), `a4_${t.id}`, () => ({ ...t.man(f), story: t.bio }), f);
const purse = (a: Act4, t: Town) => Math.round(((900 + 150 * a.wins) * t.k * (a.flags.role === 2 ? 1.6 : a.flags.role === 1 ? 1.2 : 1)) / 10) * 10;

function townFight(c: Career, a: Act4, f: CareerFighter, t: Town, o: Town['opts'][number]): A1Fight {
  let opp = champ(c, f, t);
  // The show's villain is hated wherever he comes.
  if (a.flags.role === 2) opp = { ...opp, aggression: Math.min(1, opp.aggression + 0.15) };
  if (t.id === 'fog') opp = { ...opp, stats: { ...opp.stats, mindSpeed: opp.stats.mindSpeed * 0.9 } };
  const pay = purse(a, t);
  return {
    opp, tier: { ...place(t.map, t.rounds), name: t.name }, title: `${t.name}: ${short(f)} против ${short(opp)}`,
    note: `Приз $${pay}. ${o.say}.`,
    boost: (p) => {
      if (t.id === 'fog') p.mindSpeed *= 0.9;
      o.p?.(p);
    },
    pre: {
      map: MAP_BY_ID[t.map], a: P(f, 0), b: P(opp, 1), dist: 3,
      lines: [
        { who: null, text: `${t.name}. ${a.flags.role === 1 ? 'На афише ты — «Герой из подвала»' : a.flags.role === 2 ? 'На афише ты — «Подвальный злодей». Зал свистит заранее' : 'Афиши нет. Вольский вычеркнул тебя из эфира'}`, shot: 'wide', act: (s) => (s.scene!.dist = 2) },
        ...t.lines,
      ],
    },
    after: (c2, f2, r) => {
      if (!r.won) {
        addMood(f2, -6);
        return { lines: [`${t.name}: поражение. ${t.lost}`] };
      }
      a.flags[`won_${t.id}`] = 1;
      a.wins++;
      c2.money += pay;
      f2.record.w++;
      f2.fame += a.flags.role === 1 ? 4 : 3;
      if (t.id === 'cheese') f2.sat = 100;
      return { lines: [`${t.name} взят: +$${pay}. ${t.won}`, ...(a.m ? [] : [`Городов: ${Math.min(a.wins, NEED4)}/${NEED4}`])] };
    },
  };
}

// ---------- Who sold our story ----------

type Leak = 'kid' | 'gus' | 'nik' | 'lis';
export const LEAKS: Leak[] = ['kid', 'gus', 'nik', 'lis'];
/** Whoever the player hurt the most talks to the television. */
export function leakOf(c: Career): Leak {
  // Settled the moment the player answers him.
  const k = c.act4?.flags.leak;
  if (k) return LEAKS[k - 1];
  if (c.act3?.flags.kidGone || kidCold(c)) return 'kid';
  if (gusMood(c) === 'theirs') return 'gus';
  if (c.act3?.flags.nikGone) return 'nik';
  return gusMood(c) === 'wavers' && c.act3?.flags.gusRefused ? 'gus' : 'lis';
}
const LEAK: Record<Leak, { who: string; text: string; line: string; good: string; bad: string }> = {
  kid: {
    who: 'Тимоха',
    text: 'В папке — тетрадка в клеточку. Почерк Тимохи. Всё, что он про тебя записывал, перепечатано по сценам. Он стоит в дверях: «Они сказали, это будет добрый фильм».',
    line: 'Я думал, если тебя покажут по телевизору, ты вспомнишь, что там был я.',
    good: 'Тимоха заплакал, потом засмеялся, потом спросил, покормлен ли кот. Он снова с тобой',
    bad: 'Тимоха положил тетрадку на стол и ушёл. Тетрадку оставил. Последняя страница пустая',
  },
  gus: {
    who: 'Гусь',
    text: 'В папке — страницы из тетради Гуся. С датами, суммами и твоими словами. Гусь сидит на табурете, шляпа на коленях: «Они хорошо заплатили. Первый раз в жизни мне заплатили вовремя».',
    line: 'Двадцать лет я записывал чужие долги. А свой не записал. Вот он сидит перед вами, мой долг.',
    good: 'Гусь достал конверт: «Тут всё, что они дали. Я ни доллара… Я чай купил. Один». Он больше не принесёт им ни строчки',
    bad: 'Гусь надел шляпу. У двери обернулся, хотел что-то сказать и записал это в тетрадь',
  },
  nik: {
    who: 'Николаич',
    text: 'В папке — рассказ про восемьдесят девятый. Так подробно мог рассказать только один человек. Николаич открыл дверь сам: «Ты меня выгнал, а они спросили, как я себя чувствую. Первый раз за десять лет спросили».',
    line: 'Я им про тебя только хорошее говорил. А они вырезали хорошее.',
    good: 'Николаич снял с гвоздя красную майку. «В углу стоять ещё могу. Говорить буду мало». Он вернулся',
    bad: 'Дверь закрылась. За ней долго не щёлкал замок',
  },
  lis: {
    who: 'Лис',
    text: 'В папке — расписки, ставки и фотографии. Лис даже не отпирается: «Я продал твою жизнь за восемь процентов от рекламы. Прости. Надо было просить двенадцать».',
    line: 'Ты для меня как брат. Братьев я тоже продавал.',
    good: 'Лис растерялся: его никогда не прощали. От растерянности отдал пропуск в телецентр и сдачу',
    bad: 'Лис ушёл через окно. Второй этаж. Чихнул внизу и сказал: «Договорились!»',
  },
};

// ---------- Scenes ----------

const alone = (c: Career, f: CareerFighter, lines: SceneLine[], extra: Partial<SceneSpec> = {}): SceneSpec => ({ map: homeMap(c), a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true], lines, ...extra });
const two = (f: CareerFighter, o: CareerFighter, map: SceneSpec['map'], lines: SceneLine[], extra: Partial<SceneSpec> = {}): SceneSpec => ({ map, a: P(f, 0), b: P(o, 1), dist: 2.4, lines, ...extra });

function telegram(c: Career, f: CareerFighter): SceneSpec {
  const e = c.act3!.ending;
  return alone(c, f, [
    { who: null, text: e === 'city' ? 'Пояс города висит на гвозде. Телефон звонит третий день' : e === 'sold' ? 'Дома тихо. Телефон звонит. Ты не берёшь. Он звонит снова' : 'Синяки пожелтели. Телефон звонит', shot: 'wide' },
    { who: 2, name: '📞 Голос', text: 'Добрый вечер. Программа «Кулак страны», прямой эфир, сорок миллионов зрителей. Меня зовут Вольский.', shot: 'close0' },
    { who: 0, text: e === 'city' ? 'Это вы прислали телеграмму?' : 'Вы ошиблись. Я проиграл.', shot: 'close0' },
    { who: 2, name: '📞 Голос', text: e === 'city' ? 'Я люблю телеграммы. Их подшивают.' : e === 'sold' ? 'Я видел. Вы легли очень убедительно. Мне нужны люди, которым есть что исправлять.' : 'Я видел. Проигравших зритель любит дольше. Чемпионы приедаются за неделю.', shot: 'close0' },
    { who: 2, name: '📞 Голос', text: 'Турне. Поезд, шесть городов, в каждом свой чемпион. Возьмёте четыре — чемпионат страны ваш.', shot: 'low' },
    { who: 0, text: 'А Бархат вам кто?', shot: 'close0' },
    { who: 2, name: '📞 Голос', text: 'Бархат? Эпизодическая роль.', shot: 'close0' },
    { who: null, text: 'Гудки. На автоответчике мигает лампочка. А ты точно помнишь: автоответчика у тебя не было', shot: 'low' },
  ]);
}

function castScene(c: Career, f: CareerFighter): SceneSpec {
  return two(f, volsky(c, f), homeMap(c), [
    { who: null, text: 'В подвал спускаются люди с проводами. Последний, в тёмных очках, смотрит на тебя сквозь пальцы, сложенные рамкой', shot: 'wide' },
    { who: 1, text: 'Божественно. Плесень настоящая? Не трогать плесень!', shot: 'over1' },
    { who: 0, text: 'Это моя плесень.', shot: 'over0' },
    { who: 1, text: 'Зритель не смотрит бокс. Зритель смотрит, за кого болеть. Кто вы? Герой? Злодей? Решайте, грим подберём.', shot: 'close1' },
    { who: 0, text: 'Я боец.', shot: 'close0' },
    { who: 1, text: 'Это профессия. А я спрашиваю роль.', shot: 'over1' },
  ]);
}

function doubleScene(c: Career, f: CareerFighter): SceneSpec {
  return two(f, double(c, f), MAP_BY_ID.bar, [
    { who: null, text: 'Дом культуры «Прогресс». На афише твоё имя. На сцене — ты. А ты стоишь в зале', shot: 'wide' },
    { who: 1, text: 'Я вышел из подвала! Подвал вышел из меня!', shot: 'over1' },
    { who: 0, text: 'Я такого не говорил.', shot: 'close0' },
    { who: 1, text: 'Ой. Это вы. А вы ниже, чем я вас играю.', shot: 'close1' },
    { who: 1, text: 'Геннадий. Кукольный театр, амплуа — дерево. Мне сказали: вы согласны. У меня договор! С вашей подписью!', shot: 'over1' },
    { who: null, text: 'Подпись твоя. Ты расписывался за перевод из телецентра. Там было мелко', shot: 'low' },
  ], { dist: 2.8 });
}

function tapeZero(c: Career, f: CareerFighter): SceneSpec {
  return alone(c, f, [
    { who: null, text: 'Коробка с кассетами. На самом дне одна без подписи. Плёнка перемотана на середину', shot: 'low', act: () => (TV.on = true) },
    { who: 'tv', text: '…левую не опускай. Не опускай, говорю. Молодец.', shot: 'tv' },
    { who: 2, name: 'Детский голос', text: 'Пап, а когда вырасту, подвал мне достанется?', shot: 'tv' },
    { who: 'tv', text: 'Кто пол помоет, тому и достанется.', shot: 'tv' },
    { who: 2, name: 'Детский голос', text: 'Ну па-ап.', shot: 'tv' },
    { who: null, text: 'Запись обрывается. Дальше сорок минут пустой плёнки. Он снимал пустой зал', shot: 'tv', act: () => (TV.empty = true) },
    { who: 0, text: 'У него был сын.', shot: 'close0' },
  ], { names: { tv: 'Михалыч' } });
}

function trainScene(c: Career, f: CareerFighter, a: Act4): SceneSpec {
  return two(f, maskOf(c, f), MAP_BY_ID.alley, [
    { who: null, text: 'Ночная станция. Поезд стоит. На перроне один человек. В маске', shot: 'wide' },
    { who: 0, text: 'Не жарко?', shot: 'over0' },
    { who: 1, text: 'Привык.', shot: 'over1' },
    { who: null, text: 'Чемпион страны. Сорок боёв, сорок побед. Говорят, немой. Врут', shot: 'close1' },
    { who: 1, text: a.flags.mailed ? 'Это ты прислал кассету. На телевидение. Без письма.' : 'Как там мешок? Цепь скрипит ещё?', shot: 'close1' },
    { who: 0, text: 'Откуда ты…', shot: 'close0' },
    { who: 1, text: 'Поезд через десять минут. Спрашивай. Или молчи, это я тоже люблю.', shot: 'over1' },
  ], { dist: 2.2 });
}

/** The script's pages: this save's own misfortunes, scene by scene. */
function pages(c: Career): string[] {
  const a3 = c.act3?.flags ?? {};
  const out: string[] = [];
  if (a3.robbed) out.push('«Сцена 9. Подворотня. Дождь. Герой теряет всё. Труба — реквизит». Дата: за неделю до того, как тебя ограбили');
  if ((a3.kidHurt ?? 0) > 0) out.push('«Сцена 14. Ученик и Мясник. Врача вызвать после крупного плана»');
  if (a3.judges) out.push('«Сцена 20. Судьи отдают бой чемпиону. Зал негодует. Рейтинг!»');
  if (c.act1?.ending === 'lost') out.push('«Сцена 3. Герой теряет подвал. Нужен дождь, арендовать дождь»');
  if (c.act2?.flags.sewer || a3.wasSewer) out.push('«Сцена 6. Канализация. Очень хорошо, оставить подольше»');
  if (a3.gift) out.push('«Сцена 11. Подкупленный соперник, затем газета. Проверить, краснеет ли»');
  if (!out.length) out.push('«Сцена 5. Герой впервые выходит на Городской ринг. Дать ему победить»');
  return out.slice(0, 3);
}

function scriptScene(c: Career, f: CareerFighter): SceneSpec {
  const p = pages(c);
  return alone(c, f, [
    { who: null, text: 'Под дверью толстая папка. На обложке: «Кулак страны. Подвальный. Рабочий сценарий»', shot: 'low' },
    ...p.map((x, i): SceneLine => ({ who: null, text: x, shot: i % 2 ? 'low' : 'close0' })),
    { who: 0, text: 'Это не сценарий. Это моя жизнь.', shot: 'close0' },
    { who: null, text: 'Последняя страница: «Финал. Раунд третий. Подвальный падает. Маска стоит. Зал плачет. Титры»', shot: 'close0' },
    { who: null, text: 'Внизу карандашом: «А если не упадёт?» И другой рукой: «Упадёт. Все падают, когда камера подъезжает»', shot: 'low' },
  ]);
}

function leakScene(c: Career, f: CareerFighter): SceneSpec {
  const k = leakOf(c);
  const man = k === 'kid' ? timokha(c) : k === 'gus' ? gus(c, f) : k === 'nik' ? nik(c, f) : lis(c, f);
  return two(f, man, homeMap(c), [
    { who: null, text: 'В сценарии слишком много подробностей. Такое знает только свой', shot: 'low' },
    { who: 1, text: LEAK[k].line, shot: 'over1' },
    { who: null, text: 'Мешок чуть качается. Никто его не трогал', shot: 'wide' },
    { who: 0, text: 'Сколько?', shot: 'close0' },
    { who: 1, text: k === 'kid' ? 'Нисколько. Мне дали значок. «Съёмочная группа».' : k === 'lis' ? 'Обижаешь. Много.' : 'Не в деньгах дело. Хотя дали.', shot: 'close1' },
  ]);
}

function drawScene(c: Career, f: CareerFighter, a: Act4): SceneSpec {
  return two(f, volsky(c, f), MAP_BY_ID.ring, [
    { who: null, text: 'Телецентр. Студия номер один. Восемь стульев, восемь бойцов, сорок камер', shot: 'wide' },
    { who: 1, text: a.wins >= NEED4 ? `Городов: ${a.wins}. Публика вас ${a.flags.role === 2 ? 'ненавидит. Обожаю' : 'знает'}.` : `Городов: ${a.wins}. Мало. Но рейтинг просит вас. Рейтинг не спорит.`, shot: 'over1' },
    { who: 2, text: a.flags.dbl === 2 ? 'Я тоже пришёл! Я за вас!' : 'Удачи, подвальный.', shot: 'group' },
    { who: null, text: 'В дальнем кресле сидит Маска. Перед ним чашка чая. Пить через маску нельзя. Он просто греет руки', shot: 'low' },
  ], { extra: { p: P(a.flags.dbl === 2 ? double(c, f) : titanOf(c, f), 1), side: 1.2 }, names: { extra: a.flags.dbl === 2 ? 'Геннадий' : 'Титан' } });
}

function leverText(c: Career): string {
  const a3 = c.act3;
  if (a3?.ending === 'sold' || c.act2?.flags.fixLay) return '«У меня есть запись, как вы уже ложились за деньги. Ракурс прекрасный. Не упадёте — покажу всей стране».';
  if (c.own?.why === 'sis') return '«Ваша сестра смотрит нашу передачу. Каждую пятницу. Подумайте, что она увидит».';
  if (c.own?.why === 'dad') return '«Ваш отец дал нам интервью. Трогательное. Могу смонтировать хорошо, могу правдиво».';
  return '«Дом, где ваш подвал, купила телекомпания. Вчера. Декорация мне дорога, а жилец — нет».';
}

function leverScene(c: Career, f: CareerFighter): SceneSpec {
  return two(f, volsky(c, f), MAP_BY_ID.ring, [
    { who: null, text: 'Пустая студия. Свет выключают по одному прожектору', shot: 'wide' },
    { who: 1, text: 'Вы прочитали последнюю страницу. Папку под дверь клал я. Актёр должен знать текст.', shot: 'over1' },
    { who: 1, text: 'Третий раунд. Правый боковой. Вы падаете красиво, у вас есть опыт. Двадцать пять тысяч.', shot: 'close1' },
    { who: 0, text: 'А если нет?', shot: 'close0' },
    { who: 1, text: leverText(c).replace(/[«»]/g, ''), shot: 'over1' },
    { who: 1, text: 'Поймите. Страна привыкла, что подвальные падают. Я просто снимаю красиво.', shot: 'close1' },
  ]);
}

function keysScene(c: Career, f: CareerFighter, a: Act4): SceneSpec {
  const ours = homeMap(c).id === 'basement';
  return two(f, maskOf(c, f), homeMap(c), [
    { who: null, text: ours ? 'Ночь. В подвале горит лампа. Ты её не включал' : 'Ночь. У двери подвала кто-то стоит и гладит замок', shot: 'wide' },
    { who: 1, text: 'Третья ступенька скрипит. Он её двадцать лет не чинил, чтобы слышать, кто идёт.', shot: 'over1' },
    { who: null, text: 'Чемпион страны поднимает руку к лицу. Снимает маску', shot: 'close1' },
    { who: null, text: a.flags.knows ? 'Данила. Сын Михалыча' : 'Лицо Михалыча. Моложе на сорок лет', shot: 'low' },
    ...(a.flags.knows ? [{ who: 0 as const, text: 'Данила.', shot: 'close0' as const }] : []),
  ], {
    dist: 2.2,
    next: two(f, danila(c, f), homeMap(c), [
      { who: 1, text: 'Мне было семнадцать. Я уехал и сказал: «Сдохни в своём подвале». Вот так и попрощались.', shot: 'over1' },
      { who: 1, text: 'Вольский показал мне бумагу: «Подвал — малому». Не сыну. Ты понимаешь, как это читается?', shot: 'close1' },
      { who: 0, text: 'Он сказал: тому, кто мыл пол.', shot: 'over0' },
      { who: 1, text: 'Я ни разу не помыл. Ни разу…', shot: 'close1' },
      { who: null, text: 'Он смотрит на ключи у тебя на гвозде. Не на тебя', shot: 'low' },
    ], { dist: 1.9 }),
  });
}

function eveScene(c: Career, f: CareerFighter): SceneSpec {
  return two(f, guard(c, f), MAP_BY_ID.alley, [
    { who: null, text: 'Ночь перед финалом. Во двор въезжает фургон «Телевидение». Без окон', shot: 'low', act: (s) => (s.scene!.dist = 2.2) },
    { who: 1, text: 'Собирайся. Режиссёр хочет репетицию. Падать будем учить.', shot: 'over1' },
    { who: 0, text: 'Я умею.', shot: 'over0' },
    { who: 1, text: 'Вот и повторим. Раз двадцать.', shot: 'close1' },
  ], { dist: 3.2 });
}

const nikHere = (c: Career) => !c.act3?.flags.nikGone && !!c.act2?.flags.mentor;
/** Does Тимоха stand in the corner of the final. */
const kidHere = (c: Career) => kidIn(c) && !kidCold(c);

function finalScene4(c: Career, f: CareerFighter, opp: CareerFighter, a: Act4): SceneSpec {
  const m = c.memes?.flags ?? {};
  const lines: SceneLine[] = [
    { who: null, text: 'Финал. Прямой эфир. Сорок миллионов. Под потолком — камера на рельсах', shot: 'wide', act: (s) => (s.scene!.dist = 1.8) },
  ];
  if (nikHere(c)) lines.push({ who: 2, name: 'Николаич', text: 'Он бьёт, как Михалыч. Значит, и открывается, как Михалыч. После левой. Смотри.', shot: 'close0' });
  if (kidHere(c)) lines.push({ who: 2, name: 'Тимоха', text: 'Полотенце у меня. Ведро у меня. Капа… у меня! В кармане! Я расту!', shot: 'close0' });
  if (a.flags.dbl === 2) lines.push({ who: null, text: 'Геннадий сидит в первом ряду в твоей куртке. Репортёры берут интервью у него', shot: 'low' });
  if (m.granny || m.goose || m.cat) lines.push({ who: null, text: [m.granny ? 'Третий ряд заняли бабушки с термосом' : '', m.goose ? 'Проценты прошли без билета' : '', m.cat ? `В подвале у телевизора сидит ${catName(c)}` : ''].filter(Boolean).join('. '), shot: 'low' });
  if (ownInHall(c)) lines.push({ who: null, text: 'В седьмом ряду свои. Те же, что приходили на финал города', shot: 'low' });
  lines.push(
    a.flags.keys === 1 ? { who: 1, text: 'Ключи я заберу сам.', shot: 'over1' }
      : a.flags.keys === 3 ? { who: 1, text: 'Я досмотрел кассету. До конца. Там сорок минут пустого зала. Он ждал.', shot: 'over1' }
        : { who: 1, text: 'Подвал общий. Пояс — один. Не поддавайся.', shot: 'over1' },
    { who: 0, text: 'Руки вверх, голова вниз.', shot: 'close0' },
  );
  return two(f, opp, MAP_BY_ID.cage, lines, { dist: 3 });
}

export function ending4Scene(c: Career, f: CareerFighter, e: Ending4): SceneSpec {
  const a = act4(c)!;
  const d = danila(c, f);
  const hook: SceneLine[] = [
    { who: null, text: 'Под дверью подвала конверт. Без марки. Бумага дороже двери', shot: 'low' },
    { who: null, text: '«Приглашение. Бои для двенадцати зрителей. Сотый этаж»', shot: 'close0' },
    { who: 0, text: 'У нас в городе нет сотого этажа.', shot: 'close0' },
    { who: null, text: 'В окне прачечной огни. Башня. Вчера казалось, что это звёзды', shot: 'low' },
  ];
  if (e === 'country')
    return two(f, d, MAP_BY_ID.cage, [
      { who: null, text: 'ЧЕМПИОН СТРАНЫ', shot: 'orbit0', act: (_s, fx) => fx.belt(0) },
      { who: 1, text: a.flags.keys === 1 ? 'Ты и правда мыл пол. Так бьют только те, кто мыл.' : a.flags.keys === 3 ? 'Знаешь, что он сказал бы? «Левую опустил». Обоим.' : 'Два ключа — это честно. Мой пусть висит слева.', shot: 'low' },
      { who: null, text: 'Маска лежит на канвасе. Сорок миллионов видят лицо', shot: 'wide' },
      { who: 2, name: 'Вольский', text: 'Реклама! Дайте рекламу! Почему никто не даёт рекламу?!', shot: 'low' },
      ...(kidHere(c) ? [{ who: 2 as const, name: 'Тимоха', text: 'Его нет в сценарии! Этого вообще нет в сценарии!', shot: 'orbit0' as const }] : []),
      ...(a.flags.air ? [{ who: null as null, text: 'Папку со сценарием читают вслух в новостях. С выражением', shot: 'low' as const }] : [{ who: null as null, text: 'Вольский рвёт последнюю страницу. Потом склеивает: «Нет… так даже лучше»', shot: 'low' as const }]),
    ], {
      dist: 2.2,
      start: (s) => {
        s.knockDown(s.fighters[1], 'нокаут', 'back', 'l');
        s.startAction(s.fighters[0], 'victory', { dur: 1e9 });
      },
      next: two(f, d, MAP_BY_ID.basement, [
        { who: null, text: 'Утро. Подвал. Сын Михалыча моет пол', shot: 'wide' },
        { who: 1, text: 'Третью ступеньку чинить?', shot: 'over1' },
        { who: 0, text: 'Не надо. Пусть скрипит.', shot: 'over0' },
        ...hook,
      ], { dist: 2.6 }),
    });
  if (e === 'script')
    return alone(c, f, [
      { who: null, text: 'Титры. Музыка. По телевизору показывают, как ты падаешь. Медленно. С трёх камер', shot: 'wide', act: () => (TV.on = true) },
      { who: null, text: 'Зал плакал. Рейтинг сорок один. Двадцать пять тысяч лежат на столе, где раньше лежали бинты', shot: 'close0' },
      { who: null, text: 'В дверь просунули маску. Внутри записка: «Ты даже не попробовал. Д.»', shot: 'low' },
      { who: 0, text: 'Мыл же пол…', shot: 'close0' },
      { who: null, text: 'Мешок качается. Счёт где-то ещё не дошёл до десяти', shot: 'low' },
    ]);
  const by = story(c).npc.a4beat;
  return two(f, a.flags.lostRound === 3 ? d : (by ?? d), MAP_BY_ID.cage, a.flags.lostRound === 3 ? [
    { who: null, text: 'Чемпион страны не меняется. Но маску он снял сам, и камеры сломались от удивления', shot: 'wide' },
    { who: 1, text: 'Вставай. Он бы сказал: «Упал — встань. Всё остальное ерунда».', shot: 'low' },
    { who: 0, text: 'Он так и говорил.', shot: 'top' },
    { who: 1, text: a.flags.keys === 1 ? 'Ключи оставь себе. Мне хватит третьей ступеньки.' : 'Пойдём. Там пол немытый.', shot: 'low' },
  ] : [
    { who: null, text: a.flags.lostRound ? 'Чемпионат страны закончился раньше финала' : 'В студии трижды назвали твоё имя. Крупный план пустого стула. Рейтинг вырос', shot: 'wide' },
    ...(a.flags.lostRound ? [{ who: 1 as const, text: 'Хороший бой. Сценарист будет в ярости: ты должен был дойти до финала.', shot: 'low' as const }] : []),
  ], {
    dist: 1.7,
    next: alone(c, f, hook),
    ...(a.flags.lostRound ? { start: (s: Parameters<NonNullable<SceneSpec['start']>>[0]) => s.knockDown(s.fighters[0], 'нокаут', 'back', 'l') } : { hide: [false, true] as [boolean, boolean] }),
  });
}

// ---------- Cards ----------

interface Card {
  id: string;
  title: string;
  who: string | ((c: Career) => string);
  when(c: Career, a: Act4): boolean;
  forced?: boolean;
  gap?: number;
  text(c: Career, a: Act4, f: CareerFighter): string;
  scene?(c: Career, f: CareerFighter, a: Act4): SceneSpec;
  opts: {
    id: string; label: string | ((c: Career) => string); play?: string; hidden?: boolean;
    no?(c: Career, a: Act4, f: CareerFighter): string | null;
    run(c: Career, a: Act4, f: CareerFighter): { lines: string[]; fight?: A1Fight; scene?: SceneSpec; stay?: boolean };
  }[];
}

const NOT = 'не про тебя';
const finDay = (a: Act4) => a.ch?.nights[2] ?? 0;

const CARDS: Card[] = [
  {
    id: 'tg', title: 'Прямой эфир', who: 'Голос в трубке', gap: 0,
    when: (c, a) => ad(c, a) >= 1,
    text: () => 'Звонит продюсер Вольский, программа «Кулак страны». Турне: шесть городов, поезд раз в три дня. Возьмёшь четыре — ты в чемпионате страны.',
    scene: (c, f) => telegram(c, f),
    opts: [
      { id: 'go', label: 'Едем', run: () => ({ lines: ['Открыто турне: кнопка «🚂 Поезд» на главной. Нужно взять 4 города из 6'] }) },
      { id: 'why', label: '«Почему я?»', run: (_c, a) => {
        a.flags.asked = 1;
        return { lines: ['«Потому что вы уже полгода в эфире», — сказал Вольский и повесил трубку. Турне открыто: кнопка «🚂 Поезд» на главной. Нужно взять 4 города из 6'] };
      } },
    ],
  },
  {
    id: 'cast', title: 'Роль', who: 'Вольский', gap: 3,
    when: (c, a) => ad(c, a) >= 4,
    text: () => 'В подвале съёмочная группа. Вольский просит выбрать роль. Герой: любовь публики и призы ×1.2. Злодей: призы ×1.6, но соперники злее. Без роли: деньги обычные, на афише пусто.',
    scene: (c, f) => castScene(c, f),
    opts: [
      { id: 'hero', label: 'Герой (призы ×1.2, известность)', run: (_c, a) => {
        a.flags.role = 1;
        return { lines: ['Тебе сшили белый халат с надписью «НАШ». Гладить нельзя. Стирать нельзя. Дышать осторожно'] };
      } },
      { id: 'bad', label: 'Злодей (призы ×1.6, соперники злее)', run: (_c, a) => {
        a.flags.role = 2;
        return { lines: ['Тебе приклеили шрам. Шрам отклеился. Приклеили бровь. «Ненавижу его!» — радостно крикнула гримёрша'] };
      } },
      { id: 'none', label: '«Я не артист»', run: (_c, a, f) => {
        a.flags.role = 3;
        addMood(f, 8);
        return { lines: ['«Без роли тоже роль, — записал Вольский. — Гордый. Долго не живут, но смотрятся». Плесень попросили сохранить'] };
      } },
    ],
  },
  {
    id: 'dbl', title: 'Ты в двух местах', who: 'Газета',
    when: (c, a) => ad(c, a) >= (a.wins >= 1 ? 8 : 20),
    text: () => 'В газете: «Подвальный победил в Заозёрске!» Фото твоё. Ты в Заозёрске не был. Ты даже не знал, что он есть. Завтра «ты» выступаешь в Доме культуры «Прогресс», вход три доллара.',
    scene: (c, f) => doubleScene(c, f),
    opts: [
      { id: 'fight', label: 'Выяснить, кто настоящий', run: (c, a, f) => ({ lines: [], fight: doubleFight(c, a, f) }) },
      { id: 'hire', label: '«Работаешь теперь на меня» ($100)', no: (c) => (c.money < 100 ? 'нужно $100' : null), run: (c, a) => {
        c.money -= 100;
        a.flags.dbl = 2;
        return { lines: ['Геннадий расплакался: «Меня ещё никогда не перекупали». Теперь он на твоей стороне: ходит вместо тебя на интервью. Отвечает лучше'] };
      } },
      { id: 'let', label: 'Пусть гастролирует', run: (c, a, f) => {
        a.flags.dbl = 3;
        c.money += 200;
        f.fame = Math.max(0, f.fame - 3);
        return { lines: ['Он прислал твою долю: $200. И рецензию: «Подвальный сегодня был деревянным». Известность −3'] };
      } },
    ],
  },
  {
    id: 'tape0', title: 'Кассета без подписи', who: 'Михалыч',
    when: (c, a) => ad(c, a) >= 14,
    text: () => 'На дне коробки — кассета без подписи. Михалыч учит кого-то держать левую. Детский голос: «Пап, а подвал мне достанется?» Про сына Михалыч никогда не говорил.',
    scene: (c, f) => tapeZero(c, f),
    opts: [
      { id: 'ask', label: 'Спросить тётю Валю', run: (_c, a) => {
        a.flags.knows = 1;
        return { lines: ['Тётя Валя долго складывала одно и то же полотенце. «Данила. В семнадцать уехал. Михалыч каждый вечер лампу в подвале не гасил. Говорил — проводка»'] };
      } },
      { id: 'mail', label: 'Послать копию на телевидение', run: (_c, a) => {
        a.flags.mailed = 1;
        return { lines: ['Ты отправил копию в «Кулак страны» с запиской: «Вдруг кто узнает голос». Вольский ответил одним словом: «Божественно»'] };
      } },
      { id: 'hide', label: 'Убрать на место', run: (_c, a) => {
        a.flags.tapeHidden = 1;
        return { lines: ['Ты убрал кассету на дно. Ночью кто-то будто спросил: «Пап?» Это труба. Наверное, труба'] };
      } },
    ],
  },
  {
    id: 'kid', title: 'Малыш из подвала', who: 'Тимоха',
    when: (c, a) => ad(c, a) >= 19,
    text: (c) => (kidIn(c)
      ? `Вольский предлагает Тимохе свою передачу: «Малыш из подвала. Каждое утро, после мультиков». ${(c.act3?.flags.kidHurt ?? 0) >= 3 ? 'Драться он больше не может, а тут — камера, свет, костюм.' : 'Камера, свет, костюм.'} Тимоха делает вид, что ему всё равно. Уши красные.`
      : 'В съёмочной группе Вольского кто-то держит кабель. Кепка надвинута на глаза. Ты узнал его по тому, как он стоит: руки вверх, голова вниз. Тимоха.'),
    scene: (c, f) => two(f, timokha(c), kidIn(c) ? homeMap(c) : MAP_BY_ID.ring, kidIn(c) ? [
      { who: 1, text: 'Он сказал, у меня лицо. Представляешь? У меня — лицо!', shot: 'over1' },
      { who: 0, text: 'У тебя и раньше было.', shot: 'over0' },
      { who: 1, text: 'Нет, такое, для телевизора. Там надо каждое утро говорить: «Доброе утро, страна». Я тренировался. На ведре.', shot: 'close1' },
      { who: 1, text: 'Только он сказал: про тебя рассказывать надо. Всё.', shot: 'close1' },
    ] : [
      { who: null, text: 'Коридор телецентра. Парень с кабелем отворачивается', shot: 'wide' },
      { who: 0, text: 'Тимоха.', shot: 'over0' },
      { who: 1, text: 'Ассистент Тимофей. Не мешайте работать.', shot: 'over1' },
      { who: null, text: 'Из кармана у него торчит угол полотенца. Того самого', shot: 'close1' },
    ]),
    opts: [
      { id: 'ask', label: '«А чего хочешь ты?»', no: (c) => (kidIn(c) ? null : NOT), run: (c, a) => {
        a.flags.kidShow = 2;
        addMood(timokha(c), 20);
        return { lines: ['Тимоха молчал минуту. Для него это рекорд. «Хочу в углу стоять. А доброе утро я могу и так сказать». Вольскому он отказал сам'] };
      } },
      { id: 'let', label: '«Иди. Это шанс»', no: (c) => (kidIn(c) ? null : NOT), run: (c, a) => {
        a.flags.kidShow = 1;
        c.money += 300;
        return { lines: ['Тимоха в телевизоре: «Доброе утро, страна!» Про тебя рассказал немного. Только хорошее и про ведро. Принёс домой $300: «Это наши»'] };
      } },
      { id: 'no', label: '«Никакого телевизора»', no: (c) => (kidIn(c) ? null : NOT), run: (_c, a) => {
        a.flags.kidShow = 3;
        return { lines: ['Тимоха кивнул и выключил уши. Вечером из-за стены слышно: «Доброе утро… страна…» Тихо-тихо'] };
      } },
      { id: 'sorry', label: '«Я был неправ. Пойдём домой»', no: (c) => (kidIn(c) ? NOT : null), run: (c, a) => {
        if (c.act3) c.act3.flags.kidGone = 0;
        a.flags.kidBack = 1;
        const back = c.roster.length < MAX_ROSTER;
        if (back) c.roster.push(timokha(c));
        addMood(timokha(c), 20);
        return { lines: [back ? 'Он дотянул кабель до конца, аккуратно свернул и только потом пошёл с тобой. «Полотенце я постирал. Ещё тогда»' : 'Он улыбнулся первый раз за всё время. «Приду. Как место в подвале будет»'] };
      } },
      { id: 'leave', label: 'Не мешать', no: (c) => (kidIn(c) ? NOT : null), run: () => ({ lines: ['Ты прошёл мимо. Кабель за спиной дёрнулся, как будто его хотели бросить'] }) },
    ],
  },
  {
    id: 'train', title: 'Ночная станция', who: 'Маска',
    when: (c, a) => ad(c, a) >= 24 && (a.wins >= 2 || ad(c, a) >= 32),
    text: (_c, a) => `Поезд встал ночью посреди ничего. На перроне один человек в маске: чемпион страны. ${a.flags.mailed ? 'Он знает про кассету.' : 'Он спрашивает, скрипит ли ещё цепь у мешка.'} До отправления десять минут.`,
    scene: (c, f, a) => trainScene(c, f, a),
    opts: [
      { id: 'talk', label: 'Говорить', play: 'mask', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (_c, a, f) => {
        a.flags.trust = 1;
        addMood(f, 8);
        return { lines: ['Он протянул руку. Бинт намотан, как у Михалыча: через большой палец, два раза. «Увидимся в клетке. Там я честный»'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (_c, a) => {
        a.flags.trust = 0;
        return { lines: ['Он зашёл в вагон не простившись. Поезд тронулся. Через стекло видно: он сидит в пустом купе и держит левую'] };
      } },
      { id: 'quiet', label: 'Помолчать вместе', run: (_c, a) => {
        a.flags.trust = 1;
        return { lines: ['Десять минут тишины. Лучший разговор за весь акт. Он кивнул и ушёл в свой вагон'] };
      } },
    ],
  },
  {
    id: 'script', title: 'Рабочий сценарий', who: 'Папка',
    when: (c, a) => ad(c, a) >= 29 && did(a, 'dbl'),
    text: () => 'Под дверью папка со сценарием. Там всё, что с тобой было, самое больное подчёркнуто красным. Последняя страница: «Финал. Раунд третий. Подвальный падает».',
    scene: (c, f) => scriptScene(c, f),
    opts: [
      { id: 'steal', label: 'Забраться в телецентр за оригиналом', play: 'studio', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (_c, a) => {
        a.flags.script = 1;
        return { lines: ['Оригинал у тебя: двести страниц с правками, подписями и сметой. «Дождь арендованный — $400». Это пригодится в прямом эфире'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (_c, a, f) => {
        a.flags.scriptMiss = 1;
        f.energy = Math.max(0, energyOf(f) - 25);
        return { lines: ['Охрана вывела тебя через главный вход. Вольский аплодировал: «Проникновение! Оставляем!» Энергия −25'] };
      } },
      { id: 'burn', label: 'Сжечь', run: (_c, a, f) => {
        a.flags.burnt = 1;
        addMood(f, 12);
        return { lines: ['Горело хорошо. Утром под дверью лежала вторая папка: «Сцена 31. Герой сжигает сценарий»'] };
      } },
    ],
  },
  {
    id: 'who', title: 'Свой человек', who: (c) => LEAK[leakOf(c)].who, gap: 3,
    when: (_c, a) => did(a, 'script'),
    text: (c) => LEAK[leakOf(c)].text,
    scene: (c, f) => leakScene(c, f),
    opts: [
      { id: 'forgive', label: 'Простить', run: (c, a) => {
        const k = leakOf(c);
        a.flags.forgave = 1;
        const out = [LEAK[k].good];
        if (k === 'kid') {
          if (c.act3) c.act3.flags.kidGone = 0;
          if (!kidIn(c) && c.roster.length < MAX_ROSTER) c.roster.push(timokha(c));
          out.push(kidWrite(c, 4, 'Отдал меня телевизору сам себя. То есть я его. А он простил.'));
        }
        if (k === 'nik' && c.act3) c.act3.flags.nikGone = 0;
        if (k === 'lis') a.flags.pass = 1;
        return { lines: out };
      } },
      { id: 'out', label: '«Уходи»', run: (c, a, f) => {
        const k = leakOf(c);
        a.flags.expelled = 1;
        addMood(f, -6);
        const out = [LEAK[k].bad];
        if (k === 'kid' && kidIn(c)) {
          c.roster = c.roster.filter((x) => !x.name.includes('Тимоха'));
          if (!c.roster.some((x) => x.id === c.pick)) c.pick = c.roster[0].id;
          if (c.act3) c.act3.flags.kidGone = 1;
        }
        return { lines: out };
      } },
      { id: 'use', label: '«Передай им вот что…»', run: (c, a) => {
        a.flags.lure = 1;
        return { lines: [`Теперь ${LEAK[leakOf(c)].who} носит Вольскому то, что придумываешь ты. По новому сценарию у тебя болит левая рука. Она не болит. Соперники на чемпионате будут бить в неё`] };
      } },
    ],
  },
  {
    id: 'm1', title: 'Жеребьёвка', who: 'Телецентр', forced: true,
    when: (c, a) => did(a, 'who') && c.day > (a.flags.sceneDay ?? 0) + 2 && (a.wins >= NEED4 || ad(c, a) >= DRAW_LATEST),
    text: (c, a) => `Чемпионат страны. Восемь бойцов, три субботы, прямой эфир. ${a.wins >= NEED4 ? 'Ты прошёл по праву.' : 'Городов не хватило, но зрители прислали мешок писем. Мешок настоящий, письма тоже. Почти все.'} Первый бой через ${nextSat(c.day + 5) - c.day} дн.`,
    scene: (c, f, a) => drawScene(c, f, a),
    opts: [{ id: 'in', label: 'Занять свой стул', run: (c, a, f) => {
      a.m = c.day;
      a.ch = makeCountry(c, a, f);
      return { lines: ['Сетка чемпионата страны готова: кнопка на главной. Четвертьфинал, полуфинал и финал — по субботам'] };
    } }],
  },
  {
    id: 'lev', title: 'Последняя страница', who: 'Вольский', forced: true,
    when: (c, a) => !!a.flags.sfWon && c.day > (a.flags.sfDay ?? 0),
    text: (c) => `Вольский предлагает $${LAY} за падение в третьем раунде финала. ${leverText(c)}`,
    scene: (c, f) => leverScene(c, f),
    opts: [
      { id: 'no', label: '«Я не падаю по команде»', run: (_c, a, f) => {
        a.flags.refused = 1;
        addMood(f, 10);
        return { lines: ['«Все так говорят. Потом подъезжает камера». Вольский выключил последний прожектор и ушёл в темноту. Споткнулся. Не по сценарию'] };
      } },
      { id: 'take', label: `Согласиться ($${LAY})`, run: (c, a, f) => {
        a.flags.took = 1;
        c.money += 5000;
        addMood(f, -15);
        return { lines: ['Аванс: +$5000. Остальное — когда упадёшь. Он пожал тебе руку и попросил ещё раз, для крупного плана'] };
      } },
      { id: 'air', label: 'Отдать сценарий в новости', no: (_c, a) => (a.flags.script ? null : NOT), run: (_c, a, f) => {
        a.flags.air = 1;
        f.fame += 5;
        return { lines: ['В девять вечера диктор читает: «Сцена 9. Подворотня. Дождь». Дочитать не смог, смеялся. Переписать финал Вольскому уже не дадут. Известность +5'] };
      } },
    ],
  },
  {
    id: 'keys', title: 'Третья ступенька', who: 'Маска', forced: true,
    when: (c, a) => did(a, 'lev') && c.day >= finDay(a) - 3,
    text: (_c, a) => `Маска снял маску. ${a.flags.knows ? 'Это Данила, сын Михалыча.' : 'Под ней лицо Михалыча, моложе на сорок лет. Данила. Сын.'} Он дерётся не за пояс. Он думает, что отец выбрал тебя вместо него. И смотрит на ключи.`,
    scene: (c, f, a) => keysScene(c, f, a),
    opts: [
      { id: 'share', label: 'Сделать второй ключ', run: (_c, a, f) => {
        a.flags.keys = 2;
        addMood(f, 12);
        return { lines: ['Вы искали ночью мастера по ключам. Нашли. Он спал. Проснулся, посмотрел на Данилу: «Михалычев? Денег не надо». Теперь на гвозде два ключа'] };
      } },
      { id: 'tape', label: 'Включить ему кассету', no: (_c, a) => (a.flags.mailed ? 'он её уже видел' : null), run: (_c, a) => {
        a.flags.keys = 3;
        return { lines: ['Он смотрел сорок минут пустой плёнки. Не отвернулся ни разу. «Он не проводку чинил, — сказал. — Он лампу для меня жёг»'] };
      } },
      { id: 'no', label: '«Подвал мой. Выиграй»', run: (_c, a) => {
        a.flags.keys = 1;
        return { lines: ['«Вот теперь ты говоришь, как он», — сказал Данила и надел маску. Третья ступенька скрипнула. В финале он будет злым'] };
      } },
    ],
  },
  {
    id: 'eve', title: 'Репетиция', who: 'Люди Вольского', forced: true,
    when: (c, a) => !a.flags.took && c.day === finDay(a) - 1 && did(a, 'keys'),
    text: () => 'Ночь перед финалом. Фургон телевидения без окон. Трое каскадёров приехали «на репетицию». Репетировать будут на тебе.',
    scene: (c, f) => eveScene(c, f),
    opts: [
      { id: 'dbl', label: 'Выслать к ним Геннадия', no: (_c, a) => (a.flags.dbl === 2 ? null : NOT), run: (_c, a, f) => {
        a.flags.eveBy = 1;
        addMood(f, 10);
        return { lines: ['Геннадий вышел в твоей куртке и сел в фургон. Всю ночь он репетировал падение. Двадцать дублей. Утром каскадёры ему хлопали. Ты выспался'] };
      } },
      { id: 'granny', label: 'Лавочка уже вышла во двор', no: (c) => (c.memes?.flags.granny ? null : NOT), run: (_c, a, f) => {
        a.flags.eveBy = 2;
        addMood(f, 10);
        return { lines: ['Три бабушки окружили фургон. «Чья машина? К кому? А почему бледные?» Через час каскадёры чинили в подъезде лампочку. Через два — плакали. Ты выспался'] };
      } },
      { id: 'goose', label: 'Открыть дверь Процентам', no: (c) => (c.memes?.flags.goose ? null : NOT), run: (_c, a, f) => {
        a.flags.eveBy = 3;
        addMood(f, 10);
        return { lines: ['Гусь вышел один. Каскадёров было трое. Это было нечестно по отношению к каскадёрам. Фургон уехал без колпаков. Ты выспался'] };
      } },
      { id: 'brick', label: 'Позвать Кирпича', no: (c) => (c.act1?.flags.kirpichRespect || c.act2?.flags.kirpichGym || c.act3?.flags.kirpichPads ? null : NOT), run: (_c, a, f) => {
        a.flags.eveBy = 4;
        addMood(f, 6);
        return { lines: ['Кирпич вышел с бутербродом. Доел. Вытер руки. Фургон уехал, пока он вытирал'] };
      } },
      { id: 'fight', label: 'Выйти самому', run: (c, a, f) => ({ lines: [], fight: guardFight4(c, a, f) }) },
    ],
  },
  {
    id: 'fx', title: 'Камера подъезжает', who: 'Вольский', forced: true,
    when: (c, a) => !!a.flags.took && c.day === finDay(a) && !!a.ch && !!brMine(c, a.ch),
    text: () => 'День финала. В раздевалке на зеркале приклеена страница: «Раунд третий. Подвальный падает». На гвозде рядом — твои ключи от подвала. Ты не помнишь, как их сюда повесил.',
    opts: [
      { id: 'lie', label: 'Упасть в третьем', run: (c, a) => {
        const { m } = brMine(c, a.ch!)!;
        c.money += LAY - 5000;
        const lines = brDecide(c, a.ch!, m, m.a === a.ch!.ours ? m.b : m.a, 'ring');
        return finish4(c, a, 'script', [`Раунд третий. Камера подъехала. Ты упал. +$${LAY - 5000}`, ...lines]);
      } },
      { id: 'real', label: 'Сорвать страницу и драться', run: (_c, a, f) => {
        a.flags.crossed = 1;
        addMood(f, 20);
        return { lines: ['Ты сложил из страницы самолётик. Он долетел до аппаратной и попал Вольскому в кофе. Аванс ты не вернул'] };
      } },
    ],
  },
  {
    id: 'extra', title: 'Режиссёрская версия', who: 'Вольский', forced: true,
    when: (_c, a) => a.flags.extra === 1,
    text: () => 'Ты выиграл по очкам. Свет гаснет. Голос в динамиках: «Стоп! Снято! А теперь — дополнительный раунд. Рейтинг растёт!» Судьи смотрят в пол. Данила пожимает плечами: «Давай. Ему назло».',
    opts: [{ id: 'go', label: 'Ещё раунд', run: (c, a, f) => ({ lines: [], stay: true, fight: extraFight(c, a, f) }) }],
  },
];
const BY = Object.fromEntries(CARDS.map((x) => [x.id, x]));

// ---------- Fights ----------

function doubleFight(c: Career, a: Act4, f: CareerFighter): A1Fight {
  const d = double(c, f);
  return {
    opp: d, tier: { ...place('bar', 0), name: 'ДК «Прогресс»' }, title: `${short(f)} против «${short(f)}»`,
    pre: two(f, d, MAP_BY_ID.bar, [
      { who: 1, text: 'Можно я сначала произнесу монолог?', shot: 'over1' },
      { who: 0, text: 'Нет.', shot: 'close0' },
      { who: null, text: 'Зал гадает, кто из вас настоящий. Букмекер принимает ставки на обоих', shot: 'wide' },
    ]),
    after: (_c2, f2, r) => {
      if (r.won) {
        a.flags.dbl = 2;
        f2.fame += 3;
        return { lines: ['Настоящий — тот, кто стоит. Геннадий с пола: «Какая органика! Возьмите меня!» Взял. Теперь на интервью ходит он'] };
      }
      a.flags.dbl = 1;
      f2.fame = Math.max(0, f2.fame - 4);
      return { lines: ['Двойник победил. В газете: «Подвальный разоблачил самозванца». Самозванец — ты. Известность −4'] };
    },
  };
}

function guardFight4(c: Career, a: Act4, f: CareerFighter): A1Fight {
  const g = guard(c, f);
  return {
    opp: g, tier: { ...place('alley', 0), name: 'Двор' }, title: `Репетиция: ${short(f)} против ${short(g)}`,
    after: (_c2, f2, r) => {
      if (r.won) {
        a.flags.eveBy = 5;
        addMood(f2, 8);
        return { lines: ['Каскадёр лежит убедительно. «Снято», — сказал ты. Фургон уехал'] };
      }
      f2.energy = Math.max(0, energyOf(f2) - 40);
      return { lines: ['Репетировали до рассвета. Падать ты теперь умеешь. Энергия −40 перед финалом'] };
    },
  };
}

function maskParams(c: Career, f: CareerFighter, a: Act4): CareerFighter {
  const m = maskOf(c, f);
  const k = a.flags.keys;
  const o = k === 1
    ? { ...m, aggression: Math.min(1, m.aggression + 0.2), stats: { ...m.stats, strength: m.stats.strength * 1.06 } }
    : k === 3 ? { ...m, stats: { ...m.stats, mindSpeed: m.stats.mindSpeed * 0.94 } } : m;
  // Once he has shown his face at our door he fights without the mask.
  return a.flags.trust && k && k !== 1 ? { ...o, skin: 'sovboxer', name: 'Данила «Без маски»' } : o;
}

/** What the acts give ours on the final's night. */
function finalBoost(c: Career, a: Act4): (p: FighterParams) => void {
  return (p) => {
    if (c.act3?.flags.cutman && kidIn(c)) p.cardio = (p.cardio ?? 1) * 1.08;
    if (kidHere(c) && kidBond(c) >= 4) p.cardio = (p.cardio ?? 1) * 1.05;
    if (ownInHall(c)) p.cardio = (p.cardio ?? 1) * 1.05;
    if (nikHere(c)) p.skill *= 1.02;
    if (a.flags.eveBy && a.flags.eveBy <= 4) p.bodySpeed *= 1.01;
  };
}
function finalNote4(c: Career, a: Act4): string {
  return [
    kidHere(c) ? 'Тимоха в углу.' : '', nikHere(c) ? 'Николаич в углу: техника +2%.' : '', ownInHall(c) ? 'Свои в зале: дыхание +5%.' : '',
    a.flags.eveBy && a.flags.eveBy <= 4 ? 'Ты выспался: скорость +1%.' : '',
    a.flags.keys === 1 ? 'Данила злой: бьёт сильнее и лезет вперёд.' : a.flags.keys === 3 ? 'Данила думает о кассете: реакция чуть хуже.' : 'Данила дерётся честно.',
    a.flags.air ? 'Сценарий прочитала вся страна: судьи честные.' : 'Победу по очкам Вольский может переиграть. Надёжнее нокаут.',
  ].filter(Boolean).join(' ');
}

function makeCountry(c: Career, a: Act4, f: CareerFighter): Bracket {
  const t = TOWNS.map((x) => champ(c, f, x)).sort((x, y) => rating(x) - rating(y));
  const mask = maskOf(c, f);
  const ti = titanOf(c, f, true);
  const st = stal(c, f);
  const d1 = nextSat(c.day + 5);
  // Ours meets a town's champion, then Титан; Маска waits on the other side.
  return makeBracket('Чемпионат страны', [f, t[a.wins >= 5 ? 0 : 1], ti, t[2], mask, t[3], st, t[4]], f.id, [d1, d1 + 7, d1 + 14], [3, 3, 5], [mask.id, ti.id]);
}

const R4 = ['четвертьфинал', 'полуфинал', 'финал'];

export function act4BrFight(c: Career): A1Fight | null {
  const a = act4(c);
  const br = a?.ch;
  if (!a || !br) return null;
  const mine = brMine(c, br);
  if (!mine) return null;
  const { m, r } = mine;
  const f = brPerson(c, br, br.ours!);
  const id = m.a === f.id ? m.b : m.a;
  const fin = r === 2;
  const base = brPerson(c, br, id);
  let opp = fin && id === maskOf(c, f).id ? maskParams(c, f, a) : base;
  // They were told his left arm hurts: they go for it and walk onto the right.
  if (a.flags.lure && !fin) opp = { ...opp, stats: { ...opp.stats, skill: opp.stats.skill * 0.95 } };
  return {
    who: f, opp, tier: { ...place('cage', br.len[r]), name: br.name }, title: `${br.name}, ${R4[r]}: ${short(f)} против ${short(opp)}`,
    boost: fin ? finalBoost(c, a) : undefined,
    note: fin ? finalNote4(c, a) : a.flags.lure ? 'Соперник уверен, что у тебя болит левая рука.' : undefined,
    pre: fin ? finalScene4(c, f, opp, a) : two(f, opp, MAP_BY_ID.cage, [
      { who: null, text: `Чемпионат страны. ${ROUND_NAME[r]}. Красная лампочка: прямой эфир`, shot: 'wide', act: (s) => (s.scene!.dist = 1.8) },
      ...(opp.name.includes('Титан') ? [{ who: 1 as const, text: c.act3?.ending === 'city' ? 'Ты забрал у меня город. Я не в обиде. Но дальше не пущу.' : 'Я ждал, что ты вернёшься. Хорошо, что вернулся.', shot: 'over1' as const }] : [{ who: 1 as const, text: opp.name.includes('Тихон') ? '…' : 'Второй раз я в поезд не сяду. Давай тут закончим.', shot: 'over1' as const }]),
    ], { dist: 3 }),
    after: (c2, f2, res) => {
      const lines: string[] = [];
      if (fin && res.won && !res.ko && !a.flags.air) {
        a.flags.extra = 1;
        return { lines: ['Гонг. Ты выиграл по очкам. Но свет в студии погас, и титры не пошли…'] };
      }
      lines.push(...brDecide(c2, br, m, res.won ? f2.id : id, 'ring'));
      if (res.won) {
        f2.record.w++;
        f2.fame += 4 + 2 * r;
      } else f2.record.l++;
      if (!res.won) {
        a.flags.lostRound = r + 1;
        story(c2).npc.a4beat = opp;
        return finish4(c2, a, 'final', [`Чемпионат страны: поражение — ${R4[r]}, ${short(opp)}`, ...lines]);
      }
      if (fin) return finish4(c2, a, 'country', ['Чемпионат страны: Маска повержен!', ...lines]);
      if (r === 1) {
        a.flags.sfWon = 1;
        a.flags.sfDay = c2.day;
      }
      return { lines: [`Чемпионат страны: ${R4[r]} выигран. Через неделю — ${R4[r + 1]}`, ...lines] };
    },
  };
}

function extraFight(c: Career, a: Act4, f: CareerFighter): A1Fight {
  const br = a.ch!;
  const m = br.rounds[2][0];
  const opp = maskParams(c, f, a);
  return {
    who: f, opp, tier: { ...place('cage', 1), name: br.name }, title: `Дополнительный раунд: ${short(f)} против ${short(opp)}`,
    note: 'Один раунд. Второй раз переиграть не дадут: зал уже встал.',
    // Both have five rounds behind them.
    boost: (p) => {
      finalBoost(c, a)(p);
      p.cardio = (p.cardio ?? 1) * 0.9;
    },
    after: (c2, f2, res) => {
      a.flags.extra = 2;
      if (!a.done.includes('extra')) a.done.push('extra');
      const lines = brDecide(c2, br, m, res.won ? f2.id : m.a === f2.id ? m.b : m.a, 'ring');
      if (res.won) {
        f2.record.w++;
        f2.fame += 10;
        return finish4(c2, a, 'country', ['Ты выиграл финал дважды за вечер. Второй раз Вольский не нашёл, что сказать', ...lines]);
      }
      f2.record.l++;
      a.flags.lostRound = 3;
      story(c2).npc.a4beat = opp;
      return finish4(c2, a, 'final', ['Дополнительный раунд за Маской. Зал свистит. Данила просит микрофон: «Он выиграл. Вы все видели»', ...lines]);
    },
  };
}

function finish4(c: Career, a: Act4, e: Ending4, lines: string[]): { lines: string[]; scene?: SceneSpec } {
  if (a.ending) return { lines };
  a.ending = e;
  a.pending = 'end';
  const f = main(c);
  if (e === 'country') {
    c.money += COUNTRY_PRIZE;
    f.fame += 15;
    addMood(f, 30);
    const L = ladder(c);
    L.stage = Math.max(L.stage, 5);
    lines.push(`Акт 4: «Чемпион страны». +$${COUNTRY_PRIZE}, пояс страны. Открыты бои за мировой титул`);
  } else if (e === 'final') {
    addMood(f, -8);
    if (a.flags.lostRound === 3) c.money += 6000;
    lines.push(a.flags.lostRound === 3 ? 'Акт 4: «Финалист страны». +$6000. Данила остался тренироваться в подвале' : 'Акт 4: «Выбыл из эфира». Реванш — в следующем сезоне');
  } else {
    addMood(f, -30);
    if (kidIn(c)) lines.push(kidWrite(c, -3, 'Финал. Он упал. Я видел: удара не было.'));
    lines.push('Акт 4: «По сценарию». Рейтинг сорок один процент. Дома никто не включает телевизор');
  }
  return { lines };
}

// ---------- What the career calls ----------

export function act4Check(c: Career): string[] {
  const out = ensureAct4(c);
  const a = act4(c);
  if (!a || a.pending) return out;
  if (a.ending) {
    if (!did(a, 'end')) a.pending = 'end';
    return out;
  }
  const since = c.day - (a.flags.lastCard ?? -99);
  const free = a.flags.sceneDay !== c.day;
  const card = CARDS.find((x) => !did(a, x.id) && (x.forced || (free && since >= (x.gap ?? GAP4))) && x.when(c, a));
  if (card) {
    a.pending = card.id;
    a.flags.lastCard = c.day;
    out.push(`🎬 Сюжет: «${card.title}»`);
  }
  return out;
}

export function act4Day(c: Career): string[] {
  const a = act4(c);
  const out: string[] = [];
  if (a?.ch && !a.ch.done && !a.ending) {
    const r = brDay(c, a.ch);
    if (r.forfeit) out.push(...finish4(c, a, 'final', ['Не вышел на бой чемпионата страны — техническое поражение']).lines);
  }
  out.push(...act4Check(c));
  return out;
}

const roadId = (id: string) => (id.startsWith('r_') ? TOWN[id.slice(2)] : undefined);

export function act4Card(c: Career): Act1Card | null {
  const a = act4(c);
  if (!a?.pending) return null;
  const f = main(c);
  if (a.pending === 'end') {
    const e = a.ending!;
    return {
      id: 'end', title: e === 'country' ? 'Чемпион страны' : e === 'final' ? (a.flags.lostRound === 3 ? 'Финалист страны' : 'Выбыл из эфира') : 'По сценарию', who: e === 'script' ? 'Титры' : 'Страна',
      text: e === 'country' ? 'Пояс страны твой. На гвозде у двери стало тесно.' : e === 'final' ? 'Чемпионат страны позади. Подвал на месте.' : 'Двадцать пять тысяч. И очень тихо.',
      film: true, watched: a.seen.includes('end'), forced: true,
      opts: [{ id: 'close', label: 'Акт 4 пройден', no: null }],
      sum: decisions(c, 4),
    };
  }
  const t = roadId(a.pending);
  if (t)
    return {
      id: a.pending, title: `Поезд: ${t.name}`, who: 'Плацкарт', text: `${t.road} Впереди: ${t.what}. Приз $${purse(a, t)}.`, film: false, watched: true,
      opts: [
        ...t.opts.map((o, i) => ({ id: `o${i}`, label: o.label, no: (o.cost ?? 0) > c.money ? `нужно $${o.cost}` : null })),
        { id: 'back', label: 'Сойти и вернуться домой', no: null },
      ],
    };
  const card = BY[a.pending];
  return {
    id: card.id, title: card.title, who: typeof card.who === 'string' ? card.who : card.who(c), text: card.text(c, a, f),
    forced: !!card.forced || waited(c, a.flags.lastCard), film: !!card.scene, watched: a.seen.includes(card.id),
    opts: card.opts.map((o) => ({ id: o.id, label: typeof o.label === 'string' ? o.label : o.label(c), no: o.no?.(c, a, f) ?? null, play: o.play, hidden: o.hidden })).filter((o) => o.no !== NOT),
  };
}

export function act4Film(c: Career): SceneSpec | null {
  const a = act4(c);
  if (!a?.pending) return null;
  if (a.pending === 'end') return ending4Scene(c, main(c), a.ending!);
  return BY[a.pending]?.scene?.(c, main(c), a) ?? null;
}

export function act4Seen(c: Career): void {
  const a = act4(c);
  if (a?.pending && !a.seen.includes(a.pending)) a.seen.push(a.pending);
  save(c);
}

export function act4Choose(c: Career, opt: string): { lines: string[]; fight?: A1Fight; scene?: SceneSpec } {
  const a = act4(c);
  if (!a?.pending) return { lines: [] };
  const f = main(c);
  if (a.pending === 'end') {
    a.done.push('end');
    a.pending = null;
    save(c);
    return { lines: ['Продолжение следует. Этажом выше. Ста этажами'] };
  }
  const t = roadId(a.pending);
  if (t) {
    a.pending = null;
    const o = t.opts[Number(opt.slice(1))];
    if (opt === 'back' || !o) {
      save(c);
      return { lines: ['Ты сошёл на первой станции. Билет сгорел'] };
    }
    c.money -= o.cost ?? 0;
    f.energy = Math.max(0, energyOf(f) + (o.energy ?? 0));
    if (o.mood) addMood(f, o.mood);
    save(c);
    return { lines: [], fight: townFight(c, a, f, t, o) };
  }
  const card = BY[a.pending];
  const o = card.opts.find((x) => x.id === opt);
  if (!o) return { lines: [] };
  const why = o.no?.(c, a, f);
  if (why) return { lines: [why] };
  const id = a.pending;
  a.pending = null;
  // Written down before the choice changes who is in the team.
  const mem = kidRemember(c, 4, id, opt);
  if (id === 'who') a.flags.leak = LEAKS.indexOf(leakOf(c)) + 1;
  const r = o.run(c, a, f);
  a.flags.sceneDay = c.day;
  a.flags.lastCard = c.day;
  if (!r.stay && !did(a, id)) a.done.push(id);
  if (mem && r.lines.length) r.lines.push(mem);
  c.log.unshift(...r.lines.map((x) => `🎬 ${x}`));
  storyNote(c, r.lines);
  if (!a.pending && !r.fight) act4Check(c);
  save(c);
  return r;
}

export function act4FightDone(c: Career, f: CareerFighter, fight: A1Fight, r: FightResult): { lines: string[]; scene?: SceneSpec } {
  const a = act4(c)!;
  storyToll(f, c.day);
  const res = fight.after(c, f, r);
  if (!a.pending) act4Check(c);
  c.log.unshift(...res.lines.map((x) => `🎬 ${x}`));
  storyNote(c, res.lines);
  save(c);
  return res;
}

/** Buttons on the goal card: the train, the championship. */
export function act4Buttons(c: Career): { id: string; label: string; no: string | null }[] {
  const a = act4(c);
  if (!a || a.ending) return [];
  const out: { id: string; label: string; no: string | null }[] = [];
  if (a.ch && !a.ch.done) out.push({ id: 'br_c4', label: `🏆 Чемпионат страны${brMine(c, a.ch) ? ' · твой бой сегодня!' : brTonight(c, a.ch) >= 0 ? ' · вечер боёв' : ''}`, no: null });
  if (!a.pending && did(a, 'tg') && townList(c).length) out.push({ id: 'train', label: '🚂 Поезд: выбрать город', no: trainNo(c, a) });
  return out;
}
function trainNo(c: Career, a: Act4): string | null {
  const wait = (a.flags.tripDay ?? -99) + TRAIN_EVERY - c.day;
  if (wait > 0) return `следующий через ${wait} дн.`;
  if (a.ch && !a.ch.done && a.ch.nights.some((n) => n - c.day >= 0 && n - c.day <= 1)) return 'скоро бой чемпионата';
  if (c.money < TICKET) return `билет $${TICKET}`;
  return cannot(c, main(c), 2, 25);
}
/** The towns not taken yet. */
export function townList(c: Career): { id: string; name: string; what: string; opp: CareerFighter; purse: number; no: string | null }[] {
  const a = act4(c);
  if (!a || a.ending) return [];
  const f = main(c);
  return TOWNS.filter((t) => !a.flags[`won_${t.id}`]).map((t) => ({ id: t.id, name: t.name, what: t.what, opp: champ(c, f, t), purse: purse(a, t), no: trainNo(c, a) }));
}

export function act4Act(c: Career, id: string): { lines: string[]; screen?: 'c4' | 'train'; opened?: boolean } {
  const a = act4(c);
  if (!a) return { lines: [] };
  if (id.startsWith('go_')) {
    const t = townList(c).find((x) => x.id === id.slice(3));
    if (!t || a.pending) return { lines: ['Сейчас нельзя'] };
    if (t.no) return { lines: [t.no] };
    const f = main(c);
    c.money -= TICKET;
    f.parts = (f.parts ?? 0) + 1;
    a.flags.tripDay = c.day;
    a.pending = `r_${t.id}`;
    save(c);
    return { lines: [], opened: true };
  }
  const b = act4Buttons(c).find((x) => x.id === id);
  if (!b) return { lines: ['Сейчас нельзя'] };
  if (b.no) return { lines: [b.no] };
  return { lines: [], screen: id === 'train' ? 'train' : 'c4' };
}

export function act4Goal(c: Career): { text: string; debt: number; left: number } | null {
  const a = act4(c);
  if (!a || a.ending) return null;
  if (!did(a, 'tg')) return { text: 'Акт 4 «Страна»: жди звонка', debt: 0, left: -1 };
  if (!a.ch) return { text: a.wins >= NEED4 ? 'Города взяты. Жди жеребьёвки чемпионата страны' : `Турне: города ${a.wins}/${NEED4} · поезд раз в три дня`, debt: 0, left: -1 };
  const n = a.ch.nights.find((x) => x >= c.day) ?? finDay(a);
  return { text: `Чемпионат страны · ${R4[Math.max(0, a.ch.nights.indexOf(n))]}`, debt: 0, left: n - c.day };
}
