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
  breath: { name: 'Отдышаться', desc: 'Дыхания хватит на раунд. Голову и ноги не лечит', said: 'продышался' },
  ice: { name: 'Лёд и полотенце', desc: 'Проходит голова, меньше болят ноги. Сил чуть меньше', said: 'голова ясная' },
  fire: { name: 'Разозлить', desc: 'Бьёт сильнее и чаще. Быстрее устанет, хуже защита', said: 'сейчас я его' },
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
    breath: me.wind * 0.8 + me.body * 0.4,
    ice: me.head * 1.1 + me.legs * 0.8,
    fire: 0.25 + 0.5 * (he.wind - me.wind) - me.head * 0.5,
    tip: spot ? 0.15 + he[spot] * 0.8 : 0,
  };
  const id = (Object.keys(score) as RestId[]).sort((a, b) => score[b] - score[a])[0];
  return { id, spot };
}

/** His parameters before the first break: every choice lasts one round. */
const BASE = new WeakMap<Fighter, Partial<FighterParams>>();

/** The bell for the new round has rung (Sim.nextRound): what the corner did for him. */
export function applyRest(sim: Sim, f: Fighter, id: RestId | null, spot?: Spot, right = false, o: RestOpts = {}): void {
  const p = f.p;
  const was = BASE.get(f) ?? { strength: p.strength, cardio: p.cardio, skill: p.skill, aggression: p.aggression, roundPlan: p.roundPlan };
  BASE.set(f, was);
  Object.assign(p, was);
  const has = (t: string) => !!o.traits?.includes(t);
  if (id === 'breath') {
    p.cardio = (p.cardio ?? 1) * (has('lazy') ? 1.3 : 1.22);
    f.wear *= 0.6;
    f.bodyHurt *= 0.7;
    f.stamina = 1 - 0.5 * f.bodyHurt - 0.35 * f.wear;
  } else if (id === 'ice') {
    const k = o.cutman ? 0.45 : 0.6;
    f.daze *= 0.3;
    f.trauma *= k;
    f.limbDmg.lLeg *= k + 0.1;
    f.limbDmg.rLeg *= k + 0.1;
    f.stamina -= 0.08;
  } else if (id === 'fire') {
    p.strength *= has('hothead') ? 1.16 : 1.1;
    p.aggression = Math.min(1, p.aggression + 0.2);
    p.skill *= has('hothead') ? 0.9 : 0.95;
    p.cardio = (p.cardio ?? 1) * 0.85;
  } else if (id === 'tip' && spot) {
    p.strength *= right ? (has('loyal') ? 1.18 : 1.14) : 0.94;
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
