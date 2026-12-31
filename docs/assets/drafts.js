// A starting document for each of the 22 subcomponents: the text that the first control asks the entity to write and approve.
import { docx, writer } from './docx.js';
import { mandatory, scope } from './core.js';

const L = {
  ar: { req: (t) => `متطلبات ${t}`, blank: 'اسم الجهة', facts: ['الجهة', 'الإصدار', 'تاريخ الاعتماد', 'المراجعة القادمة', 'المسؤول عن الوثيقة'], v: 'مسودة 1',
    h: ['الهدف', 'النطاق', 'المتطلبات', 'خطوات التنفيذ', 'الأدلة المطلوب حفظها', 'المراجعة', 'الاعتماد'],
    scope: (n) => `تسري هذه الوثيقة على العاملين في ${n} وعلى كل طرف خارجي يستخدم أنظمتها أو بياناتها.`,
    cols: ['الرقم', 'المتطلب', 'الحالة لدى الهيئة', 'المسؤول'], must: 'ملزم', should: 'موصى به',
    steps: 'هذه الخطوات اقتراح من الأداة وليست من نص الهيئة، فعدلها بما يناسب جهتك.', scols: ['الخطوة', 'المسؤول', 'الموعد'],
    review: 'تراجع هذه الوثيقة دوريا وكلما تغيرت الأنظمة أو المتطلبات التشريعية، ويسجل تاريخ كل مراجعة ونتيجتها هنا.', rcols: ['تاريخ المراجعة', 'ما تغير', 'المراجع'],
    acols: ['الدور', 'الاسم', 'التوقيع', 'التاريخ'], roles: ['أعدها', 'راجعها', 'اعتمدها صاحب الصلاحية'],
    foot: 'مسودة مبنية على NCNICC-1:2025، وليست وثيقة صادرة عن الهيئة الوطنية للأمن السيبراني', from: 'المتطلبات صياغة مختصرة منا، والنص المعتمد هو وثيقة الهيئة.' },
  en: { req: (t) => `${t}: requirements`, blank: 'Entity name', facts: ['Entity', 'Version', 'Approved on', 'Next review', 'Document owner'], v: 'Draft 1',
    h: ['Purpose', 'Scope', 'Requirements', 'Steps', 'Evidence to keep', 'Review', 'Approval'],
    scope: (n) => `This document applies to the staff of ${n} and to every third party that uses its systems or data.`,
    cols: ['Number', 'Requirement', 'NCA status', 'Owner'], must: 'Mandatory', should: 'Recommended',
    steps: 'These steps are a suggestion of the toolkit and not the text of the NCA. Change them to suit your entity.', scols: ['Step', 'Owner', 'Date'],
    review: 'This document is reviewed from time to time and whenever systems or legal requirements change. Record the date and result of each review here.', rcols: ['Review date', 'What changed', 'Reviewer'],
    acols: ['Role', 'Name', 'Signature', 'Date'], roles: ['Prepared by', 'Reviewed by', 'Approved by the authorised official'],
    foot: 'A draft based on NCNICC-1:2025. It is not a document of the National Cybersecurity Authority', from: 'The requirements are our short wording. The text that counts is the document of the NCA.' },
};

export const draftName = (sub, lang) => `NCNICC-${sub.id}-${lang}.docx`;

export function draft(sub, assessment, lang) {
  const w = L[lang]; const rtl = lang === 'ar'; const { p, table } = writer(rtl);
  const { category } = scope(assessment.entity);
  const name = assessment.entity.name || `[${w.blank}]`;
  const title = w.req(sub[lang]);
  const status = (i) => (category ? (mandatory(i, category) ? w.must : w.should) : '');
  const owner = (id) => (assessment.controls[id] || {}).owner || '';
  const rows = sub.controls.flatMap((c) => [c, ...(c.items || [])]).map((i) => [i.id, i[lang], status(i), owner(i.id)]);
  const h = (i) => p(w.h[i], { style: 'Heading1' });
  const body = p(title, { style: 'Title' })
    + table(w.facts.map((f, i) => [f, [name, w.v, '', '', ''][i]]), [2700, 6800], false)
    + h(0) + p(sub[`goal_${lang}`])
    + h(1) + p(w.scope(name))
    + h(2) + p(w.from, { style: 'Note' }) + table([w.cols, ...rows], [1250, 5150, 1400, 1700])
    + h(3) + p(w.steps, { style: 'Note' }) + table([w.scols, ...sub.steps.map((s) => [s[lang], '', ''])], [6000, 1900, 1600])
    + h(4) + sub.evidence.map((e) => p(e[lang])).join('')
    + h(5) + p(w.review) + table([w.rcols, ['', '', ''], ['', '', '']], [2200, 5000, 2300])
    + h(6) + table([w.acols, ...w.roles.map((r) => [r, '', '', ''])], [3000, 2700, 2200, 1600]);
  return docx(body, { rtl, title: `${title} ${sub.id}`, footer: w.foot });
}
