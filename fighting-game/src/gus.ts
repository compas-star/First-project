// Гусь through the whole story (user: he mattered in act 1 and then only flickered). The neat collector
// keeps a ledger on our fighter (`gusLedger` in memory.ts: how he was paid, spoken to, helped).
//  g1 (act 2)  a debtor's door: what he does with other people's debts when nobody looks;
//  g2 (act 3)  he is a debtor himself: $1500 to Бархат until the thirtieth, act 1 the other way round;
//  g3 (act 3, between the semi-final and the final)  Бархат calls the debt in. By the ledger Гусь comes
//      over to us, wavers (a talk, play 'gusTalk') or brings a thermos of tea he does not drink himself.
import { short, type Career, type CareerFighter, type FightResult } from './career';
import { addMood } from './life';
import { story, npc, heavy, place } from './story';
import { MAP_BY_ID } from './maps';
import { P, homeMap, gus, type A1Fight } from './act1';
import { gusSum, gusMood } from './memory';
import type { SceneSpec, SceneLine } from './cutscenes';

type Flags = { flags: Record<string, number>; done: string[] };
interface GusCard {
  id: string;
  title: string;
  who: string;
  text(c: Career): string;
  scene(c: Career, f: CareerFighter): SceneSpec;
  opts: {
    id: string; label: string; play?: string; hidden?: boolean;
    no?: (c: Career, a: Flags, f: CareerFighter) => string | null;
    run(c: Career, a: Flags, f: CareerFighter): { lines: string[]; fight?: A1Fight };
  }[];
}

/** Гусь's own debt: the same $1500 as ours in act 1. */
export const GUS_DEBT = 1500;
export const GUS_WEEK = 150;

const two = (c: Career, f: CareerFighter, map: SceneSpec['map'], lines: SceneLine[]): SceneSpec => ({ map, a: P(f, 0), b: P(gus(c, f), 1), dist: 2.3, lines });

const g1: GusCard = {
  id: 'g1', title: 'Пятый этаж', who: 'Гусь',
  text: () => 'Гусь зовёт с собой к должнику: «Мне не кулаки нужны. Мне нужно, чтобы кто-то стоял рядом». За дверью старый сапожник Семёныч. Должен сто долларов. На столе у него три чужих ботинка и хлеб.',
  scene: (c, f) => two(c, f, MAP_BY_ID.alley, [
    { who: null, text: 'Гусь ждёт у подъезда. Протирает платком ручку двери, прежде чем взяться', shot: 'wide' },
    { who: 1, text: c.act1?.ending === 'ours' ? 'Здравствуйте. Я не по вашу душу. С вами мы в расчёте.' : c.act1?.ending === 'deal' ? 'Здравствуйте. Подвал вы продали не мне, но я не обидчив. Записал только.' : 'Здравствуйте. За подвал не сердитесь. Работа.', shot: 'over1' },
    { who: 1, text: 'Пятый этаж, лифта нет. Семёныч, сапожник. Сто долларов. Постойте рядом, пожалуйста.', shot: 'over1' },
    { who: 0, text: 'Бить старика не буду.', shot: 'over0' },
    { who: 1, text: 'А кто вам сказал, что я буду?', shot: 'close1' },
    { who: null, text: 'Дверь открывается на цепочку. Пахнет клеем', shot: 'low' },
    { who: 2, name: 'Семёныч', text: 'Гусев… Я в пятницу. Мне за ботинки в пятницу отдадут.', shot: 'close0' },
  ]),
  opts: [
    { id: 'pay', label: 'Отдать за него $100', no: (c) => (c.money < 100 ? 'нужно $100' : null), run: (c, a, f) => {
      c.money -= 100;
      a.flags.gusShoes = 1;
      addMood(f, 8);
      return { lines: ['Гусь вычеркнул строчку и долго молчал. «Я сам так иногда делаю. Не рассказывайте никому, у меня репутация». Семёныч прибил тебе новые каблуки'] };
    } },
    { id: 'stand', label: 'Молча постоять рядом', run: (c, a, f) => {
      a.flags.gusStood = 1;
      c.money += 40;
      addMood(f, -4);
      return { lines: ['Семёныч отдал сорок и хлеб предложил. Хлеб Гусь не взял. Сорок отдал тебе: «За беспокойство». На лестнице он сам что-то вписал в тетрадь. Напротив фамилии Семёныча — ноль'] };
    } },
    { id: 'go', label: '«Сам собирай свои долги»', run: (_c, a) => {
      a.flags.gusLeft = 1;
      return { lines: ['«Как скажете», — и пошёл на пятый этаж один. Медленно, держась за перила'] };
    } },
  ],
};

