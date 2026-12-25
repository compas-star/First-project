// Act 5 of the main story: «Мир» (about 60 days). First the «Пентхаус», a closed club where the rich
// watch fights in a tower: four evenings, each with a purse and a gift (coach, doctor, cook, flat) for
// which the contract takes away one of ours: the club's office tells him, in our name, not to call any
// more. Then the world championship (8 men, three Saturdays) in the same tower. The world champion Рекс
// has 52 wins, and the club's owner Невесомов bought them all: Рекс does not know. In 1991 he and
// Михалыч were offered money at the same championship: Михалыч went home, Паша lay down and built the
// tower on it. He offers ours the same: lie down in the final, or become the world champion.
// Plan and truth of the plot: ACT5_PLAN.md.
import { short, save, storyNote, classOf, type Career, type CareerFighter, type FightResult } from './career';
import { addMood } from './life';
import { story, main, heavy, npc, place } from './story';
import { MAP_BY_ID, type MapId } from './maps';
import { TV } from './arena';
import { storyToll, cannot, energyOf, DOW } from './city';
import { waited, gus, P, homeMap, kirpich, type A1Fight, type Act1Card } from './act1';
import { timokha, nik, lis } from './act3';
import { danila, double, LEAKS } from './act4';
import type { FighterParams } from './config';
import { kidCold, kidRemember, kidWrite, gusMood, decisions } from './memory';
import { ownInHall } from './own';
import { ladder } from './clubs';
import { catName } from './memes';
import { makeBracket, brMine, brPerson, brDecide, brDay, brTonight, ROUND_NAME, type Bracket } from './bracket';
import type { SceneSpec, SceneLine } from './cutscenes';

export type Ending5 = 'world' | 'silver' | 'sold';
export type GiftId = 'coach' | 'doctor' | 'cook' | 'flat';

export interface Act5 {
  /** 1 was «Небо», the version with weak gravity: such a save starts the act over. */
  v: 2;
  start: number;
  done: string[];
  seen: string[];
  pending: string | null;
  flags: Record<string, number>;
  /** Evenings won at the club. */
  wins: number;
  gifts: GiftId[];
  /** Who was told not to call any more (TIES ids). */
  lost: string[];
  ending?: Ending5;
  /** The world championship. */
  ch?: Bracket;
}

/** Days between two story scenes. */
export const GAP5 = 5;
/** The championship's draw comes by this day of the act anyway. */
const DRAW_LATEST = 44;
/** The club fights every fourth evening. */
const CLUB_EVERY = 4;
export const WORLD_PRIZE = 50000;
/** Paid for lying down in the final; a tenth at once. */
const LAY = 100000;
const ADVANCE = 10000;

export const act5 = (c: Career): Act5 | null => c.act5 ?? null;
const did = (a: Act5, id: string) => a.done.includes(id);
const ad = (c: Career, a: Act5) => c.day - a.start + 1;
const nextSat = (day: number) => day + ((5 - DOW(day) + 7) % 7);
const kidIn = (c: Career) => c.roster.some((x) => x.name.includes('Тимоха'));
export const act5Active = (c: Career) => !!c.act5 && !(c.act5.ending && c.act5.done.includes('end'));

export function ensureAct5(c: Career): string[] {
  if ((c.act5 && c.act5.v === 2) || !c.act4?.ending || !c.act4.done.includes('end')) return [];
  c.act5 = { v: 2, start: c.day + 1, done: [], seen: [], pending: null, flags: {}, wins: 0, gifts: [], lost: [] };
  save(c);
  return ['🎬 Начинается акт 5: «Мир»'];
}

// ---------- Ours: who is still there ----------

interface Tie {
  id: string;
  name: string;
  has(c: Career): boolean;
  /** The morning after the office had called him. */
  gone: string;
}
/** They are cut off in this order: the club starts with those who will not come to ask why. */
const TIES: Tie[] = [
  { id: 'val', name: 'Тётя Валя', has: () => true, gone: 'Тётя Валя поздоровалась на «вы» и назвала тебя «молодой человек»' },
  { id: 'kirp', name: 'Кирпич', has: (c) => !!(c.act3?.flags.kirpichPads || c.act1?.flags.kirpichRespect || c.act4?.flags.eveBy === 4), gone: 'Кирпич прошёл мимо. Он первый раз в жизни кого-то не заметил' },
  { id: 'gus', name: 'Гусь', has: (c) => gusMood(c) !== 'theirs' && !c.act3?.flags.gusGone && !(c.act4?.flags.expelled && c.act4.flags.leak === 2), gone: 'Гусь закрыл твою страницу в тетради и подвёл черту. По линейке' },
  { id: 'nik', name: 'Николаич', has: (c) => !c.act3?.flags.nikGone && !!c.act2?.flags.mentor && !(c.act4?.flags.expelled && c.act4.flags.leak === 3), gone: 'Николаич снял со стены твою фотографию. Гвоздь оставил' },
  { id: 'dan', name: 'Данила', has: (c) => c.act4?.ending !== 'script' && (c.act4?.flags.keys ?? 1) !== 1, gone: 'Данила повесил свой ключ на другой гвоздь' },
  { id: 'kid', name: 'Тимоха', has: (c) => kidIn(c) && !kidCold(c), gone: 'Тимоха не взял трубку. Он всегда берёт с первого гудка' },
];
const TIE = Object.fromEntries(TIES.map((t) => [t.id, t])) as Record<string, Tie>;
const holding = (c: Career, a: Act5) => TIES.filter((t) => t.has(c) && !a.lost.includes(t.id));
const with5 = (c: Career, a: Act5, id: string) => TIE[id].has(c) && !a.lost.includes(id);
/** Everybody who is for him: people, the hall's own, the yard. */
export function mine5(c: Career): { n: number; names: string[] } {
  const a = act5(c)!;
  const m = c.memes?.flags ?? {};
  const names = holding(c, a).map((t) => t.name);
  if (ownInHall(c)) names.push('свои из седьмого ряда');
  if (m.granny) names.push('бабушки с лавочки');
  if (m.cat) names.push(catName(c));
  if (m.goose) names.push('Проценты');
  if (a.flags.friend) names.push('Геннадий');
  if (a.flags.thai) names.push('Сомчай');
  if (a.flags.mori) names.push('Мори');
  return { n: names.length, names };
}
/** Whom the contract would take next. */
const next = (c: Career, a: Act5): Tie | undefined => holding(c, a)[0];

const GIFT: Record<GiftId, { name: string; what: string; k: string; p(p: FighterParams): void }> = {
  coach: { name: 'Тренер сборной', what: 'двадцать лет готовит чемпионов', k: 'техника +4%', p: (p) => { p.skill *= 1.04; } },
  doctor: { name: 'Личный врач', what: 'клиника, массаж, капельницы', k: 'дыхание +12%', p: (p) => { p.cardio = (p.cardio ?? 1) * 1.12; } },
  cook: { name: 'Личный повар', what: 'завтрак, обед и режим', k: 'сила +5%', p: (p) => { p.strength *= 1.05; } },
  flat: { name: 'Квартира на сороковом', what: 'тишина, вид и кровать шириной с ринг', k: 'реакция +7%', p: (p) => { p.mindSpeed *= 1.07; } },
};
/** What he brings to the act's fights: the gifts, and those who are for him. */
export function boost5(c: Career, a: Act5): (p: FighterParams) => void {
  const n = mine5(c).n;
  return (p) => {
    for (const g of a.gifts) GIFT[g].p(p);
    p.strength *= 1 + 0.008 * n;
    p.cardio = (p.cardio ?? 1) * (1 + 0.02 * n);
    p.mindSpeed *= 1 + 0.006 * n;
  };
}
const mineNote = (c: Career, a: Act5): string => {
  const g = mine5(c);
  return `${g.n ? `Свои с тобой: ${g.n} (${g.names.join(', ')}). С ними легче дышать и крепче бить` : 'Своих рядом нет'}. ${a.gifts.length ? `Клуб дал: ${a.gifts.map((x) => GIFT[x].k).join(', ')}.` : 'Подарков клуба ты не брал.'}`;
};

// ---------- The club's evenings ----------

interface Evening {
  id: string;
  name: string;
  what: string;
  map: MapId;
  rounds: number;
  pay: number;
  d: number;
  man: [name: string, style: CareerFighter['discipline'], skin: CareerFighter['skin'], bio: string];
  gift: GiftId;
  road: string;
  opts: { label: string; say: string; p?: (p: FighterParams) => void; energy?: number; mood?: number; pay?: number }[];
  lines: SceneLine[];
  won: string;
  lost: string;
}

