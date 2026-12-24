// Silly side quests (user: "какие-то мемные сайд квесты"): a cat, a shawarma duel, a pigeon with our
// mouthguard, a success guru, the bench grandmothers, Гусь with a live goose, a rap battle, a bucket
// video. They run beside the acts (from act 2 on, and after the story too), never open by themselves:
// the player starts each step on «Дела в городе». One step a day. Small rewards, a few of which come
// back in act 4 (the grandmothers, the goose).
import { makeFighter, short, save, classOf, storyNote, type Career, type CareerFighter, type FightResult } from './career';
import { addMood } from './life';
import { main, story, npc, heavy, place, levelOf } from './story';
import { MAP_BY_ID } from './maps';
import { partsLeft, pantryOf, energyOf, storyToll } from './city';
import { P, homeMap, gus, kirpich, type A1Fight, type Act1Card } from './act1';
import { kidWrite } from './memory';
import type { SceneSpec, SceneLine } from './cutscenes';

export interface Memes {
  done: string[];
  seen: string[];
  pending: string | null;
  flags: Record<string, number>;
  /** The day of the last step: one a day. */
  day: number;
}

export const memes = (c: Career): Memes => (c.memes ??= { done: [], seen: [], pending: null, flags: {}, day: 0 });
const kidIn = (c: Career) => c.roster.some((x) => x.name.includes('Тимоха'));
const did = (m: Memes, id: string) => m.done.includes(id);
/** The names the cat can have. */
export const CAT = ['', 'Джеб', 'Нокаут', 'Бухгалтер'];
export const catName = (c: Career) => CAT[c.memes?.flags.cat ?? 0] || 'кот';

interface MemeCard {
  id: string;
  title: string;
  who: string;
  /** The button on «Дела в городе», and when it is there. */
  label: string;
  when(c: Career, m: Memes): boolean;
  /** Not before so many days after this flag's day. */
  wait?: [string, number];
  text(c: Career, m: Memes, f: CareerFighter): string;
  scene?(c: Career, f: CareerFighter, m: Memes): SceneSpec;
  opts: {
    id: string; label: string; play?: string; hidden?: boolean;
    no?(c: Career, m: Memes, f: CareerFighter): string | null;
    run(c: Career, m: Memes, f: CareerFighter): { lines: string[]; fight?: A1Fight; stay?: boolean };
  }[];
}

const cash = (n: number) => (c: Career) => (c.money < n ? `нужно $${n}` : null);
const alone = (c: Career, f: CareerFighter, lines: SceneLine[], map = homeMap(c)): SceneSpec => ({ map, a: P(f, 0), b: P(f, 1), dist: 2.4, hide: [false, true], lines });
const guru = (c: Career, f: CareerFighter): CareerFighter => npc(c, story(c), 'mguru', () => {
  const g = makeFighter(0.02, 0.1, classOf(f));
  g.name = 'Максим «Прорыв» Успехов';
  g.discipline = 'karate';
  g.skin = 'clerk';
  g.story = 'Бесконтактный мастер. 400 учеников, 0 спаррингов.';
  return g;
});
const rapper = (c: Career, f: CareerFighter): CareerFighter => npc(c, story(c), 'mrap', () => heavy(f, -0.03, 'МС «Дихлофос» Рожков', 'street', 'gopnik'), f);

