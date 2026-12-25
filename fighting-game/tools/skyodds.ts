// Act 5: how often ours beats each man of the upper league in real fights. run.sh skyodds [fights] [seed0]
// env WHO=f9|f14|f22|f31|zero|named, MODE=silent|smart, POW=powers taken (0..4; each costs one of the груз), CARGO=how many remember him at first (0..6), ALL=1 = gave everybody away, MS
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim } from '../src/sim';
import { MAP_BY_ID } from '../src/maps';
import { newCareer, rating, toParams } from '../src/career';
import { act5Men, act5Boost, calledByName, cargo, type Act5 } from '../src/act5';
import { place } from '../src/story';
import { shout, shoutsOf, timely, type ShoutId } from '../src/corner';
import type { PowerId } from '../src/powers';
const N = Number(process.argv[2] ?? 12), S0 = Number(process.argv[3] ?? 1);
const who = process.env.WHO ?? 'f9', mode = process.env.MODE ?? 'smart', pow = Number(process.env.POW ?? 0), want = Number(process.env.CARGO ?? 6);
const named = who === 'named';
RAPIER.init().then(() => {
  const t0 = Date.now();
  let pulled = 0, done = 0, win = 0, ko = 0, koed = 0, secs = 0, gap = 0, used = 0, his = 0, load = 0;
  for (let i = 0; i < N && Date.now() - t0 < Number(process.env.MS ?? 80000); i++) {
    done++;
    const c = newCareer(), f = c.roster[0];
    for (const s of Object.keys(f.stats) as (keyof typeof f.stats)[]) f.stats[s] += (f.caps[s] - f.stats[s]) * [0.6, 0.8, 1][i % 3];
    f.energy = 100; f.sat = 100;
    const a: Act5 = { v: 1, start: 1, done: [], seen: [], pending: null, flags: { kept: 1, all: process.env.ALL ? 1 : 0 }, wins: 0, powers: (['dash', 'stone', 'shockwave', 'regen'] as PowerId[]).slice(0, pow), lost: [], fin: 0 };
    c.act5 = a;
    (c as { memes?: unknown }).memes = { done: [], seen: [], pending: null, flags: { granny: 1, cat: 1, goose: 1 } };
    // Six hold him here at most: two people, the three of the yard, the basement.
    const drop = Math.max(0, 6 - want + pow), fl = (c as unknown as { memes: { flags: Record<string, number> } }).memes.flags;
    [() => a.lost.push('val'), () => a.lost.push('gus'), () => (fl.granny = 0), () => (fl.cat = 0), () => (fl.goose = 0), () => (a.flags.kept = 0)].slice(0, drop).forEach((x) => x());
    load = cargo(c).n;
    const m = act5Men(c, f).find((x) => x.id === (named ? 'zero' : who))!;
    const o = named ? calledByName(m.man) : m.man;
    gap += rating(o) - rating(f);
    const p = toParams(f, 0);
    act5Boost(c, a)(p);
    const sim = new Sim(p, toParams(o, 1), S0 * 1000 + i, MAP_BY_ID[m.map], { ...place(m.map, m.rounds).rules, gravity: named ? 0.3 : m.g, held: [load, m.held] });
    let last: string[] = ['', ''];
    while (!sim.winner && !sim.draw && sim.t < 420) {
      if (sim.betweenRounds) sim.nextRound();
      const x = sim.fighters[0];
      if (mode === 'smart' && sim.t > x.shoutNextW) {
        const ids = shoutsOf(x), id = (['finish', 'back', 'legs', 'body', 'push'] as ShoutId[]).find((y) => ids.includes(y) && timely(x, y));
        if (id) shout(sim, x, id);
      }
      sim.step(sim.stepSize());
      sim.fighters.forEach((y, k) => {
        const id = y.action?.kind ?? '';
        if (id !== last[k] && (id === 'dash' || id === 'shockwave' || id === 'stone')) k ? his++ : used++;
        last[k] = id;
      });
      sim.events.length = 0;
    }
    const x = sim.fighters[0], won = sim.winner === x, pts = !!sim.winner && sim.winner.enemy.koReason.startsWith('решение');
    win += sim.winner ? +won : 0.5;
    if (sim.winner && !pts) won ? ko++ : koed++;
    if (process.env.WHY) console.error(won ? 'WON' : 'LOST', Math.round(sim.t), sim.winner?.enemy.koReason, 'our hp', Math.round(x.hp));
    pulled += x.heldN;
    secs += sim.t;
    sim.dispose();
  }
  console.log(JSON.stringify({ who, mode, pow, load, n: done, win, ko, koed, gap: +(gap / done).toFixed(1), secs: Math.round(secs / done), pulled: +(pulled / done).toFixed(1), used: +(used / done).toFixed(1), his: +(his / done).toFixed(1) }));
});
