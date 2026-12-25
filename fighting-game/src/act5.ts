// Act 5 of the main story: «Небо» (about 55 days). The upper league fights on roofs above the clouds,
// where things weigh less (Rules.gravity). Every floor won offers a power (powers.ts); for each one
// taken somebody of ours forgets him. Whoever remembers him is his «груз», the weight that keeps him
// on the ground and in his blows. The league's owner Нулевой sold everybody he had and does not know
// his own name: it is on a tape of 1991, where Михалыч reached the same final and went home to his lamp.
// Plan and truth of the plot: ACT5_PLAN.md.
import { short, save, storyNote, type Career, type CareerFighter, type FightResult } from './career';
import { addMood } from './life';
import { story, main, heavy, npc, place } from './story';
import { MAP_BY_ID, type MapId } from './maps';
import { TV } from './arena';
import { storyToll, cannot, energyOf } from './city';
import { waited, gus, P, homeMap, kirpich, type A1Fight, type Act1Card } from './act1';
import { timokha, nik, lis } from './act3';
import { danila, double, LEAKS } from './act4';
import type { FighterParams } from './config';
import type { PowerId } from './powers';
import { kidCold, kidRemember, gusMood, decisions } from './memory';
import { ownInHall } from './own';
import { ladder } from './clubs';
import { catName } from './memes';
import type { SceneSpec, SceneLine } from './cutscenes';

export type Ending5 = 'earth' | 'sky' | 'fall';

export interface Act5 {
  v: 1;
  start: number;
  done: string[];
  seen: string[];
  pending: string | null;
  flags: Record<string, number>;
  /** Floors won. */
  wins: number;
  /** Powers taken, and who has forgotten him for them (TIES ids). */
  powers: PowerId[];
  lost: string[];
  /** Career day of the last fight, 0 = not set. */
  fin: number;
  ending?: Ending5;
}

/** Days between two story scenes. */
export const GAP5 = 5;
/** The league comes down for him by itself by this day of the act. */
const OFFER_LATEST = 58;
/** The lift goes every fourth day. */
const LIFT_EVERY = 4;
export const SKY_PRIZE = 30000;

export const act5 = (c: Career): Act5 | null => c.act5 ?? null;
const did = (a: Act5, id: string) => a.done.includes(id);
const ad = (c: Career, a: Act5) => c.day - a.start + 1;
const kidIn = (c: Career) => c.roster.some((x) => x.name.includes('Тимоха'));
export const act5Active = (c: Career) => !!c.act5 && !(c.act5.ending && c.act5.done.includes('end'));

export function ensureAct5(c: Career): string[] {
  if (c.act5 || !c.act4?.ending || !c.act4.done.includes('end')) return [];
  c.act5 = { v: 1, start: c.day + 1, done: [], seen: [], pending: null, flags: {}, wins: 0, powers: [], lost: [], fin: 0 };
  save(c);
  return ['🎬 Начинается акт 5: «Небо»'];
}

// ---------- Груз: who remembers him ----------

interface Tie {
  id: string;
  name: string;
  has(c: Career): boolean;
  /** The morning after he forgot. */
  gone: string;
}
/** From the lightest thread to the strongest: they are forgotten in this order. */
const TIES: Tie[] = [
  { id: 'val', name: 'Тётя Валя', has: () => true, gone: 'Тётя Валя поздоровалась на «вы» и спросила, по какому вы вопросу' },
  { id: 'kirp', name: 'Кирпич', has: (c) => !!(c.act3?.flags.kirpichPads || c.act1?.flags.kirpichRespect || c.act4?.flags.eveBy === 4), gone: 'Кирпич прошёл мимо. Потом обернулся: «Мы дрались, что ли?»' },
  { id: 'gus', name: 'Гусь', has: (c) => gusMood(c) !== 'theirs' && !c.act3?.flags.gusGone && !(c.act4?.flags.expelled && c.act4.flags.leak === 2), gone: 'Гусь открыл тетрадь на твоей странице. Она белая. Он проверил на свет' },
  { id: 'nik', name: 'Николаич', has: (c) => !c.act3?.flags.nikGone && !!c.act2?.flags.mentor && !(c.act4?.flags.expelled && c.act4.flags.leak === 3), gone: 'Николаич спросил, занимался ли ты раньше. И похвалил левую' },
  { id: 'dan', name: 'Данила', has: (c) => c.act4?.ending !== 'script' && (c.act4?.flags.keys ?? 1) !== 1, gone: 'Данила сменил замок. Вежливо объяснил, что подвал частный' },
  { id: 'kid', name: 'Тимоха', has: (c) => kidIn(c) && !kidCold(c), gone: 'Тимоха спросил: «Дядь, а вы к кому?»' },
];
const TIE = Object.fromEntries(TIES.map((t) => [t.id, t])) as Record<string, Tie>;
const holding = (c: Career, a: Act5) => TIES.filter((t) => t.has(c) && !a.lost.includes(t.id));
/** Everything that keeps him down: people, the hall's own, the yard's animals. */
export function cargo(c: Career): { n: number; names: string[] } {
  const a = act5(c)!;
  const m = c.memes?.flags ?? {};
  const names = holding(c, a).map((t) => t.name);
  if (a.flags.all) return { n: 0, names: [] };
  if (ownInHall(c)) names.push('свои из седьмого ряда');
  if (m.granny) names.push('бабушки с лавочки');
  if (m.cat) names.push(catName(c));
  if (m.goose) names.push('Проценты');
  if (a.flags.kept) names.push('подвал');
  return { n: names.length, names };
}
/** Who would forget next. */
const next = (c: Career, a: Act5): Tie | undefined => holding(c, a)[0];

// ---------- Floors ----------

interface Floor {
  id: string;
  name: string;
  what: string;
  map: MapId;
  /** Pull of the earth up there. */
  g: number;
  rounds: number;
  pay: number;
  /** Threads that still pull him back from over the edge. */
  held: number;
  d: number;
  man: [name: string, style: CareerFighter['discipline'], skin: CareerFighter['skin'], bio: string];
  has: PowerId[];
  gift: PowerId;
  road: string;
  opts: { label: string; say: string; p?: (p: FighterParams) => void; energy?: number; mood?: number; cost?: number }[];
  lines: SceneLine[];
  won: string;
  lost: string;
}

