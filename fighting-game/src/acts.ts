// The main story's acts behind one face: the UI asks here and gets act 2 once it runs,
// act 1 before that.
import { save, type Career, type CareerFighter, type FightResult } from './career';
import { act1Card, act1Film, act1Seen, act1Choose, act1FightDone, act1Goal, act1Check, ensureAct1, type A1Fight, type Act1Card } from './act1';
import { act2Active, act2Card, act2Film, act2Seen, act2Choose, act2FightDone, act2Goal, act2Check } from './act2';
import { act3Active, act3Card, act3Film, act3Seen, act3Choose, act3FightDone, act3Goal, act3Check, act3Buttons, act3Sides } from './act3';
import { act4Active, act4Card, act4Film, act4Seen, act4Choose, act4FightDone, act4Goal, act4Check, act4Buttons } from './act4';
import { act5Active, act5Card, act5Film, act5Seen, act5Choose, act5FightDone, act5Goal, act5Check, act5Buttons } from './act5';
import { memeCard, memeFilm, memeSeen, memeChoose, memeFightDone, memeSides } from './memes';
import { ambushFight, cup, cupNight, nightDay } from './clubs';
import { main } from './story';
import { PLAYS, playOpts, playStep, playText } from './play';
import { kidNotes } from './memory';
import type { SceneSpec } from './cutscenes';

/** Opens what is due in the running act (and starts act 2 once act 1 is closed). */
export function actCheck(c: Career): string[] {
  ensureAct1(c);
  // Old saves: what Тимоха can remember is read from the flags once, before new choices add to it.
  kidNotes(c);
  const out = act1Check(c);
  out.push(...act2Check(c));
  out.push(...act3Check(c));
  out.push(...act4Check(c));
  out.push(...act5Check(c));
  return out;
}

const storyActCard = (c: Career): Act1Card | null => (act5Active(c) ? act5Card(c) : act4Active(c) ? act4Card(c) : act3Active(c) ? act3Card(c) : act2Active(c) ? act2Card(c) : act1Card(c));
/** The side quest's card shows only while the story has nothing to say (one being played goes on). */
const memeOn = (c: Career): boolean => !!c.memes?.pending && (c.play?.card === c.memes.pending || !storyActCard(c));
const baseCard = (c: Career): Act1Card | null => (memeOn(c) ? memeCard(c) : storyActCard(c));

/** «Дела в городе»: act 3's side lines and the silly quests. */
export function sideList(c: Career): { id: string; label: string; no: string | null }[] {
  const busy = storyActCard(c) || c.memes?.pending ? 'сначала разберись с сюжетом' : null;
  return [...act3Sides(c), ...memeSides(c).map((x) => ({ ...x, no: x.no ?? busy }))];
}
export function actCard(c: Career): Act1Card | null {
  const card = baseCard(c);
  if (!card) return null;
  const s = c.play;
  // A scene being played: the card shows its step and cannot be left.
  if (s && s.card === card.id && PLAYS[s.id]?.nodes[s.node]) {
    const p = PLAYS[s.id];
    return {
      ...card, text: playText(c, s), film: false, watched: true, forced: true, sum: undefined, opts: playOpts(c, s, main(c)),
      play: { key: `${s.id}:${s.node}`, say: s.say, mood: p.kind === 'talk' ? 2 + s.score : undefined, slips: p.kind === 'rush' || p.kind === 'sneak' ? s.slips : undefined, time: p.time, step: s.node + 1, steps: p.nodes.length },
    };
  }
  return { ...card, opts: card.opts.filter((o) => !o.hidden) };
}
export const actFilm = (c: Career): SceneSpec | null => (memeOn(c) ? memeFilm(c) : act5Active(c) ? act5Film(c) : act4Active(c) ? act4Film(c) : act3Active(c) ? act3Film(c) : act2Active(c) ? act2Film(c) : act1Film(c));
export const actSeen = (c: Career): void => (memeOn(c) ? memeSeen(c) : act5Active(c) ? act5Seen(c) : act4Active(c) ? act4Seen(c) : act3Active(c) ? act3Seen(c) : act2Active(c) ? act2Seen(c) : act1Seen(c));

