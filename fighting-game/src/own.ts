// Our fighter's own story: why he fights and who waits for him. One question on a tape (o1), and the
// player's answer picks the person: a younger sister who thinks he works on a site, a father who
// walked out, or nobody (the orphanage). The person comes in act 2 (o2) and before the city final
// (o3); whoever is let in sits in the hall that night and gives him a little more wind.
import { makeFighter, classOf, type Career, type CareerFighter } from './career';
import { addMood } from './life';
import { story, npc, heavy } from './story';
import { partsLeft } from './city';
import { P, homeMap } from './act1';
import { TV } from './arena';
import { MAP_BY_ID } from './maps';
import type { SceneSpec, SceneLine } from './cutscenes';

export interface Own {
  why?: 'sis' | 'dad' | 'none';
  /** Cards behind: 1 = the question answered, 2 = met, 3 = asked before the final. */
  step: number;
  /** Career day of the last of them. */
  day: number;
  /** Let in at the second meeting; will be in the hall at the final. */
  good?: number;
  hall?: number;
}

const own = (c: Career): Own => (c.own ??= { step: 0, day: 0 });
/** The nth card of the line may come (`gap` days after the one before). */
export const ownDue = (c: Career, n: 1 | 2 | 3, gap = 0) => (c.own?.step ?? 0) === n - 1 && c.day >= (c.own?.day ?? 0) + gap;

interface OwnCard {
  id: string;
  title: string;
  who: string;
  text(c: Career): string;
  scene(c: Career, f: CareerFighter): SceneSpec;
  opts: { id: string; label: string; no?: (c: Career, a: unknown, f: CareerFighter) => string | null; run(c: Career, a: unknown, f: CareerFighter): { lines: string[] } }[];
}

function dad(c: Career, f: CareerFighter): CareerFighter {
  return npc(c, story(c), 'owndad', () => {
    const m = heavy(f, -0.15, 'Виктор «Левша»', 'boxing', 'worker');
    m.height = f.height;
    m.weight = f.weight;
    return m;
  }, f);
}
function boy(c: Career): CareerFighter {
  return (story(c).npc.ownboy ??= (() => {
    const m = makeFighter(0, 0.3, classOf(c.roster[0]));
    m.name = 'Санёк';
    m.skin = 'gopnik';
    m.height = 1.6;
    m.weight = 55;
    return m;
  })());
}

const alone = (c: Career, f: CareerFighter, lines: SceneLine[], map = homeMap(c)): SceneSpec => ({ map, a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true], lines });
const with_ = (c: Career, f: CareerFighter, o: CareerFighter, lines: SceneLine[]): SceneSpec => ({ map: homeMap(c), a: P(f, 0), b: P(o, 1), dist: 2.4, lines });
const A = 'Аня';

function next(c: Career, n: number, x: Partial<Own> = {}): void {
  Object.assign(own(c), { step: n, day: c.day }, x);
}

const o1: OwnCard = {
  id: 'o1', title: '«Зачем ты дерёшься?»', who: 'Михалыч (кассета)',
  text: () => 'В конце кассеты, после помех, Михалыч вдруг спрашивает: «Малой, а зачем ты дерёшься? Враньё в бою видно». Что ты ему ответишь?',
  scene: (c, f) => {
    const at = homeMap(c) === MAP_BY_ID.basement;
    const v = (text: string): SceneLine => (at ? { who: 'tv', text, shot: 'tv' } : { who: 2, name: 'Михалыч (кассета)', text, shot: 'close0' });
    return {
      ...alone(c, f, [
        { who: null, text: 'Ночь. Кассета кончилась, но плёнка всё крутится', shot: 'wide', act: () => (TV.on = at) },
        v('А, ещё пишет. Слушай, малой. Я тебя так и не спросил.'),
        v('Зачем ты дерёшься? Не мне скажи. Себе. Враньё в бою видно.'),
        { who: null, text: 'Щелчок. Темно. Слышно, как капает труба', shot: 'low' },
        { who: 0, text: 'Зачем…', shot: 'close0', dur: 2.4 },
      ]),
      names: { tv: 'Михалыч' },
    };
  },
  opts: [
    { id: 'sis', label: 'Ради сестры', run: (c, _a, f) => {
      next(c, 1, { why: 'sis' });
      addMood(f, 6);
      return { lines: ['Ане семнадцать. Каждый месяц ты шлёшь ей деньги и пишешь: «На стройке всё нормально»'] };
    } },
    { id: 'dad', label: 'Из-за отца', run: (c, _a, f) => {
      next(c, 1, { why: 'dad' });
      addMood(f, 6);
      return { lines: ['Отец тоже дрался. Ушёл, когда тебе было восемь, и забрал твои первые перчатки. Пусть увидит'] };
    } },
    { id: 'none', label: 'Меня никто не ждёт', run: (c, _a, f) => {
      next(c, 1, { why: 'none' });
      addMood(f, 6);
      return { lines: ['Детдом №4, шестая кровать у окна. Михалыч первым дал тебе ключ. Поэтому дерёшься за эту дверь'] };
    } },
  ],
};