const CARDS: MemeCard[] = [
  // --- The cat ---
  {
    id: 'm_cat1', title: 'Кто-то в подвале', who: 'Кто-то', label: '🐈 В подвале кто-то гремит', when: () => true,
    text: () => 'Третью ночь в подвале что-то падает. Ты спустился с ножкой стула. На мешке, на самом верху, сидит кот. Он смотрит на тебя так, будто это ты к нему зашёл.',
    scene: (c, f) => alone(c, f, [
      { who: null, text: 'Три часа ночи. В темноте качается цепь мешка', shot: 'low' },
      { who: 0, text: 'Выходи. Я вооружён. Почти.', shot: 'close0' },
      { who: 2, name: 'Темнота', text: 'Мр-р.', shot: 'low' },
      { who: 0, text: 'Это мой мешок.', shot: 'close0' },
      { who: 2, name: 'Темнота', text: 'Мяу.', shot: 'wide' },
      { who: null, text: 'По тону понятно: спор окончен', shot: 'wide' },
    ]),
    opts: [
      { id: 'jab', label: 'Назвать Джебом', run: (c, m, f) => nameCat(c, m, f, 1) },
      { id: 'ko', label: 'Назвать Нокаутом', run: (c, m, f) => nameCat(c, m, f, 2) },
      { id: 'buh', label: 'Назвать Бухгалтером', run: (c, m, f) => nameCat(c, m, f, 3) },
      { id: 'out', label: 'Выставить за дверь', run: (_c, m) => {
        m.flags.catTry = (m.flags.catTry ?? 0) + 1;
        return { stay: true, lines: [m.flags.catTry > 1 ? 'Выставил. Вернулся — он опять на мешке. И, кажется, привёл мышь. Живую. Свидетелем' : 'Ты выставил кота за дверь. Обернулся. Кот сидит на мешке. Дверь закрыта. Лучше об этом не думать'] };
      } },
    ],
  },
  {
    id: 'm_cat2', title: 'Кот на крыше', who: 'Тётя Валя', label: '🐈 Кот не слезает с крыши', when: (_c, m) => did(m, 'm_cat1'), wait: ['catDay', 4],
    text: (c) => `Тётя Валя стоит посреди двора и смотрит вверх. ${cap(catName(c))} сидит на трубе четвёртого этажа. Пожарные сказали: «Сам слезет». Кот сказал: «Мяу». Весь двор ждёт, что ответишь ты.`,
    opts: [
      { id: 'climb', label: 'Лезть за ним', play: 'catroof', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (c, m, f) => {
        m.flags.catHero = 1;
        f.fame += 2;
        addMood(f, 10);
        return { lines: [`Ты слез с котом за пазухой. Двор хлопал. ${cap(catName(c))} смотрел так, будто это он тебя снял. Теперь по понедельникам он приносит удачу: настроение +8`] };
      } },
      { id: 'lose', label: '', hidden: true, run: (c, m, f) => {
        m.flags.catHero = 1;
        f.energy = Math.max(0, energyOf(f) - 20);
        return { lines: [`Ты застрял на пожарной лестнице. ${cap(catName(c))} посмотрел, вздохнул, слез сам и привёл тётю Валю. Энергия −20. По понедельникам он теперь приходит тебя утешать: настроение +8`] };
      } },
      { id: 'fish', label: 'Открыть банку сайры ($5)', no: cash(5), run: (c, m) => {
        c.money -= 5;
        m.flags.catHero = 1;
        return { lines: [`${cap(catName(c))} слез за четыре секунды. Пожарные записали способ в блокнот. По понедельникам настроение +8`] };
      } },
    ],
  },
  {
    id: 'm_cat3', title: 'Взвешивание', who: 'Районная газета', label: '🐈 Кот попал в газету', when: (_c, m) => did(m, 'm_cat2'), wait: ['catDay', 6],
    text: (c) => `Фото в районной газете: ты жмёшь штангу, а на штанге спит ${catName(c)}. Подпись: «Чемпион и его тренер». Звонит фабрика кошачьего корма. Хотят обоих. Но говорят в основном про кота.`,
    opts: [
      { id: 'sign', label: 'Подписать (кот — главный)', run: (c, m, f) => {
        m.flags.catAd = 1;
        f.fame += 2;
        return { lines: [`Рекламный контракт: $40 каждый понедельник. По документам ты — «сопровождающее лицо». ${cap(catName(c))} поставил лапу. Печать приняли`] };
      } },
      { id: 'no', label: '«Кот не продаётся»', run: (_c, m, f) => {
        m.flags.catProud = 1;
        addMood(f, 14);
        return { lines: ['Кот сел тебе на колени впервые за всё время. На четыре секунды. Потом сделал вид, что промахнулся'] };
      } },
    ],
  },

  // --- Shawarma ---
  {
    id: 'm_sh1', title: 'Шаурма чести', who: 'Ашот', label: '🌯 Вызов у ларька', when: (_c, m) => !did(m, 'm_sh1'),
    text: () => 'На ларьке у рынка новый плакат: «ТИТАН. 2 килограмма. Съел за 10 минут — ешь бесплатно всегда. Не съел — твоё фото на стену». На стене сорок три фото. Все грустные. Ашот точит нож: «Боец? Все бойцы».',
    scene: (c, f) => ({
      map: MAP_BY_ID.alley, a: P(f, 0), b: P(npc(c, story(c), 'mashot', () => heavy(f, 0, 'Ашот «Лаваш»', 'street', 'worker'), f), 1), dist: 2.2,
      lines: [
        { who: null, text: 'Ларёк. Пар, лук, судьба', shot: 'wide' },
        { who: 1, text: 'Видишь стену? Дальнобойщик. Тяжеловес. Свадьба целая. Никто.', shot: 'over1' },
        { who: 0, text: 'А кто на верхнем фото?', shot: 'over0' },
        { who: 1, text: 'Я. Двенадцатый год. Соус подвёл.', shot: 'close1' },
        { who: null, text: 'Он кладёт на прилавок «Титана». Прилавок просел', shot: 'low' },
      ],
    }),
    opts: [
      { id: 'eat', label: 'Принять вызов', no: (c, _m, f) => (partsLeft(c, f) < 1 ? 'сегодня уже поздно' : null), play: 'shawarma', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (c, m, f) => {
        m.flags.shaurma = 1;
        f.sat = 100;
        f.parts = (f.parts ?? 0) + 1;
        const p = pantryOf(c);
        p.cafe = (p.cafe ?? 0) + 2;
        return { lines: ['Девять минут пятьдесят одна секунда. Ашот снял кепку. Каждый понедельник тебя ждут две шаурмы: обед в запасы. Первая пара уже у тебя'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (_c, _m, f) => {
        f.sat = 100;
        f.energy = Math.max(0, energyOf(f) - 25);
        f.parts = (f.parts ?? 0) + 1;
        addMood(f, 3);
        return { stay: true, lines: ['Фото номер сорок четыре. Зато сыт. Сыт так, что сел. Энергия −25. Ашот: «Приходи ещё. Стена большая»'] };
      } },
      { id: 'no', label: 'Взять обычную ($5)', no: cash(5), run: (c, _m, f) => {
        c.money -= 5;
        f.sat = Math.min(100, (f.sat ?? 60) + 40);
        return { stay: true, lines: ['Обычная шаурма. Ашот завернул её молча. С разочарованием. Вкусно'] };
      } },
    ],
  },

  // --- The pigeon ---
  {
    id: 'm_pig1', title: 'Капа', who: 'Голубь', label: '🐦 Голубь унёс капу', when: () => true,
    text: () => 'Ты сушил капу на подоконнике. Голубь посмотрел на капу. На тебя. На капу. И улетел с ней на крышу прачечной. Теперь на крыше сидит голубь с идеальной улыбкой. Кирпич отказался идти: «Я их боюсь. У них глаза по бокам».',
    opts: [
      { id: 'go', label: 'Подкрасться', play: 'pigeon', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (_c, m, f) => {
        m.flags.pigeon = 1;
        f.stats.evasion = Math.min(f.caps.evasion, f.stats.evasion + 0.01);
        return { lines: ['Капа у тебя. Кипятил её сорок минут. Голубь на прощание кивнул, как равному. Уклоны +1%: ты научился ходить, как он'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (_c, m, f) => {
        m.flags.pigeonLost = 1;
        addMood(f, -4);
        return { lines: ['Голубь улетел с капой в сторону вокзала. Говорят, его видели в поезде. С плацкартой'] };
      } },
      { id: 'buy', label: 'Купить новую ($15)', no: cash(15), run: (c, m) => {
        c.money -= 15;
        m.flags.pigeonLost = 1;
        return { lines: ['Новая капа. На крыше кто-то довольно курлычет. Нечётко: мешает капа'] };
      } },
    ],
  },

  // --- The guru ---
  {
    id: 'm_gu1', title: '«Миллион с трёх ударов»', who: 'Максим Успехов', label: '📈 Семинар «Миллион с трёх ударов»', when: () => true,
    text: () => 'Афиша в Доме культуры: «Максим Прорыв-Успехов. Бесконтактный бой. Бей мыслью — богатей делом». В зале сто двадцать человек и один стул. Стул на сцене. Максим кладёт учеников взмахом ладони. Ученики падают чуть раньше взмаха.',
    scene: (c, f) => ({
      map: MAP_BY_ID.dojo, a: P(f, 0), b: P(guru(c, f), 1), dist: 3,
      lines: [
        { who: 1, text: 'Удар — это энергия! Деньги — это энергия! Дайте мне вашу энергию. Касса слева.', shot: 'over1' },
        { who: null, text: 'Взмах ладони. Первый ряд падает. Второй ряд падает на первый', shot: 'wide' },
        { who: 1, text: 'Вот вы, молодой человек, у стены. У вас мышление проигравшего. Это лечится. Двести долларов.', shot: 'close1' },
        { who: 0, text: 'А если я не упаду?', shot: 'close0' },
        { who: 1, text: 'Значит, вы не готовы к успеху.', shot: 'over1' },
      ],
    }),
    opts: [
      { id: 'heckle', label: 'Выйти на сцену с вопросами', play: 'guru', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (c, m, f) => ({ lines: [], fight: guruFight(c, m, f) }) },
      { id: 'lose', label: '', hidden: true, run: (c, m, f) => {
        const n = Math.min(50, c.money);
        c.money -= n;
        m.flags.guruLost = 1;
        addMood(f, -5);
        return { lines: [`Он говорил так складно, что ты заплатил $${n} за «пробную энергию». Дали ручку. Ручка не пишет`] };
      } },
      { id: 'buy', label: 'Купить курс ($200)', no: cash(200), run: (c, m, f) => {
        c.money -= 200;
        m.flags.guruBought = 1;
        f.fame += 1;
        return { lines: ['В курсе три страницы. На двух — его фото. На третьей: «Продай этот курс троим». Тимошины ребята в подвале смеялись до вечера'] };
      } },
      { id: 'go', label: 'Уйти', run: () => ({ lines: ['Ты ушёл. За спиной упал ещё один ряд. Кажется, от сквозняка'] }) },
    ],
  },

  // --- The grandmothers ---
  {
    id: 'm_ba1', title: 'Совет подъезда', who: 'Лавочка', label: '👵 Лавочка у подъезда', when: () => true,
    text: () => 'На лавочке три бабушки. Они знают, кто с кем, кто почём и у кого вчера горел свет. Про тебя мнение ещё не сложилось: либо спортсмен, либо наркоман. Заседание сегодня.',
    opts: [
      { id: 'sit', label: 'Сесть рядом', play: 'grannies', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (c, m, f) => {
        m.flags.granny = 1;
        addMood(f, 6);
        const p = pantryOf(c);
        p.cheap = (p.cheap ?? 0) + 3;
        return { lines: ['Решение единогласное: «Наш. Худой только». Три банки огурцов в запасы. И главное: теперь ни одна машина не встанет во дворе без ведома лавочки'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (_c, _m, f) => {
        addMood(f, -3);
        return { stay: true, lines: ['Решение: «Наркоман. Но вежливый». Пересмотр дела — в любой день, лавочка работает без выходных'] };
      } },
      { id: 'go', label: 'Пройти быстро', run: () => ({ stay: true, lines: ['«Не поздоровался», — записала средняя. У неё есть тетрадь. Гусь за такую тетрадь продал бы душу'] }) },
    ],
  },

  // --- Гусь and the goose ---
  {
    id: 'm_go1', title: 'Проценты', who: 'Гусь', label: '🪿 Гусь пришёл с гусем', when: () => true,
    text: () => 'Гусь стоит на пороге. Под мышкой у него гусь. Настоящий. «Должник расплатился, — говорит Гусь. — Я сказал: чем есть. Больше я так не говорю». Гуся зовут Проценты. Проценты шипят.',
    scene: (c, f) => ({
      map: homeMap(c), a: P(f, 0), b: P(gus(c, f), 1), dist: 2.3,
      lines: [
        { who: 1, text: 'Здравствуйте. Мы к вам. Оба.', shot: 'over1' },
        { who: 0, text: 'Гусь.', shot: 'over0' },
        { who: 1, text: 'Да?', shot: 'over1' },
        { who: 0, text: 'Я не вам.', shot: 'over0' },
        { who: 2, name: 'Проценты', text: 'Ш-ш-ш.', shot: 'low' },
        { who: 1, text: 'Он растёт. Я его взял маленьким, неделю назад. Проценты, понимаете? Каждый день больше.', shot: 'close1' },
      ],
    }),
    opts: [
      { id: 'keep', label: 'Оставить в подвале', run: (_c, m) => {
        m.flags.goose = 1;
        return { lines: ['Проценты поселились у входа. В первую же ночь проверили документы у почтальона, Кирпича и участкового. Почтальон теперь кидает письма с дороги'] };
      } },
      { id: 'race', label: 'Кирпич против гуся', run: (c, m, f) => ({ lines: [], fight: gooseFight(c, m, f) }) },
      { id: 'soup', label: '«Суп?»', run: (_c, m, f) => {
        m.flags.gooseLeft = 1;
        addMood(f, -3);
        return { lines: ['Оба Гуся посмотрели на тебя одинаково. Ушли вместе. По дороге старший что-то объяснял младшему. Про людей'] };
      } },
    ],
  },

  // --- The rap battle ---
  {
    id: 'm_rap1', title: 'Слово за слово', who: 'МС «Дихлофос»', label: '🎤 Баттл в «Подкове»', when: (c) => !(c.act3?.flags.podkovaLost && !c.act3.ending),
    text: () => 'В «Подкове» вечер поэзии. Поэт один: МС «Дихлофос», две цепи, одна рифма. Он уложил уже четверых. Один из них был микрофон. Бармен шепчет: «Сделай что-нибудь. Он рифмует «подвал» с «подвал»».',
    opts: [
      { id: 'rap', label: 'Выйти к микрофону', play: 'rap', run: () => ({ lines: [] }) },
      { id: 'win', label: '', hidden: true, run: (_c, m, f) => {
        m.flags.rap = 1;
        f.fame += 4;
        addMood(f, 10);
        return { lines: ['Зал стоит на столах. «Дихлофос» снял одну цепь и надел на тебя. Цепь пластмассовая, но от души. Известность +4'] };
      } },
      { id: 'lose', label: '', hidden: true, run: (c, _m, f) => ({ lines: [], fight: rapFight(c, f) }) },
      { id: 'plug', label: 'Выдернуть шнур', run: (c, _m, f) => {
        addMood(f, 5);
        c.money += 30;
        return { lines: ['Тишина. Самая красивая за вечер. Бармен молча положил перед тобой тридцать долларов'] };
      } },
    ],
  },

  // --- The bucket video ---
  {
    id: 'm_ve1', title: 'Видео с ведром', who: 'Тимоха', label: '🪣 Тимоха что-то снимает', when: (c) => kidIn(c),
    text: () => 'Тимоха одолжил камеру. «Есть передача, «Сам себе чемпион». Самое смешное видео — триста долларов! План такой: ты бьёшь ведро. Ведро на мне». На ведре маркером: «Это важное ведро».',
    opts: [
      { id: 'hit', label: 'Бить ведро (аккуратно)', run: (c, _m, f) => {
        const ok = Math.random() < 0.6;
        if (ok) c.money += 300;
        f.fame += 3;
        return { lines: [ok ? 'Ведро улетело в окно, Тимоха — в маты. Первое место: +$300. Ведущий назвал ведро «настоящим бойцом»' : 'Второе место. Первое взял кот, который чихнул. Против такого не тренируются. Известность +3', kidWrite(c, 1, 'Снимали видео. Ведро цело. Почти.')] };
      } },
      { id: 'swap', label: '«Ведро на мне»', run: (c, _m, f) => {
        c.money += 300;
        f.fame += 3;
        f.energy = Math.max(0, energyOf(f) - 15);
        return { lines: ['Тимоха бил три минуты. Один раз попал. Ты в этот момент пил чай, прямо в ведре. Первое место: +$300. Ты слышишь звон до четверга', kidWrite(c, 2, 'Надел моё ведро себе на голову. Чтобы я не боялся.')] };
      } },
      { id: 'no', label: '«Иди тренируйся»', run: (c) => ({ lines: ['Тимоха выключил камеру. Ведро смотрит с укором', kidWrite(c, -1, 'Сказал: «Иди тренируйся». А видео было смешное.')] }) },
    ],
  },
];

function cap(s: string): string {
  return s[0].toUpperCase() + s.slice(1);
}
function nameCat(_c: Career, m: Memes, f: CareerFighter, n: number): { lines: string[] } {
  m.flags.cat = n;
  addMood(f, 8);
  return { lines: [`${['', 'Джеб: быстрый, прямой и всегда первый у миски', 'Нокаут: ложится посреди зала и не встаёт до счёта «обед»', 'Бухгалтер: смотрит на твои расходы и молчит'][n]}. Кот теперь живёт в подвале. То есть ты теперь живёшь у кота`] };
}

function guruFight(c: Career, m: Memes, f: CareerFighter): A1Fight {
  const g = guru(c, f);
  return {
    meme: true, opp: g, tier: { ...place('dojo', 0), name: 'Дом культуры' }, title: `Бесконтактный бой: ${short(f)} против ${short(g)}`,
    pre: { map: MAP_BY_ID.dojo, a: P(f, 0), b: P(g, 1), dist: 3, lines: [
      { who: 1, text: 'Хорошо. Я остановлю его мыслью. Отойдите, может зацепить.', shot: 'over1' },
      { who: null, text: 'Он машет ладонями. Ты стоишь. Он машет сильнее. Ты стоишь', shot: 'wide' },
      { who: 1, text: 'Он… он в кроссовках. Резина не проводит.', shot: 'close1' },
      { who: 0, text: 'Моя очередь.', shot: 'close0' },
    ] },
    after: (c2, f2, r) => {
      if (r.won) {
        c2.money += 250;
        f2.fame += 3;
        m.flags.guruDown = 1;
        return { lines: ['Энергия дошла. Контактно. Зал требует деньги назад: тебе собрали $250. Успехов с пола: «Это… был… пробный урок»'] };
      }
      addMood(f2, -15);
      return { lines: ['Ты проиграл бесконтактному мастеру. Никто в подвале не должен об этом узнать. Кот уже знает'] };
    },
  };
}

/** Кирпич takes on the goose; what enters the yard after the goose is its former owner. */
function gooseFight(c: Career, m: Memes, f: CareerFighter): A1Fight {
  const o = makeFighter(Math.max(0.02, levelOf(f) - 0.04), 0.4, classOf(f));
  o.name = 'Птичник «Корм» Утятин';
  o.skin = 'worker';
  return {
    meme: true, opp: o, tier: { ...place('alley', 0), name: 'Двор' }, title: `За гуся: ${short(f)} против ${short(o)}`,
    pre: { map: MAP_BY_ID.alley, a: P(f, 0), b: P(o, 1), dist: 3, extra: { p: P(kirpich(c, f), 1), side: 1.2 }, names: { extra: 'Кирпич' }, lines: [
      { who: null, text: 'Гусь победил Кирпича за шесть секунд. Кирпич на дереве', shot: 'wide' },
      { who: 2, text: 'Он мне в глаза смотрел! Сбоку!', shot: 'group' },
      { who: 1, text: 'Проценты! Сынок! Кто тебя обидел?', shot: 'over1' },
      { who: 0, text: 'Он сам кого хочешь обидит.', shot: 'close0' },
      { who: 1, text: 'Отдавай птицу. Или дерись.', shot: 'close1' },
    ] },
    after: (_c2, f2, r) => {
      if (r.won) {
        m.flags.goose = 1;
        f2.fame += 1;
        return { lines: ['Бывший хозяин ушёл пешком. Проценты сами выбрали, где жить: у входа в подвал. Кирпич спустился с дерева к вечеру'] };
      }
      m.flags.gooseLeft = 1;
      return { lines: ['Проценты уехали домой, на переднем сиденье. Из окна смотрели на тебя сбоку. Без уважения'] };
    },
  };
}

function rapFight(c: Career, f: CareerFighter): A1Fight {
  const o = rapper(c, f);
  return {
    meme: true, opp: o, tier: { ...place('bar', 0), name: '«Подкова»' }, title: `Припев: ${short(f)} против ${short(o)}`,
    pre: { map: MAP_BY_ID.bar, a: P(f, 0), b: P(o, 1), dist: 2.4, lines: [
      { who: 1, text: 'Рифма кончилась? Тогда припев!', shot: 'over1' },
      { who: null, text: 'Припев он показывает кулаком', shot: 'low' },
    ] },
    after: (_c2, f2, r) => {
      if (r.won) {
        f2.fame += 2;
        return { lines: ['Стихи так себе, концовка сильная. Критики в «Подкове» довольны'] };
      }
      addMood(f2, -6);
      return { lines: ['Проиграл и в стихах, и в прозе. Бармен налил за счёт заведения. Из жалости'] };
    },
  };
}

const BY = Object.fromEntries(CARDS.map((x) => [x.id, x]));

/** The buttons for «Дела в городе». From act 2 on; never while a story card waits. */
export function memeSides(c: Career): { id: string; label: string; no: string | null }[] {
  if (!c.act2) return [];
  const m = memes(c);
  if (m.pending) return [];
  const out: { id: string; label: string; no: string | null }[] = [];
  for (const x of CARDS) {
    if (did(m, x.id) || !x.when(c, m)) continue;
    const from = x.wait ? (m.flags[x.wait[0]] ?? 0) + x.wait[1] : 0;
    out.push({ id: x.id, label: x.label, no: c.day < from ? `через ${from - c.day} дн.` : m.day === c.day ? 'на сегодня хватит' : null });
    if (out.length >= 4) break;
  }
  return out;
}
export function memeOpen(c: Career, id: string): string | null {
  const b = memeSides(c).find((x) => x.id === id);
  if (!b) return 'Сейчас нельзя';
  if (b.no) return b.no;
  memes(c).pending = id;
  save(c);
  return null;
}

export function memeCard(c: Career): Act1Card | null {
  const m = c.memes;
  const card = m?.pending ? BY[m.pending] : null;
  if (!m || !card) return null;
  const f = main(c);
  return {
    id: card.id, title: card.title, who: card.who, text: card.text(c, m, f), film: !!card.scene, watched: m.seen.includes(card.id),
    opts: card.opts.map((o) => ({ id: o.id, label: o.label, no: o.no?.(c, m, f) ?? null, play: o.play, hidden: o.hidden })),
  };
}
export const memeFilm = (c: Career): SceneSpec | null => {
  const m = c.memes;
  return m?.pending ? (BY[m.pending].scene?.(c, main(c), m) ?? null) : null;
};
export function memeSeen(c: Career): void {
  const m = memes(c);
  if (m.pending && !m.seen.includes(m.pending)) m.seen.push(m.pending);
  save(c);
}

export function memeChoose(c: Career, opt: string): { lines: string[]; fight?: A1Fight } {
  const m = memes(c);
  const card = m.pending ? BY[m.pending] : null;
  const o = card?.opts.find((x) => x.id === opt);
  if (!card || !o) return { lines: [] };
  const f = main(c);
  const why = o.no?.(c, m, f);
  if (why) return { lines: [why] };
  m.pending = null;
  m.day = c.day;
  const r = o.run(c, m, f);
  if (!r.stay) {
    m.done.push(card.id);
    if (card.id.startsWith('m_cat')) m.flags.catDay = c.day;
  }
  c.log.unshift(...r.lines.map((x) => `🎈 ${x}`));
  storyNote(c, r.lines);
  save(c);
  return r;
}

export function memeFightDone(c: Career, f: CareerFighter, fight: A1Fight, r: FightResult): { lines: string[] } {
  storyToll(f, c.day);
  const res = fight.after(c, f, r);
  c.log.unshift(...res.lines.map((x) => `🎈 ${x}`));
  storyNote(c, res.lines);
  save(c);
  return res;
}

/** Mondays: what the side quests bring for good. */
export function memeDay(c: Career): string[] {
  const m = c.memes;
  const out: string[] = [];
  if (!m || (c.day - 1) % 7 !== 0) return out;
  if (m.flags.catHero) {
    addMood(main(c), 8);
    out.push(`🐈 Кот проверил подвал: настроение +8`);
  }
  if (m.flags.catAd) {
    c.money += 40;
    out.push('🐈 Гонорар кота: +$40');
  }
  if (m.flags.shaurma) {
    const p = pantryOf(c);
    p.cafe = (p.cafe ?? 0) + 2;
    out.push('🌯 Ашот передал две шаурмы: обед в запасы ×2');
  }
  return out;
}
