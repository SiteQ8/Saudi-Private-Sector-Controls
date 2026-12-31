// Scope, scoring and planning. No DOM and no files, so the page, the command line and the MCP server share it.

export const SCHEMA = 'ncnicc-assessment/1';
export const STATUSES = ['done', 'partial', 'missing', 'na'];
const VALUE = { done: 1, partial: 0.5, missing: 0 };

export const allControls = (data) => data.subcomponents.flatMap((s) => s.controls.map((c) => ({ ...c, sub: s })));

// The size table of the document. It gives large as more than 250 employees and the smaller group as 6 to 249,
// so exactly 250 has no category in the text. We take the stricter one and say so.
export function scope({ employees, revenue, critical } = {}) {
  const n = employees === '' || employees == null ? null : Number(employees);
  const r = revenue === '' || revenue == null ? null : Number(revenue);
  if (critical) return { category: null, reason: 'critical' };
  if (n == null && r == null) return { category: null, reason: 'unknown' };
  if (n > 250) return { category: 'A', reason: 'employees' };
  if (r > 200) return { category: 'A', reason: 'revenue' };
  if (n === 250) return { category: 'A', reason: 'gap' };
  if (n >= 6) return { category: 'B', reason: 'employees' };
  if (r >= 3) return { category: 'B', reason: 'revenue' };
  return { category: null, reason: n == null || r == null ? 'half' : 'micro' };
}

export const mandatory = (x, category) => (category === 'A' ? x.a : category === 'B' ? x.b : false);

export function emptyAssessment() {
  return { schema: SCHEMA, entity: { name: '', employees: '', revenue: '', critical: false }, start: '', controls: {}, items: {} };
}

// Reads a saved file and keeps only what belongs to it.
export function clean(data, input) {
  const out = emptyAssessment();
  if (!input || typeof input !== 'object') return out;
  const e = input.entity || {};
  const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) || Number(v) < 0 ? '' : Number(v));
  out.entity = { name: String(e.name || '').slice(0, 200), employees: num(e.employees), revenue: num(e.revenue), critical: e.critical === true };
  if (/^\d{4}-\d{2}-\d{2}$/.test(input.start || '')) out.start = input.start;
  for (const c of allControls(data)) {
    const v = (input.controls || {})[c.id];
    if (v && typeof v === 'object') {
      const keep = {};
      if (STATUSES.includes(v.status)) keep.status = v.status;
      for (const k of ['evidence', 'owner']) if (typeof v[k] === 'string' && v[k].trim()) keep[k] = v[k].slice(0, 2000);
      if (Object.keys(keep).length) out.controls[c.id] = keep;
    }
    for (const i of c.items || []) if ((input.items || {})[i.id] === true) out.items[i.id] = true;
  }
  return out;
}

export function score(controls, assessment) {
  const counts = { done: 0, partial: 0, missing: 0, na: 0, open: 0 };
  let sum = 0;
  for (const c of controls) {
    const st = (assessment.controls[c.id] || {}).status;
    counts[st || 'open'] += 1;
    if (st && st !== 'na') sum += VALUE[st];
  }
  // An unanswered control counts as not met. Leaving it out would show a high figure on the first answer.
  const base = controls.length - counts.na;
  return { total: controls.length, base, counts, percent: base ? Math.floor((sum / base) * 1000) / 10 : null };
}

export function evaluate(data, assessment) {
  const sc = scope(assessment.entity);
  const all = allControls(data);
  const must = all.filter((c) => mandatory(c, sc.category));
  return {
    scope: sc,
    mandatory: score(must, assessment),
    recommended: score(all.filter((c) => !mandatory(c, sc.category)), assessment),
    subcomponents: data.subcomponents.map((s) => {
      const cs = s.controls.filter((c) => mandatory(c, sc.category));
      return { id: s.id, ...score(cs, assessment) };
    }),
  };
}

// A control marked as met while part of its stated minimum is not ticked.
export function conflicts(data, assessment) {
  const { category } = scope(assessment.entity);
  const out = [];
  for (const s of data.subcomponents) {
    const items = (s.controls[0].items || []).filter((i) => mandatory(i, category));
    const left = items.filter((i) => !assessment.items[i.id]);
    const apply = s.controls.find((c) => c.kind === 'apply');
    if (apply && left.length && (assessment.controls[apply.id] || {}).status === 'done') out.push({ control: apply.id, sub: s.id, left: left.map((i) => i.id) });
  }
  return out;
}

export const STAGE_DAYS = { 1: 30, 2: 90, 3: 180 };

export function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Open work in three stages. The order and the days are ours: the NCA published no deadline.
export function plan(data, assessment, start) {
  const { category } = scope(assessment.entity);
  return [1, 2, 3].map((stage) => ({
    stage,
    due: start ? addDays(start, STAGE_DAYS[stage]) : null,
    subs: data.subcomponents.filter((s) => s.stage === stage).map((s) => ({
      sub: s,
      controls: s.controls.filter((c) => mandatory(c, category) && !['done', 'na'].includes((assessment.controls[c.id] || {}).status)),
      items: (s.controls[0].items || []).filter((i) => mandatory(i, category) && !assessment.items[i.id]),
    })).filter((x) => x.controls.length),
  }));
}

const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
export function csv(data, assessment, lang, words) {
  const { category } = scope(assessment.entity);
  const rows = [[words.c_control, words.c_topic, words.c_text, words.c_page, words.c_mand, words.c_status, words.c_owner, words.c_evidence]];
  for (const c of allControls(data)) {
    const v = assessment.controls[c.id] || {};
    rows.push([`\u200e${c.id}`, c.sub[lang], c[lang], c.page, mandatory(c, category) ? words.must : words.should, words[`st_${v.status || 'open'}`], v.owner, v.evidence]);
  }
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export const fold = (s) => String(s || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
export function search(data, q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return allControls(data).filter((c) => {
    const hay = fold([c.id, c.ar, c.en, c.sub.ar, c.sub.en, ...(c.items || []).flatMap((i) => [i.id, i.ar, i.en])].join(' '));
    return words.every((w) => hay.includes(w));
  }).map((c) => c.id);
}