const is = (w: Own['why'], extra?: (c: Career, f: CareerFighter) => string | null) => (c: Career, _a: unknown, f: CareerFighter) => (c.own?.why !== w ? 'не про тебя' : extra?.(c, f) ?? null);

const o2: OwnCard = {
  id: 'o2', title: 'Гость', who: 'К тебе пришли',
  text: (c) => c.own?.why === 'sis'
    ? 'Приехала Аня. В руке телефон, на экране — твой бой. «Стройка, значит».'
    : c.own?.why === 'dad'
      ? 'У двери стоит отец. Тринадцать лет прошло. «Левая у тебя моя», — говорит он. И просит двести долларов.'
      : 'Пришёл мальчишка из детдома №4: «Вы же наш? Вы на шестой кровати спали». У них закрывают спортзал: течёт крыша.',
  scene: (c, f) => {
    if (c.own?.why === 'sis')
      return alone(c, f, [
        { who: null, text: 'Стук в дверь. На пороге Аня. С дорожной сумкой и телефоном в руке', shot: 'wide' },
        { who: 2, name: A, text: 'Стройка, значит.', shot: 'close0' },
        { who: null, text: 'На экране — твой бой. Восемь тысяч просмотров', shot: 'close0' },
        { who: 2, name: A, text: 'Хорошая стройка. Каску там не выдают?', shot: 'wide' },
        { who: 0, text: 'Аня. Я хотел сказать.', shot: 'close0' },
        { who: 2, name: A, text: 'Ты мне на учёбу шлёшь. Я на медсестру учусь. Знаешь, что у нас было на прошлой неделе? Сотрясения.', shot: 'close0' },
      ]);
    if (c.own?.why === 'dad')
      return with_(c, f, dad(c, f), [
        { who: null, text: 'У двери стоит человек в рабочем комбинезоне. Мнёт кепку', shot: 'wide' },
        { who: 1, text: 'Вырос.', shot: 'over1' },
        { who: 0, text: 'Это без тебя случилось.', shot: 'over0' },
        { who: 1, text: 'Видел тебя на Кубке. Из третьего ряда. Левая у тебя моя.', shot: 'close1' },
        { who: 1, text: 'Тут такое дело… Двести долларов бы. До пятницы.', shot: 'over1' },
        { who: null, text: 'Тринадцать лет. И двести долларов', shot: 'close0' },
      ]);
    return with_(c, f, boy(c), [
      { who: null, text: 'Мальчишка в куртке на вырост. Стоит, как на построении', shot: 'wide' },
      { who: 1, text: 'Здрасьте. Вы же наш? Детдом номер четыре. Вы на шестой кровати спали.', shot: 'over1' },
      { who: 0, text: 'Откуда знаешь?', shot: 'over0' },
      { who: 1, text: 'Там ваша фамилия нацарапана. Мы её обводим. Чтобы не стёрлась.', shot: 'close1' },
      { who: 1, text: 'У нас спортзал закрывают. Крыша течёт. Я подумал… вдруг вы придёте.', shot: 'close1' },
    ]);
  },
  opts: [
    { id: 'truth', label: '«Я это люблю. Прости, что врал»', no: is('sis'), run: (c, _a, f) => {
      next(c, 2, { good: 1 });
      addMood(f, 12);
      return { lines: ['Аня долго молчит. Потом достаёт бинт: «Сядь. Кто тебе так руку мотал? Убила бы». Осталась до вечера'] };
    } },
    { id: 'promise', label: '«После турнира брошу»', no: is('sis'), run: (c) => {
      next(c, 2, { good: 0 });
      return { lines: ['«Честно?» — «Честно». Она поверила. От этого только хуже'] };
    } },
    { id: 'bus', label: 'Дать $100 и посадить на автобус', no: is('sis', (c) => (c.money < 100 ? 'нужно $100' : null)), run: (c, _a, f) => {
      c.money -= 100;
      next(c, 2, { good: 0 });
      addMood(f, -8);
      return { lines: ['Аня смотрит из окна автобуса и не машет'] };
    } },
    { id: 'sit', label: '«Сядь. Расскажи, почему ушёл»', no: is('dad'), run: (c, _a, f) => {
      next(c, 2, { good: 1 });
      addMood(f, 6);
      return { lines: ['«Проигрался. Ставил на бои. Когда поставил твои перчатки — стало стыдно на тебя смотреть». Денег он так и не взял'] };
    } },
    { id: 'give', label: 'Молча дать $200', no: is('dad', (c) => (c.money < 200 ? 'нужно $200' : null)), run: (c) => {
      c.money -= 200;
      next(c, 2, { good: 1 });
      return { lines: ['В пятницу под дверью лежал конверт. Двести долларов, мелкими. Он вернул'] };
    } },
    { id: 'out', label: '«Уходи»', no: is('dad'), run: (c, _a, f) => {
      next(c, 2, { good: 0 });
      addMood(f, -6);
      return { lines: ['Отец надел кепку: «Правильно. Я бы тоже». Ушёл'] };
    } },
    { id: 'lesson', label: 'Поехать и провести урок', no: is('none', (c, f) => (partsLeft(c, f) < 1 ? 'сегодня уже поздно' : null)), run: (c, _a, f) => {
      f.parts = (f.parts ?? 0) + 1;
      next(c, 2, { good: 1 });
      addMood(f, 14);
      return { lines: ['Сорок человек в носках на мокром полу. «Руки вверх, голова вниз!» — орут хором. Видео увидели в городе: крышу починят'] };
    } },
    { id: 'roof', label: 'Дать $200 на крышу', no: is('none', (c) => (c.money < 200 ? 'нужно $200' : null)), run: (c, _a, f) => {
      c.money -= 200;
      next(c, 2, { good: 1 });
      addMood(f, 8);
      return { lines: ['Санёк пересчитал деньги дважды и написал расписку: «Взял на крышу. Санёк». С печатью. Печать нарисовал'] };
    } },
    { id: 'busy', label: '«Сейчас не могу»', no: is('none'), run: (c, _a, f) => {
      next(c, 2, { good: 0 });
      addMood(f, -8);
      return { lines: ['«Понял. Нам все так говорят. Вы не переживайте», — и пошёл пешком'] };
    } },
  ],
};

