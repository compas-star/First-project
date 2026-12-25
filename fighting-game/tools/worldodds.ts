// Act 5: how often ours beats each man of the act in real fights. run.sh worldodds [fights] [seed0]
// env WHO=e1..e4|tha|cub|jpn|bra|hol|rex, TOLD=0|1|2 (what Рекс knows), GIFTS=0..4 (each costs one of ours), MINE=how many are with him (0..6), MODE=silent|smart, MS
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim } from '../src/sim';
import { MAP_BY_ID } from '../src/maps';
import { newCareer, rating, toParams } from '../src/career';
import { act5Men, boost5, rexNow, mine5, type Act5, type GiftId } from '../src/act5';
import { place } from '../src/story';
import { shout, shoutsOf, timely, type ShoutId } from '../src/corner';
const N = Number(process.argv[2] ?? 12), S0 = Number(process.argv[3] ?? 1);
const who = process.env.WHO ?? 'e1', mode = process.env.MODE ?? 'smart', pow = Number(process.env.GIFTS ?? 0), want = Number(process.env.MINE ?? 6);
RAPIER.init().then(() => {
  const t0 = Date.now();
  let done = 0, win = 0, ko = 0, koed = 0, secs = 0, gap = 0, load = 0;
  for (let i = 0; i < N && Date.now() - t0 < Number(process.env.MS ?? 80000); i++) {
    done++;
    const c = newCareer(), f = c.roster[0];
    for (const s of Object.keys(f.stats) as (keyof typeof f.stats)[]) f.stats[s] += (f.caps[s] - f.stats[s]) * [0.6, 0.8, 1][i % 3];
    f.energy = 100; f.sat = 100;
    const a: Act5 = { v: 2, start: 1, done: [], seen: [], pending: null, flags: { friend: 1, told: Number(process.env.TOLD ?? 0) }, wins: 0, gifts: (['coach', 'doctor', 'cook', 'flat'] as GiftId[]).slice(0, pow), lost: [] };
    c.act5 = a;
    (c as { memes?: unknown }).memes = { done: [], seen: [], pending: null, flags: { granny: 1, cat: 1, goose: 1 } };
    // Six hold him here at most: two people, the three of the yard, Геннадий.
    const drop = Math.max(0, 6 - want + pow), fl = (c as unknown as { memes: { flags: Record<string, number> } }).memes.flags;
    [() => a.lost.push('val'), () => a.lost.push('gus'), () => (fl.granny = 0), () => (fl.cat = 0), () => (fl.goose = 0), () => (a.flags.friend = 0)].slice(0, drop).forEach((x) => x());
    load = mine5(c).n;
    const m = act5Men(c, f).find((x) => x.id === who)!;
    const o = process.env.DIVE ? { ...m.man, dive: true, aggression: m.man.aggression * 0.5, stats: { ...m.man.stats, strength: m.man.stats.strength * 0.6 } } : who === 'rex' ? rexNow(m.man, a) : m.man;
    gap += rating(o) - rating(f);
    const p = toParams(f, 0);
    boost5(c, a)(p);
    const sim = new Sim(p, toParams(o, 1), S0 * 1000 + i, MAP_BY_ID[m.map], place(m.map, m.rounds).rules);
    while (!sim.winner && !sim.draw && sim.t < 420) {
      if (sim.betweenRounds) sim.nextRound();
      const x = sim.fighters[0];
      if (mode === 'smart' && sim.t > x.shoutNextW) {
        const ids = shoutsOf(x), id = (['finish', 'back', 'legs', 'body', 'push'] as ShoutId[]).find((y) => ids.includes(y) && timely(x, y));
        if (id) shout(sim, x, id);
      }
      sim.step(sim.stepSize());
      sim.events.length = 0;
    }
    const x = sim.fighters[0], won = sim.winner === x, pts = !!sim.winner && sim.winner.enemy.koReason.startsWith('решение');
    win += sim.winner ? +won : 0.5;
    if (sim.winner && !pts) won ? ko++ : koed++;
    if (process.env.WHY) console.error(won ? 'WON' : 'LOST', Math.round(sim.t), sim.winner?.enemy.koReason, 'our hp', Math.round(x.hp));
    secs += sim.t;
    sim.dispose();
  }
  console.log(JSON.stringify({ who, mode, gifts: pow, mine: load, n: done, win, ko, koed, gap: +(gap / done).toFixed(1), secs: Math.round(secs / done) }));
});
