// Does the corner help? run.sh shouts [fights] [seed0]: equal career men, red's corner is
// silent / shouts at the right moment / shouts at random; red's wins and wind. MODE picks one.
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim } from '../src/sim';
import { MAP_BY_ID } from '../src/maps';
import { makeFighter, toParams, WCLASSES, TIERS } from '../src/career';
import { shout, shoutsOf, timely, type ShoutId } from '../src/corner';
const N = Number(process.argv[2] ?? 20), S0 = Number(process.argv[3] ?? 1);
// back / finish / legs / push: only that shout, at its moment; all*: always when possible.
function pick(sim: Sim, mode: string): ShoutId | null {
  const f = sim.fighters[0];
  if (mode === 'random') return shoutsOf(f)[Math.floor(Math.random() * 4)];
  if (mode.startsWith('all')) return mode.slice(3) as ShoutId;
  const id = smart(sim);
  return mode === 'smart' || id === mode ? id : null;
}
// The buttons a player would press: whatever fits the moment, the most urgent first.
function smart(sim: Sim): ShoutId | null {
  const f = sim.fighters[0];
  const ids = shoutsOf(f);
  return (['finish', 'back', 'legs', 'body', 'push'] as ShoutId[]).find((id) => ids.includes(id) && timely(f, id)) ?? null;
}
RAPIER.init().then(() => {
  // A label after a colon only tells parallel runs apart.
  for (const full of (process.env.MODE ?? 'silent,smart,random').split(',')) {
    const mode = full.split(':')[0];
    let given = 0, taken = 0, win = 0, n = 0, said = 0, heard = 0, secs = 0, ko = 0;
    for (let i = 0; i < N; i++) {
      const lvl = 0.25 + 0.1 * (i % 4);
      const a = makeFighter(lvl, 0.6, WCLASSES[1]);
      const b = { ...structuredClone(a), id: 'x', name: 'Другой' };
      b.discipline = a.discipline;
      const sim = new Sim(toParams(a, 0), toParams(b, 1), S0 * 1000 + i, MAP_BY_ID.ring, TIERS[1].rules);
      while (!sim.winner && !sim.draw && sim.t < 200) {
        if (sim.betweenRounds) sim.nextRound();
        const f = sim.fighters[0];
        if (mode !== 'silent' && sim.t > f.shoutNextW) {
          const id = pick(sim, mode);
          if (id) { const r = shout(sim, f, id); if (r) { said++; if (r.ok) heard++; } }
        }
        sim.step(sim.stepSize());
        for (const ev of sim.events) if (ev.type === 'hit') ev.target.team === 0 ? (taken += ev.dmg) : (given += ev.dmg);
        sim.events.length = 0;
      }
      n++; secs += sim.t;
      const [f, e] = sim.fighters;
      win += sim.winner ? (sim.winner === f ? 1 : 0) : 0.5;
      if (sim.winner && !sim.winner.enemy.koReason.startsWith('решение')) ko++;
      sim.dispose();
    }
    console.log(`${mode}: red wins ${win}/${n} damage share ${(100 * given / (given + taken)).toFixed(0)}% said ${(said / n).toFixed(1)} heard ${heard}/${said} ko ${ko} secs ${(secs / n).toFixed(0)}`);
  }
});