const FLOORS: Floor[] = [
  {
    id: 'f9', name: 'Девятый этаж', what: 'крыша, вещи весят вдвое меньше', map: 'roof', g: 0.55, rounds: 3, pay: 1500, held: 2, d: 0.02,
    man: ['Подъёмов «Между этажами»', 'boxing', 'worker', 'Лифтёр. Тридцать лет возит людей наверх. Вниз просились двое.'], has: ['dash'], gift: 'dash',
    road: 'Лифт едет мимо пятого, хотя дом пятиэтажный. На стенке нацарапано: «Не смотри на кнопки». Кнопок и правда больше, чем было.',
    opts: [
      { label: 'Не смотреть на кнопки', say: 'Ты смотрел в потолок. Потолок смотрел на тебя. Доехали ровно', p: (p) => { p.mindSpeed *= 1.05; } },
      { label: 'Нажать «Стоп»', say: 'Лифт остановился и подождал, пока ты отдышишься. Вежливый', p: (p) => { p.cardio = (p.cardio ?? 1) * 1.08; } },
      { label: 'Попрыгать', say: 'На третьем прыжке ты не вернулся на пол. Полезный опыт', p: (p) => { p.evasion = (p.evasion ?? 0.5) * 1.1; }, energy: -10 },
    ],
    lines: [
      { who: 1, text: 'Билет предъявлять не надо. Назад всё равно мало кто едет.', shot: 'over1' },
      { who: 0, text: 'А если я вниз захочу?', shot: 'over0' },
      { who: 1, text: 'Двое хотели. Один — Михалыч. Второй до сих пор хочет.', shot: 'close1' },
    ],
    won: 'Лифтёр повис над крышей и сказал: «Приехали»', lost: 'Ты падал с девятого до пятого и успел подумать о многом. Лифт поедет снова',
  },
  {
    id: 'f14', name: 'Четырнадцатый этаж', what: 'спортзал, где пол и потолок спорят', map: 'dojo', g: 0.4, rounds: 3, pay: 2000, held: 2, d: 0.03,
    man: ['Стропов «Без страховки»', 'street', 'docker', 'Монтажник. Упал с крана в восемьдесят шестом. До земли пока не долетел.'], has: ['dash'], gift: 'stone',
    road: 'Тринадцатого этажа нет, вместо него лифт минуту едет молча. В углу висит чья-то кепка. Висит в воздухе.',
    opts: [
      { label: 'Надеть кепку', say: 'Кепка тёплая. Внутри бирка: «Стропов. Верну, как спущусь». Он очень удивится', p: (p) => { p.mindSpeed *= 1.06; } },
      { label: 'Держаться за поручень', say: 'Поручень держался за тебя. Руки как после турника', p: (p) => { p.strength *= 1.04; }, energy: -8 },
      { label: 'Спеть', say: 'Лифт подпел. Второй голос, чисто', mood: 14 },
    ],
    lines: [
      { who: 1, text: 'Я не падаю. Я в отпуске с восемьдесят шестого.', shot: 'over1' },
      { who: 0, text: 'А семья?', shot: 'close0' },
      { who: 1, text: 'Какая семья?', shot: 'close1' },
      { who: null, text: 'Он правда не помнит. Он даже не расстроился', shot: 'wide' },
    ],
    won: 'Стропов медленно опустился на пол, потрогал его рукой и заплакал: «Твёрдый»', lost: 'Потолок оказался твёрже. Лифт поедет снова',
  },
  {
    id: 'f22', name: 'Двадцать второй этаж', what: 'ринг в облаке, пять раундов', map: 'ring', g: 0.28, rounds: 5, pay: 2600, held: 2, d: 0.04,
    man: ['Кедр «Позывной» Орбитов', 'kickboxing', 'student', 'Космонавт. Четыреста тридцать семь суток на орбите. К стульям не привык.'], has: ['dash', 'regen'], gift: 'shockwave',
    road: 'За стеклом лифта облака. Радио передаёт погоду на вчера. На двадцатом этаже кто-то стучит в дверь лифта снаружи.',
    opts: [
      { label: 'Открыть', say: 'Голубь. Прошёл, нажал клювом двадцать второй и вышел раньше тебя', mood: 10, p: (p) => { p.evasion = (p.evasion ?? 0.5) * 1.08; } },
      { label: 'Постучать в ответ', say: 'Вы стучали друг другу два этажа. Кажется, это был разговор', p: (p) => { p.skill *= 1.03; } },
      { label: 'Дышать ровно', say: 'Воздуха тут мало, но он весь твой', p: (p) => { p.cardio = (p.cardio ?? 1) * 1.1; } },
    ],
    lines: [
      { who: 1, text: 'Земля, я Кедр. Вижу объект. Объект в перчатках.', shot: 'over1' },
      { who: 0, text: 'Я не объект.', shot: 'close0' },
      { who: 1, text: 'Все так говорят, пока не отстыкуются.', shot: 'close1' },
    ],
    won: 'Кедр лёг на канвас и улыбнулся: «Земля, есть касание»', lost: 'Отстыковка прошла штатно. Лифт поедет снова',
  },
  {
    id: 'f31', name: 'Тридцать первый этаж', what: 'предпоследняя крыша, соперник без имени', map: 'sky', g: 0.2, rounds: 5, pay: 3300, held: 2, d: 0.05,
    man: ['Никто «Согласился»', 'muaythai', 'ninja', 'Взял все силы. Анкета пустая: вспомнить его некому.'], has: ['dash', 'regen'], gift: 'regen',
    road: 'Лифтёр молчит до самого верха. На тридцать первом говорит: «Этот тоже был из подвала. Из какого — он не помнит, а больше никто не знает».',
    opts: [
      { label: 'Спросить, как его звали', say: '«Вот и ты спрашиваешь, — сказал лифтёр. — Это уже больше, чем за пять лет»', p: (p) => { p.skill *= 1.03; } },
      { label: 'Перечислить вслух своих', say: 'Ты называл имена до самого верха. Лифт пошёл медленнее: тяжело', p: (p) => { p.strength *= 1.05; } },
      { label: 'Промолчать', say: 'Вы молчали вдвоём. Это тоже отдых', p: (p) => { p.cardio = (p.cardio ?? 1) * 1.06; } },
    ],
    lines: [
      { who: null, text: 'Крыша выше облаков. Напротив стоит человек. Лица не видно, и он сам к этому привык', shot: 'wide' },
      { who: 1, text: 'Скажи что-нибудь, что помнишь. Любое.', shot: 'over1' },
      { who: 0, text: 'Третья ступенька скрипит.', shot: 'close0' },
      { who: 1, text: '…Хорошая ступенька.', shot: 'close1' },
    ],
    won: 'Он лежит на спине и повторяет: «Третья ступенька скрипит». Чтобы хоть что-то помнить', lost: 'Он помог тебе встать и тут же забыл об этом. Лифт поедет снова',
  },
];
const GIFT: Record<string, { name: string; ask: string }> = {
  dash: { name: 'Рывок', ask: 'несколько метров за один миг' },
  stone: { name: 'Каменная кожа', ask: 'удары почти не чувствуются' },
  shockwave: { name: 'Ударная волна', ask: 'топнул — и все лежат' },
  regen: { name: 'Регенерация', ask: 'раны закрываются сами' },
};
const floorOf = (a: Act5): Floor | undefined => FLOORS[a.wins];
const floorMan = (c: Career, f: CareerFighter, x: Floor) => npc(c, story(c), `a5_${x.id}`, () => {
  const m = heavy(f, x.d, x.man[0], x.man[1], x.man[2]);
  m.story = x.man[3];
  m.powers = x.has;
  return m;
}, f);
/** Нулевой: he let everybody go, so nothing holds him. */
function zero(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a5zero', () => {
    const m = heavy(f, 0.06, 'Нулевой «Хозяин неба»', 'kickboxing', 'clerk');
    m.powers = ['dash', 'shockwave', 'regen'];
    m.record = { w: 0, l: 0, ko: 0 };
    m.story = 'Хозяин Верхней лиги. На двери вместо имени табличка «0».';
    return m;
  }, f);
}
/** Called by his name he gets heavy: no leaps, no wave, and he keeps losing himself in thought. */
export const calledByName = (z: CareerFighter): CareerFighter => ({
  ...z, name: 'Паша «Нулевой» Невесомов', powers: ['regen'],
  stats: { ...z.stats, mindSpeed: z.stats.mindSpeed * 0.86, bodySpeed: z.stats.bodySpeed * 0.96, strength: z.stats.strength * 0.95 },
});
/** What he brings up there: the powers taken and the weight of those who remember him. */
function skyBoost(c: Career, a: Act5): (p: FighterParams) => void {
  const n = cargo(c).n;
  return (p) => {
    p.powers = [...new Set([...p.powers, ...a.powers, ...(a.flags.all ? (['dash', 'stone', 'shockwave', 'regen'] as PowerId[]) : [])])];
    p.strength *= 1 + 0.015 * n;
    p.cardio = (p.cardio ?? 1) * (1 + 0.025 * n);
    p.mindSpeed *= 1 + 0.01 * n;
  };
}
const cargoNote = (c: Career, a: Act5): string => {
  const g = cargo(c);
  return `Груз ${g.n}${g.n ? ` (${g.names.join(', ')}). Столько раз свои вытянут тебя из-за края, и удар тяжелее` : '. Улетишь за край — никто не вытянет'}. ${a.powers.length ? `Силы: ${a.powers.map((x) => GIFT[x].name.toLowerCase()).join(', ')}.` : 'Сил ты не брал.'}`;
};

