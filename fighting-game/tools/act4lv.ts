// How strong act 4's opponents are against ours: at the start of a career's growth, half way and at the caps.
// run.sh act4lv
import { newCareer, rating } from '../src/career';
import { TOWNS, maskOf } from '../src/act4';
import { titanOf } from '../src/act3';
for (const k of [0.4, 0.7, 1]) for (let i = 0; i < 4; i++) {
  const c = newCareer();
  const f = c.roster[0];
  for (const s of Object.keys(f.stats) as (keyof typeof f.stats)[]) f.stats[s] += (f.caps[s] - f.stats[s]) * k;
  console.log(k, 'ours', rating(f), '|', TOWNS.map((t) => `${t.id} ${rating(t.man(f))}`).join(' '), '| Титан', rating(titanOf(c, f)), '| Маска', rating(maskOf(c, f)));
}
