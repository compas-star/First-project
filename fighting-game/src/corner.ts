import { planMoves, type PlanId } from './brain';
import type { Fighter, Sim } from './sim';
import { MOVES } from './moves';

// The player's voice from the corner during a fight: a few shouts, one at a time, with a
// pause between them. He does not have to hear: that depends on his technique (discipline),
// his wind, how shaken he is and his character (FighterParams.obey, set in life.ts). The
// moment decides (`timely`): a shout in time makes his blows heavier (or brings the breath and
// the head back quicker), one out of time costs wind and leaves him open. Measured by
// tools/shouts.ts: shouting at random must not pay, reading the fight must.

export type ShoutId = 'push' | 'back' | 'legs' | 'body' | 'finish';

export const SHOUTS: Record<ShoutId, { label: string; plan: PlanId; secs: number; yes: string }> = {
  push: { label: 'Дави!', plan: 'pressure', secs: 7, yes: 'понял, давлю' },
  back: { label: 'Назад!', plan: 'outbox', secs: 6, yes: 'отхожу, дышу' },
  legs: { label: 'По ногам!', plan: 'legs', secs: 8, yes: 'понял, по ногам' },
  body: { label: 'По корпусу!', plan: 'body', secs: 8, yes: 'понял, по корпусу' },
  finish: { label: 'Добивай!', plan: 'finish', secs: 5, yes: 'добиваю!' },
};

/** He did it, but the moment was wrong. */
const LATE: Record<ShoutId, string> = {
  push: 'давлю, но открылся',
  back: 'отошёл, а силы ещё были',
  legs: 'пошёл по ногам, но открылся',
  body: 'пошёл по корпусу, но открылся',
  finish: 'пошёл, но рано',
};

/** World seconds before he can be told something else. */
export const SHOUT_PAUSE = 8;

export interface Shout {
  id: ShoutId;
  untilW: number;
  /** The right moment for it (see timely). */
  good: boolean;
}

/** The four buttons for this man: legs for one who kicks, the body for one who does not. */
export function shoutsOf(f: Fighter): ShoutId[] {
  const low = planMoves('legs')!;
  const kicks = MOVES.some((m) => low.includes(m.id) && f.canUse(m) && f.weightOf(m) > 0);
  return ['push', 'back', kicks ? 'legs' : 'body', 'finish'];
}

/** The shout he is following now, if any. A shaken man can only be called back. */
export function heeding(f: Fighter, t: number): ShoutId | null {
  return f.shout && t < f.shout.untilW && (!f.dazed || f.shout.id === 'back') ? f.shout.id : null;
}

/** The chance that he hears and does it, 0..1. */
export function hearChance(f: Fighter, id: ShoutId): number {
  if (f.out || f.state === 'ko') return 0;
  let p = 0.66 + 0.28 * f.tech + (f.p.obey?.all ?? 0) + (f.p.obey?.[id] ?? 0);
  p -= 0.75 * f.daze;
  // Tired: hard to be sent forward, easy to be called back.
  p += (id === 'back' ? 0.15 : id === 'push' || id === 'finish' ? -0.3 : -0.15) * f.fatigue;
  return Math.min(0.97, Math.max(0.08, p));
}

/** Can the other man be finished now: shaken, or out of breath. */
export const ripe = (e: Fighter) => e.dazed || e.daze > 0.3 || e.stamina < 0.2 || e.state === 'down';

/** Is it the moment for this shout. */
export function timely(f: Fighter, id: ShoutId): boolean {
  const e = f.enemy;
  switch (id) {
    case 'finish':
      return ripe(e) && f.stamina > 0.25;
    case 'back':
      return f.stamina < 0.4 || f.daze > 0.25;
    case 'push':
      return f.stamina > 0.45 && f.stamina > e.stamina + 0.1 && f.daze < 0.2;
    case 'legs':
      return f.stamina > 0.35 && Math.max(e.lame('lLeg'), e.lame('rLeg')) > 0.05;
    case 'body':
      return f.stamina > 0.35 && (e.bodyHurt > 0.12 || e.stamina < 0.5);
  }
}

/** What the shout does to the blows he lands and to those he takes. */
export function hitK(f: Fighter, t: number): number {
  const id = heeding(f, t);
  if (!id || id === 'back' || !f.shout!.good) return 1;
  return id === 'finish' ? 1.6 : 1.35;
}
export function openK(f: Fighter, t: number): number {
  const id = heeding(f, t);
  if (!id || f.shout!.good) return 1;
  return id === 'finish' ? 1.35 : id === 'back' ? 1 : 1.2;
}

/** Shouts to the fighter. `why` tells the player what came of it. `sure`: he hears for certain (the first lesson). */
export function shout(sim: Sim, f: Fighter, id: ShoutId, sure = false): { ok: boolean; why: string } | null {
  if (sim.winner || sim.draw || sim.betweenRounds || f.out || sim.t < f.shoutNextW) return null;
  f.shoutNextW = sim.t + SHOUT_PAUSE;
  if (!sure && sim.rng() >= hearChance(f, id)) {
    const hot = (f.p.obey?.[id] ?? 0) < -0.1;
    const why = f.daze > 0.3 ? 'поплыл, не слышит' : hot ? 'завёлся, не слушает' : f.fatigue > 0.5 && id !== 'back' ? 'нет сил' : 'не расслышал';
    f.say(why);
    return { ok: false, why };
  }
  const s = SHOUTS[id];
  const good = timely(f, id);
  f.shout = { id, untilW: sim.t + s.secs, good };
  f.plan = s.plan;
  f.ordered = s.plan;
  f.nextPlanW = sim.t;
  if (id === 'push') f.initiativeW = Math.min(f.initiativeW, sim.t + 0.4 / f.mind);
  if (id === 'finish') {
    f.initiativeW = sim.t;
    f.stamina = Math.max(0, f.stamina - (good ? 0.03 : 0.12) / f.cardio);
  }
  // Backing off for nothing hands the other man the initiative.
  if (id === 'back' && !good) f.enemy.initiativeW = Math.min(f.enemy.initiativeW, sim.t);
  if (id === 'back') {
    f.script = null;
    f.comboLeft = 0;
  }
  f.say(s.yes);
  return { ok: true, why: good ? s.yes : LATE[id] };
}