function floorFight(c: Career, a: Act5, f: CareerFighter, x: Floor, o: Floor['opts'][number]): A1Fight {
  const opp = floorMan(c, f, x);
  const t = place(x.map, x.rounds);
  return {
    opp, tier: { ...t, name: x.name, rules: { ...t.rules, gravity: x.g, held: [cargo(c).n, x.held] } }, title: `${x.name}: ${short(f)} против ${short(opp)}`,
    note: `Приз $${x.pay}. ${o.say}. ${cargoNote(c, a)}`,
    boost: (p) => {
      skyBoost(c, a)(p);
      o.p?.(p);
    },
    pre: two(f, opp, MAP_BY_ID[x.map], x.lines, { dist: 2.6 }),
    after: (c2, f2, r) => {
      if (!r.won) {
        addMood(f2, -5);
        return { lines: [`${x.name}: поражение. ${x.lost}`] };
      }
      a.wins++;
      c2.money += x.pay;
      f2.record.w++;
      f2.fame += 4;
      // What they offer him is waiting on the way down.
      a.pending = `g${a.wins}`;
      return { lines: [`${x.name} взят: +$${x.pay}. ${x.won}`, `Этажей: ${a.wins}/${FLOORS.length}`] };
    },
  };
}

function finalFight(c: Career, a: Act5, f: CareerFighter, named: boolean): A1Fight {
  const z = zero(c, f);
  const opp = named ? calledByName(z) : z;
  const t = place('sky', 5);
  return {
    opp, tier: { ...t, name: 'Небо', rules: { ...t.rules, gravity: named ? 0.3 : 0.13, held: [cargo(c).n, 0] } }, title: `Небо, финал: ${short(f)} против ${short(opp)}`,
    note: `${named ? 'Ты назвал его по имени: он отяжелел, рывка и волны больше нет.' : 'Его ничто не держит: рывок, ударная волна, раны закрываются.'} ${cargoNote(c, a)}`,
    boost: skyBoost(c, a),
    // (In the film he is still Нулевой: his name is said there for the first time.)
    pre: finalScene5(c, f, z, a, named),
    after: (c2, f2, r) => {
      if (r.won) {
        f2.record.w++;
        return finish5(c2, a, a.flags.all ? 'sky' : 'earth', [a.flags.all ? 'Небо: ты победил. Аплодировать некому' : 'Небо: хозяин неба лежит на крыше. Она его держит']);
      }
      f2.record.l++;
      return finish5(c2, a, 'fall', ['Небо: поражение. Край крыши, потом облака, потом очень долго ничего']);
    },
  };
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
    val: 'Молодой человек, вы сдавать или забирать?', kirp: 'Мужик, ты чего так смотришь? Мы знакомы?', gus: 'Простите, вы мне должны? Или я вам? Страница пустая, я волнуюсь.',
    nik: 'Стойка ничего. Кто ставил?', dan: 'Это частный подвал. Отец не велел пускать чужих.', kid: 'Дядь, а вы к кому?',
  };
  const lines: SceneLine[] = [
    { who: null, text: 'Утро. Ботинки не касаются пола. Чуть-чуть, на спичечный коробок', shot: 'low' },
    { who: 0, text: 'Доброе утро!', shot: 'close0' },
  ];
  // Тётя Валя is a voice behind the wall, as always.
  const man = id === 'kirp' ? kirpich(c, f) : id === 'gus' ? gus(c, f) : id === 'nik' ? nik(c, f) : id === 'dan' ? danila(c, f) : id === 'kid' ? timokha(c) : null;
  if (!man) return alone(c, f, [...lines, { who: 2, name: 'Тётя Валя', text: say.val, shot: 'low' }, { who: 0, text: 'Тёть Валь, это же я.', shot: 'close0' }, { who: 2, name: 'Тётя Валя', text: 'Все так говорят. Квитанцию давайте.', shot: 'low' }, { who: null, text: 'Квитанция есть. Имя на ней стёрлось', shot: 'close0' }], { lift: [0.1, 0] });
  return two(f, man, homeMap(c), [...lines, { who: 1, text: say[id], shot: 'over1' }, { who: 0, text: 'Это же я.', shot: 'close0' }, { who: null, text: 'Он вежливо ждёт. Он правда не помнит', shot: 'wide' }], { lift: [0.1, 0] });
}

function tape91(c: Career, f: CareerFighter): SceneSpec {
  return alone(c, f, [
    { who: null, text: 'Кассета «1991, крыша». Она была за телевизором. Она там висела', shot: 'low', act: () => (TV.on = true) },
    { who: 'tv', text: 'Снимаешь? Ну, стало быть, финал завтра. Верхняя лига. Мать честная, как высоко.', shot: 'tv' },
    { who: 2, name: 'Друг за кадром', text: 'Соглашайся, Михалыч! Возьмём силы, и не слезем отсюда никогда!', shot: 'tv' },
    { who: 'tv', text: 'Они говорят: возьмёшь — сын забудет. Не я его. Он меня.', shot: 'tv' },
    { who: 2, name: 'Друг за кадром', text: 'Подумаешь! Вырастет — познакомитесь!', shot: 'tv' },
    { who: 'tv', text: 'Нет. Я вниз. У меня там лампа горит. А ты, Па… Па… Па…', shot: 'tv' },
    { who: null, text: 'Плёнка заедает на имени. Каждый раз на имени', shot: 'close0' },
    { who: 0, text: 'Кто же ты, друг за кадром…', shot: 'close0' },
  ], { names: { tv: 'Михалыч' } });
}

