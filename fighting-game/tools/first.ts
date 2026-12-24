// The newcomer's first fight: run.sh first [fights] [seed0]. Obeys the lessons, else silent.
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim, QUICK } from '../src/sim';
import { MAP_BY_ID } from '../src/maps';
import { newCareer, toParams } from '../src/career';
import { shout, type ShoutId } from '../src/corner';
import { firstOpponent, firstSetup, firstTick, lesson } from '../src/first';
const N = Number(process.argv[2] ?? 20), S0 = Number(process.argv[3] ?? 1);
RAPIER.init().then(() => {
  let win = 0, out = 0; const secs: number[] = [], got: Record<string, number> = {}, at: Record<string, number> = {};
  for (let i = 0; i < N; i++) {
    const me = newCareer().roster[0];
    const sim = new Sim(toParams(me, 0), toParams(firstOpponent(me), 1), S0 * 1000 + i, MAP_BY_ID.alley, QUICK);
    firstSetup(sim);
    const seen = new Set<ShoutId>();
    while (!sim.winner && sim.t < 200) {
      firstTick(sim);
      const id = lesson(sim, sim.fighters[0], seen);
      if (id) { seen.add(id); shout(sim, sim.fighters[0], id, true); got[id] = (got[id] ?? 0) + 1; at[id] = (at[id] ?? 0) + sim.t; }
      sim.step(sim.stepSize()); sim.events.length = 0;
    }
    if (sim.winner === sim.fighters[0]) win++;
    if (sim.retreat) out++; secs.push(sim.t); sim.dispose();
  }
  secs.sort((a, b) => a - b);
  console.log(`won ${win}/${N}, by time ${out}, secs min ${secs[0].toFixed(0)} median ${secs[N >> 1].toFixed(0)} max ${secs[N - 1].toFixed(0)};`, Object.keys(got).map((k) => `${k} ${got[k]} (at ${(at[k] / got[k]).toFixed(0)} s)`).join(', '));
});
