import bundle from '../data/bundle.js';
import * as core from './core.js';
import { draft, draftName } from './drafts.js';

const { data, ui } = bundle;
const KEY = 'ncnicc:v1';
const root = document.documentElement;
const $ = (s, from = document) => from.querySelector(s);
const $$ = (s, from = document) => [...from.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window: the page works, it just forgets */ } } };

const TABS = ['controls', 'plan', 'docs', 'report', 'sources'];
const FINES = [[1, '15,000', '60,000'], [2, '30,000', '100,000'], [3, '200,000', '1,000,000'], [4, '1,000,000', '5,000,000']];
const NCA = 'https://nca.gov.sa/ar/regulatory-documents/controls-list/ncnicc/';
const PDF = 'https://cdn.nca.gov.sa/api/files/public/upload/721bed5c-5304-497c-a5ac-a92a049e6306_NCNICC-AR-.pdf';

let a = core.emptyAssessment();
try { a = core.clean(data, JSON.parse(store.get(KEY))); } catch { /* a damaged save starts empty */ }
const want = new URLSearchParams(location.search).get('lang');
let lang = want === 'en' || want === 'ar' ? want : store.get('ncnicc:lang') === 'en' ? 'en' : 'ar';
let tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'controls';
let show = 'must';
let query = '';
const opened = new Set();