function finalScene5(c: Career, f: CareerFighter, opp: CareerFighter, a: Act5, named: boolean): SceneSpec {
  const lines: SceneLine[] = [
    { who: null, text: 'Последняя крыша. Город внизу размером с ладонь. Ветра нет: ему сюда не дойти', shot: 'wide' },
    { who: 1, text: a.flags.all ? 'Ну вот. Теперь нас двое таких. Скоро будет один.' : 'Ты пришёл пешком. Тяжело, наверное, со всеми на плечах?', shot: 'over1' },
  ];
  if (!a.flags.all && kidIn(c) && !kidCold(c) && !a.lost.includes('kid')) lines.push({ who: 2, name: '📞 Тимоха', text: 'Мы внизу! Мы верёвку держим! Верёвки нет, но мы держим!', shot: 'close0' });
  else if (!a.flags.all && holding(c, a).length) lines.push({ who: 0, text: 'Нормально. Привык.', shot: 'close0' });
  if (named) lines.push(
    { who: 0, text: 'Паша.', shot: 'close0' },
    { who: 1, text: '…Что?', shot: 'close1' },
    { who: 0, text: 'Паша Невесомов. Михалыч тебя звал. Он тебя до конца кассеты звал.', shot: 'over0' },
    { who: null, text: 'Хозяин неба встал обеими ногами на крышу. Первый раз за много лет', shot: 'low', act: (s) => (s.fighters[1].lift = 0) },
  );
  else lines.push({ who: 1, text: 'Имени не спрашивай. Продал. Хорошо дали.', shot: 'close1' });
  return two(f, opp, MAP_BY_ID.sky, lines, { dist: 2.8, lift: [a.flags.all ? 0.35 : 0, 0.35] });
}

