import * as THREE from 'three';
import type { Fighter, Sim } from './sim';
import type { FighterParams } from './config';

// The minute between rounds: the player in the corner picks one thing to do for his man.
// The fight itself is not touched (user's condition): a choice only mends his condition or
// moves his ordinary parameters for the coming round, like the preparation before a fight.
// The other corner works too. Which choice is right depends on how the round went;
// tools/rest.ts measures that reading it pays and guessing does not.

export type RestId = 'breath' | 'ice' | 'fire' | 'tip';
export type Spot = 'legs' | 'body' | 'head';

export interface RestOpts {
  /** Тимоха is his cutman: ice works better. */
  cutman?: boolean;
  traits?: string[];
}

export const RESTS: Record<RestId, { name: string; desc: string; said: string }> = {
  breath: { name: 'Отдышаться', desc: 'Выдохся — вернёт силы. Свежему почти без пользы', said: 'продышался' },
  ice: { name: 'Лёд и полотенце', desc: 'Лечит голову и ноги. Целому не нужно', said: 'голова ясная' },
  fire: { name: 'Разозлить', desc: 'Бьёт сильнее. Годится свежему: усталый выдохнется, битый откроется', said: 'сейчас я его' },
  tip: { name: 'Подсказать, куда бить', desc: 'Угадал слабое место — удары тяжелее. Не угадал — раунд насмарку', said: 'понял, туда и бью' },
};

export const SPOTS: Record<Spot, { name: string; plan: string }> = {
  legs: { name: 'По ногам', plan: 'legs' },
  body: { name: 'По корпусу', plan: 'body' },
  head: { name: 'В голову', plan: 'pressure' },
};

/** How battered he is, 0..1: what both corners look at. */
export function shape(f: Fighter): Record<Spot | 'wind', number> {
  const c = (x: number) => THREE.MathUtils.clamp(x, 0, 1);
  return {
    head: c(f.trauma * 1.3 + f.daze * 0.4),
    body: c(f.bodyHurt * 1.4),
    legs: c(Math.max(f.lame('lLeg'), f.lame('rLeg'))),
    wind: c(1 - f.stamina),
  };
}

/** The other man's weak spot, if he has one worth going for. */
export function weakSpot(e: Fighter): Spot | null {
  const s = shape(e);
  const best = (['head', 'body', 'legs'] as Spot[]).sort((a, b) => s[b] - s[a])[0];
  return s[best] > 0.2 ? best : null;
}
/** A tip is right if that spot is (nearly) the worst of the three. */
export function spotRight(e: Fighter, spot: Spot): boolean {
  const s = shape(e);
  const w = weakSpot(e);
  return !!w && s[spot] > 0.2 && s[spot] >= s[w] - 0.08;
}

/** What the player sees of the other man from the corner: signs, not numbers. */
export function looks(e: Fighter): string[] {
  const s = shape(e);
  return [
    s.head > 0.2 ? 'взгляд мутный' : '',
    s.body > 0.2 ? 'держится за рёбра' : '',
    s.legs > 0.2 ? 'прихрамывает' : '',
    s.wind > 0.55 ? 'тяжело дышит' : '',
  ].filter(Boolean);
}

/** What a good corner would do now. */
export function bestRest(f: Fighter): { id: RestId; spot?: Spot } {
  const me = shape(f);
  const he = shape(f.enemy);
  const spot = weakSpot(f.enemy) ?? undefined;
  const score: Record<RestId, number> = {
    breath: me.wind * 1.1 - 0.35 + me.body * 0.1,
    ice: me.head * 0.9 + me.legs * 0.8,
    fire: 0.6 - me.wind * 0.8 - me.head * 0.6,
    tip: spot ? 0.12 + he[spot] * 0.5 : 0,
  };
  const id = (Object.keys(score) as RestId[]).sort((a, b) => score[b] - score[a])[0];
  return { id, spot };
}

/** His parameters before the first break: every choice lasts one round. */
const BASE = new WeakMap<Fighter, Partial<FighterParams>>();

/**
 * The bell for the new round has rung (Sim.nextRound): what the corner did for him. How much it gives depends
 * on his shape at the end of the last round (`me`), the other man's for a tip (`he`): the bars the player saw.
 */
export type Shape = ReturnType<typeof shape>;
export function applyRest(sim: Sim, f: Fighter, id: RestId | null, me: Shape, he: Shape, spot?: Spot, right = false, o: RestOpts = {}): void {
  const p = f.p;
  const was = BASE.get(f) ?? { strength: p.strength, cardio: p.cardio, skill: p.skill, aggression: p.aggression, bodySpeed: p.bodySpeed, roundPlan: p.roundPlan };
  BASE.set(f, was);
  Object.assign(p, was);
  const has = (t: string) => !!o.traits?.includes(t);
  const tired = Math.max(0, me.wind - 0.3);
  if (id === 'breath') {
    p.cardio = (p.cardio ?? 1) * (1 + (has('lazy') ? 0.4 : 0.3) * tired);
    f.wear *= 1 - 0.7 * tired;
    f.bodyHurt *= 1 - 0.5 * tired;
    f.stamina = 1 - 0.5 * f.bodyHurt - 0.35 * f.wear;
  } else if (id === 'ice') {
    const k = o.cutman ? 1.4 : 1;
    f.daze *= 0.3;
    f.trauma *= 1 - 0.5 * k;
    f.limbDmg.lLeg *= 1 - 0.5 * k;
    f.limbDmg.rLeg *= 1 - 0.5 * k;
    p.bodySpeed *= 1 + k * (0.1 * me.head + 0.08 * me.legs);
    p.skill *= 1 + 0.2 * k * me.head;
    f.stamina -= 0.05;
  } else if (id === 'fire') {
    p.strength *= has('hothead') ? 1.36 : 1.26;
    p.aggression = Math.min(1, p.aggression + 0.08);
    p.skill *= 1 - (has('hothead') ? 0.4 : 0.25) * me.head;
    p.cardio = (p.cardio ?? 1) * (1.05 - 0.4 * tired);
  } else if (id === 'tip' && spot) {
    p.strength *= right ? 1.16 + (has('loyal') ? 0.75 : 0.6) * he[spot] : 0.85;
    const plan = [...(p.roundPlan ?? [])];
    while (plan.length < sim.round) plan.push('auto');
    plan[sim.round - 1] = SPOTS[spot].plan;
    p.roundPlan = plan;
  }
}

/** The other corner: sensible more often than not. */
export function rivalRest(sim: Sim, f: Fighter): { id: RestId; spot?: Spot } {
  if (sim.rng() < 0.6) return bestRest(f);
  const id = (Object.keys(RESTS) as RestId[])[Math.floor(sim.rng() * 4)];
  return { id, spot: (['legs', 'body', 'head'] as Spot[])[Math.floor(sim.rng() * 3)] };
}
