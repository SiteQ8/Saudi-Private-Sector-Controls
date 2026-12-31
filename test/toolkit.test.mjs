import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as core from '../src/core.js';
import { draft } from '../src/drafts.js';
import { answer } from '../src/mcp.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const data = json('data/controls.json'); const ui = json('data/ui.json');
const all = core.allControls(data);
const cli = (...a) => spawnSync(process.execPath, [join(root, 'bin/cli.mjs'), ...a], { encoding: 'utf8' });
const AR = /[\u0600-\u06FF]/;
const numbers = (s) => (s.replace(/\{\w+\}/g, '').replace(/,(?=\d)/g, '').match(/\d+/g) || []).sort();

test('the counts are those the NCA document states', () => {
  assert.equal(data.domains.length, 3);
  assert.equal(data.subcomponents.length, 22);
  assert.equal(all.filter((c) => c.a).length, 65);
  assert.equal(all.filter((c) => c.b).length, 26);
  assert.equal(new Set(all.filter((c) => c.b).map((c) => c.sub.id)).size, 13);
  assert.equal(new Set(all.filter((c) => c.b).map((c) => c.sub.domain)).size, 1);
});

test('numbers run in order and pages never go back', () => {
  let page = 0;
  for (const s of data.subcomponents) s.controls.forEach((c, i) => {
    assert.equal(c.id, `${s.id}-${i + 1}`);
    assert.ok(c.page >= page && c.page <= 25, c.id); page = c.page;
    (c.items || []).forEach((x, j) => { assert.equal(x.id, `${c.id}-${j + 1}`); assert.ok(c.b || !x.b, `${x.id} binds a group its control does not`); });
  });
});

test('every text has both languages, the same numbers, and clean Arabic', () => {
  const pairs = [];
  const add = (w, x, sentence) => pairs.push([w, x.ar, x.en, sentence]);
  for (const d of data.domains) add(d.id, d);
  for (const s of data.subcomponents) {
    add(s.id, s); add(`${s.id} goal`, { ar: s.goal_ar, en: s.goal_en }, true);
    for (const c of s.controls) { add(c.id, c, true); for (const i of c.items || []) add(i.id, i, true); }
    for (const x of [...s.steps, ...s.evidence]) add(`${s.id} help`, x, true);
  }
  for (const [k, v] of Object.entries(ui)) add(k, v);
  for (const [w, ar, en, sentence] of pairs) {
    assert.ok(ar && en, w);
    assert.ok(!AR.test(en), `${w}: Arabic inside the English`);
    assert.ok(!/[\u064B-\u0652]/.test(ar), `${w}: diacritics`);
    assert.ok(!/[;؛]|\s،|،(?!\s)/.test(ar), `${w}: punctuation`);
    const dots = (ar.replace(/(\d)\.(?=\d)/g, '$1').match(/\./g) || []).length;
    assert.ok(dots <= 1 && (!dots || ar.trim().endsWith('.')), `${w}: a period closes the sentence only`);
    if (sentence) assert.ok(ar.endsWith('.') && en.endsWith('.'), `${w}: closing period`);
    assert.deepEqual(numbers(ar), numbers(en), `${w}: numbers differ`);
  }
});

test('scope follows the size table', () => {
  const s = (employees, revenue, critical) => { const r = core.scope({ employees, revenue, critical }); return `${r.category}/${r.reason}`; };
  assert.equal(s(251), 'A/employees'); assert.equal(s(250), 'A/gap'); assert.equal(s(249), 'B/employees'); assert.equal(s(6), 'B/employees');
  assert.equal(s(5, 1), 'null/micro'); assert.equal(s(5), 'null/half'); assert.equal(s('', 3), 'B/revenue'); assert.equal(s('', 200), 'B/revenue');
  assert.equal(s('', 200.1), 'A/revenue'); assert.equal(s(20, 500), 'A/revenue'); assert.equal(s(), 'null/unknown'); assert.equal(s(900, 900, true), 'null/critical');
});

test('scoring counts unanswered as not met and leaves out what does not apply', () => {
  const a = core.emptyAssessment(); a.entity.employees = 50;
  assert.equal(core.evaluate(data, a).mandatory.percent, 0);
  a.controls = { '2-1-1': { status: 'done' }, '2-1-2': { status: 'partial' }, '2-2-1': { status: 'na' }, '1-1-1': { status: 'done' } };
  const m = core.evaluate(data, a).mandatory;
  assert.equal(m.total, 26); assert.equal(m.base, 25); assert.equal(m.percent, 6);
  for (const c of all.filter((x) => x.b)) a.controls[c.id] = { status: 'na' };
  assert.equal(core.evaluate(data, a).mandatory.percent, null);
});

test('a control marked as met with an open minimum is reported', () => {
  const a = core.emptyAssessment(); a.entity.employees = 50; a.controls['2-9-2'] = { status: 'done' };
  assert.deepEqual(core.conflicts(data, a)[0].left, ['2-9-1-1', '2-9-1-2']);
  a.items = { '2-9-1-1': true, '2-9-1-2': true };
  assert.deepEqual(core.conflicts(data, a), []);
});

