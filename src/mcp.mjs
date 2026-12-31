// A read-only MCP server over standard input and output. It answers from the bundled data and opens no connection.
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import * as core from './core.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const NOTE = 'Independent summary of NCNICC-1:2025. The Arabic document of the National Cybersecurity Authority is the text that counts. Steps, evidence and mappings are suggestions of this toolkit.';
const str = (description) => ({ type: 'string', description });
const nr = (description) => ({ type: 'number', minimum: 0, description });

export function tools(data) {
  const all = core.allControls(data);
  const flat = (c, category) => ({ id: c.id, topic: c.sub.en, topic_ar: c.sub.ar, text: c.en, text_ar: c.ar, page: c.page, large: 'mandatory', small_medium: c.b ? 'mandatory' : 'recommended', ...(category ? { for_you: core.mandatory(c, category) ? 'mandatory' : 'recommended' } : {}) });
  return {
    ncnicc_scope: { description: 'The category of a Saudi private company by its size, and the controls that bind it', props: { employees: nr('Full-time employees'), revenue: nr('Yearly revenue in SAR million'), critical: { type: 'boolean', description: 'Owns, runs or hosts critical national infrastructure' } },
      run: (x) => { const s = core.scope(x); return { ...s, mandatory: all.filter((c) => core.mandatory(c, s.category)).map((c) => c.id), notes: ['The controls apply to entities the NCA circulates them to.', ...(s.reason === 'gap' ? ['The document gives no category for exactly 250 employees. The stricter one is used.'] : [])] }; } },
    ncnicc_topics: { description: 'The 22 topics with their control counts and related ECC, ISO 27001 and NIST CSF references', props: {}, run: () => data.subcomponents.map((s) => ({ id: s.id, en: s.en, ar: s.ar, controls: s.controls.length, small_medium_mandatory: s.controls.filter((c) => c.b).length, related: s.related })) },
    ncnicc_topic: { description: 'One topic in full: controls, stated minimum, steps and evidence', props: { id: str('Topic number such as 2-2') }, need: ['id'], run: ({ id }) => { const s = data.subcomponents.find((x) => x.id === id); if (!s) throw new Error(`No topic ${id}. Topics run from 1-1 to 3-2.`); return s; } },
    ncnicc_search: { description: 'Controls that match words in Arabic or English, or a number', props: { query: str('Words or a control number') }, need: ['query'], run: ({ query }) => { const ids = new Set(core.search(data, query)); return all.filter((c) => ids.has(c.id)).map((c) => flat(c)); } },
    ncnicc_report: { description: 'Score, contradictions and open work of an assessment saved by the page or the command line', props: { assessment: { type: 'object', description: 'The content of the saved file' }, start: str('Start date of the plan, YYYY-MM-DD') }, need: ['assessment'],
      run: ({ assessment, start }) => { if (assessment.schema !== core.SCHEMA) throw new Error(`Expected a file with schema ${core.SCHEMA}`); if (start && !/^\d{4}-\d{2}-\d{2}$/.test(start)) throw new Error('start must be YYYY-MM-DD'); const a = core.clean(data, assessment); const e = core.evaluate(data, a); return { entity: a.entity, scope: e.scope, mandatory: e.mandatory, contradictions: core.conflicts(data, a), plan: core.plan(data, a, start || a.start || null).map((s) => ({ stage: s.stage, due: s.due, open: s.subs.flatMap((x) => x.controls.map((c) => c.id)) })) }; } },
  };
}

export function answer(data, m) {
  const T = tools(data);
  const ok = (result) => ({ jsonrpc: '2.0', id: m.id, result });
  const bad = (code, message) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } });
  if (!m || typeof m !== 'object' || typeof m.method !== 'string') return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } };
  if (m.id === undefined) return null;
  if (m.method === 'initialize') return ok({ protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'saudi-private-sector-controls', version }, instructions: NOTE });
  if (m.method === 'ping') return ok({});
  if (m.method === 'tools/list') return ok({ tools: Object.entries(T).map(([name, x]) => ({ name, description: x.description, inputSchema: { type: 'object', properties: x.props, required: x.need || [] }, annotations: { readOnlyHint: true, openWorldHint: false } })) });
  if (m.method === 'tools/call') {
    const name = m.params?.name;
    if (!Object.hasOwn(T, name)) return bad(-32602, `Unknown tool ${name}`);
    const args = m.params.arguments || {};
    try {
      for (const k of T[name].need || []) if (args[k] === undefined || args[k] === null) throw new Error(`${k} is required`);
      return ok({ content: [{ type: 'text', text: JSON.stringify(T[name].run(args), null, 1) }] });
    } catch (e) { return ok({ isError: true, content: [{ type: 'text', text: e.message }] }); }
  }
  return bad(-32601, `Unknown method ${m.method}`);
}

export function serveMcp(data) {
  createInterface({ input: process.stdin }).on('line', (line) => {
    if (!line.trim()) return;
    let m; try { m = JSON.parse(line); } catch { process.stdout.write('{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Parse error"}}\n'); return; }
    const r = answer(data, m);
    if (r) process.stdout.write(`${JSON.stringify(r)}\n`);
  });
}