const t = (k, v = {}) => ui[k][lang].replace(/\{(\w+)\}/g, (_, x) => v[x]);
const num = (s) => `<span class="num">${esc(s)}</span>`;
const cat = () => core.scope(a.entity).category;
const st = (id) => (a.controls[id] || {}).status;
const save = () => store.set(KEY, JSON.stringify(a));
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(lang === 'ar' ? 'ar-u-ca-gregory-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

// Arabic counts: 3 to 10 take the plural, 11 to 99 the accusative, 100 and up the genitive.
function controls(n, must) {
  if (lang === 'en') return `${must ? 'mandatory ' : ''}${n === 1 ? 'control' : 'controls'}`;
  const r = n % 100;
  if (r >= 3 && r <= 10) return must ? 'ضوابط ملزمة' : 'ضوابط';
  if (r >= 11) return must ? 'ضابطا ملزما' : 'ضابطا';
  return must ? 'ضابط ملزم' : 'ضابط';
}

function flash(text) {
  const f = $('#flash'); f.textContent = text; f.classList.add('on');
  clearTimeout(flash.t); flash.t = setTimeout(() => f.classList.remove('on'), 2400);
}
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const l = Object.assign(document.createElement('a'), { href: url, download: name });
  l.click(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function chrome() {
  root.lang = lang; root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t('title');
  for (const [id, k] of [['t-title', 'title'], ['t-edition', 'edition'], ['ask', 'ask'], ['lead', 'lead'], ['l-emp', 'employees'], ['l-rev', 'revenue'], ['l-crit', 'critical'], ['skip', 'skip'], ['f-1', 'indep'], ['f-2', 'private'], ['f-code', 'code']]) $(`#${id}`).textContent = t(k);
  $('#lang').textContent = lang === 'ar' ? 'English' : 'العربية';
  $('#lang').lang = lang === 'ar' ? 'en' : 'ar';
  $('#theme').setAttribute('aria-label', t('theme'));
  $('#employees').value = a.entity.employees; $('#revenue').value = a.entity.revenue; $('#critical').checked = a.entity.critical;
  $('#tabs').setAttribute('aria-label', t('tabs'));
  $('#tabs').innerHTML = TABS.map((k) => `<button type="button" role="tab" id="tab-${k}" data-tab="${k}" aria-controls="main" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}">${t(`t_${k}`)}</button>`).join('');
}

function answer() {
  const s = core.scope(a.entity);
  let h;
  if (s.category) {
    const n = core.allControls(data).filter((c) => core.mandatory(c, s.category)).length;
    h = `<p class="count"><b>${n}</b><span>${controls(n, true)}</span></p><h2>${t(`s_${s.category}`)}</h2><p>${t(`w_${s.category}_${s.reason}`)} ${t('notified')}</p>`;
  } else if (s.reason === 'critical') h = `<h2>${t('s_critical')}</h2><p>${t('w_critical')}</p><p><a href="https://rawshan.3li.info/">${t('open_rawshan')}</a></p>`;
  else if (s.reason === 'micro') h = `<h2>${t('s_none')}</h2><p>${t('w_micro')}</p>`;
  else h = `<p>${t(`s_${s.reason}`)}</p>`;
  $('#answer').innerHTML = h;
}

function mark(c) { return st(c.id) || (core.mandatory(c, cat()) ? 'must' : 'should'); }
function band() {
  const cols = data.domains.map((d) => data.subcomponents.filter((s) => s.domain === d.id).map((s) => {
    const slots = s.controls.length === 2 ? [s.controls[0], null, s.controls[1]] : s.controls;
    const open = s.controls.filter((c) => core.mandatory(c, cat()) && !['done', 'na'].includes(st(c.id))).length;
    return `<button type="button" class="col" data-go="${s.id}" title="${esc(s[lang])}" aria-label="${s.id} ${esc(s[lang])}${open ? `${lang === 'ar' ? '،' : ','} ${t('left')} ${open}` : ''}">${slots.map((c) => `<i class="${c ? mark(c) : ''}"></i>`).join('')}<span>${s.id}</span></button>`;
  }).join('')).join('<hr aria-hidden="true">');
  $('#band').innerHTML = `<div class="cols" role="group" aria-label="${t('band')}">${cols}</div>`
    + `<ul class="key"><li class="say">${t('bandnote')}</li>${['must', 'should', 'done', 'partial', 'missing'].map((k) => `<li><span class="col"><i class="${k}"></i></span>${t(`k_${k}`)}</li>`).join('')}</ul>`;
}

/* controls */
function visible(s) {
  const hit = query ? new Set(core.search(data, query)) : null;
  return s.controls.filter((c) => {
    if (hit && !hit.has(c.id)) return false;
    if (show === 'all' || !cat()) return true;
    if (!core.mandatory(c, cat())) return false;
    return show === 'must' || !['done', 'na'].includes(st(c.id));
  });
}
function progress(s) {
  const must = s.controls.filter((c) => core.mandatory(c, cat()));
  const set = must.length ? must : s.controls;
  const n = set.filter((c) => st(c.id) === 'done').length;
  return `<small class="${n === set.length ? 'full' : ''}">${lang === 'ar' ? `طبق ${n} من ${set.length}` : `${n} of ${set.length} met`}</small>`;
}
const tag = (x) => (cat() ? `<span class="${core.mandatory(x, cat()) ? 'm' : ''}">${t(core.mandatory(x, cat()) ? 'must' : 'should')}</span>` : '');
function topic(s) {
  const clash = core.conflicts(data, a).find((c) => c.sub === s.id);
  return `<div class="inside"><p class="say">${s[`goal_${lang}`]}</p>`
    + visible(s).map((c) => `<div class="ctl" id="c-${c.id}"><div class="t">${num(c.id)}<p>${c[lang]}</p><small>${tag(c)}<span>${t('page', { n: c.page })}</span></small></div>`
      + (c.items ? `<fieldset class="min"><h4>${t('minimum')}</h4>${c.items.map((i) => `<label><input type="checkbox" data-item="${i.id}" ${a.items[i.id] ? 'checked' : ''}><span>${i[lang]} <small>${num(i.id)}${tag(i)}</small></span></label>`).join('')}</fieldset>` : '')
      + `<div class="set" role="group" aria-label="${c.id}">${core.STATUSES.map((v) => `<button type="button" data-set="${c.id}" data-v="${v}" aria-pressed="${st(c.id) === v}">${t(`st_${v}`)}</button>`).join('')}</div>`
      + (clash && clash.control === c.id ? `<p class="warn">${t('conflict', { c: num(c.id), n: clash.left.map(num).join(lang === 'ar' ? '، ' : ', ') })}</p>` : '')
      + `<div class="note"><label>${t('owner')}<input data-f="owner" data-c="${c.id}" value="${esc((a.controls[c.id] || {}).owner)}" maxlength="200"></label><label>${t('ev_field')}<input data-f="evidence" data-c="${c.id}" value="${esc((a.controls[c.id] || {}).evidence)}" maxlength="2000"></label></div></div>`).join('')
    + `<div class="help"><div><h4>${t('steps')}</h4><ul>${s.steps.map((x) => `<li>${x[lang]}</li>`).join('')}</ul></div><div><h4>${t('evidence')}</h4><ul>${s.evidence.map((x) => `<li>${x[lang]}</li>`).join('')}</ul></div><p>${t('ours')}</p></div>`
    + `<button type="button" class="btn alt" data-doc="${s.id}">${t('draft')}</button></div>`;
}
function rows() {
  const html = data.domains.map((d) => {
    const list = data.subcomponents.filter((s) => s.domain === d.id && visible(s).length);
    return list.length ? `<h3 class="dom">${d[lang]}</h3>${list.map((s) => `<details class="topic" id="s-${s.id}" data-s="${s.id}" ${opened.has(s.id) ? 'open' : ''}><summary>${num(s.id)}<b>${s[lang]}</b>${progress(s)}</summary>${opened.has(s.id) ? topic(s) : ''}</details>`).join('')}` : '';
  }).join('');
  $('#rows').innerHTML = html || `<p class="say">${t('nothing')}</p>`;
}
function side() {
  const e = core.evaluate(data, a);
  const m = e.mandatory;
  if (!cat()) { $('#side').innerHTML = `<p>${t('none_must')}</p>`; return; }
  const c = m.counts;
  const next = core.plan(data, a).flatMap((s) => s.subs).slice(0, 4);
  $('#side').innerHTML = `<div><p class="big">${m.percent ?? 0}%</p><p>${t('met')}</p></div>`
    + `<div class="bar" aria-hidden="true">${[['', c.done], ['p', c.partial], ['m', c.missing], ['n', c.na]].map(([k, n]) => `<i class="${k}" data-w="${(n / m.total) * 100}"></i>`).join('')}</div>`
    + `<dl>${['done', 'partial', 'missing', 'na', 'open'].map((k) => `<dt>${t(`st_${k}`)}</dt><dd>${c[k]}</dd>`).join('')}</dl><p>${t('counted')}</p>`
    + `<div class="first"><h3>${next.length ? t('first') : ''}</h3>${next.length ? `<ul>${next.map(({ sub }) => `<li><a href="#s-${sub.id}" data-go="${sub.id}">${num(sub.id)}<span>${sub[lang]}</span></a></li>`).join('')}</ul>` : `<p>${t('all_met')}</p>`}</div>`;
  $$('#side [data-w]').forEach((i) => i.style.setProperty('width', `${i.dataset.w}%`));
}

const VIEWS = {
  controls() {
    $('#main').innerHTML = `<div class="work"><div><div class="find"><input type="search" id="q" value="${esc(query)}" placeholder="${t('search')}" aria-label="${t('search')}"><div class="pick" role="group" aria-label="${t('filter')}">${['must', 'open', 'all'].map((k) => `<button type="button" data-show="${k}" aria-pressed="${show === k}">${t(`f_${k}`)}</button>`).join('')}</div></div><div id="rows"></div></div><aside class="side" id="side"></aside></div>`;
    rows(); side();
  },
  plan() {
    const start = a.start || today();
    const p = core.plan(data, a, start);
    $('#main').innerHTML = `<h2>${t('plan_h')}</h2><p class="say">${t('plan_p')}</p>${cat() ? `<label class="field noprint">${t('start')}<input type="date" id="start" value="${start}"></label>${p.map((s) => `<section class="stage"><h3>${t(`stage_${s.stage}`)}<span>${t('due', { d: day(s.due) })}</span></h3>${s.subs.length ? `<ul>${s.subs.map(({ sub, controls: cs, items }) => `<li>${num(sub.id)}<button type="button" class="link" data-go="${sub.id}">${sub[lang]}</button><span class="ids">${cs.map((c) => num(c.id)).join('')}</span><p>${(items[0] || sub.steps[0])[lang]}</p></li>`).join('')}</ul>` : `<p class="say">${t('stage_done')}</p>`}</section>`).join('')}<div class="row"><button type="button" class="btn alt" data-do="print">${t('print_plan')}</button></div>` : `<p class="field">${t('none_must')}</p>`}`;
  },
  docs() {
    const must = data.subcomponents.filter((s) => core.mandatory(s.controls[0], cat()));
    $('#main').innerHTML = `<h2>${t('docs_h')}</h2><p class="say">${t('docs_p')}</p><label class="field">${t('entity')}<input id="entity" value="${esc(a.entity.name)}" maxlength="200" autocomplete="organization"></label>${must.length ? `<button type="button" class="btn" data-do="docs">${t('all_docs')}</button>` : ''}<ul class="papers">${data.subcomponents.map((s) => `<li>${num(s.id)}<span>${s[lang]}${cat() ? `<small>${t(must.includes(s) ? 'must' : 'should')}</small>` : ''}</span><button type="button" class="btn alt" data-doc="${s.id}" aria-label="${t('draft')}: ${esc(s[lang])}">${t('word')}</button></li>`).join('')}</ul>`;
  },
  report() {
    const e = core.evaluate(data, a); const s = e.scope;
    const list = core.allControls(data).filter((c) => (s.category ? core.mandatory(c, s.category) : st(c.id)));
    const fact = (k, v, c = '') => `<div><span>${k}</span><b class="${c}">${v}</b></div>`;
    $('#main').innerHTML = `<div class="row"><button type="button" class="btn" data-do="print">${t('print')}</button><button type="button" class="btn alt" data-do="save">${t('save')}</button><button type="button" class="btn alt" data-do="open">${t('open')}</button><button type="button" class="btn alt" data-do="csv">${t('csv')}</button><button type="button" class="btn bad" data-do="clear">${t('clear')}</button><input type="file" id="file" accept=".json,application/json" hidden></div>`
      + `<div class="paper"><h2>${t('rep_h')}</h2><p class="say">${t('edition')}</p><div class="facts">${fact(t('rep_for'), esc(a.entity.name) || t('rep_unset'))}${fact(t('rep_cat'), s.category ? t(`s_${s.category}`) : t('rep_unset'))}${fact(t('rep_date'), day(today()))}${s.category ? fact(t('met'), `<span class="num p">${e.mandatory.percent ?? 0}%</span>`, 'p') : ''}</div>`
      + (list.length ? `<table class="rep"><thead><tr>${['control', 'text', 'status', 'owner', 'evidence'].map((k) => `<th scope="col">${t(`c_${k}`)}</th>`).join('')}</tr></thead><tbody>${list.map((c) => { const v = a.controls[c.id] || {}; return `<tr><th scope="row">${num(c.id)}</th><td>${c[lang]}</td><td class="s-${v.status || 'open'}">${t(`st_${v.status || 'open'}`)}</td><td>${esc(v.owner)}</td><td>${esc(v.evidence)}</td></tr>`; }).join('')}</tbody></table>` : `<p>${t('none_must')}</p>`)
      + `<p class="say">${t('counted')} ${t('indep')}</p></div>`;
  },
  sources() {
    $('#main').innerHTML = `<div class="src"><section><h2>${t('src_h')}</h2><p class="say">${t('src_1')}</p><ul><li><a href="${PDF}">${t('src_doc')}</a></li><li><a href="${NCA}">${t('src_page')}</a></li><li><a href="https://nca.gov.sa/ar/news/cybersecurity-violations/">${t('src_fine')}</a></li></ul></section>`
      + `<section><h3>${t('fine_h')}</h3><p class="say">${t('fine_p')}</p><div class="wide"><table><thead><tr><th scope="col">${t('fine_size')}</th><th scope="col">${t('fine_from')}</th><th scope="col">${t('fine_to')}</th></tr></thead><tbody>${FINES.map(([k, x, y]) => `<tr><th scope="row">${t(`size_${k}`)}</th><td>${num(x)}</td><td>${num(y)}</td></tr>`).join('')}</tbody></table></div><p class="say">${t('fine_unit')}</p></section>`
      + `<section><h3>${t('map_h')}</h3><p class="say">${t('map_p')}</p><div class="wide"><table><thead><tr><th scope="col">${t('c_topic')}</th><th scope="col">ECC-2:2024</th><th scope="col">ISO/IEC 27001:2022</th><th scope="col">NIST CSF 2.0</th></tr></thead><tbody>${data.subcomponents.map((s) => `<tr><th scope="row">${num(s.id)} ${s[lang]}</th>${['ecc', 'iso', 'csf'].map((k) => `<td>${s.related[k].map(num).join(' ')}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section></div>`;
  },
};

function refresh() { answer(); band(); }
function view(k, move) {
  tab = k;
  $$('#tabs button').forEach((b) => { const on = b.dataset.tab === k; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
  VIEWS[k]();
  if (move) { history.replaceState(null, '', `#${k}`); if ($('#tabs').getBoundingClientRect().top <= 0) scrollTo({ top: $('#main').getBoundingClientRect().top + scrollY - $('#tabs').offsetHeight }); }
}
function redraw(focus) {
  refresh(); side();
  const box = $(`#s-${focus.sub}`);
  if (!box) { rows(); return; }
  const s = data.subcomponents.find((x) => x.id === focus.sub);
  if (!visible(s).length) { rows(); ($('.topic summary') || $('#q')).focus({ preventScroll: true }); return; }
  $('summary small', box).outerHTML = progress(s);
  $('.inside', box).outerHTML = topic(s);
  const again = $(focus.sel, box) || $('summary', box);
  again.focus({ preventScroll: true });
}
function go(id) {
  const s = data.subcomponents.find((x) => x.id === id);
  query = ''; opened.add(id);
  if (!visible(s).length) show = 'all';
  view('controls'); history.replaceState(null, '', '#controls');
  $$('.col[data-go]').forEach((c) => c.setAttribute('aria-current', c.dataset.go === id));
  const box = $(`#s-${id}`);
  box.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  $('summary', box).focus({ preventScroll: true });
}
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const giveDoc = (id) => { const s = data.subcomponents.find((x) => x.id === id); download(draftName(s, lang), draft(s, a, lang), DOCX); };

const DO = {
  print: () => print(),
  save() { download('ncnicc-assessment.json', JSON.stringify(a, null, 1), 'application/json'); flash(t('saved')); },
  open: () => $('#file').click(),
  csv() { download('ncnicc-register.csv', core.csv(data, a, lang, Object.fromEntries(Object.keys(ui).map((k) => [k, ui[k][lang]]))), 'text/csv'); flash(t('saved')); },
  clear() { if (confirm(t('sure'))) { a = core.emptyAssessment(); opened.clear(); save(); chrome(); refresh(); view(tab); flash(t('cleared')); } },
  async docs() { for (const s of data.subcomponents.filter((x) => core.mandatory(x.controls[0], cat()))) { giveDoc(s.id); await new Promise((r) => setTimeout(r, 250)); } flash(t('saved')); },
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('button, a[data-go]');
  if (!b) return;
  const d = b.dataset;
  if (d.tab) view(d.tab, true);
  else if (d.go) { e.preventDefault(); go(d.go); }
  else if (d.set) {
    const c = a.controls[d.set] || (a.controls[d.set] = {});
    if (c.status === d.v) delete c.status; else c.status = d.v;
    if (!Object.keys(c).length) delete a.controls[d.set];
    save(); redraw({ sub: d.set.split('-').slice(0, 2).join('-'), sel: `[data-set="${d.set}"][data-v="${d.v}"]` });
  } else if (d.show) { show = d.show; view('controls'); $(`[data-show="${show}"]`).focus({ preventScroll: true }); }
  else if (d.doc) { giveDoc(d.doc); flash(t('saved')); }
  else if (d.do) DO[d.do]();
  else if (b.id === 'lang') { lang = lang === 'ar' ? 'en' : 'ar'; store.set('ncnicc:lang', lang); chrome(); refresh(); view(tab); }
  else if (b.id === 'theme') { const now = root.dataset.theme === 'dark' ? 'light' : 'dark'; root.dataset.theme = now; store.set('ncnicc:theme', now); }
});
document.addEventListener('toggle', (e) => {
  const box = e.target;
  if (!box.matches?.('.topic')) return;
  if (box.open) { opened.add(box.dataset.s); if (!$('.inside', box)) box.insertAdjacentHTML('beforeend', topic(data.subcomponents.find((s) => s.id === box.dataset.s))); } else opened.delete(box.dataset.s);
}, true);
document.addEventListener('input', (e) => {
  const x = e.target; const d = x.dataset;
  if (['employees', 'revenue'].includes(x.id)) { a.entity[x.id] = x.value === '' || Number(x.value) < 0 ? '' : Number(x.value); save(); refresh(); view(tab); }
  else if (x.id === 'q') { query = x.value; rows(); }
  else if (x.id === 'entity') { a.entity.name = x.value; save(); }
  else if (d.f) {
    const c = a.controls[d.c] || (a.controls[d.c] = {});
    if (x.value.trim()) c[d.f] = x.value; else delete c[d.f];
    if (!Object.keys(c).length) delete a.controls[d.c];
    save();
  }
});
document.addEventListener('change', async (e) => {
  const x = e.target;
  if (x.id === 'critical') { a.entity.critical = x.checked; save(); refresh(); view(tab); }
  else if (x.dataset.item) { const i = x.dataset.item; if (x.checked) a.items[i] = true; else delete a.items[i]; save(); redraw({ sub: i.split('-').slice(0, 2).join('-'), sel: `[data-item="${i}"]` }); }
  else if (x.id === 'start' && x.value) { a.start = x.value; save(); view('plan'); $('#start').focus(); }
  else if (x.id === 'file' && x.files[0]) {
    try {
      const j = JSON.parse(await x.files[0].text());
      if (j.schema !== core.SCHEMA) throw new Error('schema');
      a = core.clean(data, j); save(); chrome(); refresh(); view(tab); flash(t('opened'));
    } catch { flash(t('badfile')); }
  }
});
document.addEventListener('keydown', (e) => {
  if (!e.target.matches?.('[role=tab]') || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  const step = (e.key === 'ArrowLeft') === (lang === 'ar') ? 1 : -1;
  const i = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (TABS.indexOf(tab) + step + TABS.length) % TABS.length;
  view(TABS[i], true); $(`#tab-${TABS[i]}`).focus();
});

const theme = store.get('ncnicc:theme');
root.dataset.theme = theme === 'dark' || theme === 'light' ? theme : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
chrome(); refresh(); view(tab);