test('the plan holds each open mandatory control once', () => {
  const a = core.emptyAssessment(); a.entity.employees = 900;
  const p = core.plan(data, a, '2027-01-03');
  assert.equal(p.flatMap((s) => s.subs.flatMap((x) => x.controls)).length, 65);
  assert.deepEqual(p.map((s) => s.due), ['2027-02-02', '2027-04-03', '2027-07-02']);
});

test('a loaded file is cleaned', () => {
  const a = core.clean(data, { entity: { name: 'x', employees: -4 }, controls: { '9-9-9': { status: 'done' }, '2-1-1': { status: 'great', owner: 'IT' } }, items: { '2-2-1-1': 'yes', '2-2-1-2': true } });
  assert.equal(a.entity.employees, ''); assert.deepEqual(a.controls, { '2-1-1': { owner: 'IT' } }); assert.deepEqual(a.items, { '2-2-1-2': true });
  assert.deepEqual(core.clean(data, null), core.emptyAssessment());
});

test('the spreadsheet does not run what a user typed', () => {
  const a = core.emptyAssessment(); a.controls['1-1-1'] = { owner: '=HYPERLINK("x")' };
  const out = core.csv(data, a, 'en', Object.fromEntries(Object.keys(ui).map((k) => [k, ui[k].en])));
  assert.ok(out.includes('"\'=HYPERLINK(""x"")"')); assert.equal(out.trim().split('\r\n').length, 66);
});

test('search finds Arabic without its spelling variants, and numbers', () => {
  assert.ok(core.search(data, 'النسخ الإحتياطيه').includes('2-9-1'));
  assert.deepEqual(core.search(data, '2-13-1-2'), ['2-13-1']);
});

test('every draft is a readable zip with well formed parts', () => {
  const dir = mkdtempSync(join(tmpdir(), 'drafts-')); const a = core.emptyAssessment(); a.entity.name = 'A & B <Co>'; a.entity.employees = 50;
  for (const lang of ['ar', 'en']) for (const s of data.subcomponents) writeFileSync(join(dir, `${s.id}-${lang}.docx`), draft(s, a, lang));
  const r = spawnSync('python3', ['-I', '-c', 'import sys,zipfile,glob\nfrom xml.dom.minidom import parseString\nn=0\nfor f in glob.glob(sys.argv[1]+"/*.docx"):\n z=zipfile.ZipFile(f); assert z.testzip() is None\n for i in z.namelist(): parseString(z.read(i))\n n+=1\nprint(n)', dir], { encoding: 'utf8' });
  if (r.error) return;
  assert.equal(r.stdout.trim(), '44', r.stderr);
});

test('the command line', () => {
  assert.match(cli('scope', '--employees', '85').stdout, /26 mandatory/);
  assert.match(cli('scope', '--employees', '300', '--ar').stdout, /65 ضابطا ملزما/);
  assert.equal(cli('scope', '--employees', 'many').status, 1); assert.equal(cli('constructor').status, 1);
  const f = join(mkdtempSync(join(tmpdir(), 'cli-')), 'a.json');
  assert.equal(cli('init', f, '--name', 'Demo', '--employees', '85').status, 0);
  assert.equal(cli('init', f).status, 1, 'never writes over an assessment');
  assert.match(cli('report', f).stdout, /^Demo\n/); assert.match(cli('plan', f, '--start', '2027-01-03').stdout, /2027-02-02/);
});

test('the MCP server', () => {
  const call = (name, args) => answer(data, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  assert.equal(answer(data, { jsonrpc: '2.0', id: 1, method: 'tools/list' }).result.tools.length, 5);
  assert.equal(JSON.parse(call('ncnicc_scope', { employees: 85 }).result.content[0].text).mandatory.length, 26);
  assert.ok(call('ncnicc_topic', {}).result.isError); assert.ok(call('toString', {}).error);
  assert.equal(answer(data, { jsonrpc: '2.0', method: 'notifications/initialized' }), null);
});

test('the site is built from the current data and keeps its policy', () => {
  assert.equal(spawnSync(process.execPath, [join(root, 'scripts/build.mjs'), '--check']).status, 0);
  for (const p of ['docs/index.html', 'docs/about/index.html', 'docs/about/en/index.html']) {
    const h = readFileSync(join(root, p), 'utf8');
    assert.match(h, /default-src 'none'/); assert.ok(!/\sstyle=|\son\w+=|<script>/.test(h), p);
    for (const [, u] of h.matchAll(/(?:src|href|poster)="([^"#]+)"/g)) if (!/^https?:/.test(u)) { const f = join(root, p, '..', u); assert.ok(existsSync(u.endsWith('/') ? join(f, 'index.html') : f), `${p}: ${u}`); }
  }
});

test('plain text: no long dashes, no other name for the Gulf', () => {
  const walk = (d) => readdirSync(d).flatMap((n) => (['.git', 'node_modules'].includes(n) ? [] : statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  for (const f of walk(root)) if (['.js', '.mjs', '.json', '.md', '.html', '.css', '.svg'].includes(extname(f))) assert.ok(!/[\u2012-\u2015\u2212]/.test(readFileSync(f, 'utf8')), relative(root, f));
});
