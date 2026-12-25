// What Тимоха remembers of the player's choices, and what each act's choices led to.
// The entries are his own words: the act-3 card «Тетрадь» reads them out, the TV sheet lists them,
// and their sum (`kidBond`) decides whether he stands in the corner at the city final.
import type { Career } from './career';

export interface KidNote {
  v: number;
  text: string;
  day: number;
}

/** By act:card:option — how much it means to him, and how he writes it down. */
const KID: Record<string, [number, string]> = {
  '1:s6:take': [2, 'Неделю стоял у окна. Сказал: «Заходи».'],
  '1:s6:roofs': [-1, 'Про крыши спросил. А в команду не взял.'],
  '1:s6:home': [-2, 'Сказал: «Иди домой, пацан». Я пошёл. Не домой.'],
  '1:w2:talk': [1, 'Не отпустил меня к Шраму. А там кондиционер.'],
  '1:w2:let': [-1, 'Звали к Шраму. Сказал: «Решай сам». Я хотел, чтобы он сказал «останься».'],
  '2:kd:take': [2, 'Две недели за ним ходил. Сказал: «Заходи».'],
  '2:kd:home': [-2, 'Сказал: «Иди домой, пацан». Я пошёл. Не домой.'],
  '2:h2:home': [2, 'Ночь. Их трое, я один. Он прибежал.'],
  '2:h2:desant': [2, 'Ночь. Их трое, я один. Он прибежал.'],
  '2:h2:market': [-1, 'Ночь. Их трое, я один. Он побежал на рынок. Я понимаю. Наверное.'],
  '2:h2:late': [-1, 'Ночь. Их трое, я один. Никто не пришёл.'],
  '2:s6:go': [1, 'Мой первый бой. Он стоял в моём углу. Мне так было не страшно.'],
  '3:t1:take': [1, 'Взял меня в город. Я несу ведро. Это важное ведро.'],
  '3:t1:early': [-1, 'Сказал: «Рано, качайся». Качаюсь.'],
  '3:t2:give': [2, 'Дал двести долларов маме на лекарства. Не спросил, когда отдам.'],
  '3:t2:later': [-1, 'Просил маме на лекарства. Сказал: «Разберёмся потом».'],
  '3:t3:yes': [-1, 'Разрешил драться у Бархата. Я думал, он скажет «нет».'],
  '3:t3:self': [-1, 'Опять: «Решай сам».'],
  '3:t3:no': [1, 'Не пустил к Бархату. Я злился. Зря.'],
  '3:t4:warn': [1, 'Говорил мне про Бархата. Я не слушал.'],
  '3:t4:pay': [2, 'Отдал мне свои триста долларов, чтобы я не дрался. Свои.'],
  '3:t4:mock': [-2, 'Смеялся над моими перчатками. При всех.'],
  '3:t5:come': [2, 'Позвонил ему ночью. Приехал. С полотенцем.'],
  '3:t5:talk': [1, 'Ночью по телефону уговаривал не выходить.'],
  '3:t5:fine': [-2, 'Позвонил ему ночью. Сказал: «Справишься».'],
  '3:t7:pay': [2, 'Заплатил за операцию. Шестьсот. Мне сказал — «скидка была».'],
  '3:t7:sit': [2, 'Больница. Сидел до ночи. Просто сидел.'],
  '3:t7:revenge': [-1, 'Больница. Ушёл искать Мясника. А я хотел, чтобы остался.'],
  '3:t9:back': [1, 'Сказал: «Швабра там же». Значит, ждал.'],
  '3:t9:fair': [2, 'Сказал: «Я тоже виноват». Мне взрослые так не говорили.'],
  '4:kid:ask': [3, 'Спросил, чего хочу я. Не что можно. Чего хочу.'],
  '4:kid:let': [1, 'Отпустил в телевизор. Я сказал «доброе утро» и ему тоже.'],
  '4:kid:no': [-2, 'Не пустил в телевизор. Даже не спросил, хочу ли.'],
  '4:kid:sorry': [5, 'Пришёл в телецентр. Сказал: «Я был неправ». При кабеле.'],
  '5:gala:win': [2, 'Был в башне. Под столом. Он вывел меня через кухню. Торт!'],
  '5:gala:lose': [1, 'Нас выгнали под рояль. Вместе выгнали. Вилка у меня.'],
  '5:hello:back': [2, 'Отдал подарок богатых, чтобы с ним снова здоровались. Правильно.'],
  '5:forget:win': [4, 'Он снял галстук. Это он.'],
  '5:forget:help': [3, 'Написал его имя на стене. Масляной краской. Он держал банку.'],
  '5:roof:hold': [3, 'Сел перед экскаватором. Экскаватор больше. А уехал экскаватор.'],
  '5:roof:man': [-2, 'Уехал взвешиваться. А стену сломали. Я там рисовал.'],
  '5:roof:all': [3, 'Стояли все. Я тоже стоял. Рядом с ковшом я маленький, но стоял.'],
  '5:ledger:tell': [2, 'Сказал Рексу правду. Рекс большой, а плакал.'],
  '5:offer:take': [-4, 'Ему дали конверт. Он думал, я сплю.'],
  '5:fx:real': [4, 'Порвал записку. Я собрал кусочки, вклеил сюда.'],
  '4:kid:leave': [-2, 'Прошёл мимо. Я держал кабель. Он видел.'],
  '3:k2:go': [1, 'Три вечера держал мне лапы. Потом стоял в углу.'],
};