function collector(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'a3coll', () => heavy(f, 0.03, 'Калькулятор «Итого» Дробышев', 'boxing', 'velvet'), f);
}

function collectorFight(c: Career, a: Flags, f: CareerFighter): A1Fight {
  const m = collector(c, f);
  return {
    opp: m, tier: { ...place('alley', 0), name: 'Двор' }, title: `Долг Гуся: ${short(f)} против ${short(m)}`,
    pre: { map: MAP_BY_ID.alley, a: P(f, 0), b: P(m, 1), dist: 2.8, extra: { p: P(gus(c, f), 1), side: 1.0 }, names: { extra: 'Гусь' }, lines: [
      { who: 1, text: 'Гусев, полторы тысячи. Плюс пеня. Плюс бензин. Итого…', shot: 'over1' },
      { who: 0, text: 'Итого — я.', shot: 'over0' },
      { who: 2, text: 'Куртку снимите. Жалко, хорошая куртка.', shot: 'group' },
    ] },
    after: (_c: Career, f2: CareerFighter, r: FightResult) => {
      if (!a.done.includes('g2')) a.done.push('g2');
      if (r.won) {
        a.flags.gusFought = 2;
        f2.fame += 2;
        addMood(f2, 8);
        return { lines: ['Калькулятор сбился со счёта. Половину долга Бархат «простил», вторую Гусь отдаст сам. «За меня последний раз дрались в восьмом классе». Известность +2'] };
      }
      a.flags.gusFought = 1;
      addMood(f2, -5);
      return { lines: ['Калькулятор подвёл итог. Долг остался. Гусь прикладывает тебе к скуле холодную ложку: «Не надо было. Но спасибо»'] };
    },
  };
}

const g2: GusCard = {
  id: 'g2', title: 'Должник', who: 'Гусь',
  text: () => `Гусь пришёл сам. Под глазом синяк, тетрадь прижата к груди. Он должен Бархату $${GUS_DEBT}. Срок — тридцатое.`,
  scene: (c, f) => two(c, f, homeMap(c), [
    { who: null, text: 'Стук. Три раза, вежливо. Ты знаешь этот стук', shot: 'wide' },
    { who: 0, text: 'Я тебе ничего не должен.', shot: 'over0' },
    { who: 1, text: 'Не должны. Я проверил по тетради.', shot: 'over1' },
    { who: null, text: 'Под глазом у Гуся синяк. Аккуратный, почти круглый', shot: 'close1' },
    { who: 1, text: 'Бывают люди, с которых не возьмёшь. Старухи. Сапожник один. А сдавать надо до копейки. Я докладывал свои.', shot: 'close1' },
    { who: 1, text: 'Потом свои кончились. Занял у Бархата. Полторы тысячи. До тридцатого.', shot: 'over1' },
    { who: 0, text: 'Знакомые цифры.', shot: 'close0' },
    { who: 1, text: 'Да. Я тоже посмеялся.', shot: 'close1' },
  ]),
  opts: [
    { id: 'all', label: `Отдать всё: $${GUS_DEBT}`, no: (c) => (c.money < GUS_DEBT ? `нужно $${GUS_DEBT}` : null), run: (c, a, f) => {
      c.money -= GUS_DEBT;
      a.flags.gusPaid = 1;
      addMood(f, 10);
      return { lines: ['Гусь пересчитал до купюры. Потом ещё раз. Потом потёр глаза: «Пыльно у вас». И написал расписку, хотя ты не просил', 'Долг Гуся закрыт'] };
    } },
    { id: 'week', label: `По понедельникам, $${GUS_WEEK}. Пять недель`, run: (_c, a) => {
      a.flags.gusWeeks = 5;
      return { lines: [`Гусь улыбнулся впервые за два года: «Разумно. По понедельникам, сто пятьдесят». Пять понедельников по $${GUS_WEEK}, остальное он найдёт сам. Не заплатишь — он запишет`] };
    } },
    { id: 'fight', label: 'Выйти к коллектору Бархата', run: (c, a, f) => ({ lines: [], fight: collectorFight(c, a, f) }) },
    { id: 'no', label: '«Долги надо отдавать. Твои слова»', run: (_c, a, f) => {
      a.flags.gusRefused = 1;
      f.fame += 1;
      return { lines: ['«Мои», — согласился Гусь. Застегнул верхнюю пуговицу и вышел. Дверь закрыл тихо. Известность +1: кто-то слышал'] };
    } },
  ],
};

const mood = (m: ReturnType<typeof gusMood>, extra?: (c: Career, a: Flags) => string | null) => (c: Career, a: Flags) => (gusMood(c) !== m ? 'не про тебя' : extra?.(c, a) ?? null);
const over = (a: Flags) => {
  a.flags.gusSide = 1;
};