export const EVENINGS: Evening[] = [
  {
    id: 'e1', name: 'Вечер первый', what: 'спортзал клуба, зрителей двенадцать, у каждого своё кресло', map: 'dojo', rounds: 3, pay: 1500, d: 0.02,
    man: ['Арсений «Абонемент» Лужин', 'boxing', 'velvet', 'Сын владельца банка. Тренируется с шести лет, у лучших. Ни разу не дрался за еду.'], gift: 'coach',
    road: 'За тобой прислали машину. Водитель в перчатках, на сиденье плед и меню. В меню вода четырёх видов. Все без газа.',
    opts: [
      { label: 'Выпить всю воду', say: 'Четыре бутылки. Разницы нет, но дышится легко', p: (p) => { p.cardio = (p.cardio ?? 1) * 1.06; } },
      { label: 'Поболтать с водителем', say: 'Водитель сам боксировал. «Лужин бьёт красиво, — сказал он. — Только сначала смотрит в зеркало»', p: (p) => { p.mindSpeed *= 1.06; } },
      { label: 'Пойти пешком, для разминки', say: 'Двенадцать километров. Машина ехала рядом и мигала', p: (p) => { p.bodySpeed *= 1.02; }, energy: -12 },
    ],
    lines: [
      { who: null, text: 'Двенадцать кресел. Кто-то ест виноград вилкой', shot: 'wide' },
      { who: 1, text: 'Я занимаюсь с шести лет. Восемь тренеров. А ты у кого?', shot: 'over1' },
      { who: 0, text: 'У телевизора.', shot: 'close0' },
    ],
    won: 'Лужин сел на пол и улыбнулся: «Папа, меня первый раз ударили по-настоящему!» Папа аплодирует вилкой', lost: 'Кто-то в кресле зевнул. Через четыре дня — следующий вечер',
  },
  {
    id: 'e2', name: 'Вечер второй', what: 'крыша отеля, без раундов, ставки делают часами', map: 'roof', rounds: 0, pay: 2000, d: 0.02,
    man: ['Стропов «Без страховки»', 'street', 'docker', 'Мыл окна этой башни снаружи. Однажды его пригласили внутрь. Драться.'], gift: 'doctor',
    road: 'На крыше отеля ставят на бой часы. Не деньги, а сами часы: снимают с руки и кладут на поднос. Официант ходит с подносом и тикает.',
    opts: [
      { label: 'Поставить на себя свои часы', say: 'Твои часы стоят. То есть не ходят. Поднос взял из уважения', pay: 400 },
      { label: 'Подойти к краю и посмотреть вниз', say: 'Сорок этажей. Ты запомнил, где край. Это пригодится', p: (p) => { p.evasion = (p.evasion ?? 0.5) * 1.08; } },
      { label: 'Помочь официанту донести поднос', say: 'Он шепнул: «Стропов устаёт к третьей минуте. Как все, кто курит на высоте»', p: (p) => { p.cardio = (p.cardio ?? 1) * 1.08; } },
    ],
    lines: [
      { who: 1, text: 'Я эту башню снаружи мыл. Восемь лет. Они мне в окно махали.', shot: 'over1' },
      { who: 0, text: 'А теперь?', shot: 'close0' },
      { who: 1, text: 'А теперь я внутри. И всё равно как снаружи.', shot: 'close1' },
    ],
    won: 'Стропов попросил у тебя адрес подвала. Окон там нет, но он всё равно придёт', lost: 'Поднос унесли. Через четыре дня — следующий вечер',
  },
  {
    id: 'e3', name: 'Вечер третий', what: 'бальный зал с рингом, оркестр, пять раундов', map: 'ring', rounds: 5, pay: 2600, d: 0.03,
    man: ['Капитан «Белые перчатки» Орлов', 'kickboxing', 'sovboxer', 'Чемпион флота. Дерётся по уставу. Устав написал сам.'], gift: 'cook',
    road: 'В бальном зале ринг стоит между роялем и фонтаном. Оркестр спрашивает, под что тебя бить. Дирижёр показывает список.',
    opts: [
      { label: 'Попросить вальс', say: 'Раз-два-три, раз-два-три. Ноги запомнили', p: (p) => { p.bodySpeed *= 1.02; p.evasion = (p.evasion ?? 0.5) * 1.04; } },
      { label: 'Попросить тишину', say: 'Оркестр молчал с большим чувством. Слышно было, как он дышит', p: (p) => { p.mindSpeed *= 1.06; } },
      { label: 'Сыграть самому', say: 'Ты знаешь одну мелодию, одним пальцем. Зал встал. Думал, это гимн', mood: 14 },
    ],
    lines: [
      { who: 1, text: 'По уставу положено представиться. Капитан Орлов.', shot: 'over1' },
      { who: 0, text: 'Подвал. Под прачечной.', shot: 'close0' },
      { who: 1, text: 'Это звание?', shot: 'close1' },
      { who: 0, text: 'Это адрес.', shot: 'over0' },
    ],
    won: 'Орлов отдал честь лёжа. Оркестр сыграл что-то грустное, но быстро', lost: 'Оркестр сыграл марш. Не твой. Через четыре дня — следующий вечер',
  },
  {
    id: 'e4', name: 'Вечер четвёртый', what: 'пентхаус, сотый этаж, последний бой клуба', map: 'sky', rounds: 5, pay: 3300, d: 0.04,
    man: ['Никита «Согласен» Безродный', 'muaythai', 'ninja', 'Прошлогодний победитель клуба. Взял все четыре подарка. Живёт на сороковом, один.'], gift: 'flat',
    road: 'Лифт едет на сотый этаж. Лифтёр смотрит в пол: «Этот, с которым вы сегодня, тоже был из подвала. Ему звонили первое время. Потом перестали. Так в договоре».',
    opts: [
      { label: 'Спросить, как его звали дома', say: '«Никитка, — сказал лифтёр. — Мать приезжала. Не пустили: нет в списке»', p: (p) => { p.skill *= 1.03; } },
      { label: 'Позвонить своим из лифта', say: 'Связи в лифте нет. Ты всё равно поговорил', mood: 10, p: (p) => { p.strength *= 1.03; } },
      { label: 'Молчать до сотого', say: 'Сто этажей тишины. Ты отдохнул за неделю', p: (p) => { p.cardio = (p.cardio ?? 1) * 1.08; } },
    ],
    lines: [
      { who: null, text: 'Сотый этаж. За стеклом облака, под стеклом город', shot: 'wide' },
      { who: 1, text: 'Повар у меня отличный. Врач отличный. Ты первый, кто со мной за месяц заговорил.', shot: 'over1' },
      { who: 0, text: 'А домой?', shot: 'close0' },
      { who: 1, text: 'Там, наверное, замок сменили.', shot: 'close1' },
    ],
    won: 'Никита лежит и просит у лифтёра телефон. Набирает номер по памяти. Там сразу берут трубку', lost: 'Он помог тебе встать и попросил не уходить так быстро. Через четыре дня — реванш',
  },
];
const evening = (a: Act5): Evening | undefined => EVENINGS[a.wins];
const clubMan = (c: Career, f: CareerFighter, x: Evening) => npc(c, story(c), `a5n_${x.id}`, () => ({ ...heavy(f, x.d, x.man[0], x.man[1], x.man[2]), story: x.man[3] }), f);

function clubFight(c: Career, a: Act5, f: CareerFighter, x: Evening, o: Evening['opts'][number]): A1Fight {
  const opp = clubMan(c, f, x);
  return {
    opp, tier: { ...place(x.map, x.rounds), name: 'Клуб «Пентхаус»' }, title: `${x.name}: ${short(f)} против ${short(opp)}`,
    note: `Приз $${x.pay}. ${o.say}. ${mineNote(c, a)}`,
    boost: (p) => {
      boost5(c, a)(p);
      o.p?.(p);
    },
    pre: two(f, opp, MAP_BY_ID[x.map], x.lines, { dist: 2.6 }),
    after: (c2, f2, r) => {
      if (!r.won) {
        addMood(f2, -5);
        return { lines: [`${x.name}: поражение. ${x.lost}`] };
      }
      a.wins++;
      const pay = x.pay + (o.pay ?? 0);
      c2.money += pay;
      f2.record.w++;
      f2.fame += 3;
      a.pending = `g${a.wins}`;
      return { lines: [`${x.name} взят: +$${pay}. ${x.won}`, `Вечеров клуба: ${a.wins}/${EVENINGS.length}`] };
    },
  };
}

// ---------- People of the act ----------

/** The owner of the tower: Паша Невесомов, Михалыч's friend of 1991. */
const owner = (c: Career, f: CareerFighter) => npc(c, story(c), 'a5own', () => {
  const m = heavy(f, -0.2, 'Невесомов «Хозяин»', 'boxing', 'clerk');
  m.height = 1.82;
  return m;
}, f);
/** The world champion: honest, trained, and never once really hit. */
export const rexOf = (c: Career, f: CareerFighter): CareerFighter => npc(c, story(c), 'a5rex', () => {
  const m = heavy(f, 0.075, 'Рекс «Без поражений» Стоун', 'boxing', 'boxer');
  m.record = { w: 52, l: 0, ko: 52 };
  m.story = 'Чемпион мира. 52 боя, 52 нокаута. Каждого соперника после боя благодарит письмом.';
  return m;
}, f);
const WORLD: { id: string; d: number; man: Evening['man']; say: string }[] = [
  { id: 'tha', d: 0.0, man: ['Сомчай «Восемь рук»', 'muaythai', 'nakmuay', 'Таиланд. Триста боёв, триста улыбок. Чемпиону мира проиграл за сорок секунд.'], say: 'В моей деревне один телевизор. Перед ним четыреста человек. Сегодня мне можно по-настоящему.' },
  { id: 'cub', d: 0.02, man: ['Рамон «Сигара» Вальдес', 'boxing', 'artist', 'Куба. Тренируется под музыку. Без музыки не понимает, зачем.'], say: 'Амиго, у тебя хорошие ноги. Жалко, танцевать сегодня буду я.' },
  { id: 'jpn', d: 0.03, man: ['Кэндзи «Поклон» Мори', 'karate', 'karateka', 'Япония. Кланяется сопернику, судье и рингу. Рингу — ниже всех.'], say: 'Я смотрел ваши бои. Вы много раз падали. Это уважаемо.' },
  { id: 'bra', d: 0.02, man: ['Жилсон «Карнавал» Соуза', 'mma', 'mma', 'Бразилия. Болельщики приехали со своими барабанами и своим дождём.'], say: 'Мама сказала: выиграй или хотя бы поешь нормально.' },
  { id: 'hol', d: 0.03, man: ['Ян «Мельница» ван дер Круг', 'kickboxing', 'kick', 'Голландия. Бьёт ногами по кругу. Останавливается, когда нет ветра.'], say: 'У нас ниже уровня моря вся страна. Так что подвалом меня не удивишь.' },
];
const worldMan = (c: Career, f: CareerFighter, w: (typeof WORLD)[number]) => npc(c, story(c), `a5w_${w.id}`, () => {
  const m = heavy(f, w.d, w.man[0], w.man[1], w.man[2]);
  m.story = w.man[3];
  m.record = { w: 20 + Math.floor(Math.random() * 20), l: 2 + Math.floor(Math.random() * 5), ko: 12 };
  return m;
}, f);

/** Does the champion know what his wins were? Then he is not himself, but he fights for the first time. */
export const rexNow = (r: CareerFighter, a: Act5): CareerFighter => (a.flags.told === 1
  ? { ...r, stats: { ...r.stats, mindSpeed: r.stats.mindSpeed * 0.95 } }
  : a.flags.told === 2 ? { ...r, aggression: Math.min(1, r.aggression + 0.25), stats: { ...r.stats, skill: r.stats.skill * 0.95, strength: r.stats.strength * 1.03 } } : r);

function makeWorld(c: Career, f: CareerFighter): Bracket {
  const [tha, cub, jpn, bra, hol] = WORLD.map((w) => worldMan(c, f, w));
  const rex = rexOf(c, f);
  const last = worldMan(c, f, { id: 'mex', d: 0.0, man: ['Чуй «Кактус» Рамирес', 'boxing', 'luchador', 'Мексика. Маску не снимает: в ней его узнаёт бабушка.'], say: '' });
  const d1 = nextSat(c.day + 5);
  const br = makeBracket('Чемпионат мира', [f, tha, jpn, cub, rex, bra, hol, last], f.id, [d1, d1 + 7, d1 + 14], [3, 3, 5], [rex.id]);
  br.sure = rex.id;
  return br;
}
const finDay = (a: Act5) => a.ch?.nights[2] ?? 1e9;
const R5 = ['четвертьфинал', 'полуфинал', 'финал'];