/** Saves from before the notebook: what can still be told from the acts' flags. */
function log(c: Career): KidNote[] {
  if (c.kidLog) return c.kidLog;
  const out: KidNote[] = [];
  const put = (k: string) => out.unshift({ v: KID[k][0], text: KID[k][1], day: 0 });
  const a1 = c.act1?.flags ?? {};
  const a3 = c.act3;
  if (a1.kid) put(c.act2?.done.includes('kd') ? '2:kd:take' : '1:s6:take');
  else if (a1.kidScar || c.act2?.flags.kidBack) put('1:s6:home');
  if (c.act2?.done.includes('s6') && a1.kid) put('2:s6:go');
  if (a3) {
    if (a3.done.includes('t1')) put(a3.why.some((x) => x.includes('Рано')) ? '3:t1:early' : '3:t1:take');
    if (a3.done.includes('t2')) put(a3.flags.momPaid ? '3:t2:give' : '3:t2:later');
    if (a3.flags.quarrel) put('3:t4:mock');
    if (a3.flags.kidDoubt) put('3:t4:pay');
    if (a3.flags.present) put('3:t5:come');
    if (a3.flags.opPaid) put('3:t7:pay');
  }
  return (c.kidLog = out);
}

export const kidNotes = (c: Career): KidNote[] => log(c);
export const kidBond = (c: Career): number => log(c).reduce((s, x) => s + x.v, 0);

/** A choice was made: if it was about Тимоха, he writes it down. Returns the line to show. */
export function kidRemember(c: Career, act: number, card: string, opt: string): string | null {
  const e = KID[`${act}:${card}:${opt}`];
  // The night of two calls: only if it was he who called.
  if (card === 'h2' && !inTeam(c)) return null;
  return e ? kidWrite(c, e[0], e[1]) : null;
}

export function kidWrite(c: Career, v: number, text: string): string {
  log(c).unshift({ v, text, day: c.day });
  return '🧒 Тимоха это запомнил';
}

export function kidFeel(c: Career): string {
  const b = kidBond(c);
  return b >= 6 ? 'стоит за тебя горой' : b >= 2 ? 'верит тебе' : b >= -1 ? 'пока присматривается' : b >= -3 ? 'обижен' : 'почти не верит тебе';
}

/** He will not come to the corner any more: too many times he was let down. */
export const kidCold = (c: Career): boolean => kidBond(c) <= -3;

const inTeam = (c: Career) => c.roster.some((x) => x.name.includes('Тимоха'));