const g3: GusCard = {
  id: 'g3', title: 'Чья сторона', who: 'Гусь',
  text: (c) => {
    const m = gusMood(c);
    const why = c.act3?.flags.gusPaid || c.act3?.flags.gusKept || c.act3?.flags.gusFought === 2 ? 'Бархат нашёл, чем прижать Гуся ещё раз: двадцать лет чужих расписок с его подписью' : 'Бархат напомнил Гусю про долг';
    return m === 'ours'
      ? `Ночь. ${why}. Велено: испортить тебе финал. Гусь ставит на стол пустой термос и кладёт рядом толстую тетрадь: «Это не моя. Это его. Тут судьи. По фамилиям».`
      : m === 'wavers'
        ? `Ночь. ${why}. Гусь сидит у тебя на табуретке, на коленях термос. Не открывает. Чью сторону он выберет, он сам ещё не знает.`
        : 'Ночь перед важной неделей. Гусь принёс термос: «Чай. С сахаром. Вам полезно, перед финалом». В глаза не смотрит. Кружку достал одну.';
  },
  scene: (c, f) => {
    const m = gusMood(c);
    const a1 = c.act1;
    const past = a1?.plan === 'pay' ? 'Вы платили по понедельникам. Знаете, сколько людей платит по понедельникам? Вы.' : a1?.plan === 'bold' ? 'Вы мне тогда надерзили, в первый день. Я записал. Потом зачеркнул.' : 'Вы хотели по-спортивному. Я тогда подумал: дурак. А потом подумал ещё раз.';
    return two(c, f, homeMap(c), m === 'ours' ? [
      { who: null, text: 'Ночь. Три вежливых стука', shot: 'wide' },
      { who: 1, text: 'Мне велено налить вам чаю. Вот термос. Он пустой. Я вылил по дороге, под липу. Липу жалко.', shot: 'over1' },
      { who: 0, text: 'Бархат?', shot: 'over0' },
      { who: 1, text: past, shot: 'close1' },
      { who: 1, text: 'Двадцать лет я собирал чужие долги. И ни разу не спросил, чьи они.', shot: 'close1' },
      { who: null, text: 'На стол ложится тетрадь в бархатной обложке. Не его', shot: 'low' },
    ] : m === 'wavers' ? [
      { who: null, text: 'Ночь. Три вежливых стука. Долгая пауза', shot: 'wide' },
      { who: 1, text: 'Можно, я посижу? У вас тихо.', shot: 'over1' },
      { who: null, text: 'На коленях у Гуся термос. Он держит крышку двумя руками', shot: 'low' },
      { who: 0, text: 'Что в термосе?', shot: 'over0' },
      { who: 1, text: 'Это зависит от разговора.', shot: 'close1' },
    ] : [
      { who: null, text: 'Ночь. Стук. На этот раз — два раза', shot: 'wide' },
      { who: 1, text: 'Чай. С сахаром. Перед финалом полезно.', shot: 'over1' },
      { who: 0, text: 'Ты всегда спрашиваешь, сколько ложек.', shot: 'over0' },
      { who: 1, text: 'Да? …Две.', shot: 'close1' },
      { who: null, text: 'Гусь смотрит на стену. На тетрадь. На дверь. Только не на тебя', shot: 'low' },
    ]);
  },
  opts: [
    // He came over.
    { id: 'take', label: 'Взять тетрадь Бархата', no: mood('ours'), run: (_c, a) => {
      over(a);
      return { lines: ['Тетрадь уходит в городскую федерацию. Судей на финал заменят. Гусь застёгивает куртку: «Теперь меня будут искать. Ничего. Я знаю, как ищут»'] };
    } },
    { id: 'keep', label: '«Оставь себе. Тебя же убьют»', no: mood('ours'), run: (_c, a, f) => {
      a.flags.gusSafe = 1;
      addMood(f, 15);
      return { lines: ['Гусь стоит с тетрадью в руках и не знает, куда её деть. «Меня ещё никто не… Ладно. Тогда хоть это: Титан бережёт левый бок. Ребро, с тридцать первого боя». В финале ты знаешь, куда бить'] };
    } },
    // He wavers.
    { id: 'talk', label: 'Поговорить', play: 'gusTalk', no: mood('wavers'), run: () => ({ lines: [] }) },
    { id: 'win', label: '', hidden: true, run: (_c, a, f) => {
      over(a);
      addMood(f, 10);
      return { lines: ['Гусь выливает термос в раковину. Раковина шипит. «Вот тетрадь Бархата. Тут судьи, по фамилиям». На финал пришлют других'] };
    } },
    { id: 'lose', label: '', hidden: true, run: (_c, a) => {
      a.flags.gusGone = 1;
      return { lines: ['Гусь встаёт, забирает термос. В дверях оборачивается: «Чай я вам не налью. Но и тетрадь не отдам. Извините». Больше он не стучал'] };
    } },
    { id: 'let', label: '«Делай, что должен»', no: mood('wavers'), run: (_c, a) => {
      a.flags.gusGone = 1;
      return { lines: ['«Должен…» — повторил Гусь, будто впервые слышит это слово. Термос унёс с собой. Утром его видели на вокзале'] };
    } },
    // He was sent.
    { id: 'drink', label: 'Выпить чаю', no: mood('theirs'), run: (_c, a) => {
      a.flags.gusTea = 1;
      return { lines: ['Горький, хотя две ложки. Гусь ушёл быстро и забыл попрощаться. Он никогда не забывает'] };
    } },
    { id: 'first', label: '«Сначала ты»', no: mood('theirs'), run: (_c, a, f) => {
      a.flags.gusCaught = 1;
      addMood(f, 5);
      return { lines: ['Гусь смотрит на кружку. Минуту. Закручивает крышку: «Хорошо, что вы спросили». И уходит, оставив дверь открытой'] };
    } },
    { id: 'debt', label: `«Сколько ты ему должен?» Отдать $${GUS_DEBT}`, no: mood('theirs', (c, a) => (a.flags.gusPaid || a.flags.gusKept ? 'не про тебя' : c.money < GUS_DEBT ? `нужно $${GUS_DEBT}` : null)), run: (c, a, f) => {
      c.money -= GUS_DEBT;
      a.flags.gusPaid = 1;
      over(a);
      addMood(f, 12);
      return { lines: ['Деньги лежат между вами. Гусь не считает. Впервые в жизни. Потом выливает чай и достаёт из-за пазухи тетрадь Бархата: «Судьи. По фамилиям. Я не знал, что так можно»'] };
    } },
  ],
};

