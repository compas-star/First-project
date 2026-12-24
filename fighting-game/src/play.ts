// Story scenes that are played, not fought (user: too many "came, threatened, had a fight"). A
// card's option may start a play: a few short steps on the card itself, each with its own choices.
//  talk  — win a man over: every reply moves his mood (2 of 5 at the start, 4 needed, 0 = he is done);
//  rush  — quick steps under a clock, each with odds from the fighter's own qualities, two slips lose;
//  sneak — the same without the clock;
//  whom  — two places at once, one choice, a clock.
// The end of a play picks one of the card's hidden options (`win`, `lose`...), so what follows is
// written in the act like any other choice.
import { gusSum } from './memory';
import { STAT_INFO, type Career, type CareerFighter, type StatKey } from './career';

export interface PlayState {
  id: string;
  /** The card it runs on. */
  card: string;
  node: number;
  score: number;
  slips: number;
  /** What came of the last step. */
  say?: string;
}

interface Reply {
  label: string;
  say?: string;
  /** talk: how his mood moves. */
  d?: number;
  /** rush / sneak: the quality it rests on (and a bonus), or plain odds. */
  by?: StatKey;
  plus?: number;
  p?: number;
  bad?: string;
  /** whom: the card's hidden option. */
  end?: string;
  no?(c: Career): string | null;
}
interface Node {
  text: string | ((c: Career) => string);
  opts: Reply[];
}
export interface Play {
  kind: 'talk' | 'rush' | 'sneak' | 'whom';
  /** Seconds for each step. */
  time?: number;
  /** What the clock running out looks like. */
  late?: string;
  /** talk: a head start or a handicap from what was before. */
  start?(c: Career): number;
  nodes: Node[];
}

const kidIn = (c: Career) => c.roster.some((x) => x.name.includes('Тимоха'));