const o3: OwnCard = {
  id: 'o3', title: 'Место в зале', who: 'Перед финалом',
  text: (c) => {
    const g = !!c.own?.good;
    if (c.own?.why === 'sis') return g ? 'Аня попросилась на практику в городскую травматологию. «Догадайся почему». И спрашивает: можно ей прийти на твой бой?' : 'Звонит Аня: «Ты обещал бросить. Или хотя бы перестать врать. Я видела афишу».';
    if (c.own?.why === 'dad') return g ? 'Пришёл отец: «Лис давал пятьсот долларов. Спрашивал, где у тебя болит. Я сказал — колено». Колено у тебя железное.' : 'Пришёл отец. Положил на стол пятьсот долларов: «Лис дал. За то, где у тебя болит. Я взял. И не смог потратить».';
    return g ? 'Санёк привёз письмо из детдома: сорок человек хотят на твой бой. Воспитательница думает, что это балет.' : 'Спортзал в детдоме закрыли. Санёк всё равно пришёл в город. Пешком.';
  },
  scene: (c, f) => {
    const g = !!c.own?.good;
    if (c.own?.why === 'sis')
      return alone(c, f, g
        ? [
            { who: null, text: 'Аня раскладывает на столе бинты. По размеру', shot: 'wide' },
            { who: 2, name: A, text: 'Я на практику попросилась. Сюда. В травматологию. Догадайся почему.', shot: 'close0' },
            { who: 0, text: 'Из-за зарплаты?', shot: 'close0' },
            { who: 2, name: A, text: 'Дурак. Можно я приду? Я глаза закрою, если что.', shot: 'wide' },
          ]
        : [
            { who: null, text: 'Поздно вечером звонит телефон', shot: 'wide' },
            { who: 2, name: `📞 ${A}`, text: 'Я видела афишу. Чемпионат города. Красивая.', shot: 'close0' },
            { who: 2, name: `📞 ${A}`, text: 'Я не злюсь, что ты дерёшься. Я злюсь, что узнаю это с забора.', shot: 'close0' },
            { who: null, text: 'Она не кладёт трубку. Ждёт', shot: 'low' },
          ]);
    if (c.own?.why === 'dad')
      return with_(c, f, dad(c, f), g
        ? [
            { who: 1, text: 'Ко мне Лис подходил. Пятьсот долларов давал. Спрашивал, где у тебя болит.', shot: 'over1' },
            { who: 0, text: 'И что ты сказал?', shot: 'over0' },
            { who: 1, text: 'Колено. А у тебя колени мамины. Железные.', shot: 'close1' },
            { who: 1, text: 'Я в третьем ряду постою. Мешать не буду.', shot: 'over1' },
          ]
        : [
            { who: null, text: 'Отец кладёт на стол пять бумажек по сто', shot: 'wide' },
            { who: 1, text: 'Лис дал. За то, где у тебя болит. Я взял. По старой памяти.', shot: 'over1' },
            { who: 1, text: 'Неделю носил. Не смог. Забери, а?', shot: 'close1' },
            { who: null, text: 'Он смотрит на твои руки. Перчатки он тогда выкупил. Они у него под курткой, детские', shot: 'close0' },
          ]);
    return with_(c, f, boy(c), g
      ? [
          { who: 1, text: 'Мы письмо написали. Все сорок. Один крестик поставил, он маленький.', shot: 'over1' },
          { who: 1, text: 'Мы хотим на финал. Автобус есть. Воспитательница думает, что это балет.', shot: 'close1' },
          { who: 0, text: 'Почти балет.', shot: 'over0' },
          { who: 1, text: 'Только билеты. По пять долларов. Сорок штук. Я считал, это двести.', shot: 'close1' },
        ]
      : [
          { who: null, text: 'Санёк сидит на ступеньках. Ботинки мокрые', shot: 'low' },
          { who: 1, text: 'Зал закрыли. Я не за этим. Я просто посмотреть пришёл.', shot: 'over1' },
          { who: 0, text: 'Пешком? Это двадцать километров.', shot: 'over0' },
          { who: 1, text: 'Восемнадцать.', shot: 'close1' },
        ]);
  },
  opts: [
    { id: 'come', label: '«Приходи. Первый ряд»', no: is('sis', (c) => (c.own?.good ? null : 'не про тебя')), run: hall('Аня приколола бейдж практикантки: «Теперь тебя хоть кому-то официально жалко»') },
    { id: 'sorry', label: '«Я не брошу. Но врать больше не буду»', no: is('sis', (c) => (c.own?.good ? 'не про тебя' : null)), run: hall('Молчит. Потом: «Во сколько начало?»') },
    { id: 'no', label: '«Лучше не смотри»', no: is('sis'), run: miss('Аня: «Хорошо. Буду слушать по радио. Там хотя бы не видно»') },
    { id: 'row', label: '«Садись в первый ряд»', no: is('dad'), run: hall('Отец кивает и долго не может попасть рукой в рукав. На столе остались детские перчатки. Твои') },
    { id: 'take', label: 'Забрать деньги и закрыть дверь', no: is('dad', (c) => (c.own?.good ? 'не про тебя' : null)), run: (c, a, f) => {
      c.money += 500;
      return miss('+$500. За дверью постояли и ушли')(c, a, f);
    } },
    { id: 'tick', label: 'Купить сорок билетов ($200)', no: is('none', (c) => (!c.own?.good ? 'не про тебя' : c.money < 200 ? 'нужно $200' : null)), run: (c, a, f) => {
      c.money -= 200;
      return hall('Сорок билетов. Санёк прячет их под куртку, как документы')(c, a, f);
    } },
    { id: 'stay', label: '«Останешься до финала. Мой гость»', no: is('none', (c) => (c.own?.good ? 'не про тебя' : null)), run: hall('Санёк спит на матах и просыпается раньше всех. Швабру нашёл сам') },
    { id: 'tv', label: '«Посмотрите по телевизору»', no: is('none'), run: miss('«У нас телевизор только новости берёт. Ничего, может, покажут»') },
  ],
};

