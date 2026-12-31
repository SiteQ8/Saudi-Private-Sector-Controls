// Puts the data and the shared modules where the page can load them.
//   node scripts/build.mjs          write
//   node scripts/build.mjs --check  fail if what is committed is out of date
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const at = (p) => new URL(`../${p}`, import.meta.url);
const read = (p) => readFileSync(at(p), 'utf8');
const data = JSON.parse(read('data/controls.json'));
const ui = JSON.parse(read('data/ui.json'));
const { version } = JSON.parse(read('package.json'));

const out = { 'docs/data/bundle.js': `export default ${JSON.stringify({ version, data, ui })};\n` };
for (const f of ['core.js', 'docx.js', 'drafts.js']) out[`docs/assets/${f}`] = read(`src/${f}`);

const stale = Object.entries(out).filter(([p, text]) => !existsSync(at(p)) || read(p) !== text).map(([p]) => p);
if (process.argv.includes('--check')) {
  if (stale.length) { console.error(`out of date: ${stale.join(', ')}. Run npm run build`); process.exit(1); }
  console.log('the site matches the data');
} else {
  for (const p of stale) writeFileSync(at(p), out[p]);
  console.log(stale.length ? `wrote ${stale.join(', ')}` : 'nothing to write');
}