/** Гусь's ledger on our fighter, told from what happened in all three acts (gus.ts). */
export function gusLedger(c: Career): { v: number; text: string }[] {
  const out: { v: number; text: string }[] = [];
  const add = (on: unknown, v: number, text: string) => {
    if (on) out.push({ v, text });
  };
  const a1 = c.act1;
  const f1 = a1?.flags ?? {};
  const f2 = c.act2?.flags ?? {};
  const f3 = c.act3?.flags ?? {};
  add(a1?.plan === 'pay', 1, 'Договорились по понедельникам.');
  add(f1.gusMissed, -1, 'Понедельник пропустил.');
  add(a1?.ending === 'ours' && a1.debt <= 0, 1, 'Долг отдал. До купюры.');
  add(f1.taunt, -1, 'Передал через Кирпича: «Следующий — он». Невежливо.');
  add(f1.gusAlly, 2, 'Дрался со мной честно. Руку подал.');
  add(a1?.done.includes('s8f') && !f1.gusAlly, 1, 'Вышел со мной для души. Проиграл. Не ныл.');
  add(a1?.ending === 'deal', -1, 'Продал подвал Шраму. За спиной.');
  add(f2.gusShoes, 2, 'Заплатил за Семёныча. Сто. Сам.');
  add(f2.gusStood, 0, 'Стоял рядом у Семёныча. Молчал.');
  add(f2.gusLeft, -1, 'Пятый этаж. Не пошёл.');
  add(f3.gusPaid, 4, 'Отдал за меня полторы тысячи. Расписку не взял.');
  add(f3.gusWeeks, 1, 'Платит за меня по понедельникам.');
  add(f3.gusKept, 3, 'Платил за меня пять понедельников. Все пять.');
  add(f3.gusMissed, -1, 'Обещал платить за меня. Не смог.');
  add(f3.gusFought === 2, 3, 'Вышел за меня драться. Победил.');
  add(f3.gusFought === 1, 2, 'Вышел за меня драться. Проиграл. Всё равно вышел.');
  add(f3.gusRefused, -3, 'Пришёл к нему в долгах. Он вернул мне мои же слова.');
  add(f3.gusBetray, 0, 'Запер за ним ворота. Это уже мой долг.');
  return out;
}
export const gusSum = (c: Career): number => gusLedger(c).reduce((s, x) => s + x.v, 0);
/** Whose side he takes when Бархат calls. */
export const gusMood = (c: Career): 'ours' | 'wavers' | 'theirs' => (gusSum(c) >= 4 ? 'ours' : gusSum(c) >= 0 ? 'wavers' : 'theirs');
export const gusFeel = (c: Career): string => {
  const b = gusSum(c);
  return b >= 4 ? 'должен тебе и помнит это' : b >= 2 ? 'уважает тебя' : b >= 0 ? 'пока считает' : 'записал тебя в должники';
};

