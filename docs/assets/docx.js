// Writes a Word file with nothing but this module. A docx is a zip of XML parts, stored here without compression.
const enc = new TextEncoder();
const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export function zip(files) {
  const parts = []; const dir = []; let at = 0;
  for (const [name, text] of files) {
    const n = enc.encode(name); const d = enc.encode(text); const sum = crc(d);
    const head = (sig, extra) => {
      const v = new DataView(new ArrayBuffer(extra ? 46 : 30)); let p = 0;
      const w2 = (x) => { v.setUint16(p, x, true); p += 2; }; const w4 = (x) => { v.setUint32(p, x, true); p += 4; };
      w4(sig); if (extra) w2(20); w2(20); w2(0x0800); w2(0); w2(0); w2(0x21); w4(sum); w4(d.length); w4(d.length); w2(n.length); w2(0);
      if (extra) { w2(0); w2(0); w2(0); w4(0); w4(at); }
      return new Uint8Array(v.buffer);
    };
    dir.push(head(0x02014b50, true), n);
    const h = head(0x04034b50, false);
    parts.push(h, n, d); at += h.length + n.length + d.length;
  }
  const size = dir.reduce((a, b) => a + b.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  const out = new Uint8Array(at + size + 22); let p = 0;
  for (const b of [...parts, ...dir, new Uint8Array(e.buffer)]) { out.set(b, p); p += b.length; }
  return out;
}

const x = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function writer(rtl) {
  // Control numbers read left to right, so inside Arabic they get a run of their own.
  const runs = (text, b) => String(text ?? '').split(/(\d+(?:-\d+){1,3})/).filter(Boolean).map((t) => {
    const ar = rtl && !/^\d+(?:-\d+)+$/.test(t);
    return `<w:r><w:rPr>${b ? '<w:b/><w:bCs/>' : ''}${ar ? '<w:rtl/>' : ''}</w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
  }).join('');
  const p = (text, { style, bold } = {}) => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${rtl ? '<w:bidi/>' : ''}</w:pPr>${runs(text, bold)}</w:p>`;
  const table = (rows, widths, header = true) => {
    const total = widths.reduce((a, b) => a + b, 0);
    return `<w:tbl><w:tblPr>${rtl ? '<w:bidiVisual/>' : ''}<w:tblW w:w="${total}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="A9B4BD"/>`).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`
      + rows.map((r, i) => `<w:tr><w:trPr><w:cantSplit/>${header && i === 0 ? '<w:tblHeader/>' : ''}</w:trPr>${r.map((c, j) => `<w:tc><w:tcPr><w:tcW w:w="${widths[j]}" w:type="dxa"/>${header && i === 0 ? '<w:shd w:val="clear" w:color="auto" w:fill="E3EAEC"/>' : ''}</w:tcPr>${p(c, { style: 'Cell', bold: header && i === 0 })}</w:tc>`).join('')}</w:tr>`).join('') + '</w:tbl>' + p('', { style: 'Gap' });
  };
  return { p, table };
}

export function docx(body, { rtl, title, footer }) {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const font = '<w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI" w:eastAsia="Segoe UI"/>';
  const st = (id, size, o = {}) => `<w:style w:type="paragraph" ${id === 'Normal' ? 'w:default="1" ' : ''}w:styleId="${id}"><w:name w:val="${o.name || id}"/>${id === 'Normal' ? '' : '<w:basedOn w:val="Normal"/>'}<w:qFormat/><w:pPr>${o.level != null ? '<w:keepNext/>' : ''}<w:spacing w:before="${o.before || 0}" w:after="${o.after ?? 120}" w:line="${o.line || 300}" w:lineRule="auto"/>${o.level != null ? `<w:outlineLvl w:val="${o.level}"/>` : ''}</w:pPr><w:rPr>${font}${o.bold ? '<w:b/><w:bCs/>' : ''}<w:color w:val="${o.color || '17232D'}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;
  const styles = `${H}<w:styles ${W}>${st('Normal', 22)}${st('Title', 38, { bold: 1, after: 60, line: 264, color: '0B4F5C' })}${st('Heading1', 26, { name: 'heading 1', bold: 1, before: 300, after: 100, level: 0, color: '0B4F5C' })}${st('Cell', 20, { after: 0, line: 276 })}${st('Note', 18, { color: '52626E' })}${st('Gap', 8, { after: 0, line: 240 })}</w:styles>`;
  const foot = `<w:p><w:pPr><w:pStyle w:val="Note"/>${rtl ? '<w:bidi/>' : ''}</w:pPr><w:r><w:rPr>${rtl ? '<w:rtl/>' : ''}</w:rPr><w:t xml:space="preserve">${x(footer)}  </w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`;
  const T = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  return zip([
    ['[Content_Types].xml', `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${T}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${T}.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="${T}.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ['docProps/core.xml', `${H}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${x(title)}</dc:title></cp:coreProperties>`],
    ['word/_rels/document.xml.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${R}/footer" Target="footer1.xml"/></Relationships>`],
    ['word/styles.xml', styles],
    ['word/footer1.xml', `${H}<w:ftr ${W}>${foot}</w:ftr>`],
    ['word/document.xml', `${H}<w:document ${W}><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:right="1200" w:bottom="1100" w:left="1200" w:header="600" w:footer="500" w:gutter="0"/>${rtl ? '<w:bidi/>' : ''}</w:sectPr></w:body></w:document>`],
  ]);
}
