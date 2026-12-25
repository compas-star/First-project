// How often ours beats act 4's Титан (3 rounds) and Маска (5) in real fights, with a silent corner and with
// a player who shouts at the right moment. run.sh finalodds [fights] [seed0]; WHO=mask|titan|kirpich|shatun|<levels above ours, e.g. 0.05>, KG=his extra weight (or ABS=his weight, H=his height, CAP=level cap), GROW=ours' progress to his caps (0..1), ROUNDS, MODE=silent|smart
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim } from '../src/sim';
import { MAP_BY_ID } from '../src/maps';
import { newCareer, rating, toParams } from '../src/career';
import { maskOf } from '../src/act4';
import { titanOf } from '../src/act3';
import { kirpich, shatun } from '../src/act1';
import { heavy, place } from '../src/story';
import { shout, shoutsOf, timely, type ShoutId } from '../src/corner';
const N = Number(process.argv[2] ?? 12), S0 = Number(process.argv[3] ?? 1);
const who = process.env.WHO ?? 'mask', mode = process.env.MODE ?? 'silent';
RAPIER.init().then(() => {
  const t0 = Date.now();
  let kg = 0, done = 0, win = 0, ko = 0, koed = 0, secs = 0, gap = 0, sd = 0;
  for (let i = 0; i < N && Date.now() - t0 < Number(process.env.MS ?? 80000); i++) {
    done++;
    const c = newCareer(), f = c.roster[0], k = process.env.GROW ? Number(process.env.GROW) : [0.6, 0.8, 1][i % 3];
    for (const s of Object.keys(f.stats) as (keyof typeof f.stats)[]) f.stats[s] += (f.caps[s] - f.stats[s]) * k;
    f.energy = 100; f.sat = 100;
    const o = who === 'mask' ? maskOf(c, f) : who === 'titan' ? titanOf(c, f) : who === 'kirpich' ? kirpich(c, f) : who === 'shatun' ? shatun(c, f) : heavy(f, Number(who), 'Соперник', (process.env.STYLE ?? 'boxing') as 'boxing', undefined, Number(process.env.CAP ?? 1));
    if (process.env.KG) o.weight = f.weight + Number(process.env.KG);
    if (process.env.ABS) o.weight = Number(process.env.ABS);
    if (process.env.H) o.height = Number(process.env.H);
    gap += rating(o) - rating(f);
    kg += o.weight - f.weight;
    const sim = new Sim(toParams(f, 0), toParams(o, 1), S0 * 1000 + i, MAP_BY_ID.cage, place('cage', Number(process.env.ROUNDS ?? (who === 'mask' ? 5 : 3))).rules);
    while (!sim.winner && !sim.draw && sim.t < 420) {
      if (sim.betweenRounds) sim.nextRound();
      const a = sim.fighters[0];
      if (mode === 'smart' && sim.t > a.shoutNextW) {
        const ids = shoutsOf(a), id = (['finish', 'back', 'legs', 'body', 'push'] as ShoutId[]).find((x) => ids.includes(x) && timely(a, x));
        if (id && shout(sim, a, id)) sd++;
      }
      sim.step(sim.stepSize());
      sim.events.length = 0;
    }
    const [a] = sim.fighters;
    const won = sim.winner === a, pts = !!sim.winner && sim.winner.enemy.koReason.startsWith('решение');
    win += sim.winner ? +won : 0.5;
    if (sim.winner && !pts) won ? ko++ : koed++;
    secs += sim.t;
    sim.dispose();
  }
  console.log(JSON.stringify({ who, mode, n: done, win, ko, koed, kg: Math.round(kg / done), gap: +(gap / done).toFixed(1), secs: Math.round(secs / done), shouts: +(sd / done).toFixed(1) }));
});