/** The act's choices and what came of them (the end card and «Что было»). */
export function decisions(c: Career, act: 1 | 2 | 3 | 4 | 5): string[] {
  const out: string[] = [];
  const add = (on: unknown, s: string) => {
    if (on) out.push(s);
  };
  const a1 = c.act1?.flags ?? {};
  const a2 = c.act2?.flags ?? {};
  const own = c.own;
  if (act === 1 && c.act1) {
    add(a1.kirpichRespect, 'Подал Кирпичу руку → он на твоей стороне');
    add(a1.taunt, 'Посмеялся над Кирпичом → он это запомнил');
    if (a1.bkJoin) add(1, 'Надел жилет → «Железные кони» за тебя');
    else if (a1.bkRespect) add(1, 'Не отступил перед «Конями» → они тебя уважают');
    else add(a1.bkWar, 'Не поладил с «Конями» → война');
    add(a1.scarEnemy && c.act1.ending !== 'deal', 'Отказал Шраму → он не отстанет');
    add(a1.marketFriend, 'Заступился за рынок → за смену платят больше');
    add(a1.pupils, 'Взял учеников → $20 каждый понедельник');
    add(a1.kidScar, 'Не взял Тимоху → его подобрал Шрам');
    add(!a1.kidScar && a1.kid && inTeam(c), 'Пустил Тимоху → он в команде');
    add(own?.why === 'sis', 'Дерёшься ради Ани. Она думает, что ты на стройке');
    add(own?.why === 'dad', 'Дерёшься из-за отца. Он ещё появится');
    add(own?.why === 'none', 'Никто не ждёт. Кроме шестой кровати в детдоме');
  }
  if (act === 2 && c.act2) {
    add(a2.mentor, 'Поверил Николаичу → он твой тренер');
    add(a2.kirpichGym, 'Позвал Кирпича в зал → удар стал сильнее');
    add(a2.stalTalk, 'Поговорил со Сталью в пять утра → он забрал твои бинты');
    add(a2.promise, 'Дал Шраму слово про сына → он это помнит');
    add(a2.gusShoes, 'Отдал сотню за сапожника → Гусь это записал');
    add(a2.gusLeft, 'Не пошёл с Гусем → он поднялся один');
    add(a2.fixLay, 'Лёг за деньги Лиса → Лис знает твою цену');
    add(a2.lisEnemy, 'Взял деньги Лиса и не лёг → он ждёт случая');
    add(a2.marketUnion, 'Поднял рынок → сорок человек встали рядом');
    add(a2.nightHome, 'Ночью побежал домой → рынок сгорел');
    add(a2.nightMarket, 'Ночью побежал на рынок → дома разгром');
    add(a2.desHelp && c.act2.done.includes('h2'), 'Ночью позвал «Десант» → целы и рынок, и дом');
    add(a2.chemOut, 'Побил Сёму → «Химики» ушли из района');
    add(!a2.chemOut && a2.chemTax, 'Заплатил «Химикам» → они остались в районе');
    add(a2.desCold, 'Отказал «Десанту» → помощи от них не будет');
    add(a2.kidWon, 'Стоял в углу Тимохи → он выиграл первый бой');
    if (own?.step === 2) out.push(...ownLine(c));
  }
  if (act === 3 && c.act3) {
    const f = c.act3.flags;
    add(f.solo, 'Не подписал контракт → деньги твои, путь длиннее');
    add(f.cut, `Подписал контракт → Бархат забирал ${f.cut}%`);
    add(f.gift, 'Взял подарок Лиса → тебя подставили в газете');
    add(f.stalFriend && !f.stalEnemy, 'Позвал Сталь в зал → он тренировался с тобой');
    add(f.stalEnemy, 'Подколол Сталь → он отнёс Бархату твои кассеты');
    add(f.bookScar, 'Отдал книгу Шраму → судьи на финале честные');
    add(f.bookNika, 'Отдал книгу Нике → о Бархате узнал весь город');
    add(f.bookKeep, 'Продал молчание про книгу → судьи остались у Бархата');
    add(f.nikGone, 'Рассказал про конверт → Николаич ушёл');
    if (f.gusSide) add(1, 'Гусь выбрал тебя → принёс тетрадь Бархата с судьями');
    else if (f.gusSafe) add(1, 'Пожалел Гуся → он подсказал, куда бить Титана');
    else if (f.gusTea) add(1, 'Выпил чай Гуся → в финале не хватило дыхания');
    else if (f.gusCaught) add(1, 'Не стал пить чай Гуся → он ушёл ни с чем');
    else add(f.gusGone, 'Не убедил Гуся → он исчез');
    if (!f.gusSide && !f.gusSafe) add(f.gusRefused, 'Вернул Гусю его же слова → он их запомнил');
    add(f.podkovaLost, 'Не удержал «Подкову» → бар у Бархата');
    if (f.cutman) add(1, 'Не бросил Тимоху в больнице → он твой катмен');
    else if (f.kidGone) add(1, 'Тимохи больше нет рядом');
    else if ((f.kidHurt ?? 0) > 0) add(1, 'Отпустил Тимоху к Мяснику → шрам остался');
    else add(f.kidSafe, 'Отговорил Тимоху → он цел');
    if ((own?.step ?? 0) >= 2) out.push(...ownLine(c));
  }
  if (act === 4 && c.act4) {
    const f = c.act4.flags;
    add(true, `Городов взято: ${c.act4.wins} из 6`);
    add(f.role === 1, 'Согласился быть героем → халат до сих пор не отстирался');
    add(f.role === 2, 'Согласился быть злодеем → платили больше, свистели громче');
    add(f.role === 3, 'Отказался от роли → остался собой');
    add(f.dbl === 2, 'Переманил двойника → на интервью ходит он');
    add(f.dbl === 1, 'Проиграл двойнику → самозванцем назвали тебя');
    add(f.dbl === 3, 'Отпустил двойника → он гастролирует');
    add(f.mailed, 'Послал кассету на телевидение → сын услышал отца');
    add(f.knows, 'Спросил тётю Валю → узнал имя Данилы');
    add(f.tapeHidden, 'Спрятал кассету → правда пришла сама');
    add(f.trust, 'Поговорил с Маской на станции → он тебе поверил');
    add(f.script, 'Украл сценарий → у тебя были доказательства');
    add(f.burnt, 'Сжёг сценарий → это тоже было в сценарии');
    const who = ['Тимоха', 'Гусь', 'Николаич', 'Лис'][(f.leak ?? 1) - 1];
    add(f.forgave, `Простил того, кто продал твою историю (${who}) → он вернулся`);
    add(f.expelled, `Прогнал того, кто продал твою историю (${who}) → место пустое`);
    add(f.lure, `Скормил Вольскому неправду (через кого: ${who}) → соперники били не туда`);
    add(f.air, 'Отдал сценарий в новости → судьи стали честными');
    add(f.took && f.crossed, 'Взял аванс и не упал → Вольский допил кофе с самолётиком');
    add(f.keys === 1, 'Не отдал ключи Даниле → в финале он был злым');
    add(f.keys === 2, 'Сделал второй ключ → подвал теперь общий');
    add(f.keys === 3, 'Показал Даниле кассету → он понял про лампу');
    add(f.eveBy === 1, 'Ночь перед финалом → в фургон сел двойник');
    add(f.eveBy === 2, 'Ночь перед финалом → фургон остановила лавочка');
    add(f.eveBy === 3, 'Ночь перед финалом → двор защитил гусь');
    add(f.eveBy === 4, 'Ночь перед финалом → Кирпич вытер руки');
  }
  if (act === 5 && c.act5) {
    const a = c.act5;
    const f = a.flags;
    add(true, `Вечеров клуба взято: ${a.wins} из 4`);
    add(true, a.gifts.length ? `Подарков клуба: ${a.gifts.length} → столько же людей попросили тебя не беспокоить` : 'Не взял у клуба ни одного подарка → никто не ушёл');
    add(did5(a, 'hello') && !a.lost.length && !a.gifts.length, 'Порвал пункт седьмой → клуб забрал подарок, человек вернулся');
    add(f.gala === 1, 'Приём в башне → вышли через кухню с тортом');
    add(f.sign === 1, 'Простил чужую подпись → половину приза возьмёт клуб');
    add(f.sign === 2, 'Оспорил чужую подпись → приз чемпионата весь твой');
    add(f.sign === 3, 'Выставил за дверь того, кто подписал → половину приза возьмёт клуб');
    add(f.name, 'Узнал имя с кассеты: Паша Невесомов');
    add(f.kidBack, 'Снял галстук → Тимоха тебя узнал');
    add(f.wall, 'Твоё имя на стене подвала → со стены не переедешь');
    add(f.roof === 1, 'Сел перед экскаватором → подвал стоит, на взвешивание опоздал');
    add(f.roof === 2, 'Уехал на взвешивание → у подвала сломали стену');
    add(f.roof === 3, 'Подвал отстояли свои → ты успел на взвешивание');
    add(f.lucky, 'Проиграл, но прошёл дальше → башня вела тебя в финал');
    add(f.cub, 'Полуфинал: Вальдеса купили → победа одним ударом и свист восьмидесяти стран');
    add(f.mori, 'Полуфинал: Мори вернул конверт → он встал в твой угол');
    add(f.thai, 'Не выдал Сомчая газетам → он остался с тобой');
    add(f.told === 1, 'Сказал Рексу правду → он попросил бить по-настоящему');
    add(f.told === 2, 'Отдал ведомость в газеты → над Рексом смеялся весь мир');
    add(did5(a, 'ledger') && !f.told, 'Промолчал о ведомости → Рекс ничего не знал');
    add(f.pasha, 'Напомнил Паше про ключ → в ночь перед финалом было тихо');
    add(f.took && f.crossed, 'Взял аванс и не лёг → в строке пятьдесят три клякса');
    add(a.ending === 'sold', 'Лёг в финале чемпионата мира → строка пятьдесят три');
  }
  if (act !== 1 && inTeam(c)) out.push(`Тимоха ${kidFeel(c)}`);
  return out;
}

const did5 = (a: { done: string[] }, id: string) => a.done.includes(id);
function ownLine(c: Career): string[] {
  const o = c.own!;
  const near = o.step >= 3 ? o.hall : o.good;
  if (o.why === 'sis') return [near ? 'Перестал врать Ане → она рядом' : 'Держишь Аню подальше → она молчит'];
  if (o.why === 'dad') return [near ? 'Не прогнал отца → он ходит на твои бои' : 'Не пустил отца обратно → место в зале пустое'];
  return [near ? 'Помог детдому → шестая кровать болеет за тебя' : 'Детдом ждал тебя → не дождался'];
}