export function act5BrFight(c: Career): A1Fight | null {
  const a = act5(c);
  const br = a?.ch;
  if (!a || !br) return null;
  const my = brMine(c, br);
  if (!my) return null;
  const { m, r } = my;
  const f = brPerson(c, br, br.ours!);
  const id = m.a === f.id ? m.b : m.a;
  const fin = r === 2;
  const him = brPerson(c, br, id);
  const w = WORLD.find((x) => x.man[0] === him.name);
  // The semi-final is bought too, for ours to reach the final: Вальдес took the money, Мори sent it back.
  const cub = r === 1 && w?.id === 'cub';
  const mori = r === 1 && w?.id === 'jpn';
  const opp = fin ? rexNow(him, a) : cub ? { ...him, dive: true, aggression: him.aggression * 0.5, stats: { ...him.stats, strength: him.stats.strength * 0.6 } } : him;
  return {
    who: f, opp, tier: { ...place('ring', br.len[r]), name: br.name }, title: `${br.name}, ${R5[r]}: ${short(f)} против ${short(opp)}`,
    note: `${fin ? `Приз $${WORLD_PRIZE} и пояс чемпиона мира. ${a.flags.told === 1 ? 'Рекс знает правду: реакция хуже, но драться будет честно.' : a.flags.told === 2 ? 'Рекс узнал правду из газет: злой, лезет вперёд, техника хуже.' : 'Рекс уверен в себе: 52 нокаута.'}${a.flags.eve === 2 ? ' Ты не выспался.' : ''} ` : cub ? 'Вальдес сегодня не танцует и не смотрит в глаза. ' : mori ? 'Мори просил передать: сегодня всё будет честно. ' : ''}${mineNote(c, a)}`,
    boost: boost5(c, a),
    pre: fin ? finalScene5(c, f, opp, a) : cub ? two(f, opp, MAP_BY_ID.ring, [
      { who: null, text: 'Полуфинал. Музыка играет, а Вальдес стоит', shot: 'wide', act: (s) => (s.scene!.dist = 1.8) },
      { who: 0, text: 'Чего не танцуешь?', shot: 'close0' },
      { who: 1, text: 'Амиго… Ударь один раз. Хорошо? Одного хватит.', shot: 'over1' },
      { who: 0, text: 'Что?', shot: 'close0' },
    ], { dist: 3 }) : mori ? two(f, opp, MAP_BY_ID.ring, [
      { who: null, text: 'Полуфинал. Мори кланяется рингу дольше обычного', shot: 'wide', act: (s) => (s.scene!.dist = 1.8) },
      { who: 1, text: 'Вчера мне принесли конверт. Чтобы я упал, а вы дошли до финала. Я вернул. И поклонился.', shot: 'over1' },
      { who: 0, text: 'Чтобы дошёл я?', shot: 'close0' },
      { who: 1, text: 'Вас туда ведут. Подумайте зачем. А сейчас защищайтесь. Я не упаду.', shot: 'close1' },
    ], { dist: 3 }) : two(f, opp, MAP_BY_ID.ring, [
      { who: null, text: `Чемпионат мира. ${ROUND_NAME[r]}. Восемь флагов, один подвал`, shot: 'wide', act: (s) => (s.scene!.dist = 1.8) },
      { who: 1, text: w?.say ?? 'Удачи. Она тебе понадобится на обратную дорогу.', shot: 'over1' },
      { who: 0, text: 'Поехали.', shot: 'close0' },
    ], { dist: 3 }),
    after: (c2, f2, res) => {
      // One loss before the final is forgiven: Невесомов wants ours for the line fifty-three.
      const lucky = !res.won && !fin && !a.flags.lucky;
      const lines = brDecide(c2, br, m, res.won || lucky ? f2.id : id, 'ring');
      if (lucky) {
        f2.record.l++;
        a.flags.lucky = r + 1;
        a.flags[r ? 'sfDay' : 'qfDay'] = c2.day;
        if (mori) {
          a.flags.mori = 1;
          return { lines: [`Чемпионат мира: поражение — ${R5[r]}, ${short(opp)}`, 'Вечером Мори вышел на парковку один, а вернулся с рукой в гипсе. Конверт он так и не взял. В финал едешь ты', ...lines] };
        }
        return { lines: [`Чемпионат мира: поражение — ${R5[r]}, ${short(opp)}`, 'Но победитель сломал кисть и снялся. По правилам дальше идёт проигравший. Невесомов в первом ряду кивнул врачу', `Второй раз так не повезёт. Через неделю — ${R5[r + 1]}`, ...lines] };
      }
      if (!res.won) {
        f2.record.l++;
        a.flags.lostRound = r + 1;
        story(c2).npc.a5beat = opp;
        return finish5(c2, a, 'silver', [`Чемпионат мира: поражение — ${R5[r]}, ${short(opp)}`, ...lines]);
      }
      f2.record.w++;
      f2.fame += 6 + 4 * r;
      if (fin) return finish5(c2, a, 'world', ['ЧЕМПИОНАТ МИРА ВЫИГРАН. Рекс Стоун проиграл первый раз в жизни', ...lines]);
      a.flags[r ? 'sfDay' : 'qfDay'] = c2.day;
      if (cub) {
        a.flags.cub = 1;
        f2.fame = Math.max(0, f2.fame - 6);
        addMood(f2, -10);
        return {
          lines: ['Полуфинал выигран. Одним ударом. Зал свистит: он видел, как упал Вальдес', 'Известность за этот бой почти не выросла', ...lines],
          scene: two(f2, him, MAP_BY_ID.ring, [
            { who: null, text: 'Победа. Восемьдесят стран свистят', shot: 'wide' },
            { who: 0, text: 'Вставай. Я тебя почти не задел!', shot: 'close0' },
            { who: 1, text: 'Тише, амиго. Мне ещё минуту лежать. У меня три дочки и крыша течёт.', shot: 'low' },
            { who: null, text: 'Рекс слышит такой свист? Нет. Для Рекса его заглушают оркестром', shot: 'top' },
          ], { dist: 1.8, start: (s) => s.knockDown(s.fighters[1], 'нокаут', 'back', 'l') }),
        };
      }
      if (mori) {
        a.flags.mori = 1;
        return { lines: ['Полуфинал выигран честно. Мори поднялся, поклонился тебе ниже, чем рингу, и попросился в твой угол', ...lines] };
      }
      return { lines: [`Чемпионат мира: ${R5[r]} выигран. Через неделю — ${R5[r + 1]}`, ...lines] };
    },
  };
}
/** Рекс's fights end one way even when the ring says another (a clue for whoever watches them). */
export function act5Watched(c: Career, br: Bracket, m: { a: string; b: string }, w: string): { w: string; line?: string } {
  if (br !== c.act5?.ch || !br.sure || w === br.sure || (m.a !== br.sure && m.b !== br.sure)) return { w };
  return { w: br.sure, line: 'Через час результат пересмотрели: победил Рекс. Проигравший кивал и прятал конверт' };
}

// ---------- Scenes ----------

const alone = (c: Career, f: CareerFighter, lines: SceneLine[], extra: Partial<SceneSpec> = {}): SceneSpec => ({ map: homeMap(c), a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true], lines, ...extra });
const two = (f: CareerFighter, o: CareerFighter, map: SceneSpec['map'], lines: SceneLine[], extra: Partial<SceneSpec> = {}): SceneSpec => ({ map, a: P(f, 0), b: P(o, 1), dist: 2.4, lines, ...extra });

/** Who put a name under the contract: the one sent away over the television, or the double. */
function signer(c: Career, f: CareerFighter): { man: CareerFighter; name: string; own: boolean } {
  const k = c.act4?.flags.expelled ? LEAKS[(c.act4.flags.leak ?? 1) - 1] : null;
  if (k === 'kid') return { man: timokha(c), name: 'Тимоха', own: true };
  if (k === 'gus') return { man: gus(c, f), name: 'Гусь', own: true };
  if (k === 'nik') return { man: nik(c, f), name: 'Николаич', own: true };
  if (k === 'lis') return { man: lis(c, f), name: 'Лис', own: true };
  return { man: double(c, f), name: 'Геннадий', own: false };
}

function helloScene(c: Career, f: CareerFighter, a: Act5): SceneSpec {
  const id = a.lost[0];
  const say: Record<string, string> = {
    val: 'Молодой человек, вы сдавать или забирать?', kirp: 'Мне сказали: руку тебе не жать. Я не жму.', gus: 'Простите, у нас с вами всё закрыто. Мне звонили. Очень вежливо.',
    nik: 'Стойка хорошая. Кто ставил? Ах да. Уже неважно.', dan: 'Мне передали: в подвал ты больше не спускаешься. Я тогда замок смажу.', kid: 'Дядь, а вы к кому?',
  };
  const lines: SceneLine[] = [
    { who: null, text: 'Утро после подарка. Спалось отлично', shot: 'low' },
    { who: 0, text: 'Доброе утро!', shot: 'close0' },
  ];
  // Тётя Валя is a voice behind the wall, as always.
  const man = id === 'kirp' ? kirpich(c, f) : id === 'gus' ? gus(c, f) : id === 'nik' ? nik(c, f) : id === 'dan' ? danila(c, f) : id === 'kid' ? timokha(c) : null;
  const why: SceneLine[] = [
    { who: null, text: 'Вчера всем звонили из башни. От твоего имени: «Просьба больше не беспокоить»', shot: 'close0' },
  ];
  if (!man) return alone(c, f, [...lines, { who: 2, name: 'Тётя Валя', text: say.val, shot: 'low' }, { who: 0, text: 'Тёть Валь, это же я.', shot: 'close0' }, { who: 2, name: 'Тётя Валя', text: 'Вы просили не беспокоить. Я и не беспокою.', shot: 'low' }, ...why]);
  return two(f, man, homeMap(c), [...lines, { who: 1, text: say[id], shot: 'over1' }, { who: 0, text: 'Это же я.', shot: 'close0' }, ...why]);
}