function ending5Scene(c: Career, f: CareerFighter, a: Act5): SceneSpec {
  const n = cargo(c).n;
  const kidOk = kidIn(c) && !kidCold(c);
  if (a.ending === 'earth')
    return two(f, zero(c, f), MAP_BY_ID.sky, [
      { who: null, text: 'Он лежит и смотрит на свои ботинки. Они касаются крыши', shot: 'wide' },
      { who: 1, text: a.flags.called ? 'Паша. Надо же. Мама так звала. У меня была мама.' : 'Как ты дрался… Будто за тобой кто-то стоит.', shot: 'low' },
      { who: 0, text: 'Лифт вниз ходит?', shot: 'close0' },
      { who: 1, text: 'Ходит. Никто не спрашивал.', shot: 'low' },
    ], {
      dist: 2.2,
      start: (s) => {
        s.knockDown(s.fighters[1], 'нокаут', 'back', 'l');
        s.startAction(s.fighters[0], 'victory', { dur: 1e9 });
      },
      next: alone(c, f, [
        { who: null, text: 'Подвал. Лампа горит. Третья ступенька скрипит', shot: 'wide' },
        ...(a.lost.length ? [{ who: null as null, text: `Силы кончились, как билет. За дверью голос: «${kidOk ? 'Это же наш! Я же говорил, что помню' : 'Ты где был? Мы тебя с утра ждём'}!»`, shot: 'close0' as const }] : [{ who: null as null, text: 'За дверью все. Никто никого не забывал', shot: 'close0' as const }]),
        ...(kidOk ? [{ who: 2 as const, name: 'Тимоха', text: 'А там правда нет гравитации?', shot: 'low' as const }, { who: 0 as const, text: 'Есть. Она тут вся.', shot: 'close0' as const }] : []),
        { who: null, text: a.flags.called ? 'Ключи опустились на гвоздь и звякнули. На соседнем гвозде — чужая шляпа. Паша моет пол' : 'Ключи опустились на гвоздь и звякнули', shot: 'low' },
      ]),
    });
  if (a.ending === 'sky')
    return two(f, zero(c, f), MAP_BY_ID.sky, [
      { who: null, text: 'Хозяин неба сменился. Табличку «0» менять не стали', shot: 'orbit0' },
      { who: 0, text: 'Эй! Я победил!', shot: 'close0' },
      { who: null, text: 'Эхо подумало и не ответило', shot: 'wide' },
    ], {
      dist: 2.4, hide: [false, true], lift: [0.45, 0],
      next: alone(c, f, [
        { who: null, text: 'Подвал. Дверь открыта. Лампа горит. Пол вымыт', shot: 'wide' },
        { who: 2, name: 'Данила', text: 'Кто-нибудь помнит, для кого мы её не гасим?', shot: 'low' },
        { who: null, text: 'Никто не помнит. Но не гасят', shot: 'low' },
      ], { hide: [true, true], map: MAP_BY_ID.basement }),
    });
  return alone(c, f, [
    { who: null, text: 'Край крыши далеко вверху. Ты падал долго. Успел вспомнить всех по именам', shot: 'orbit0' },
  ], { map: MAP_BY_ID.sky, lift: [0.9, 0], start: (s) => s.knockDown(s.fighters[0], 'нокаут', 'back', 'l'), next: alone(c, f, [
    { who: null, text: n >= 6 ? 'Внизу держали простыню тёти Вали. Рук хватило с запасом' : n >= 3 ? 'Внизу держали простыню тёти Вали. Рук хватило еле-еле' : 'Внизу был стог сена. Откуда в городе сено, никто не признался', shot: 'low' },
    ...(kidOk ? [{ who: 2 as const, name: 'Тимоха', text: 'Поймали! Я держал угол! Самый тяжёлый!', shot: 'close0' as const }] : []),
    { who: 0, text: 'Упал — встань. Всё остальное ерунда.', shot: 'close0' },
    { who: null, text: 'Ключи опустились на гвоздь и звякнули', shot: 'low' },
  ]) });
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

/** What the league offers after a floor: a power for somebody's memory. */
const gift = (i: number): Card => {
  const p = FLOORS[i - 1].gift;
  return {
    id: `g${i}`, title: `Подарок: ${GIFT[p].name.toLowerCase()}`, who: 'Лифтёр', forced: true, when: () => false,
    text: (c, a) => {
      const t = next(c, a);
      const known = a.lost.length > 0 || a.flags.read;
      return `«Лига дарит победителю силу. ${GIFT[p].name}: ${GIFT[p].ask}». ${!known ? 'Внизу бумаги что-то написано очень мелко. Лифтёр закрывает строчку пальцем.' : t ? `Ты уже знаешь цену. На этот раз забудет ${t.name}.` : 'Забывать тебя больше некому. Лифтёр отводит глаза.'}`;
    },
    opts: [
      { id: 'take', label: `Взять: ${GIFT[p].name.toLowerCase()}`, run: (c, a) => {
        const t = next(c, a);
        a.powers.push(p);
        if (t) a.lost.push(t.id);
        a.flags.lostDay = c.day;
        return { lines: [`Сила твоя: ${GIFT[p].name.toLowerCase()}. Работает только наверху`, t ? (a.lost.length > 1 || a.flags.read ? `${t.gone}. Груз ${cargo(c).n}` : `Внизу что-то стало легче. Непонятно что. Груз ${cargo(c).n}`) : 'Забыть тебя было уже некому'] };
      } },
      { id: 'no', label: 'Отказаться', run: (c, a, f) => {
        a.flags.refused = (a.flags.refused ?? 0) + 1;
        addMood(f, 6);
        return { lines: [`«Тяжёлый ты человек», — сказал лифтёр. С уважением сказал. Груз ${cargo(c).n} остался при тебе`] };
      } },
    ],
  };
};

const CARDS: Card[] = [
  {
    id: 'inv', title: 'Ключи в воздухе', who: 'Конверт', gap: 0,
    when: (c, a) => ad(c, a) >= 1,
    text: () => 'Ключи второй день висят над гвоздём. В конверте билет: «Верхняя лига. Крыша. Лифт до упора». В твоём доме пять этажей и нет лифта.',
    scene: (c, f) => alone(c, f, [
      { who: null, text: 'Ключи висят над гвоздём. Мешок качается вверх', shot: 'wide' },
      { who: 0, text: 'Сквозняк.', shot: 'close0' },
      { who: null, text: 'В подвале нет окон', shot: 'low' },
      { who: null, text: 'За шкафом нашлась дверь лифта. Её там не было. Кнопка вызова горит', shot: 'low' },
      { who: 0, text: 'Тётя Валя! У нас что, лифт?', shot: 'close0' },
      { who: 2, name: 'Тётя Валя', text: 'Всю жизнь был! Михалыч шкафом заставил!', shot: 'low' },
    ]),
    opts: [
      { id: 'go', label: 'Отодвинуть шкаф', run: (c) => ({ lines: [`Шкаф не весил почти ничего. На задней стенке карандашом: «Не езди. М.» Груз ${cargo(c).n}: столько тех, кто тебя держит`] }) },
      { id: 'key', label: 'Поймать ключи', run: (c, _a, f) => {
        addMood(f, 6);
        return { lines: [`Ключи вырвались и повисли на место. Характер. А шкаф всё равно пришлось двигать. Груз ${cargo(c).n}: столько тех, кто тебя держит`] };
      } },
    ],
  },
  {
    id: 'up', title: 'Лифт до упора', who: 'Лифтёр Подъёмов', gap: 2,
    when: (c, a) => ad(c, a) >= 3,
    text: () => 'Крыша, облака ниже перил. Лифтёр протягивает договор: четыре этажа, за каждый деньги и подарок, потом хозяин неба. «Мелкое можете не читать. Никто не читал».',
    scene: (c, f) => two(f, floorMan(c, f, FLOORS[0]), MAP_BY_ID.sky, [
      { who: null, text: 'Двери открылись. Облака ниже перил. Стул висит сам по себе', shot: 'wide' },
      { who: 0, text: 'Это какой этаж?', shot: 'over0' },
      { who: 1, text: 'Смотря от чего считать.', shot: 'over1' },
      { who: 1, text: 'Правила простые. Чем меньше тебя держит, тем выше прыгаешь. Лишнее лига заберёт сама.', shot: 'close1' },
      { who: 0, text: 'У меня нет лишнего.', shot: 'close0' },
      { who: 1, text: 'Вот и посмотрим.', shot: 'over1' },
    ]),
    opts: [
      { id: 'sign', label: 'Не читая: «Где драться?»', run: () => ({ lines: ['Открыт лифт: кнопка «🛗 Лифт» на главной, раз в четыре дня. Договор лифтёр сложил так, чтобы мелкое оказалось внутри'] }) },
      { id: 'read', label: 'Прочитать мелкое', run: (_c, a, f) => {
        a.flags.read = 1;
        f.energy = Math.max(0, energyOf(f) - 10);
        return { lines: ['«За каждую силу победителя забывает один человек. Лига выбирает сама, начиная с тонкой нитки». Глаза болят. Открыт лифт: кнопка «🛗 Лифт» на главной'] };
      } },
      { id: 'gran', label: 'Отдать договор бабушкам с лавочки', no: (c) => (c.memes?.flags.granny ? null : NOT), run: (c, a) => {
        a.flags.read = 1;
        c.money += 300;
        return { lines: ['Бабушки читали вслух, с паузами. Нашли три ошибки, цену каждой силы и недоплату за лифт: +$300. «За силу забывает человек. Не бери, сынок». Открыт лифт: кнопка «🛗 Лифт»'] };
      } },
    ],
  },
  {
    id: 'hello', title: 'На «вы»', who: (_c, a) => TIE[a.lost[0]]?.name ?? 'Сосед', gap: 1,
    when: (c, a) => a.lost.length > 0 && c.day > (a.flags.lostDay ?? 0),
    text: (_c, a) => `${TIE[a.lost[0]].gone}. Вот что было написано мелко: за каждую силу тебя забывает один из своих.`,
    scene: helloScene,
    opts: [
      { id: 'meet', label: 'Познакомиться заново', run: (_c, a, f) => {
        a.flags.met = 1;
        addMood(f, 6);
        return { lines: ['Ты назвал своё имя. Руку пожали, осторожно. С чего-то же в первый раз начиналось'] };
      } },
      { id: 'leave', label: 'Извиниться и уйти', run: (_c, _a, f) => {
        addMood(f, -8);
        return { lines: ['«Ошибся дверью». Дверь знакомая до царапины'] };
      } },
      { id: 'angry', label: 'Поехать ругаться с лифтёром', run: (_c, a) => {
        a.flags.read = 1;
        return { lines: ['Лифтёр достал договор и лупу. «Вот тут. Вот ваша галочка». Галочка похожа на птицу. Птица улетает'] };
      } },
    ],
  },
  {
    id: 'fly', title: 'Под потолком', who: (c) => (kidIn(c) ? 'Тимоха' : 'Тётя Валя'),
    when: (c, a) => ad(c, a) >= 11,
    text: (c) => (kidIn(c) ? 'Тимоха висит под потолком подвала и хохочет: «Я сильный! Я лёгкий! Я сейчас в окно!» Окна в подвале нет. Зато есть вентиляция, и его туда тянет.' : 'Тётя Валя висит под потолком прачечной вместе с простынями: «Я тридцать лет на ногах! Дайте повисеть!» Но её тянет к вытяжке.'),
    scene: (c, f) => (kidIn(c) ? two(f, timokha(c), homeMap(c), [
      { who: null, text: 'Сверху смех. Не с первого этажа. С потолка', shot: 'close0' },
      { who: 1, text: 'Смотри, я без рук! Я и без ног!', shot: 'over1' },
      { who: 0, text: 'Слезай.', shot: 'over0' },
      { who: 1, text: 'Я бы слез. Оно не слезается.', shot: 'close1' },
      { who: null, text: 'Вентиляция гудит. Его потихоньку тянет вверх', shot: 'wide', act: (s) => (s.fighters[1].lift = 1.4) },
    ], { lift: [0, 1] }) : alone(c, f, [
      { who: null, text: 'Сверху смех. Не с первого этажа. С потолка', shot: 'low' },
      { who: 2, name: 'Тётя Валя', text: 'Не подглядывай! У меня смена!', shot: 'low' },
      { who: 0, text: 'Слезай.', shot: 'close0' },
      { who: 2, name: 'Тётя Валя', text: 'Я бы слезла. Тапки улетели.', shot: 'low' },
    ])),
    opts: [
      { id: 'get', label: 'Доставать', play: 'ceiling', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (c, a, f) => {
        a.flags.fly = 1;
        addMood(f, 10);
        return { lines: [kidIn(c) ? 'Снял. В карманы Тимохе насыпали гаек. Он ходит, звенит и гордится' : 'Снял. Тётя Валя носит в карманах утюг и говорит, что так даже теплее'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (c, a, f) => {
        a.flags.fly = 2;
        f.energy = Math.max(0, energyOf(f) - 25);
        return { lines: [kidIn(c) ? 'Его затянуло в вентиляцию и выдуло на крышу прачечной. Снимали пожарные. Тимоха просит ещё. Энергия −25' : 'Её вынесло на улицу с простынями. Район решил, что это реклама. Снимали пожарные. Энергия −25'] };
      } },
    ],
  },
  {
    id: 'sign', title: 'Чужая подпись', who: (c) => signer(c, main(c)).name,
    when: (c, a) => ad(c, a) >= 18 && did(a, 'up'),
    text: (c) => {
      const s = signer(c, main(c));
      return `Лифтёр показал второй экземпляр. Он подписан раньше первого, и не тобой: «За Подвального расписался ${s.name}». Без этой бумаги лига не смогла бы трогать твоих. ${s.own ? 'Тот самый, кого ты выгнал.' : 'Твой двойник. Он думал, это автограф.'}`;
    },
    scene: (c, f) => {
      const s = signer(c, f);
      return two(f, s.man, homeMap(c), s.own ? [
        { who: 1, text: 'Ты меня вычеркнул. А они попросили вписать. Я и вписал.', shot: 'over1' },
        { who: 0, text: 'Ты знал, что там?', shot: 'close0' },
        { who: 1, text: 'Знал. Думал: пусть и его кто-нибудь забудет. Посмотрит, каково.', shot: 'close1' },
        { who: null, text: 'Он стоит на полу еле-еле. Его тоже мало кто держит', shot: 'low' },
      ] : [
        { who: 1, text: 'Мне сказали: распишитесь за Подвального. Я и расписался. С завитушкой!', shot: 'over1' },
        { who: 0, text: 'Ты договор подписал.', shot: 'close0' },
        { who: 1, text: 'А я-то думаю: почему автограф на восьми страницах…', shot: 'close1' },
      ], { lift: [0, s.own ? 0.15 : 0] });
    },
    opts: [
      { id: 'forgive', label: 'Простить', run: (c, a, f) => {
        a.flags.sign = 1;
        a.flags.kept = 1;
        addMood(f, 8);
        const s = signer(c, f);
        return { lines: [s.own ? `${s.name} долго молчал. Потом взял тряпку и стал мыть пол. Груз ${cargo(c).n}` : `Геннадий рыдал в трёх интонациях. Теперь дежурит в подвале и держит шкаф. Груз ${cargo(c).n}`] };
      } },
      { id: 'court', label: 'Поехать к лифтёру и спорить', run: (c, a) => {
        a.flags.sign = 2;
        c.money += 1500;
        return { lines: ['«Подпись недействительна, — признал лифтёр. — Но лига не возвращает. Лига доплачивает». +$1500 за моральную невесомость'] };
      } },
      { id: 'out', label: 'Выставить за дверь', run: (_c, a, f) => {
        a.flags.sign = 3;
        addMood(f, -6);
        return { lines: ['Дверь закрылась. С той стороны постояли, потом шаги пошли вверх. По воздуху'] };
      } },
    ],
  },
  {
    id: 'tape91', title: 'Кассета 1991', who: 'Михалыч',
    when: (c, a) => ad(c, a) >= 25,
    text: () => 'Михалыч был наверху и дошёл до финала. С ним был друг. Друг остался, Михалыч вернулся: у него лампа. Имя друга плёнка зажевала. Можно попробовать распутать.',
    scene: (c, f) => tape91(c, f),
    opts: [
      { id: 'fix', label: 'Распутать плёнку', play: 'rewind', run: () => ({ lines: [] }) },
      { id: 'dan', label: 'Позвать Данилу', no: (c, a) => (TIE.dan.has(c) && !a.lost.includes('dan') ? null : NOT), run: (_c, a) => {
        a.flags.name = 1;
        return { lines: ['Данила послушал один раз: «Па… Паша. Дядя Паша. Он меня на плечах катал. Потом пропал, и отец перестал про него говорить». Паша Невесомов. Хозяин неба'] };
      } },
      { id: 'leave', label: 'Не трогать, порвётся', run: () => ({ lines: ['Ты убрал кассету в коробку. Она поднялась и повисла над ней'] }) },
      { id: 'win', label: '', hidden: true, run: (_c, a) => {
        a.flags.name = 1;
        return { lines: ['«…а ты, Паша, как хочешь. Паша! Невесомов! Вниз лифт — направо!» Плёнка кончилась. Теперь ты знаешь имя, которого он сам не помнит'] };
      } },
      { id: 'lose', label: '', hidden: true, run: () => ({ lines: ['Плёнка порвалась ровно на имени. «Па…» — и тишина. Папа? Павел? Паяльник?'] }) },
    ],
  },
  {
    id: 'forget', title: (c, a) => (kidIn(c) && a.lost.length >= 2 ? 'Дядь, а вы к кому?' : kidIn(c) ? 'Тетрадь от забывания' : 'Фотография'), who: (c) => (kidIn(c) ? 'Тимоха' : 'Стена'),
    when: (c, a) => ad(c, a) >= 32 && (a.wins >= 2 || ad(c, a) >= 42),
    text: (c, a) => (!kidIn(c) ? 'На стене подвала фотография: все твои, и посередине пустое место. Утром ты там ещё был.'
      : a.lost.length >= 2 ? 'Тимоха стоит на пороге подвала с тетрадью. Смотрит вежливо. Он листает страницы, где про тебя, и не понимает, про кого это.'
        : 'Тимоха пишет на стене подвала твоё имя. Крупно. «Это чтоб не забыть. Вдруг начнут забывать, а у меня уже записано».'),
    scene: (c, f, a) => (!kidIn(c) ? alone(c, f, [
      { who: null, text: 'Фотография на стене. Посередине пустое место', shot: 'low' },
      { who: 0, text: 'Я же тут стоял.', shot: 'close0' },
      { who: null, text: 'Мешок качается вверх', shot: 'wide' },
    ]) : two(f, timokha(c), homeMap(c), a.lost.length >= 2 ? [
      { who: 1, text: 'Здравствуйте. А тут раньше кто-то жил?', shot: 'over1' },
      { who: 0, text: 'Тимоха.', shot: 'close0' },
      { who: 1, text: 'Ой. Вы меня знаете?', shot: 'close1' },
      { who: 1, text: 'У меня тут написано: «Он меня с крыши снял». А кто «он», я не написал. Думал, и так понятно.', shot: 'over1' },
      { who: null, text: 'Он ждёт. Ему правда интересно', shot: 'low' },
    ] : [
      { who: 1, text: 'Не мешай. Я тебя записываю.', shot: 'over1' },
      { who: 0, text: 'Я же тут.', shot: 'close0' },
      { who: 1, text: 'Сейчас тут. А там, наверху, говорят, людей стирают. Со стены не сотрут, это масляная краска.', shot: 'close1' },
    ])),
    opts: [
      { id: 'tell', label: 'Напомнить', no: (c, a) => (kidIn(c) && a.lost.length >= 2 ? null : NOT), play: 'remember', run: () => ({ lines: [] }) },
      { id: 'let', label: '«Ошибся дверью, малой»', no: (c, a) => (kidIn(c) && a.lost.length >= 2 ? null : NOT), run: (_c, a, f) => {
        if (!a.lost.includes('kid')) a.lost.push('kid');
        addMood(f, -15);
        return { lines: ['Тимоха кивнул и ушёл. На лестнице перешагнул третью ступеньку. Ноги помнят'] };
      } },
      { id: 'win', label: '', hidden: true, run: (c, a, f) => {
        a.lost = a.lost.filter((x) => x !== 'kid');
        a.flags.kidBack = 1;
        addMood(f, 20);
        return { lines: [`«Так это ТЫ — он!» — закричал Тимоха и вписал твоё имя на каждой странице. Груз ${cargo(c).n}`] };
      } },
      { id: 'lose', label: '', hidden: true, run: (_c, a, f) => {
        if (!a.lost.includes('kid')) a.lost.push('kid');
        addMood(f, -12);
        return { lines: ['«Вы хороший, — сказал Тимоха. — Наверное, про вас кто-нибудь другой пишет». Тетрадь оставил. Вдруг хозяин найдётся'] };
      } },
      { id: 'help', label: 'Держать банку с краской', no: (c, a) => (kidIn(c) && a.lost.length < 2 ? null : NOT), run: (_c, a, f) => {
        a.flags.wall = 1;
        addMood(f, 14);
        return { lines: ['Имя вышло кривое, одна буква в другую сторону. Тимоха отошёл, посмотрел: «Теперь не улетишь»'] };
      } },
      { id: 'photo', label: 'Вписать себя карандашом', no: (c) => (kidIn(c) ? NOT : null), run: (_c, a, f) => {
        a.flags.wall = 1;
        addMood(f, 6);
        return { lines: ['Человечек вышел похожий. Две руки, две ноги, стойка'] };
      } },
    ],
  },
  {
    id: 'roof', title: 'Подвал отрывается', who: 'Дом', forced: true, gap: 4,
    when: (c, a) => ad(c, a) >= 39 && (a.wins >= 2 || ad(c, a) >= 50),
    text: (c) => `Ночью дом вздрогнул. Подвал поднимается: пол, мешок, телевизор и всё, что в нём было. Наверху в прачечной ${kidIn(c) ? 'Тимоха' : 'тётя Валя'} кричит из окна, его тоже отрывает. В руках у тебя одна верёвка.`,
    scene: (c, f) => alone(c, f, [
      { who: null, text: 'Три часа ночи. Подвал поднимается. Медленно, как лифт', shot: 'wide' },
      { who: 0, text: 'Куда?! Стоять!', shot: 'close0' },
      { who: 2, name: 'Тётя Валя', text: 'Держи его! За трубу держи! Михалыч за трубу держал!', shot: 'low' },
      { who: null, text: 'Верёвка одна. Держать надо в двух местах', shot: 'low' },
    ]),
    opts: [
      { id: 'run', label: 'Схватить верёвку', play: 'rope', run: () => ({ lines: [] }) },
      { id: 'hold', label: '', hidden: true, run: (_c, a, f) => {
        a.flags.kept = 1;
        a.flags.roof = 1;
        f.energy = Math.max(0, energyOf(f) - 25);
        return { lines: ['Ты держал подвал до рассвета. Утром он сел на место, на сантиметр левее. Прачечную сняли с тополя. Все целы, обижены не на тебя. Почти. Энергия −25'] };
      } },
      { id: 'man', label: '', hidden: true, run: (c, a, f) => {
        a.flags.roof = 2;
        c.money = Math.max(0, c.money - 600);
        addMood(f, 12);
        return { lines: ['Ты бросил верёвку в окно. Подвал поднялся на метр, подумал и упал сам. Телевизор жив, трубы нет. Ремонт: −$600. Дома все'] };
      } },
      { id: 'all', label: '', hidden: true, run: (c, a, f) => {
        a.flags.kept = 1;
        a.flags.roof = 3;
        addMood(f, 20);
        return { lines: [`Пришли все, кто помнит. Держали молча, как мебель. К утру дом стоял на месте. Груз ${cargo(c).n}`] };
      } },
      { id: 'late', label: '', hidden: true, run: (c, a, f) => {
        a.flags.roof = 4;
        c.money = Math.max(0, c.money - 600);
        f.energy = Math.max(0, energyOf(f) - 40);
        return { lines: ['Пока ты выбирал, верёвка выбрала сама: обмоталась вокруг тебя. Подвал упал, прачечную сняли с тополя. Ремонт −$600, энергия −40'] };
      } },
    ],
  },
  {
    id: 'offer', title: 'Обмен', who: 'Нулевой', gap: 3,
    when: (c, a) => did(a, 'roof') && (a.wins >= FLOORS.length || ad(c, a) >= OFFER_LATEST),
    text: (c, a) => `Хозяин неба спустился сам. До пола не достал. «${a.wins >= FLOORS.length ? 'Ты взял все этажи' : 'Устал ждать, пока ты поднимешься'}. Предлагаю сразу всё: четыре силы и небо. Взамен — остальные. Все, кто ещё помнит». Груз ${cargo(c).n}. Бой через шесть дней при любом ответе.`,
    scene: (c, f, a) => two(f, zero(c, f), homeMap(c), [
      { who: null, text: 'Он вошёл без скрипа. Третья ступенька промолчала', shot: 'wide' },
      { who: 1, text: 'Я тут бывал. Кажется. Лампа та же.', shot: 'over1' },
      { who: 0, text: 'Как тебя зовут?', shot: 'close0' },
      { who: 1, text: 'Нулевой. Было другое. Продал последним, оно лёгкое.', shot: 'close1' },
      ...(a.flags.name ? [{ who: null as null, text: 'Ты знаешь его имя. Он — нет. Можно подождать до финала', shot: 'close0' as const }] : []),
      { who: 1, text: 'Отдай остальных. Это не больно. Больно, пока держат.', shot: 'over1' },
    ], { dist: 2.2, lift: [0, 0.3] }),
    opts: [
      { id: 'no', label: '«Мне не тяжело»', run: (c, a, f) => {
        a.fin = c.day + 6;
        addMood(f, 12);
        return { lines: ['«Все так говорят, — сказал Нулевой. — Один даже ушёл». Он посмотрел на лампу дольше, чем собирался. Финал через шесть дней'] };
      } },
      { id: 'ask', label: '«А кто тебя помнит?»', run: (c, a) => {
        a.fin = c.day + 6;
        a.flags.doubt = 1;
        return { lines: ['Он открыл рот и закрыл. Поднялся ещё на ладонь. Ударился о трубу. Финал через шесть дней'] };
      } },
      { id: 'take', label: 'Отдать всех и взять небо', run: (c, a, f) => {
        a.fin = c.day + 6;
        a.flags.all = 1;
        addMood(f, -25);
        return { lines: ['Стало очень легко и очень тихо. Телефон не зазвонит. Все четыре силы твои. Груз 0. Финал через шесть дней'] };
      } },
    ],
  },
  {
    id: 'fin', title: 'Последняя крыша', who: 'Нулевой', forced: true, gap: 0,
    when: (c, a) => !!a.fin && c.day >= a.fin,
    text: (c, a) => `Лифт едет до упора. ${cargoNote(c, a)}${a.flags.name ? ' В кармане записка с именем: Паша Невесомов.' : ''}`,
    opts: [
      { id: 'name', label: 'Назвать его по имени и драться', no: (_c, a) => (a.flags.name ? null : NOT), run: (c, a, f) => {
        a.flags.called = 1;
        return { lines: [], stay: true, fight: finalFight(c, a, f, true) };
      } },
      { id: 'go', label: 'Драться', run: (c, a, f) => {
        a.flags.called = 0;
        return { lines: [], stay: true, fight: finalFight(c, a, f, false) };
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
  // Whatever the ending, the world title is what is left.
  const L = ladder(c);
  L.stage = Math.max(L.stage, 5);
  if (e === 'earth') {
    c.money += SKY_PRIZE;
    f.fame += 15;
    addMood(f, 35);
    lines.push(`Акт 5: «Земля». +$${SKY_PRIZE}. Все всё вспомнили`);
  } else if (e === 'sky') {
    c.money += SKY_PRIZE * 2;
    addMood(f, -30);
    lines.push(`Акт 5: «Небо». +$${SKY_PRIZE * 2}. Тратить не с кем`);
  } else {
    addMood(f, -4);
    c.money += 8000;
    lines.push('Акт 5: «Поймали». +$8000. Лифт снова не работает, и слава богу');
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
  // Once the last fight is set nothing else comes in between.
  const card = CARDS.find((x) => !did(a, x.id) && (!a.fin || x.id === 'fin') && ((x.forced && x.gap === undefined) || (free && since >= (x.gap ?? GAP5))) && x.when(c, a));
  if (card) {
    a.pending = card.id;
    a.flags.lastCard = c.day;
    out.push(`🎬 Сюжет: «${typeof card.title === 'string' ? card.title : card.title(c, a)}»`);
  }
  return out;
}
export const act5Day = (c: Career): string[] => act5Check(c);

const roadFloor = (id: string) => FLOORS.find((x) => `r_${x.id}` === id);

export function act5Card(c: Career): Act1Card | null {
  const a = act5(c);
  if (!a?.pending) return null;
  const f = main(c);
  if (a.pending === 'end') {
    const e = a.ending!;
    return {
      id: 'end', title: e === 'earth' ? 'Земля' : e === 'sky' ? 'Небо' : 'Поймали', who: e === 'sky' ? 'Эхо' : 'Подвал',
      text: e === 'earth' ? 'Ты был наверху и вернулся. Как Михалыч.' : e === 'sky' ? 'Выше некуда. Внизу горит лампа. Для кого, никто не помнит.' : 'Ты упал с самого верха. Тебя поймали.',
      film: true, watched: a.seen.includes('end'), forced: true,
      opts: [{ id: 'close', label: 'Акт 5 пройден', no: null }],
      sum: decisions(c, 5),
    };
  }
  const x = roadFloor(a.pending);
  if (x)
    return {
      id: a.pending, title: `Лифт: ${x.name.toLowerCase()}`, who: 'Лифт', text: `${x.road} Впереди: ${x.what}. Приз $${x.pay}.`, film: false, watched: true,
      opts: [
        ...x.opts.map((o, i) => ({ id: `o${i}`, label: o.label, no: null })),
        { id: 'back', label: 'Выйти на первом', no: null },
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
  const x = roadFloor(a.pending);
  if (x) {
    a.pending = null;
    const o = x.opts[Number(opt.slice(1))];
    if (opt === 'back' || !o) {
      save(c);
      return { lines: ['Ты вышел на первом. Лифт вздохнул'] };
    }
    f.energy = Math.max(0, energyOf(f) + (o.energy ?? 0));
    if (o.mood) addMood(f, o.mood);
    save(c);
    return { lines: [], fight: floorFight(c, a, f, x, o) };
  }
  const card = BY[a.pending];
  const o = card.opts.find((y) => y.id === opt);
  if (!o) return { lines: [] };
  const why = o.no?.(c, a, f);
  if (why) return { lines: [why] };
  const id = a.pending;
  a.pending = null;
  // Written down before the choice changes who remembers.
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

function liftNo(c: Career, a: Act5): string | null {
  const wait = (a.flags.liftDay ?? -99) + LIFT_EVERY - c.day;
  if (wait > 0) return `следующий через ${wait} дн.`;
  return cannot(c, main(c), 2, 25);
}
export function act5Buttons(c: Career): { id: string; label: string; no: string | null }[] {
  const a = act5(c);
  if (!a || a.ending || a.pending || a.fin || !did(a, 'up')) return [];
  const x = floorOf(a);
  return x ? [{ id: 'lift', label: `🛗 Лифт: ${x.name.toLowerCase()} · $${x.pay}`, no: liftNo(c, a) }] : [];
}

export function act5Act(c: Career, id: string): { lines: string[]; opened?: boolean } {
  const a = act5(c);
  const b = act5Buttons(c).find((x) => x.id === id);
  if (!a || !b) return { lines: ['Сейчас нельзя'] };
  if (b.no) return { lines: [b.no] };
  const f = main(c);
  f.parts = (f.parts ?? 0) + 1;
  a.flags.liftDay = c.day;
  a.pending = `r_${floorOf(a)!.id}`;
  save(c);
  return { lines: [], opened: true };
}

export function act5Goal(c: Career): { text: string; debt: number; left: number } | null {
  const a = act5(c);
  if (!a || a.ending) return null;
  if (!did(a, 'up')) return { text: 'Акт 5 «Небо»: ключи висят в воздухе', debt: 0, left: -1 };
  const g = `груз ${cargo(c).n}`;
  if (a.fin) return { text: `Последняя крыша · ${g}`, debt: 0, left: Math.max(0, a.fin - c.day) };
  return { text: a.wins >= FLOORS.length ? `Все этажи взяты · ${g}. Хозяин неба спустится сам` : `Верхняя лига: этажи ${a.wins}/${FLOORS.length} · ${g}`, debt: 0, left: -1 };
}

/** For tools: the men of the act against ours, and the boost he has up there. */
export const act5Men = (c: Career, f: CareerFighter) => [...FLOORS.map((x) => ({ id: x.id, man: floorMan(c, f, x), g: x.g, rounds: x.rounds, map: x.map, held: x.held })), { id: 'zero', man: zero(c, f), g: 0.13, rounds: 5, map: 'sky' as MapId, held: 0 }];
export const act5Boost = skyBoost;