export function actChoose(c: Career, opt: string): { lines: string[]; fight?: A1Fight; scene?: SceneSpec } {
  kidNotes(c);
  const silly = memeOn(c);
  const card = baseCard(c);
  const s = c.play;
  if (s && card && s.card === card.id && PLAYS[s.id]?.nodes[s.node]) {
    const end = playStep(c, s, main(c), opt);
    if (!end) {
      save(c);
      return { lines: [] };
    }
    c.play = undefined;
    const r = actChoose(c, end);
    return s.say ? { ...r, lines: [s.say, ...r.lines] } : r;
  }
  c.play = undefined;
  const o = card?.opts.find((x) => x.id === opt);
  if (card && o?.play && !o.no) {
    c.play = { id: o.play, card: card.id, node: 0, score: PLAYS[o.play].start?.(c) ?? 0, slips: 0 };
    save(c);
    return { lines: [] };
  }
  if (silly) return memeChoose(c, opt);
  if (act5Active(c)) return act5Choose(c, opt);
  if (act4Active(c)) {
    const r = act4Choose(c, opt);
    // Closing act 4's last card starts act 5.
    if (act5Check(c).length) save(c);
    return r;
  }
  if (act3Active(c)) {
    const r = act3Choose(c, opt);
    // Closing act 3's last card starts act 4.
    if (act4Check(c).length) save(c);
    return r;
  }
  if (act2Active(c)) {
    const r = act2Choose(c, opt);
    // Closing act 2's last card starts act 3.
    if (act3Check(c).length) save(c);
    return r;
  }
  const r = act1Choose(c, opt);
  // Closing act 1's last card starts act 2.
  if (act2Check(c).length) save(c);
  return r;
}

export function actFightDone(c: Career, f: CareerFighter, fight: A1Fight, r: FightResult): { lines: string[]; scene?: SceneSpec; robbed?: boolean } {
  if (fight.meme) return memeFightDone(c, f, fight, r);
  return act5Active(c) ? act5FightDone(c, f, fight, r) : act4Active(c) ? act4FightDone(c, f, fight, r) : act3Active(c) ? act3FightDone(c, f, fight, r) : act2Active(c) ? act2FightDone(c, f, fight, r) : act1FightDone(c, f, fight, r);
}

type Goal = { text: string; debt: number; left: number; fee?: number; btns?: { id: string; label: string; no: string | null }[] };
/** The goal card; from act 2 on it also has the way to the side stories. */
export function actGoal(c: Career): Goal | null {
  const g = mainGoal(c);
  if (!g) return null;
  const side = sideList(c);
  const btns = (g.btns ?? []).filter((x) => x.id !== 'sides');
  if (side.length) btns.push({ id: 'sides', label: `📌 Дела в городе (${side.filter((x) => !x.no).length})`, no: null });
  return { ...g, btns };
}

function mainGoal(c: Career): { text: string; debt: number; left: number; fee?: number; btns?: { id: string; label: string; no: string | null }[] } | null {
  if (act5Active(c)) {
    const g = act5Goal(c);
    return g && { ...g, btns: act5Buttons(c) };
  }
  if (act4Active(c)) {
    const g = act4Goal(c);
    return g && { ...g, btns: act4Buttons(c) };
  }
  if (act3Active(c)) {
    const g = act3Goal(c);
    return g && { ...g, btns: act3Buttons(c) };
  }
  if (act2Active(c)) return act2Goal(c);
  if (c.act5?.ending) return { text: c.act5.ending === 'world' ? 'Чемпион мира. Защищай пояс' : 'История рассказана. Дальше — мировой титул', debt: 0, left: -1 };
  if (c.act4?.ending) return { text: 'Дальше — мировой титул. Сюжет ещё продолжится', debt: 0, left: -1 };
  const g = act1Goal(c);
  if (g || c.act2 || !c.act1?.ending) return g;
  // Between the acts: the cup is the way on.
  const cp = cup(c);
  const r = cupNight(c, cp);
  return { text: cp.ours ? 'Выиграть Кубок «Подковы»' : 'Записаться на Кубок «Подковы» и выиграть его', debt: 0, left: r < 0 ? 0 : nightDay(cp, r) - c.day };
}

/** Something the story will not let him walk past: a fight at the door, a tournament bout. */
export function forcedNow(c: Career): { kind: 'card' | 'ambush'; title: string } | null {
  const amb = ambushFight(c);
  if (amb) return { kind: 'ambush', title: `У подъезда ждёт ${amb.opp.name}` };
  const card = actCard(c);
  if (card?.forced) return { kind: 'card', title: card.title };
  return null;
}