const tape91 = (c: Career, f: CareerFighter): SceneSpec => alone(c, f, [
  { who: null, text: 'Кассета «1991, чемпионат мира». Она лежала за телевизором, лицом к стене', shot: 'low', act: () => (TV.on = true) },
  { who: 'tv', text: 'Снимаешь? Ну, стало быть, завтра финал. Мира! Мать честная, куда залезли.', shot: 'tv' },
  { who: 2, name: 'Друг за кадром', text: 'Михалыч, они дают столько, что и внукам хватит! Просто ляг! Один раз!', shot: 'tv' },
  { who: 'tv', text: 'Один раз ложатся в могилу. Я домой поеду. У меня там лампа горит.', shot: 'tv' },
  { who: 2, name: 'Друг за кадром', text: 'Тогда я лягу. Мне не гордо. Мне холодно.', shot: 'tv' },
  { who: 'tv', text: 'Как знаешь. А ключ тебе на гвоздь повешу. Вернёшься — заходи, Па… Па… Па…', shot: 'tv' },
  { who: null, text: 'Плёнка заедает на имени. Каждый раз на имени', shot: 'close0' },
], { names: { tv: 'Михалыч' } });

function finalScene5(c: Career, f: CareerFighter, opp: CareerFighter, a: Act5): SceneSpec {
  const lines: SceneLine[] = [
    { who: null, text: 'Финал чемпионата мира. Восемьдесят стран у экранов. В первом ряду Невесомов, рядом пустое кресло', shot: 'wide', act: (s) => (s.scene!.dist = 1.8) },
  ];
  if (with5(c, a, 'nik')) lines.push({ who: 2, name: 'Николаич', text: 'Пятьдесят два нокаута. А руки держит, как будто его ни разу не били. Вот и думай.', shot: 'close0' });
  if (with5(c, a, 'kid')) lines.push({ who: 2, name: 'Тимоха', text: 'Я всем в школе сказал, что ты победишь. Так что давай, мне туда ещё ходить!', shot: 'close0' });
  if (ownInHall(c)) lines.push({ who: null, text: 'В седьмом ряду свои. Опять в седьмом. Говорят, счастливый', shot: 'low' });
  if (a.flags.mori) lines.push({ who: 2, name: 'Мори', text: 'Он ни разу не падал. Значит, не умеет вставать.', shot: 'close0' });
  if (a.flags.cub) lines.push({ who: 2, name: 'Вальдес', text: 'Амиго! Этот не куплен! Этого бей сколько хочешь!', shot: 'low' });
  if (!mine5(c).n) lines.push({ who: null, text: 'В твоём углу никого. Табурет принёс сам', shot: 'low' });
  lines.push(a.flags.told === 1 ? { who: 1, text: 'Ударь меня по-настоящему. Пожалуйста. Я должен знать.', shot: 'over1' }
    : a.flags.told === 2 ? { who: 1, text: 'Весь мир надо мной смеётся. Сейчас перестанет.', shot: 'over1' }
      : { who: 1, text: 'Ты хороший человек. После боя я пришлю тебе письмо. Я всем пишу.', shot: 'over1' });
  lines.push({ who: 0, text: a.flags.told === 1 ? 'Обещаю.' : 'Руки вверх, голова вниз.', shot: 'close0' });
  return two(f, opp, MAP_BY_ID.ring, lines, { dist: 3 });
}

function ending5Scene(c: Career, f: CareerFighter, a: Act5): SceneSpec {
  const kidOk = with5(c, a, 'kid');
  const rex = rexOf(c, f);
  if (a.ending === 'world')
    return two(f, rex, MAP_BY_ID.ring, [
      { who: null, text: 'ЧЕМПИОН МИРА', shot: 'orbit0', act: (_s, fx) => fx.belt(0) },
      { who: 1, text: a.flags.told ? 'Вот как это. Больно. И знаешь… хорошо. Это первый мой бой.' : 'Что это было? Меня раньше так никто не бил. Никто!', shot: 'low' },
      { who: 0, text: 'Приезжай в подвал. Там всех бьют.', shot: 'close0' },
      { who: null, text: a.flags.name ? 'Невесомов стоит в проходе. Он не хлопает. Он снял шляпу' : 'Невесомов встаёт и уходит. Кресло рядом с ним так и осталось пустым', shot: 'wide' },
      ...(kidOk ? [{ who: 2 as const, name: 'Тимоха', text: 'МИРА! Мира, вы слышали?! Это который весь!', shot: 'orbit0' as const }] : []),
    ], {
      dist: 2.2,
      start: (s) => {
        s.knockDown(s.fighters[1], 'нокаут', 'back', 'l');
        s.startAction(s.fighters[0], 'victory', { dur: 1e9 });
      },
      next: alone(c, f, [
        { who: null, text: 'Подвал. Лампа горит. На гвозде пояс чемпиона мира и ключи. Гвоздь держит', shot: 'wide' },
        { who: null, text: a.lost.length ? 'За дверью все. И те, кому звонили из башни. Ты обзвонил их сам. Извинялся до утра' : 'За дверью все. Никто никуда не уходил', shot: 'low' },
        ...(kidOk ? [{ who: 2 as const, name: 'Тимоха', text: 'А дальше что? После мира?', shot: 'low' as const }] : [{ who: 2 as const, name: 'Тётя Валя', text: 'Чемпион! Пояс-то постирать?', shot: 'low' as const }]),
        { who: 0, text: 'Дальше пол мыть. Четверг же.', shot: 'close0' },
        ...(a.flags.name ? [{ who: null as null, text: 'Утром на соседнем гвозде висит чужая шляпа. Паша вернулся за своим ключом. Столько лет спустя', shot: 'low' as const }] : []),
      ]),
    });
  if (a.ending === 'sold')
    return two(f, rex, MAP_BY_ID.ring, [
      { who: null, text: 'Удар прошёл мимо. Ты упал', shot: 'wide' },
      { who: 1, text: 'Спасибо за бой. Ты был лучшим. Я тебе напишу.', shot: 'low' },
      { who: null, text: 'Он правда верит. Ты пятьдесят третий', shot: 'top' },
    ], {
      dist: 1.8, start: (s) => s.knockDown(s.fighters[0], 'нокаут', 'back', 'l'),
      next: alone(c, f, [
        { who: null, text: 'Дома на столе деньги. Их больше, чем стола', shot: 'wide', act: () => (TV.on = true) },
        { who: 'tv', text: 'Один раз ложатся в могилу.', shot: 'tv' },
        { who: null, text: 'Ты не включал кассету. Наверное, она с того раза не выключалась', shot: 'close0' },
        ...(kidIn(c) ? [{ who: null as null, text: 'Тимоха положил тетрадь на стол и ушёл делать уроки. Впервые сам', shot: 'low' as const }] : []),
        { who: null, text: 'Пришло письмо. «Дорогой друг! Спасибо за честный бой. Рекс»', shot: 'close0' },
      ], { names: { tv: 'Михалыч' } }),
    });
  const by = story(c).npc.a5beat ?? rex;
  return two(f, by, MAP_BY_ID.ring, a.flags.lostRound === 3 ? [
    { who: null, text: 'Финал проигран. Но зал стоит, и стоит он не для чемпиона', shot: 'wide' },
    { who: 1, text: a.flags.told ? 'Теперь у меня одна победа. Одна. Настоящая. Спасибо.' : 'Ты единственный, кто бил в ответ. Почему остальные не били?', shot: 'low' },
    { who: 0, text: a.flags.told ? 'Реванш будет в подвале.' : 'Спроси у хозяина.', shot: 'top' },
  ] : a.flags.lostRound ? [
    { who: null, text: 'Чемпионат мира закончился для тебя раньше финала', shot: 'wide' },
    { who: 1, text: 'Хороший бой. Откуда ты? Подвал — это какая страна?', shot: 'low' },
  ] : [{ who: null, text: 'Тебя ждали на ринге мира. Стул в углу простоял пустым', shot: 'wide' }], {
    dist: 1.8,
    ...(a.flags.lostRound ? { start: (s: Parameters<NonNullable<SceneSpec['start']>>[0]) => s.knockDown(s.fighters[0], 'нокаут', 'back', 'l') } : { hide: [false, true] as [boolean, boolean] }),
    next: alone(c, f, [
      { who: null, text: 'Подвал. Лампа горит. Третья ступенька скрипит', shot: 'wide' },
      kidOk ? { who: 2, name: 'Тимоха', text: 'Я посчитал: на планете больше тысячи городов. А ты в восьмёрке!', shot: 'low' } : { who: 2, name: 'Тётя Валя', text: 'Живой? Ну и слава богу. Суп на плите!', shot: 'low' },
      { who: 0, text: 'Упал — встань. Всё остальное ерунда.', shot: 'close0' },
    ]),
  });
}

// ---------- Cards ----------

interface Card {
  id: string;
  title: string | ((c: Career, a: Act5) => string);
  who: string | ((c: Career, a: Act5) => string);
  when(c: Career, a: Act5): boolean;
  forced?: boolean;
  gap?: number;
  text(c: Career, a: Act5, f: CareerFighter): string;
  scene?(c: Career, f: CareerFighter, a: Act5): SceneSpec;
  opts: {
    id: string; label: string | ((c: Career, a: Act5) => string); play?: string; hidden?: boolean;
    no?(c: Career, a: Act5, f: CareerFighter): string | null;
    run(c: Career, a: Act5, f: CareerFighter): { lines: string[]; fight?: A1Fight; scene?: SceneSpec; stay?: boolean };
  }[];
}
const NOT = 'не про тебя';
const tire = (f: CareerFighter, n: number) => (f.energy = Math.max(0, energyOf(f) - n));

/** After an evening the club gives something for one of ours. */
const gift = (i: number): Card => {
  const g = EVENINGS[i - 1].gift;
  return {
    id: `g${i}`, title: `Подарок: ${GIFT[g].name.toLowerCase()}`, who: 'Секретарь клуба', forced: true, when: () => false,
    text: (c, a) => {
      const t = next(c, a);
      const known = a.lost.length > 0 || a.flags.read;
      return `«Клуб заботится о победителях. ${GIFT[g].name}: ${GIFT[g].what}». В бою: ${GIFT[g].k}. ${!known ? 'Внизу бумаги пункт седьмой, очень мелко. Секретарь закрывает его пальцем.' : t ? `Пункт седьмой ты уже знаешь. На этот раз из башни позвонят и попрощаются за тебя с одним человеком: ${t.name}.` : 'Звонить больше некому. Секретарь отводит глаза.'}`;
    },
    opts: [
      { id: 'take', label: `Взять: ${GIFT[g].name.toLowerCase()}`, run: (c, a) => {
        const t = next(c, a);
        a.gifts.push(g);
        if (t) a.lost.push(t.id);
        a.flags.lostDay = c.day;
        return { lines: [`${GIFT[g].name} теперь твой: ${GIFT[g].k}`, t ? (a.lost.length > 1 || a.flags.read ? t.gone : 'Секретарь поставил галочку и пошёл кому-то звонить') : 'Прощаться было уже не с кем'] };
      } },
      { id: 'no', label: 'Отказаться', run: (_c, a, f) => {
        a.flags.refused = (a.flags.refused ?? 0) + 1;
        addMood(f, 6);
        return { lines: ['«Вы уверены?» — «Мне дома суп оставили». Секретарь записал: «Суп». Клуб такого ещё не предлагал'] };
      } },
    ],
  };
};