function hall(line: string) {
  return (c: Career, _a: unknown, f: CareerFighter) => {
    next(c, 3, { hall: 1 });
    addMood(f, 15);
    return { lines: [line] };
  };
}
function miss(line: string) {
  return (c: Career, _a: unknown, f: CareerFighter) => {
    next(c, 3, { hall: 0 });
    addMood(f, -5);
    return { lines: [line] };
  };
}

export const OWN_CARDS = { o1, o2, o3 };

/** Who of his own sits in the hall at the city final (null = nobody). */
export function ownInHall(c: Career): string | null {
  if (!c.own?.hall) return null;
  return c.own.why === 'sis' ? 'Аня' : c.own.why === 'dad' ? 'отец' : 'детдом №4';
}

/** His own people at the end of the city final. */
export function ownLast(c: Career, won: boolean): SceneLine[] {
  const o = c.own;
  if (!o?.why) return [];
  if (!o.hall) return o.step >= 3 ? [{ who: null, text: 'Одно место в первом ряду так и осталось пустым', shot: 'low' }] : [];
  if (o.why === 'sis') return [{ who: 2, name: A, text: won ? 'Я не закрывала глаза. Ни разу! Покажи нос. Господи, какой нос.' : 'Тихо, не вставай. Сколько пальцев? Правильно. Поехали домой.', shot: 'close0' }];
  if (o.why === 'dad') return [{ who: null, text: won ? 'Отец в первом ряду держит над головой детские перчатки' : 'Отец в первом ряду встаёт и снимает кепку', shot: 'low' }];
  return [{ who: 2, name: 'Санёк', text: won ? 'ШЕСТАЯ КРОВАТЬ! ШЕСТАЯ КРОВАТЬ!' : 'Ничего! Мы всё равно обводить будем!', shot: won ? 'orbit0' : 'top' }];
}