export const PLAYS: Record<string, Play> = {
  // Act 3: Гусь with a thermos on his knees, between Бархат and us.
  gusTalk: {
    kind: 'talk', start: (c) => (gusSum(c) >= 2 ? 1 : 0),
    nodes: [
      { text: 'Гусь крутит крышку термоса туда и обратно. «Он говорит: последний раз, Гусев, и мы в расчёте».', opts: [
        { label: '«Ты сам веришь, что последний?»', d: 1, say: '«Я людям это говорил двадцать лет, — вздыхает Гусь. — Ни разу не было последним».' },
        { label: '«Я тебе морду набью»', d: -1, say: '«Это можно, — кивает Гусь. — Это всем можно».' },
        { label: '«Сколько он тебе платит?»', d: 0, say: '«Нисколько. В этом вся красота».' },
      ] },
      { text: (c) => `Гусь достаёт свою тетрадь, находит твою страницу. ${gusSum(c) >= 2 ? '«Тут больше хорошего. Я сам удивился».' : '«Тут всякое записано».'}`, opts: [
        { label: '«Вырви её»', d: 0, say: '«Из тетради нельзя вырывать. Развалится».' },
        { label: '«А на тебя есть страница?»', d: 1, say: 'Гусь листает к началу. Первая страница. Пустая. Он смотрит на неё очень долго.' },
        { label: '«Мне всё равно, что там»', d: -1, say: 'Гусь закрывает тетрадь. Аккуратно, чтобы не помять.' },
      ] },
      { text: '«Если я ему откажу, мне в этом городе чаю никто не нальёт».', opts: [
        { label: '«Уезжай, пока не поздно»', d: 0, say: '«Куда? У меня тут все должники».' },
        { label: '«Твои проблемы»', d: -1, say: '«Мои», — соглашается Гусь.' },
        { label: 'Поставить чайник', d: 1, say: 'Чайник шумит. Ты спрашиваешь, сколько ложек. У Гуся дрожит подбородок: «Две».' },
      ] },
    ],
  },
  // Act 1: the foreman owes $135.
  foreman: {
    kind: 'talk',
    nodes: [
      { text: 'Бытовка. Толик пьёт чай и смотрит телевизор: «В пятницу. Всё в пятницу».', opts: [
        { label: '«Сейчас чай будет у тебя на голове»', d: -1, say: 'Толик отодвигает стакан: «Попробуй. Сторож за стенкой».' },
        { label: '«Какая это по счёту пятница?»', d: 1, say: 'Толик загибает пальцы. На третьем бросает.' },
        { label: '«Ладно, подожду»', d: 0, say: '«Вот и молодец», — и делает погромче.' },
      ] },
      { text: '«Заказчик сам не платит. Я их что, печатаю?» За его спиной на гвозде новая шуба в чехле.', opts: [
        { label: '«Красивая шуба»', d: 1, say: 'Толик загораживает шубу собой: «Это жене. В рассрочку».' },
        { label: '«Врёшь ты всё»', d: -1, say: '«Я вру? Я?!» — Толик обиделся по-настоящему.' },
        { label: '«Всем сейчас трудно»', d: 0, say: 'Толик вздыхает вместе с тобой. Денег от этого не прибавилось.' },
      ] },
      { text: 'За окном бытовки стоит вся бригада. Молчит, но не расходится.', opts: [
        { label: '«Давай половину — и разошлись»', d: 0, say: '«Половину чего?» — оживился Толик.' },
        { label: 'Стукнуть кулаком по столу', d: -1, say: 'Чай на столе, чай на штанах. Толик встаёт.' },
        { label: 'Открыть дверь: «Мужики, Толик про деньги рассказывает»', d: 1, say: 'Бригада входит. Бытовка маленькая. Толик тоже становится меньше.' },
      ] },
    ],
  },
  // Act 2: raise the market against «Химики».
  market: {
    kind: 'talk',
    nodes: [
      { text: 'Баба Зина, соленья: «Я тут тридцать лет стою. Этих в спортивках ещё в колясках видала».', opts: [
        { label: '«Вот и пристыдите их. Я рядом встану»', d: 1, say: 'Баба Зина поправляет платок и берёт половник.' },
        { label: '«Платите, так спокойнее»', d: 0, say: '«Спокойнее, сынок, на кладбище».' },
        { label: '«Вам-то терять нечего»', d: -1, say: 'Баба Зина молча закрывает банку. С хрустом.' },
      ] },
      { text: 'Рустам рубит мясо и не поднимает глаз: «У меня трое детей. Мне проблемы не нужны».', opts: [
        { label: '«Трус ты, Рустам»', d: -1, say: 'Топор входит в колоду глубже, чем надо.' },
        { label: '«Я их всех сам побью»', d: 0, say: '«Сегодня побьёшь. А завтра?»' },
        { label: '«Десятка в день — это триста в месяц. На троих детей»', d: 1, say: 'Рустам считает в уме. Вытирает топор. Долго.' },
      ] },
      { text: 'Грузчики переглядываются: «А если они ночью придут? Ты где будешь?»', opts: [
        { label: '«Не придут»', d: 0, say: '«Ага», — говорят грузчики хором.' },
        { label: '«Вот мой телефон. Звоните хоть в три ночи»', d: 1, say: 'Номер записали на ящике. На всех ящиках.' },
        { label: '«Это уже ваши дела»', d: -1, say: 'Грузчики расходятся. Быстрее, чем обычно.' },
      ] },
    ],
  },
  // Act 2: the market burns and the door at home is being broken, both at once.
  night: {
    kind: 'whom', time: 15,
    nodes: [
      { text: (c) => `Две трубки в двух руках. Баба Зина: «Горим, сынок!» ${kidIn(c) ? 'Тимоха шёпотом: «Они ломают дверь. Их трое. Я один»' : 'Тётя Валя: «Твою дверь ломают!»'}. Это разные концы района. Куда?`, opts: [
        { label: 'Домой', end: 'home' },
        { label: 'На рынок', end: 'market' },
        { label: '«Десант» — на рынок, я — домой', end: 'desant', no: (c) => (c.act2?.done.includes('d1') && !c.act2.flags.desCold ? null : '«Десант» тебе не друг') },
      ] },
    ],
  },
  // Act 2: Сёма and four more on the eve of the tournament.
  yards: {
    kind: 'rush', time: 12, late: 'Замешкался. Кто-то успел схватить за рукав.',
    nodes: [
      { text: 'Их пятеро. До турнира два дня. Слева забор, справа арка, сзади прачечная.', opts: [
        { label: 'Через забор', by: 'strength', say: 'Забор позади. Кто-то из них повис на нём штанами.', bad: 'Забор выше, чем казался. Куртка осталась у них.' },
        { label: 'В арку, бегом', by: 'bodySpeed', say: 'Арка, поворот, ещё поворот. Топот отстаёт.', bad: 'В арке стоял шестой. Еле вывернулся.' },
        { label: 'Через прачечную', by: 'evasion', plus: 0.1, say: 'Тётя Валя открыла одну дверь и закрыла другую. Перед ними.', bad: 'Простыня на голове — не лучшая маскировка.' },
      ] },
      { text: 'Детская площадка. Двое заходят со стороны горки.', opts: [
        { label: 'Нырнуть под качели', by: 'evasion', say: 'Качели вернулись. Одному — точно в лоб.', bad: 'Качели вернулись. Тебе.' },
        { label: 'Затаиться в домике', by: 'mindSpeed', say: 'Прошли мимо. В домике ещё сидел кот. Он тебя не выдал.', bad: 'В домике видно ноги. Все до колена.' },
        { label: 'Напрямик через песочницу', by: 'bodySpeed', say: 'Перелетел. Кулич уцелел.', bad: 'Песок в ботинках, песок в глазах.' },
      ] },
      { text: 'Последний двор. Между тобой и подъездом сидит собака. Большая.', opts: [
        { label: 'Бежать мимо', by: 'cardio', say: 'Собака удивилась и побежала рядом.', bad: 'Собака бежит лучше.' },
        { label: 'Угостить дошираком', p: 0.85, say: 'Собака приняла доширак и твою сторону.', bad: 'Собака предпочитает с говядиной.' },
        { label: '«Сидеть!»', by: 'mindSpeed', say: 'Села. И те, сзади, тоже притормозили.', bad: 'Собака не служила.' },
      ] },
    ],
  },
  // Act 3: Бархат's men with a paper.
  suits: {
    kind: 'talk',
    nodes: [
      { text: 'Костюм достаёт бумажку и читает: «Ар-ка-дий Ген-надь-е-вич… рас-стро-ен».', opts: [
        { label: '«В школе читать не учили?»', d: -1, say: 'Костюм складывает бумажку. Аккуратно, как салфетку перед едой.' },
        { label: '«Давай я сам прочту»', d: 1, say: 'Отдаёт с облегчением: «Там почерк, блин».' },
        { label: 'Промолчать', d: 0, say: 'Он дочитал и очень собой доволен.' },
      ] },
      { text: '«Короче. Велено ноги переломать. Мы тут с шести вечера стоим. В субботу».', opts: [
        { label: '«А за субботу вам двойная?»', d: 1, say: 'Костюм смотрит на второго. Второй смотрит на костюм.' },
        { label: '«Я вас не боюсь»', d: 0, say: '«А при чём тут это?» — не понял он.' },
        { label: 'Показать жест для Аркадия Геннадьевича', d: -1, say: '«Передам», — и снимает часы.' },
      ] },
      { text: 'Второй, из машины: «Он нам за прошлый месяц ещё должен. И за бензин».', opts: [
        { label: '«То есть вы бесплатно работаете»', d: -1, say: 'Вот этого говорить не стоило. Оба вышли.' },
        { label: '«Увольняйтесь»', d: 0, say: '«Куда? У меня восемь классов и шея».' },
        { label: '«Город большой. Скажете — не нашли»', d: 1, say: 'Костюм задумчиво смотрит сквозь тебя. Уже не находит.' },
      ] },
    ],
  },
  // Act 3: the old bookmaker's country house.
  fence: {
    kind: 'sneak',
    nodes: [
      { text: 'Забор три метра. Николаич подставляет руки: «Я в армии так в столовую лазил».', opts: [
        { label: 'Перемахнуть с разбега', by: 'strength', say: 'Ты по ту сторону. Николаич шепчет: «Моя школа».', bad: 'Приземлился в теплицу. Помидоры были тепличные, звук — нет.' },
        { label: 'Перелезть тихо', by: 'evasion', say: 'Ни скрипа.', bad: 'Скрипнуло всё, что могло.' },
        { label: 'Поискать дыру', by: 'mindSpeed', say: 'Дыра нашлась за сиренью. Кто-то ходит через неё за сигаретами.', bad: 'Дыру нашёл. Рядом нашёл крапиву.' },
      ] },
      { text: 'Двор. Охранник ходит кругами, фонарь смотрит туда же, куда он.', opts: [
        { label: 'Бегом до кустов', by: 'bodySpeed', say: 'Успел. Куст даже не качнулся.', bad: 'Куст оказался розой.' },
        { label: 'Пройти как свой', p: 0.6, say: 'Кивнул ему. Он кивнул в ответ. Новенький, наверное.', bad: '«Э, а пропуск?»' },
        { label: 'Ждать, пока отвернётся', by: 'mindSpeed', say: 'Зевнул, отвернулся. Семь шагов — и ты у стены.', bad: 'Он отвернулся. И сразу повернулся.' },
      ] },
      { text: 'Дверь. За ней тикают часы.', opts: [
        { label: 'Плечом', by: 'strength', say: 'Дверь открывалась наружу. Но открылась.', bad: 'Дубовая. Плечо — нет.' },
        { label: 'Постучать', p: 0.8, say: '«Открыто, — говорит голос. — Тридцать пять лет открыто».', bad: 'Открыли. Но не та дверь и не тот человек.' },
        { label: 'Через окно', by: 'evasion', say: 'Окно, ковёр, фикус. Фикус цел.', bad: 'Окно, ковёр, фикус. Фикус упал.' },
      ] },
    ],
  },
  // Act 3: the port's own test.
  barge: {
    kind: 'rush', time: 14, late: 'Пока думал, Кран унёс ещё два.',
    nodes: [
      { text: 'Баржа, сорок мешков. Кран берёт по два и насвистывает.', opts: [
        { label: 'Тоже по два', by: 'strength', say: 'Кран перестал свистеть.', bad: 'Второй мешок остался при своём мнении.' },
        { label: 'По одному, но бегом', by: 'bodySpeed', say: 'Бригада считает вслух: ты впереди на мешок.', bad: 'Трап узкий. Кран широкий.' },
        { label: 'Найти свой темп', by: 'cardio', say: 'Раз-два, раз-два. Ровно, как скакалка.', bad: 'Темп нашёлся. Медленный.' },
      ] },
      { text: 'Двадцатый мешок. Спина говорит, что она против.', opts: [
        { label: 'Дышать животом', by: 'cardio', say: 'Отпустило. Михалыч был прав и тут.', bad: 'Живот тоже против.' },
        { label: 'Перехватить на другое плечо', by: 'skill', say: 'Легче. Якорь кивает: «Соображает».', bad: 'Мешок съехал. Лови.' },
        { label: 'Терпеть', by: 'strength', say: 'Терпишь. Кран тоже терпит — это видно.', bad: 'Терпеть кончилось раньше мешков.' },
      ] },
      { text: 'Остался один мешок. Вы с Краном смотрите на него вдвоём.', opts: [
        { label: 'Рвануть первым', by: 'bodySpeed', say: 'Мешок твой. Бригада орёт.', bad: 'Кран ближе. И руки у него длиннее.' },
        { label: '«Берём вместе»', p: 0.95, say: 'Кран долго смотрит. Берётся за свой край.', bad: 'Кран не понял и унёс оба края.' },
      ] },
    ],
  },
  // Act 3: collectors in тётя Валя's laundry.
  laundry: {
    kind: 'talk',
    nodes: [
      { text: '«Сто пятьдесят в неделю. За охрану». Тётя Валя белая как простыня.', opts: [
        { label: '«Вон отсюда»', d: -1, say: '«Слышь, мы ещё не начали».' },
        { label: '«За охрану от кого?»', d: 0, say: '«От нас», — честно говорит первый.' },
        { label: 'Надеть халат: «Вещи сдаёте?»', d: 1, say: 'Они переглянулись. Такого в плане не было.' },
      ] },
      { text: '«Ты шутник? Мы серьёзные люди». На рукаве у серьёзного пятно от борща.', opts: [
        { label: '«С таким пятном серьёзных не бывает. Снимайте»', d: 1, say: 'Он смотрит на пятно. Снимает пиджак. Тётя Валя уже держит мыло.' },
        { label: '«Сейчас второе поставлю»', d: -1, say: 'Первый хрустит пальцами. Второй закрывает дверь.' },
        { label: '«Серьёзные стирают сами»', d: 0, say: '«Мама стирает», — вырвалось у второго.' },
      ] },
      { text: 'Второй открывает записную книжку: «Так и запишем: платить отказалась». Книжка падает в таз.', opts: [
        { label: 'Вернуть книжку', d: 0, say: '«Спасибо», — растерялся он.' },
        { label: 'Прополоскать. Не торопясь', d: 1, say: 'Сто сорок адресов поплыли синим. Тётя Валя: «Ой. Линяют».' },
        { label: 'Надеть ему таз на голову', d: -1, say: 'Красиво. Но зря.' },
      ] },
    ],
  },
};

