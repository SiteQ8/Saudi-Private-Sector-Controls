#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, existsSync, createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as core from '../src/core.js';
import { draft, draftName } from '../src/drafts.js';
import { serveMcp } from '../src/mcp.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const data = JSON.parse(readFileSync(join(root, 'data/controls.json'), 'utf8'));
const ui = JSON.parse(readFileSync(join(root, 'data/ui.json'), 'utf8'));
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(`--${n}`); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, v && !v.startsWith('--') ? 2 : 1); return v && !v.startsWith('--') ? v : true; };
const lang = flag('ar') ? 'ar' : 'en';
const o = { employees: flag('employees'), revenue: flag('revenue'), critical: flag('critical'), out: flag('out'), start: flag('start'), name: flag('name') };
const [cmd = 'help', file] = args;
const t = (k) => ui[k][lang];
const die = (m) => { console.error(m); process.exit(1); };

for (const k of ['employees', 'revenue']) if (o[k] !== undefined && !(Number(o[k]) >= 0)) die(`--${k} needs a number`);
if (o.start !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(o.start)) die('--start needs a date such as 2027-01-03');

function load() {
  if (!file) die(`Give the assessment file: ${cmd} assessment.json`);
  let j; try { j = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { die(`${file}: ${e.message}`); }
  if (j.schema !== core.SCHEMA) die(t('badfile'));
  return core.clean(data, j);
}
function sayScope(entity) {
  const s = core.scope(entity);
  if (s.category) {
    const n = core.allControls(data).filter((c) => core.mandatory(c, s.category)).length;
    console.log(`${t(`s_${s.category}`)}: ${n} ${lang === 'ar' ? 'ضابطا ملزما' : 'mandatory controls'}\n${t(`w_${s.category}_${s.reason}`)}\n${t('notified')}`);
  } else console.log(s.reason === 'critical' ? `${t('s_critical')}\n${t('w_critical')}` : s.reason === 'micro' ? `${t('s_none')}\n${t('w_micro')}` : t(`s_${s.reason}`));
}

const commands = {
  help() {
    console.log(`Saudi private sector cybersecurity controls, NCNICC-1:2025

  scope  --employees 85 [--revenue 40] [--critical]   your category and how many controls bind you
  list   [--employees 85]                             the 65 controls
  show   2-2                                          one topic with its minimum, steps and evidence
  init   assessment.json --name "..." --employees 85  a new assessment file
  report assessment.json                              the result and what is still open
  plan   assessment.json [--start 2027-01-03]         open work in three stages
  docs   assessment.json --out drafts                 Word drafts for the mandatory topics
  serve                                               the tool on this computer
  mcp                                                 the MCP server, over standard input and output

Add --ar for Arabic. The page and the command line read the same assessment file.`);
  },
  scope: () => sayScope(o),
  list() {
    const { category } = core.scope(o);
    for (const c of core.allControls(data)) console.log(`${c.id.padEnd(8)}${category ? `[${t(core.mandatory(c, category) ? 'must' : 'should')}] ` : ''}${c[lang]}`);
  },
  show() {
    const s = data.subcomponents.find((x) => x.id === file) || die(`No topic ${file || ''}. Topics run from 1-1 to 3-2.`);
    console.log(`${s.id} ${s[lang]}\n${s[`goal_${lang}`]}\n`);
    for (const c of s.controls) { console.log(`${c.id}  ${c[lang]} (${t('page').replace('{n}', c.page)})`); for (const i of c.items || []) console.log(`  ${i.id}  ${i[lang]}`); }
    console.log(`\n${t('steps')}`); for (const x of s.steps) console.log(`  ${x[lang]}`);
    console.log(`\n${t('evidence')}`); for (const x of s.evidence) console.log(`  ${x[lang]}`);
    console.log(`\n${t('ours')}`);
  },
  init() {
    const f = file || 'assessment.json';
    if (existsSync(f)) die(`${f} is already there. Choose another name.`);
    const a = core.clean(data, { entity: { ...o, critical: o.critical === true, name: o.name === true ? '' : o.name } });
    writeFileSync(f, `${JSON.stringify(a, null, 1)}\n`);
    console.log(`wrote ${f}`); sayScope(a.entity);
  },
  report() {
    const a = load(); const e = core.evaluate(data, a);
    if (a.entity.name) console.log(a.entity.name);
    sayScope(a.entity);
    if (!e.scope.category) return;
    const m = e.mandatory;
    console.log(`\n${m.percent ?? 0}% ${t('met')}`);
    for (const k of ['done', 'partial', 'missing', 'na', 'open']) console.log(`  ${t(`st_${k}`)}: ${m.counts[k]}`);
    for (const c of core.conflicts(data, a)) console.log(`! ${t('conflict').replace('{c}', c.control).replace('{n}', c.left.join(' '))}`);
  },
  plan() {
    const a = load();
    if (!core.scope(a.entity).category) return sayScope(a.entity);
    for (const s of core.plan(data, a, o.start || a.start || new Date().toISOString().slice(0, 10))) {
      console.log(`\n${t(`stage_${s.stage}`)} (${s.due})`);
      for (const x of s.subs) console.log(`  ${x.sub.id.padEnd(6)}${x.sub[lang]}: ${x.controls.map((c) => c.id).join(' ')}`);
      if (!s.subs.length) console.log(`  ${t('stage_done')}`);
    }
    console.log(`\n${t('plan_p')}`);
  },
  docs() {
    const a = load(); const { category } = core.scope(a.entity);
    if (!category) return sayScope(a.entity);
    const dir = typeof o.out === 'string' ? o.out : 'drafts'; mkdirSync(dir, { recursive: true });
    for (const s of data.subcomponents.filter((x) => core.mandatory(x.controls[0], category))) {
      const f = join(dir, draftName(s, lang));
      if (existsSync(f)) { console.log(`kept ${f}, it is already there`); continue; }
      writeFileSync(f, draft(s, a, lang)); console.log(`wrote ${f}`);
    }
  },
  serve() {
    const docs = join(root, 'docs'); const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.gif': 'image/gif' };
    const s = createServer((q, r) => {
      let p; try { p = normalize(join(docs, decodeURIComponent(q.url.split('?')[0]))); } catch { r.writeHead(400); return r.end(); }
      if (p !== docs && !p.startsWith(docs.endsWith(sep) ? docs : docs + sep)) { r.writeHead(404); return r.end(); }
      if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
      if (!existsSync(p)) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': types[extname(p)] || 'text/plain' }); createReadStream(p).pipe(r);
    });
    s.on('error', (e) => die(e.message));
    s.listen(Number(process.env.PORT) || 8080, '127.0.0.1', () => console.log(`http://127.0.0.1:${s.address().port}/  (Ctrl+C stops it)`));
  },
  mcp: () => serveMcp(data),
};
if (!Object.hasOwn(commands, cmd)) die(`Unknown command: ${cmd}. Run it without a command to see the list.`);
await commands[cmd]();
