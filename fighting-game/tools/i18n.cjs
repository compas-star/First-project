// The English dictionary of the career and the story (src/i18nDict.ts). Texts are taken from the
// source itself: every Russian string and template, cut into text nodes at the HTML tags; a template's
// ${...} becomes {1}, {2}... (neighbours share one).
//   node tools/i18n.cjs            how many texts have no English yet, by file
//   node tools/i18n.cjs list f.ts  those texts, numbered (writes /tmp-like file given in OUT)
//   node tools/i18n.cjs add x.txt  takes lines `N|English` for the numbers of the last `list`
//   node tools/i18n.cjs stale      dictionary entries whose Russian text is gone from the source
const ts = require('typescript');
const fs = require('fs');
const path = require('path');
const SRC = path.join(__dirname, '../src');
const DICT = path.join(SRC, 'i18nDict.ts');
const STATE = process.env.OUT || '/tmp/i18n-list.json';
const CYR = /[а-яё]/i;

/** The sandbox's own dictionary, by hand. */
function oldEn() {
  const js = ts.transpileModule(fs.readFileSync(path.join(SRC, 'i18nEn.ts'), 'utf8'), { compilerOptions: { module: 'commonjs', target: 'es2020' } }).outputText;
  const m = { exports: {} };
  new Function('module', 'exports', js)(m, m.exports);
  return m.exports;
}
function dict() {
  if (!fs.existsSync(DICT)) return {};
  const s = fs.readFileSync(DICT, 'utf8');
  return JSON.parse(s.slice(s.indexOf('= {') + 2, s.lastIndexOf('}') + 1));
}
const SKIP = new Set(['i18n.ts', 'i18nEn.ts', 'i18nDict.ts']);
const HOLE = '\u0001';

function flat(n) {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
  if (ts.isTemplateExpression(n)) return n.head.text + n.templateSpans.map((s) => HOLE + s.literal.text).join('');
  if (ts.isParenthesizedExpression(n)) return flat(n.expression);
  if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) return flat(n.left) + flat(n.right);
  return HOLE;
}
function pieces(raw) {
  const out = [];
  for (const m of raw.matchAll(/(?:title|placeholder|aria-label)="([^"]*)"/g)) out.push(m[1]);
  // A cut-off tag at either end (a template that opens inside a tag).
  out.push(...raw.replace(/<[^<>]*>/g, '\u0002').replace(/<[^<>]*$/, '').split('\u0002'));
  return out
    .map((t) => {
      let i = 0;
      return t.replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().replace(/\u0001+/g, () => `{${++i}}`);
    })
    .filter((t) => CYR.test(t));
}
function collect(file) {
  const sf = ts.createSourceFile(file, fs.readFileSync(path.join(SRC, file), 'utf8'), ts.ScriptTarget.Latest, true);
  const out = [];
  const str = (n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n) || (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken);
  const walk = (n, inside) => {
    let now = inside;
    if (str(n)) {
      const p = n.parent;
      const test = (ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && /^(includes|startsWith|endsWith|test|indexOf|split|replace)$/.test(p.expression.name.text)) || (ts.isBinaryExpression(p) && /^[!=]==$/.test(p.operatorToken.getText()));
      if (!inside && !test) out.push(...pieces(flat(n)));
      // Its own literal parts are taken; expressions inside are texts of their own.
      now = !ts.isTemplateExpression(n);
    }
    if (ts.isTemplateExpression(n)) n.templateSpans.forEach((s) => walk(s.expression, false));
    else if (ts.isBinaryExpression(n) && now && !inside) [n.left, n.right].forEach((x) => walk(x, true));
    else if (ts.isBinaryExpression(n) && inside && n.operatorToken.kind === ts.SyntaxKind.PlusToken) [n.left, n.right].forEach((x) => walk(x, true));
    else if (inside && ts.isParenthesizedExpression(n)) walk(n.expression, true);
    else ts.forEachChild(n, (x) => walk(x, false));
  };
  walk(sf, false);
  return [...new Set(out)];
}
const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.ts') && !SKIP.has(f));
const EN = oldEn();
const D = dict();
// The catch-all patterns (a list, an arrow, a colon) do not count as a translation.
const RX = EN.EN_RX.map(([r]) => r).filter((r) => !['ж, з', 'ж · з', 'ж → з', '(ж)', 'ж: з', 'и ж', 'ж в голову'].some((x) => r.test(x)));
const has = (k) => k in D || k in EN.EN || RX.some((r) => (/\{\d\}/.test(k) ? r.test(k.replace(/\{\d\}/g, '7')) || r.test(k.replace(/\{\d\}/g, 'Имя')) : r.test(k)));
const cmd = process.argv[2];
if (!cmd) {
  let all = 0;
  for (const f of files) {
    const m = collect(f).filter((k) => !has(k));
    all += m.length;
    if (m.length) console.log(f, m.length, 'of', collect(f).length, 'chars', m.join('').length);
  }
  console.log('without English:', all);
} else if (cmd === 'list') {
  const list = [...new Set(process.argv.slice(3).flatMap((f) => collect(f)))].filter((k) => !has(k));
  fs.writeFileSync(STATE, JSON.stringify(list));
  console.log(list.map((k, i) => `${i}|${k}`).join('\n'));
} else if (cmd === 'add') {
  const list = JSON.parse(fs.readFileSync(STATE, 'utf8'));
  let n = 0;
  for (const line of fs.readFileSync(process.argv[3], 'utf8').split('\n')) {
    const m = /^(\d+)\|(.*)$/.exec(line);
    if (!m) continue;
    const k = list[+m[1]];
    if (k === undefined) { console.log('no number', line); continue; }
    if (CYR.test(m[2])) console.log('Cyrillic in English:', line);
    const holes = (s) => [...new Set(s.match(/\{\d\}/g) ?? [])].sort().join('');
    if (holes(k) !== holes(m[2])) console.log('holes differ:', m[1], k, '=>', m[2]);
    D[k] = m[2];
    n++;
  }
  const left = list.map((k, i) => (k in D ? null : i)).filter((x) => x !== null);
  fs.writeFileSync(DICT, `// English of the career and the story, by the Russian text ({1} = a part put in at run time). Made and\n// checked with tools/i18n.cjs; edit the English here by hand, new texts go in with \`list\` and \`add\`.\nexport const DICT: Record<string, string> = ${JSON.stringify(D, null, 1)};\n`);
  console.log('added', n, '| not translated:', left.length, left.slice(0, 40).join(' '));
} else if (cmd === 'stale') {
  const all = new Set(files.flatMap(collect));
  console.log(Object.keys(D).filter((k) => !all.has(k)).join('\n'));
}