/** The odds of a step: the quality on its whole scale, never hopeless and never sure. */
export function chance(f: CareerFighter, r: Reply): number {
  if (r.p !== undefined) return r.p;
  if (!r.by) return 1;
  const i = STAT_INFO[r.by];
  return Math.max(0.2, Math.min(0.95, 0.4 + 0.55 * ((f.stats[r.by] - i.lo) / (i.hi - i.lo)) + (r.plus ?? 0)));
}

export function playText(c: Career, s: PlayState): string {
  const t = PLAYS[s.id].nodes[s.node].text;
  return typeof t === 'string' ? t : t(c);
}

export function playOpts(c: Career, s: PlayState, f: CareerFighter): { id: string; label: string; no: string | null }[] {
  const p = PLAYS[s.id];
  return p.nodes[s.node].opts.map((o, i) => ({
    id: `p${i}`, no: o.no?.(c) ?? null,
    label: p.kind === 'rush' || p.kind === 'sneak' ? `${o.label} · ${o.by ? `${STAT_INFO[o.by].name.toLowerCase()} ` : ''}${Math.round(chance(f, o) * 100)}%` : o.label,
  }));
}

/** One step; returns the card's hidden option when the play is over (its last words stay in `say`). */
export function playStep(c: Career, s: PlayState, f: CareerFighter, opt: string): string | null {
  const p = PLAYS[s.id];
  const o = p.nodes[s.node].opts[Number(opt.slice(1))];
  if (opt !== 'late' && (!o || o.no?.(c))) return null;
  if (p.kind === 'whom') return opt === 'late' ? 'late' : o.end!;
  if (p.kind === 'talk') {
    s.score += o.d ?? 0;
    s.say = o.say;
    if (s.score <= -2) return 'lose';
  } else {
    const ok = opt !== 'late' && Math.random() < chance(f, o);
    s.say = opt === 'late' ? p.late : ok ? o.say : o.bad;
    if (!ok && ++s.slips >= 2) return 'lose';
  }
  s.node++;
  if (s.node < p.nodes.length) return null;
  return p.kind === 'talk' && s.score < 2 ? 'lose' : 'win';
}