export const GUS_CARDS = { g1, g2, g3 };

/** Monday: the weekly payment for Гусь's debt. */
export function gusWeek(c: Career): string[] {
  const a = c.act3;
  if (!a?.flags.gusWeeks || (c.day - 1) % 7 !== 0) return [];
  if (c.money < GUS_WEEK) {
    a.flags.gusWeeks = 0;
    a.flags.gusMissed = 1;
    return [`Нечем платить за Гуся. Он записал: «Обещал. Не смог»`];
  }
  c.money -= GUS_WEEK;
  if (--a.flags.gusWeeks) return [`Понедельник: $${GUS_WEEK} за долг Гуся. Осталось недель: ${a.flags.gusWeeks}`];
  a.flags.gusKept = 1;
  return [`Последние $${GUS_WEEK} за долг Гуся. Он вычеркнул строчку по линейке`];
}

/** What he adds to the final: the lines of the preview and the change to our numbers. */
export function gusNote(c: Career): string | null {
  const g = c.act3?.flags ?? {};
  return g.gusTea ? 'После чая Гуся тяжело дышать: выносливость −12%.' : g.gusSafe ? 'Гусь сказал, куда бить: сила +4%.' : g.gusSide ? 'Гусь отдал тетрадь Бархата: судьи честные.' : null;
}

/** His line in the hall before the final. */
export function gusHall(c: Career): SceneLine | null {
  const g = c.act3?.flags ?? {};
  if (g.gusSide) return { who: null, text: 'У прохода стоит Гусь. Рука на перевязи, в другой — термос. Кивает: пей, этот хороший', shot: 'low' };
  if (g.gusSafe) return { who: null, text: 'Третий ряд. Гусь показывает себе на левый бок и делает вид, что чешется', shot: 'low' };
  if (g.gusTea) return { who: null, text: 'Гусь сидит рядом с Бархатом. Изучает свои ботинки', shot: 'low' };
  if (g.gusGone) return { who: null, text: 'Место Гуся в третьем ряду пустое. На нём лежит аккуратно сложенная программка', shot: 'low' };
  return null;
}

/** His last word in the endings. */
export function gusLast(c: Career, won: boolean): SceneLine[] {
  const g = c.act3?.flags ?? {};
  if (g.gusSide || g.gusSafe)
    return [{ who: 2, name: 'Гусь', text: won ? 'Я проверил по тетради. Вы мне ничего не должны. Я вам — должен. Непривычно.' : 'Записал: «Проиграл честно». Это у меня отдельная страница. Она почти пустая.', shot: 'wide' }];
  if (g.gusTea) return [{ who: null, text: won ? 'Гусь стоит у выхода с пустым термосом. Хочет что-то сказать. Не говорит' : 'У выхода в урне торчит термос. Знакомый', shot: 'low' }];
  return [];
}
export { gusSum };
