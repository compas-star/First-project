// Weak gravity: how high and how long a knocked man flies, and whether everyone gets up. run.sh weak [fights] [gravity]
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim } from '../src/sim';
import { MAP_BY_ID, type MapId } from '../src/maps';
import { makeFighter, toParams, WCLASSES } from '../src/career';
const N = Number(process.argv[2] ?? 6), g = process.argv[3] === undefined ? undefined : Number(process.argv[3]);
RAPIER.init().then(() => {
  const t0 = Date.now();
  let falls = 0, top = 0, out = 0, fast = 0, ends = 0, longest = 0, n = 0, secs = 0;
  for (let i = 0; i < N && Date.now() - t0 < 50000; i++) {
    n++;
    const a = makeFighter(0.5, 0.6, WCLASSES[1]), b = makeFighter(0.5, 0.6, WCLASSES[1]);
    const sim = new Sim(toParams(a, 0), toParams(b, 1), 100 + i, MAP_BY_ID[(process.env.MAP ?? 'roof') as MapId], { roundLen: 0, rounds: 0, tough: 1.4, standing: true, gravity: g });
    const down = [0, 0];
    while (!sim.winner && !sim.draw && sim.t < 130) {
      const h = sim.stepSize();
      sim.step(h);
      sim.events.length = 0;
      sim.fighters.forEach((f, k) => {
        const y = f.rag.pelvis.body.translation().y;
        if (f.state === 'down') { if (!down[k]) falls++; down[k] += h; top = Math.max(top, y); longest = Math.max(longest, down[k]); } else down[k] = 0;
        for (const p of f.rag.parts) { const v = p.body.linvel(); fast = Math.max(fast, Math.hypot(v.x, v.y, v.z)); }
        if (!Number.isFinite(y)) throw new Error('blew up');
      });
    }
    secs += sim.t;
    if (sim.winner) { ends++; if (/упал|выпал|за край/.test(sim.winner.enemy.koReason)) out++; }
    sim.dispose();
  }
  console.log({ g, n, falls, top: top.toFixed(2), longest: longest.toFixed(1), fastest: fast.toFixed(0), ends, out, secs: Math.round(secs / n) });
});