const CARDS: Card[] = [
  {
    id: 'inv', title: 'Дресс-код', who: 'Конверт', gap: 0,
    when: (c, a) => ad(c, a) >= 1,
    text: () => 'В конверте карточка с золотым краем: «Клуб «Пентхаус». Бои для двенадцати человек. Победитель сезона едет на чемпионат мира. Дресс-код: у бойцов — отсутствует».',
    scene: (c, f) => alone(c, f, [
      { who: null, text: 'Конверт пахнет чужим одеколоном. Подвал чихнул', shot: 'low' },
      { who: 0, text: '«Клуб «Пентхаус». Башня, сотый этаж».', shot: 'close0' },
      { who: 2, name: 'Тётя Валя', text: 'Это та, что на полнеба? Мне из-за неё бельё не сохнет!', shot: 'low' },
      { who: null, text: 'На обороте карандашом: «Чемпионат мира. Если дойдёшь»', shot: 'close0' },
      { who: 0, text: 'Чемпионат мира. Мы.', shot: 'close0' },
    ]),
    opts: [
      { id: 'go', label: 'Гладить рубашку', run: (c) => ({ lines: [`Рубашку погладили всем двором. Рукав чуть сожгли. Свои с тобой: ${mine5(c).n}`] }) },
      { id: 'no', label: '«Приду как есть»', run: (_c, _a, f) => {
        addMood(f, 8);
        return { lines: ['Ты пришёл в спортивных штанах. Охрана решила, что это очень дорогие спортивные штаны'] };
      } },
    ],
  },
  {
    id: 'up', title: 'Сотый этаж', who: 'Невесомов', gap: 2,
    when: (c, a) => ad(c, a) >= 3,
    text: () => 'Хозяин башни сам наливает тебе чай. Четыре вечера клуба, за каждый деньги и подарок. В конце — чемпионат мира, он проходит здесь же, внизу. На столе договор на восьми страницах. «Мелкое можете не читать. Никто не читал».',
    scene: (c, f) => two(f, owner(c, f), MAP_BY_ID.sky, [
      { who: null, text: 'Сотый этаж. За стеклом облака. Двенадцать человек смотрят на тебя, как на меню', shot: 'wide' },
      { who: 1, text: 'Подвал под прачечной. Я знаю этот подвал. Там третья ступенька скрипит?', shot: 'over1' },
      { who: 0, text: 'Откуда вы знаете?', shot: 'close0' },
      { who: 1, text: 'У меня много подвалов.', shot: 'close1' },
      { who: 1, text: 'Здесь дают всё, чего у вас не было. И забирают только то, что мешает.', shot: 'over1' },
      { who: 0, text: 'Мне ничего не мешает.', shot: 'over0' },
      { who: 1, text: 'Вы просто ещё не смотрели отсюда вниз.', shot: 'close1' },
    ]),
    opts: [
      { id: 'sign', label: 'Не читая: «Где драться?»', run: () => ({ lines: ['Открыт клуб: кнопка «🥂 Клуб» на главной, раз в четыре дня. Договор сложили так, чтобы мелкое оказалось внутри'] }) },
      { id: 'read', label: 'Прочитать мелкое', run: (_c, a, f) => {
        a.flags.read = 1;
        tire(f, 10);
        return { lines: ['«Пункт 7. За каждый подарок победитель прекращает общение с одним лицом из прежнего окружения. Лицо уведомляет клуб». Глаза болят. Открыт клуб: кнопка «🥂 Клуб» на главной'] };
      } },
      { id: 'gran', label: 'Отдать договор бабушкам с лавочки', no: (c) => (c.memes?.flags.granny ? null : NOT), run: (c, a) => {
        a.flags.read = 1;
        c.money += 300;
        return { lines: ['Бабушки читали вслух, с паузами. Нашли три ошибки, пункт седьмой и недоплату за проезд: +$300. «Они за подарок человека забирают. Не бери, сынок». Открыт клуб: кнопка «🥂 Клуб»'] };
      } },
    ],
  },
  {
    id: 'hello', title: 'Просьба не беспокоить', who: (_c, a) => TIE[a.lost[0]]?.name ?? 'Сосед', gap: 1,
    when: (c, a) => a.lost.length > 0 && c.day > (a.flags.lostDay ?? 0),
    text: (_c, a) => `${TIE[a.lost[0]].gone}. Вот он, пункт седьмой: за каждый подарок клуб прощается за тебя с кем-то из своих.`,
    scene: helloScene,
    opts: [
      { id: 'back', label: 'Извиниться и порвать пункт седьмой', run: (_c, a, f) => {
        const t = TIE[a.lost.shift()!];
        const g = a.gifts.shift()!;
        addMood(f, 10);
        return { lines: [`${t.name} снова с тобой. Подарок клуб забрал: «${GIFT[g].name}». Забирали двое, в белых перчатках`] };
      } },
      { id: 'leave', label: 'Промолчать', run: (_c, _a, f) => {
        addMood(f, -8);
        return { lines: ['«Потом объясню», — подумал ты. Потом — это всегда хороший день'] };
      } },
      { id: 'angry', label: 'Поехать ругаться в башню', run: (c, a) => {
        a.flags.read = 1;
        c.money += 500;
        return { lines: ['Секретарь достал лупу: «Вот пункт. Вот ваша подпись. Вот пятьсот долларов за неудобство». +$500. Неудобство осталось'] };
      } },
    ],
  },
  {
    id: 'gala', title: 'Под столом', who: (c) => (kidIn(c) ? 'Тимоха' : 'Лавочка'),
    when: (c, a) => ad(c, a) >= 11 && did(a, 'up'),
    text: (c) => (kidIn(c) ? 'Приём в башне. Ты в чужом пиджаке. Из-под банкетного стола высовывается рука и берёт бутерброд. Рука Тимохи. Он приехал в багажнике. Охрана уже считает вилки.' : 'Приём в башне. Ты в чужом пиджаке. Из-под банкетного стола высовывается рука и берёт бутерброд. На руке варежка: бабушка с твоей лавочки. Она приехала посмотреть, как тебя кормят. Охрана уже считает вилки.'),
    scene: (c, f) => (kidIn(c) ? two(f, timokha(c), MAP_BY_ID.sky, [
      { who: null, text: 'Приём. Двенадцать богатых, один рояль. Скатерть шевелится', shot: 'wide' },
      { who: 1, text: 'Тут икра! Она как глаза! Она на тебя смотрит!', shot: 'over1' },
      { who: 0, text: 'Как ты сюда попал?', shot: 'over0' },
      { who: 1, text: 'В багажнике. Там плед есть. И вода четырёх видов.', shot: 'close1' },
      { who: null, text: 'Охранник идёт вдоль столов и поднимает скатерти. Одну за другой', shot: 'low' },
    ]) : alone(c, f, [
      { who: null, text: 'Приём. Двенадцать богатых, один рояль. Скатерть шевелится', shot: 'wide' },
      { who: 2, name: 'Бабушка', text: 'Худой ты у них. Одни листья дают. Я посмотрела.', shot: 'low' },
      { who: 0, text: 'Вылезайте. Сейчас охрана придёт.', shot: 'close0' },
      { who: null, text: 'Охранник идёт вдоль столов и поднимает скатерти. Одну за другой', shot: 'low' },
    ], { map: MAP_BY_ID.sky })),
    opts: [
      { id: 'get', label: 'Выводить', play: 'gala', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (c, a, f) => {
        a.flags.gala = 1;
        addMood(f, 12);
        return { lines: [kidIn(c) ? 'Вышли через кухню. Повар дал с собой торт. Тимоха всю дорогу держал его на коленях и не дышал' : 'Вышли через кухню. Бабушка поправила повару рецепт. Повар записал'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (c, a, f) => {
        a.flags.gala = 2;
        tire(f, 20);
        c.money = Math.max(0, c.money - 300);
        return { lines: ['Вывели обоих через парадный вход, под рояль. За вилку выставили счёт: −$300, энергия −20. Вилка, кстати, осталась у вас'] };
      } },
    ],
  },
  {
    id: 'sign', title: 'Чужая подпись', who: (c) => signer(c, main(c)).name,
    when: (c, a) => ad(c, a) >= 18 && did(a, 'up'),
    text: (c) => {
      const s = signer(c, main(c));
      return `В договоре нашлась вторая подпись, и стоит она раньше твоей: «Согласен отдавать клубу половину призов чемпионата мира. За Подвального расписался ${s.name}». ${s.own ? 'Тот самый, кого ты выгнал.' : 'Твой двойник. Он думал, это автограф.'}`;
    },
    scene: (c, f) => {
      const s = signer(c, f);
      return two(f, s.man, homeMap(c), s.own ? [
        { who: 1, text: 'Ты меня вычеркнул. А они попросили вписать. Я и вписал.', shot: 'over1' },
        { who: 0, text: 'Ты знал, что там?', shot: 'close0' },
        { who: 1, text: 'Знал. Думал: пусть и у него кто-нибудь заберёт половину. Посмотрит, каково.', shot: 'close1' },
      ] : [
        { who: 1, text: 'Мне сказали: распишитесь за Подвального. Я и расписался. С завитушкой!', shot: 'over1' },
        { who: 0, text: 'Ты договор подписал.', shot: 'close0' },
        { who: 1, text: 'А я-то думаю: почему автограф на восьми страницах…', shot: 'close1' },
      ]);
    },
    opts: [
      { id: 'forgive', label: 'Простить', run: (c, a, f) => {
        a.flags.sign = 1;
        a.flags.half = 1;
        addMood(f, 8);
        const s = signer(c, f);
        if (!s.own) a.flags.friend = 1;
        return { lines: [s.own ? `${s.name} долго молчал. Потом взял тряпку и стал мыть пол. Половину приза клуб всё равно возьмёт` : 'Геннадий рыдал в трёх интонациях. Теперь он в твоём углу и держит ведро. Половину приза клуб всё равно возьмёт'] };
      } },
      { id: 'court', label: 'Поехать в башню и спорить', run: (_c, a, f) => {
        a.flags.sign = 2;
        tire(f, 25);
        return { lines: ['Спорили шесть часов. Подпись признали чужой: приз чемпионата будет весь твой. Воды не предлагали. Ни одного вида. Энергия −25'] };
      } },
      { id: 'out', label: 'Выставить за дверь', run: (_c, a, f) => {
        a.flags.sign = 3;
        a.flags.half = 1;
        addMood(f, -6);
        return { lines: ['Дверь закрылась. С той стороны постояли и ушли. Половину приза клуб возьмёт'] };
      } },
    ],
  },
  {
    id: 'tape91', title: 'Кассета 1991', who: 'Михалыч',
    when: (c, a) => ad(c, a) >= 25,
    text: () => 'Михалыч дошёл до финала чемпионата мира. Ему предложили лечь за большие деньги. Он уехал домой, а лёг друг. Имя друга плёнка зажевала. Можно попробовать распутать.',
    scene: tape91,
    opts: [
      { id: 'fix', label: 'Распутать плёнку', play: 'rewind', run: () => ({ lines: [] }) },
      { id: 'dan', label: 'Позвать Данилу', no: (c, a) => (with5(c, a, 'dan') ? null : NOT), run: (_c, a) => {
        a.flags.name = 1;
        return { lines: ['Данила послушал один раз: «Па… Паша. Дядя Паша. Он меня на плечах катал. Потом разбогател и пропал». Паша Невесомов. Хозяин башни'] };
      } },
      { id: 'leave', label: 'Не трогать, порвётся', run: () => ({ lines: ['Ты убрал кассету в коробку. Лицом к стене, как лежала'] }) },
      { id: 'win', label: '', hidden: true, run: (_c, a) => {
        a.flags.name = 1;
        return { lines: ['«…заходи, Паша! Невесомов! Ключ на гвозде!» Плёнка кончилась. Вот откуда хозяин башни знает про третью ступеньку'] };
      } },
      { id: 'lose', label: '', hidden: true, run: () => ({ lines: ['Плёнка порвалась ровно на имени. «Па…» — и тишина. Папа? Павел? Паяльник?'] }) },
    ],
  },
  {
    id: 'forget', title: (c, a) => (kidIn(c) && a.lost.length >= 2 ? 'Дядь, а вы к кому?' : 'Твоё имя на стене'), who: (c) => (kidIn(c) ? 'Тимоха' : 'Стена'),
    when: (c, a) => ad(c, a) >= 31 && did(a, 'up'),
    text: (c, a) => (!kidIn(c) ? 'Кто-то ночью написал на стене подвала твоё имя. Крупно, масляной краской. Рядом нарисован земной шар. Похож на картошку.'
      : a.lost.length >= 2 ? 'Тимоха стоит у турникета башни с тетрадью. Охрана не пускает: «Нет в списке». Он ждал три часа. Увидел тебя в костюме и сделал вид, что не узнал.'
        : 'Тимоха пишет на стене подвала твоё имя. Крупно. Рядом рисует земной шар. «Это чтоб мир знал, куда приезжать».'),
    scene: (c, f, a) => (!kidIn(c) ? alone(c, f, [
      { who: null, text: 'На стене твоё имя. Буквы кривые, краска ещё мокрая', shot: 'low' },
      { who: 2, name: 'Тётя Валя', text: 'Это не я! У меня почерк ровный!', shot: 'low' },
      { who: 0, text: 'Никто и не говорит.', shot: 'close0' },
    ]) : two(f, timokha(c), a.lost.length >= 2 ? MAP_BY_ID.alley : homeMap(c), a.lost.length >= 2 ? [
      { who: 1, text: 'Здравствуйте. Вы тут живёте? Я одного человека ищу.', shot: 'over1' },
      { who: 0, text: 'Тимоха.', shot: 'close0' },
      { who: 1, text: 'Он раньше сам дверь открывал. А теперь мне говорят: «Нет в списке».', shot: 'close1' },
      { who: 1, text: 'У меня тут записано: «Он меня с крыши снял». Не похожи вы на него. Он без галстука был.', shot: 'over1' },
      { who: null, text: 'Он всё узнал. Он ждёт, узнаешь ли ты', shot: 'low' },
    ] : [
      { who: 1, text: 'Не мешай. Я тебя записываю.', shot: 'over1' },
      { who: 0, text: 'Я же тут.', shot: 'close0' },
      { who: 1, text: 'Сейчас тут. А чемпионы мира, говорят, переезжают. Со стены не переедешь, это масляная краска.', shot: 'close1' },
    ])),
    opts: [
      { id: 'tell', label: 'Поговорить', no: (c, a) => (kidIn(c) && a.lost.length >= 2 ? null : NOT), play: 'remember', run: () => ({ lines: [] }) },
      { id: 'let', label: '«Ошибся дверью, малой»', no: (c, a) => (kidIn(c) && a.lost.length >= 2 ? null : NOT), run: (_c, a, f) => {
        if (!a.lost.includes('kid')) a.lost.push('kid');
        addMood(f, -15);
        return { lines: ['Тимоха кивнул и ушёл к метро. Обернулся один раз. Ты смотрел на часы'] };
      } },
      { id: 'win', label: '', hidden: true, run: (_c, a, f) => {
        a.lost = a.lost.filter((x) => x !== 'kid');
        a.flags.kidBack = 1;
        addMood(f, 20);
        return { lines: ['«Похож, — сказал Тимоха. — Только галстук сними». Галстук сняли. Поехали домой в метро, вдвоём на одном сиденье'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (_c, a, f) => {
        if (!a.lost.includes('kid')) a.lost.push('kid');
        addMood(f, -12);
        return { lines: ['«Нет, — сказал Тимоха. — Не он». И передал через охрану тетрадь: «Если встретите, отдайте»'] };
      } },
      { id: 'help', label: 'Держать банку с краской', no: (c, a) => (kidIn(c) && a.lost.length < 2 ? null : NOT), run: (_c, a, f) => {
        a.flags.wall = 1;
        addMood(f, 14);
        return { lines: ['Имя вышло кривое, одна буква в другую сторону. Тимоха отошёл, посмотрел: «Теперь не переедешь»'] };
      } },
      { id: 'photo', label: 'Подправить картошку', no: (c) => (kidIn(c) ? NOT : null), run: (_c, a, f) => {
        a.flags.wall = 1;
        addMood(f, 6);
        return { lines: ['Теперь это глобус. Почти. Подвал отмечен крестиком'] };
      } },
    ],
  },
  {
    id: 'draw', title: 'Чемпионат мира', who: 'Невесомов', forced: true, gap: 3,
    when: (c, a) => did(a, 'forget') && ((a.wins >= EVENINGS.length && ad(c, a) >= 36) || ad(c, a) >= DRAW_LATEST),
    text: (c, a) => `${a.wins >= EVENINGS.length ? 'Сезон клуба твой, место на чемпионате мира тоже.' : 'Сезон клуба не закончен, но один участник заболел. Двенадцать богатых проголосовали за тебя: «Он смешной».'} Восемь стран, три субботы. Первый бой через ${nextSat(c.day + 5) - c.day} дн. На той стороне сетки чемпион мира Рекс Стоун: 52 боя, 52 нокаута.`,
    scene: (c, f) => two(f, rexOf(c, f), MAP_BY_ID.ring, [
      { who: null, text: 'Жеребьёвка. Восемь флагов. Твой сшила тётя Валя, из наволочки', shot: 'wide' },
      { who: 1, text: 'Привет! Я Рекс. Ты из подвала? Здорово! Я в детстве хотел подвал.', shot: 'over1' },
      { who: 0, text: 'Пятьдесят два нокаута. Как ты это делаешь?', shot: 'close0' },
      { who: 1, text: 'Просто бью. Они падают. Иногда я даже не успеваю дотронуться!', shot: 'close1' },
      { who: null, text: 'Он не шутит. Невесомов за его спиной поправляет запонку', shot: 'low' },
    ]),
    opts: [{ id: 'in', label: 'Тянуть номер', run: (c, a, f) => {
      a.ch = makeWorld(c, f);
      return { lines: ['Сетка чемпионата мира готова: кнопка на главной. Четвертьфинал, полуфинал и финал — по субботам. Чужие бои можно смотреть и ставить на них'] };
    } }],
  },
  {
    id: 'roof', title: 'Экскаватор', who: 'Дом', forced: true,
    when: (c, a) => !!a.ch && c.day >= a.ch.nights[0] - 1,
    text: () => 'Завтра первый бой чемпионата мира. Через час взвешивание, на другом конце города. А во дворе экскаватор: дом купила башня, под парковку. Начинают с подвала. Два места, один ты.',
    scene: (c, f) => alone(c, f, [
      { who: null, text: 'Семь утра. Стена дрожит. Мешок качается сам', shot: 'wide' },
      { who: 2, name: 'Тётя Валя', text: 'Экскаватор! Во дворе! Прямо на моих простынях!', shot: 'low' },
      { who: 0, text: 'Кто разрешил?', shot: 'close0' },
      { who: 2, name: 'Прораб', text: 'Дом продан. Бумага вот. Подвал первым, он нижний.', shot: 'low' },
      { who: null, text: 'Телефон: «Взвешивание через час. Опоздавших снимают»', shot: 'close0' },
    ]),
    opts: [
      { id: 'run', label: 'Решать', play: 'rope', run: () => ({ lines: [] }) },
      { id: 'hold', label: '', hidden: true, run: (c, a, f) => {
        a.flags.roof = 1;
        tire(f, 25);
        c.money = Math.max(0, c.money - 1000);
        return { lines: ['Ты сел на ступеньку перед ковшом. Экскаваторщик выключил мотор и достал термос: «Я этот пояс по телевизору видел». На взвешивание ты опоздал: штраф $1000, энергия −25. Но подвал стоит'] };
      } },
      { id: 'man', label: '', hidden: true, run: (c, a, f) => {
        a.flags.roof = 2;
        c.money = Math.max(0, c.money - 3000);
        addMood(f, -15);
        return { lines: ['Ты взвесился вовремя. Вес в норме, на душе перебор. Вечером у подвала не было одной стены. Третья ступенька цела. Ремонт и адвокат: −$3000'] };
      } },
      { id: 'all', label: '', hidden: true, run: (_c, a, f) => {
        a.flags.roof = 3;
        addMood(f, 20);
        return { lines: ['«Езжай, — сказали свои. — Мы постоим». Вышли все. Встали перед ковшом, как на фотографии. К обеду экскаваторщик пил с ними чай. Ты взвесился вовремя'] };
      } },
      { id: 'late', label: '', hidden: true, run: (c, a, f) => {
        a.flags.roof = 4;
        c.money = Math.max(0, c.money - 3000);
        tire(f, 25);
        return { lines: ['Ты стоял посреди двора и выбирал. Ковш выбрал сам: одной стены нет. На взвешивание ты опоздал. Ремонт и штраф: −$3000, энергия −25'] };
      } },
    ],
  },
  {
    id: 'ledger', title: 'Ведомость', who: 'Сомчай', forced: true, gap: 3,
    when: (c, a) => !!a.flags.qfDay && c.day >= a.flags.qfDay + 3,
    text: (c, a) => `Сомчай, твой соперник по четвертьфиналу, принёс копию бумаг из башни. Ведомость на пятьдесят две строки: фамилия, сумма, раунд. Все, кого победил Рекс. Все ложились за деньги. Строка сорок один — сам Сомчай. Рекс в ведомости не упомянут ни разу: он не знает. Строка пятьдесят три пустая.${with5(c, a, 'gus') ? ' Гусь проверил: «Не подделка. Я такие вещи носом чую».' : ''}${a.flags.lucky === 1 ? ' Ниже приписка: «Сомчаю — за сломанную кисть. Подвальный должен дойти до финала». Кисть у него целая.' : ''}`,
    scene: (c, f, a) => two(f, worldMan(c, f, WORLD[0]), homeMap(c), [
      { who: null, text: 'Ночь. Сомчай на ступеньках. Он первый раз не улыбается', shot: 'wide' },
      ...(a.flags.lucky === 1 ? [
        { who: 1 as const, text: 'Смотри: рука целая. Мне велели её сломать. На бумаге.', shot: 'over1' as const },
      ] : [
        { who: 1 as const, text: 'Ты меня честно побил. Спасибо. Меня давно не били честно.', shot: 'over1' as const },
      ]),
      { who: 1, text: 'Три года назад я лёг под Рекса. Сорок секунд. В деревне теперь школа и колодец.', shot: 'close1' },
      { who: 0, text: 'Это же хорошо. Школа.', shot: 'close0' },
      { who: 1, text: 'Дети в ней смотрят тот бой. Спрашивают, почему я упал раньше удара.', shot: 'close1' },
      { who: null, text: 'Он кладёт на стол бумаги. Пятьдесят две фамилии. У некоторых приписано: «просил больше», «упал рано», «плакал»', shot: 'low' },
      { who: 0, text: 'А строка пятьдесят три?', shot: 'close0' },
      { who: 1, text: 'Пустая. Но карандашом уже обведена.', shot: 'over1' },
    ]),
    opts: [
      { id: 'tell', label: 'Рассказать Рексу, с глазу на глаз', run: (_c, a, f) => {
        a.flags.told = 1;
        a.flags.thai = 1;
        addMood(f, 6);
        return { lines: ['Сомчай пошёл с тобой и сам показал на строку сорок один. Рекс прочитал всю ведомость. Потом ещё раз. «Я им всем письма писал…» Он попросил об одном: если встретитесь в финале, бить по-настоящему'] };
      } },
      { id: 'press', label: 'Отдать в газеты', run: (c, a, f) => {
        a.flags.told = 2;
        f.fame += 8;
        c.money += 3000;
        return { lines: ['«52 НОКАУТА ПО ПРЕЙСКУРАНТУ». Весь мир смеётся над Рексом. Он узнал об этом из телевизора, за завтраком. Сомчай тоже: в деревне выключили телевизор. Известность +8, гонорар +$3000'] };
      } },
      { id: 'hide', label: 'Молчать', run: (_c, a) => {
        a.flags.thai = 1;
        return { lines: ['Ты спрятал ведомость в мешок. Мешок стал тяжелее. Рекс ничего не знает и спит хорошо. Сомчай остался подержать мешок'] };
      } },
    ],
  },
  {
    id: 'offer', title: 'Строка пятьдесят три', who: 'Невесомов', forced: true, gap: 1,
    when: (c, a) => !!a.flags.sfDay && c.day > a.flags.sfDay,
    text: (_c, a) => `Невесомов пришёл сам, пешком. «Ложитесь в финале. $${LAY}. Рекс будет чемпионом, вы — богатым, все останутся живы». ${a.flags.name ? 'Ты знаешь, кто он: Паша с кассеты. В девяносто первом ему сказали эти же слова.' : 'Он говорит это так, будто когда-то выучил наизусть.'}`,
    scene: (c, f, a) => two(f, owner(c, f), homeMap(c), [
      { who: null, text: 'Он спустился сам. Третья ступенька скрипнула. Он улыбнулся, как от зубной боли', shot: 'wide' },
      { who: 1, text: 'Лампа та же. Двадцать ватт. Он всегда экономил.', shot: 'over1' },
      ...(a.flags.cub ? [{ who: 1 as const, text: 'Вальдес упал дорого. Некрасиво, но дорого. У вас получится лучше.', shot: 'over1' as const }]
        : a.flags.mori ? [{ who: 1 as const, text: 'Мори вернул конверт. С поклоном. Терпеть не могу, когда кланяются.', shot: 'over1' as const }] : []),
      { who: 1, text: 'Сто тысяч. Один раз лечь. Знаете, сколько людей на этом свете ни разу не ложились бесплатно?', shot: 'close1' },
      { who: 0, text: 'А вы сами?', shot: 'close0' },
      { who: 1, text: a.flags.name ? 'Я лёг. Один раз. С тех пор стою на сотом этаже и не могу подняться.' : 'Я задал вопрос первым.', shot: 'over1' },
      ...(a.flags.name ? [{ who: null as null, text: 'На гвозде за его спиной висит старый ключ. Он на него не смотрит. Очень старательно', shot: 'low' as const }] : []),
    ], { dist: 2.2 }),
    opts: [
      { id: 'no', label: '«Я ложусь только спать»', run: (_c, a, f) => {
        a.flags.refusedLay = 1;
        addMood(f, 12);
        return { lines: ['«Он сказал точно так же, — ответил Невесомов. — И прожил всю жизнь в подвале». Постоял. «Хорошо прожил?» Ответа он ждать не стал'] };
      } },
      { id: 'name', label: '«Паша, ключ всё ещё на гвозде»', no: (_c, a) => (a.flags.name ? null : NOT), run: (_c, a, f) => {
        a.flags.refusedLay = 1;
        a.flags.pasha = 1;
        addMood(f, 16);
        return { lines: ['Он протянул руку к ключу и отдёрнул. «После финала, — сказал он. — Если вы не ляжете, значит, и я мог». Ночью перед боем в башне будет тихо'] };
      } },
      { id: 'take', label: `Согласиться ($${LAY})`, run: (c, a, f) => {
        a.flags.took = 1;
        c.money += ADVANCE;
        addMood(f, -20);
        return { lines: [`Аванс: +$${ADVANCE}. Остальное — когда ляжешь. Он вписал тебя в строку пятьдесят три. Почерк красивый`] };
      } },
    ],
  },
  {
    id: 'eve', title: 'Ночь перед финалом', who: 'Башня', forced: true,
    when: (c, a) => c.day === finDay(a) - 1 && !!a.flags.sfDay && did(a, 'offer') && !a.flags.took,
    text: (c, a) => (a.flags.pasha ? 'Ночь перед финалом. Тихо. На весь дом один звук: где-то далеко кто-то ходит взад-вперёд по сотому этажу.' : `Ночь перед финалом. Под окном включили музыку: свадьба, салют и духовой оркестр. Женится никто. Счёт оплатила башня.${mine5(c).n ? '' : ' Помочь некому.'}`),
    opts: [
      { id: 'sleep', label: 'Спать', no: (_c, a) => (a.flags.pasha ? null : NOT), run: (_c, a, f) => {
        a.flags.eve = 1;
        f.energy = 100;
        return { lines: ['Ты выспался первый раз за полгода'] };
      } },
      { id: 'own', label: 'Позвать своих', no: (c, a) => (a.flags.pasha ? NOT : mine5(c).n >= 3 ? null : 'своих меньше трёх'), run: (c, a, f) => {
        a.flags.eve = 1;
        addMood(f, 12);
        return { lines: [`Свои вышли во двор: ${mine5(c).names.slice(0, 3).join(', ')}. Через десять минут оркестр играл колыбельную. Хорошо играл. Ты выспался`] };
      } },
      { id: 'dance', label: 'Пойти на свадьбу', no: (_c, a) => (a.flags.pasha ? NOT : null), run: (_c, a, f) => {
        a.flags.eve = 2;
        tire(f, 30);
        addMood(f, 14);
        return { lines: ['Ты станцевал с невестой, которой нет, и поймал букет. Настроение отличное, ноги гудят. Энергия −30'] };
      } },
      { id: 'bear', label: 'Подушку на голову', no: (_c, a) => (a.flags.pasha ? NOT : null), run: (_c, a, f) => {
        a.flags.eve = 2;
        tire(f, 25);
        return { lines: ['Салют был до четырёх утра. В пять запели. Энергия −25'] };
      } },
    ],
  },
  {
    id: 'fx', title: 'Лечь или стоять', who: 'Раздевалка', forced: true,
    when: (c, a) => !!a.flags.took && c.day === finDay(a) && !!a.ch && !!brMine(c, a.ch),
    text: () => `День финала. В раздевалке записка: «Раунд третий. Красиво». За стеной поёт Рекс, он всегда поёт перед боем. В кармане аванс. Остальное ($${LAY - ADVANCE}) — когда ляжешь.`,
    opts: [
      { id: 'lie', label: 'Лечь в третьем раунде', run: (c, a) => {
        const { m } = brMine(c, a.ch!)!;
        c.money += LAY - ADVANCE;
        const lines = brDecide(c, a.ch!, m, m.a === a.ch!.ours ? m.b : m.a, 'ring');
        return finish5(c, a, 'sold', [`Третий раунд. Удар прошёл мимо. Ты лёг. +$${LAY - ADVANCE}`, ...lines]);
      } },
      { id: 'real', label: 'Порвать записку и драться', run: (_c, a, f) => {
        a.flags.crossed = 1;
        addMood(f, 20);
        return { lines: ['Ты порвал записку на мелкие части. В строке пятьдесят три останется клякса. Аванс ты не вернул'] };
      } },
    ],
  },
  ...[1, 2, 3, 4].map(gift),
];
const BY = Object.fromEntries(CARDS.map((x) => [x.id, x]));

function finish5(c: Career, a: Act5, e: Ending5, lines: string[]): { lines: string[]; scene?: SceneSpec } {
  if (a.ending) return { lines };
  a.ending = e;
  a.pending = 'end';
  const f = main(c);
  const L = ladder(c);
  L.stage = Math.max(L.stage, 5);
  if (e === 'world') {
    const got = a.flags.half ? WORLD_PRIZE / 2 : WORLD_PRIZE;
    c.money += got;
    f.fame += 30;
    addMood(f, 40);
    // The belt of his class is his in the rankings too: from now on he defends it.
    (c.belts ??= {})[classOf(f).id] = f.id;
    lines.push(`Акт 5: «Чемпион мира». +$${got}${a.flags.half ? ' (половину забрал клуб по чужой подписи)' : ''}. Пояс твой, теперь его надо защищать`);
  } else if (e === 'silver') {
    addMood(f, -6);
    const got = a.flags.lostRound === 3 ? 15000 : 5000;
    c.money += got;
    lines.push(a.flags.lostRound === 3 ? `Акт 5: «Второй в мире». +$${got}` : `Акт 5: «Восьмёрка мира». +$${got}`);
  } else {
    addMood(f, -35);
    f.fame = Math.max(0, f.fame - 10);
    if (kidIn(c)) lines.push(kidWrite(c, -4, 'Финал мира. Он лёг. Я выключил телевизор раньше, чем кончилось.'));
    lines.push('Акт 5: «Пятьдесят третий». Денег хватит надолго. Известность −10');
  }
  return { lines };
}

// ---------- What the career calls ----------

export function act5Check(c: Career): string[] {
  const out = ensureAct5(c);
  const a = act5(c);
  if (!a || a.pending) return out;
  if (a.ending) {
    if (!did(a, 'end')) a.pending = 'end';
    return out;
  }
  const since = c.day - (a.flags.lastCard ?? -99);
  const free = a.flags.sceneDay !== c.day;
  const card = CARDS.find((x) => !did(a, x.id) && ((x.forced && x.gap === undefined) || (free && since >= (x.gap ?? GAP5))) && x.when(c, a));
  if (card) {
    a.pending = card.id;
    a.flags.lastCard = c.day;
    out.push(`🎬 Сюжет: «${typeof card.title === 'string' ? card.title : card.title(c, a)}»`);
  }
  return out;
}
export function act5Day(c: Career): string[] {
  const a = act5(c);
  const out: string[] = [];
  if (a?.ch && !a.ch.done && !a.ending) {
    const r = brDay(c, a.ch);
    if (r.forfeit) out.push(...finish5(c, a, 'silver', ['Не вышел на бой чемпионата мира — техническое поражение']).lines);
  }
  out.push(...act5Check(c));
  return out;
}

const road = (id: string) => EVENINGS.find((x) => `r_${x.id}` === id);

export function act5Card(c: Career): Act1Card | null {
  const a = act5(c);
  if (!a?.pending) return null;
  const f = main(c);
  if (a.pending === 'end') {
    const e = a.ending!;
    const three = a.flags.lostRound === 3;
    return {
      id: 'end', title: e === 'world' ? 'Чемпион мира' : e === 'silver' ? (three ? 'Второй в мире' : 'Восьмёрка мира') : 'Пятьдесят третий', who: 'Подвал',
      text: e === 'world' ? 'Из подвала под прачечной — на вершину мира. И обратно, мыть пол.' : e === 'silver' ? 'Чемпионат мира позади. Лампа горит.' : 'Сто тысяч. Рекс пишет тебе письма. Ты не отвечаешь.',
      film: true, watched: a.seen.includes('end'), forced: true,
      opts: [{ id: 'close', label: 'Акт 5 пройден', no: null }],
      sum: decisions(c, 5),
    };
  }
  const x = road(a.pending);
  if (x)
    return {
      id: a.pending, title: `Клуб: ${x.name.toLowerCase()}`, who: 'Башня', text: `${x.road} Впереди: ${x.what}. Приз $${x.pay}.`, film: false, watched: true,
      opts: [
        ...x.opts.map((o, i) => ({ id: `o${i}`, label: o.label, no: null })),
        { id: 'back', label: 'Вернуться домой', no: null },
      ],
    };
  const card = BY[a.pending];
  return {
    id: card.id, title: typeof card.title === 'string' ? card.title : card.title(c, a), who: typeof card.who === 'string' ? card.who : card.who(c, a), text: card.text(c, a, f),
    forced: !!card.forced || waited(c, a.flags.lastCard), film: !!card.scene, watched: a.seen.includes(card.id),
    opts: card.opts.map((o) => ({ id: o.id, label: typeof o.label === 'string' ? o.label : o.label(c, a), no: o.no?.(c, a, f) ?? null, play: o.play, hidden: o.hidden })).filter((o) => o.no !== NOT),
  };
}

export function act5Film(c: Career): SceneSpec | null {
  const a = act5(c);
  if (!a?.pending) return null;
  if (a.pending === 'end') return ending5Scene(c, main(c), a);
  return BY[a.pending]?.scene?.(c, main(c), a) ?? null;
}

export function act5Seen(c: Career): void {
  const a = act5(c);
  if (a?.pending && !a.seen.includes(a.pending)) a.seen.push(a.pending);
  save(c);
}

export function act5Choose(c: Career, opt: string): { lines: string[]; fight?: A1Fight; scene?: SceneSpec } {
  const a = act5(c);
  if (!a?.pending) return { lines: [] };
  const f = main(c);
  if (a.pending === 'end') {
    a.done.push('end');
    a.pending = null;
    save(c);
    return { lines: ['История рассказана. Подвал открыт, бои продолжаются'] };
  }
  const x = road(a.pending);
  if (x) {
    a.pending = null;
    const o = x.opts[Number(opt.slice(1))];
    if (opt === 'back' || !o) {
      save(c);
      return { lines: ['Ты вернулся домой. Двенадцать кресел подождут'] };
    }
    f.energy = Math.max(0, energyOf(f) + (o.energy ?? 0));
    if (o.mood) addMood(f, o.mood);
    save(c);
    return { lines: [], fight: clubFight(c, a, f, x, o) };
  }
  const card = BY[a.pending];
  const o = card.opts.find((y) => y.id === opt);
  if (!o) return { lines: [] };
  const why = o.no?.(c, a, f);
  if (why) return { lines: [why] };
  const id = a.pending;
  a.pending = null;
  // Written down before the choice changes who is with him.
  const mem = a.lost.includes('kid') && opt !== 'win' ? null : kidRemember(c, 5, id, opt);
  const r = o.run(c, a, f);
  a.flags.sceneDay = c.day;
  a.flags.lastCard = c.day;
  if (!r.stay && !did(a, id)) a.done.push(id);
  if (mem && r.lines.length) r.lines.push(mem);
  c.log.unshift(...r.lines.map((y) => `🎬 ${y}`));
  storyNote(c, r.lines);
  if (!a.pending && !r.fight) act5Check(c);
  save(c);
  return r;
}

export function act5FightDone(c: Career, f: CareerFighter, fight: A1Fight, r: FightResult): { lines: string[]; scene?: SceneSpec } {
  const a = act5(c)!;
  storyToll(f, c.day);
  const res = fight.after(c, f, r);
  if (!a.pending) act5Check(c);
  c.log.unshift(...res.lines.map((x) => `🎬 ${x}`));
  storyNote(c, res.lines);
  save(c);
  return res;
}

function clubNo(c: Career, a: Act5): string | null {
  const wait = (a.flags.clubDay ?? -99) + CLUB_EVERY - c.day;
  if (wait > 0) return `следующий вечер через ${wait} дн.`;
  return cannot(c, main(c), 2, 25);
}
/** Buttons on the goal card: the club's next evening, the championship. */
export function act5Buttons(c: Career): { id: string; label: string; no: string | null }[] {
  const a = act5(c);
  if (!a || a.ending) return [];
  if (a.ch) return a.ch.done ? [] : [{ id: 'br_c5', label: `🌍 Чемпионат мира${brMine(c, a.ch) ? ' · твой бой сегодня!' : brTonight(c, a.ch) >= 0 ? ' · вечер боёв' : ''}`, no: null }];
  const x = evening(a);
  if (a.pending || !did(a, 'up') || !x) return [];
  return [{ id: 'club', label: `🥂 Клуб: ${x.name.toLowerCase()} · $${x.pay}`, no: clubNo(c, a) }];
}

export function act5Act(c: Career, id: string): { lines: string[]; opened?: boolean; screen?: 'c5' } {
  const a = act5(c);
  const b = act5Buttons(c).find((x) => x.id === id);
  if (!a || !b) return { lines: ['Сейчас нельзя'] };
  if (b.no) return { lines: [b.no] };
  if (id === 'br_c5') return { lines: [], screen: 'c5' };
  const f = main(c);
  f.parts = (f.parts ?? 0) + 1;
  a.flags.clubDay = c.day;
  a.pending = `r_${evening(a)!.id}`;
  save(c);
  return { lines: [], opened: true };
}

export function act5Goal(c: Career): { text: string; debt: number; left: number } | null {
  const a = act5(c);
  if (!a || a.ending) return null;
  if (!did(a, 'up')) return { text: 'Акт 5 «Мир»: конверт из башни', debt: 0, left: -1 };
  const g = `свои: ${mine5(c).n}`;
  if (a.ch) {
    const n = a.ch.nights.find((x) => x >= c.day) ?? finDay(a);
    return { text: `Чемпионат мира, ${R5[Math.max(0, a.ch.nights.indexOf(n))]} · ${g}`, debt: 0, left: n - c.day };
  }
  return { text: a.wins >= EVENINGS.length ? `Сезон клуба взят · ${g}. Жди чемпионата мира` : `Клуб «Пентхаус»: вечера ${a.wins}/${EVENINGS.length} · ${g}`, debt: 0, left: -1 };
}

/** For tools: the men of the act against ours. */
export const act5Men = (c: Career, f: CareerFighter): { id: string; man: CareerFighter; map: MapId; rounds: number }[] => [
  ...EVENINGS.map((x) => ({ id: x.id, man: clubMan(c, f, x), map: x.map, rounds: x.rounds })),
  ...WORLD.map((w) => ({ id: w.id, man: worldMan(c, f, w), map: 'ring' as MapId, rounds: 3 })),
  { id: 'rex', man: rexOf(c, f), map: 'ring' as MapId, rounds: 5 },
];
