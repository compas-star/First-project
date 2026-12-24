import type { CareerFighter } from './career';
import { shoutsOf, timely, type ShoutId } from './corner';
import type { Fighter, Sim } from './sim';
import { heavy } from './story';

// The first minute of the game (user: a quick start for newcomers): no menus, one fight in the
// alley with our man of the career, the player in his corner. The fight stops at the first good
// moment for each of three shouts and waits for that button; then the career starts.
// The screens are in main.ts (`first`); tools/first.ts plays the fight headless.

/** The man in the alley: about ours, but already out of breath. */
export function firstOpponent(me: CareerFighter): CareerFighter {
  return heavy(me, -0.02, 'Вася Кабан', 'street', 'gopnik');
}

/** Vasya ran after ours for two blocks: that is what makes the first shout a right one. */
export function firstSetup(sim: Sim): void {
  const [f, e] = sim.fighters;
  e.stamina = 0.6;
  // Two beginners would poke at each other for two minutes: here blows count for more.
  f.p.strength *= 1.6;
  f.p.skill = Math.min(1, f.p.skill + 0.25);
  f.p.aggression = Math.max(f.p.aggression, 0.75);
}

/** Every step: Vasya fades, so that «Добивай!» comes by ~20 s and a knockout within a minute. */
export function firstTick(sim: Sim): void {
  const e = sim.fighters[1];
  if (sim.winner) return;
  e.trauma = Math.max(e.trauma, sim.t < 9 ? 0 : sim.t < 32 ? 0.35 : 0.75);
  if (sim.t > 18) e.stamina = Math.min(e.stamina, 0.18);
}

const TEXT: Partial<Record<ShoutId, string>> = {
  push: 'Соперник запыхался, а твой свежий. Жми «Дави!»',
  finish: 'Соперник поплыл! Жми «Добивай!»',
  back: 'Твоему тяжело. Жми «Назад!», пусть отдышится',
};

export const lessonText = (id: ShoutId) => TEXT[id]!;

/** The shout to teach right now, if its moment has come and it was not taught yet. */
export function lesson(sim: Sim, f: Fighter, seen: Set<ShoutId>): ShoutId | null {
  if (sim.winner || f.out || sim.t < 2 || sim.t < f.shoutNextW || f.enemy.state === 'down' || f.state !== 'ok') return null;
  // The first one is always «Дави!»: the simplest to understand.
  const order: ShoutId[] = seen.has('push') ? ['finish', 'back'] : ['push'];
  return order.find((id) => !seen.has(id) && shoutsOf(f).includes(id) && timely(f, id)) ?? null;
}
