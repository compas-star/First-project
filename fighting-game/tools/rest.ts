// Does the corner between rounds matter? run.sh rest [fights] [seed0], MODE=none,random,smart,breath,ice,fire,tip,bad (a wrong tip)
// (a label after ':' tells parallel runs apart). Equal career men; the other corner works as in the game.
// Every fight starts at the first break, both men battered at random (a real first round ends more than half
// of the fights), then ROUNDS-1 (1) rounds are fought. 'dealt' = our share of the damage, steadier than wins.
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim } from '../src/sim';
import { MAP_BY_ID } from '../src/maps';
import { makeFighter, toParams, WCLASSES, TIERS } from '../src/career';
import { applyRest, bestRest, rivalRest, spotRight, shape, weakSpot, type RestId, type Spot } from '../src/rest';
const N = Number(process.argv[2] ?? 20), S0 = Number(process.argv[3] ?? 1);
const IDS: RestId[] = ['breath', 'ice', 'fire', 'tip'], SP: Spot[] = ['legs', 'body', 'head'];
// The same men and the same first round for every mode (Math.random is seeded per fight), so the modes
// differ only by the corner; a fight over before the first break is the same for all and not counted.
const seeded = (n: number) => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const MODES = (process.env.MODE ?? 'none,random,smart').split(',');
const T = Object.fromEntries(MODES.map((m) => [m, { win: 0, share: 0, breaks: 0, picks: {} as Record<string, number>, sh: { head: 0, body: 0, legs: 0, wind: 0 } }]));
RAPIER.init().then(() => {
  let n = 0;
  for (let i = 0; i < N; i++) {
    let had = true;
    // EACH=1: the state of both men at the break and what every choice led to, one line a fight.
    const row: Record<string, unknown> = {};
    for (const mode of MODES) {
      if (!had) break;
      had = false;
      const t = T[mode];
      Math.random = seeded(S0 * 1000 + i);
      const a = makeFighter(0.25 + 0.1 * (i % 4), 0.6, WCLASSES[1]);
      const b = { ...structuredClone(a), id: 'x', name: 'Другой' };
      const sim = new Sim(toParams(a, 0), toParams(b, 1), S0 * 1000 + i, MAP_BY_ID.ring, { ...TIERS[1].rules, rounds: Number(process.env.ROUNDS ?? 2) });
      const [f, e] = sim.fighters;
      for (const m of [f, e]) {
        const h = Math.random();
        m.wear = 0.05 + 0.2 * Math.random();
        m.trauma = 0.5 * h * Math.random();
        m.daze = 0.6 * h * Math.random();
        m.bodyHurt = 0.6 * Math.random() ** 2;
        m.limbDmg.lLeg = m.legLimit * 0.9 * Math.random() ** 2;
        m.stamina = 0.1 + 0.7 * Math.random();
      }
      sim.betweenRounds = true;
      let us = 0, them = 0;
      const hurt = sim.hurt.bind(sim);
      sim.hurt = (d, m, z, dmg, bl, seen) => { if (!bl) d === f ? (them += dmg) : (us += dmg); hurt(d, m, z, dmg, bl, seen); };
      while (!sim.winner && !sim.draw && sim.t < 400) {
        if (sim.betweenRounds) {
          had = true; t.breaks++;
          row.me ??= { ...shape(f), wear: f.wear }; row.he ??= { ...shape(e), wear: e.wear }; row.weak ??= weakSpot(e);
          const s = shape(f); for (const k of Object.keys(t.sh) as (keyof typeof t.sh)[]) t.sh[k] += s[k];
          const c = mode === 'none' ? null : mode === 'smart' ? bestRest(f) : { id: mode === 'random' ? IDS[Math.floor(Math.random() * 4)] : mode === 'bad' ? 'tip' : (mode as RestId), spot: mode === 'tip' ? weakSpot(e) ?? 'head' : mode === 'bad' ? SP.find((x) => !spotRight(e, x)) ?? 'head' : SP[Math.floor(Math.random() * 3)] };
          const r = rivalRest(sim, e);
          const ok = !!c?.spot && spotRight(e, c.spot), rok = !!r.spot && spotRight(f, r.spot);
          if (c) t.picks[c.id] = (t.picks[c.id] ?? 0) + 1;
          const A = shape(f), B = shape(e);
          sim.nextRound();
          applyRest(sim, f, c?.id ?? null, A, B, c?.spot, ok); applyRest(sim, e, r.id, B, A, r.spot, rok);
        }
        sim.step(sim.stepSize()); sim.events.length = 0;
      }
      const w = sim.winner ? (sim.winner === f ? 1 : 0) : 0.5; t.win += w; row[mode] = [w, +(us / Math.max(1, us + them)).toFixed(3)]; t.share += us / Math.max(1, us + them);
      sim.dispose();
    }
    if (had) n++;
    if (process.env.EACH) console.log('@' + JSON.stringify(row));
    if (i % 5 === 4 || i === N - 1) for (const m of MODES) { const t = T[m]; console.log(`#${i + 1} ${m}: ${t.win}/${n} dealt ${(t.share / n).toFixed(3)} breaks ${t.breaks} ${JSON.stringify(t.picks)} ${Object.entries(t.sh).map(([k, v]) => `${k} ${(v / Math.max(1, t.breaks)).toFixed(2)}`).join(' ')}`); }
  }
});
