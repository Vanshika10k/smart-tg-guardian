const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');

async function sendReport(res, format, title, columns, rows) {
  const file = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  if (format === 'xlsx') {
    const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet(title.slice(0, 31));
    ws.columns = columns.map(c => ({ header: c.header, key: c.key, width: c.width || 18 }));
    ws.getRow(1).font = { bold: true };
    rows.forEach(r => ws.addRow(r));
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${file}.xlsx"`);
    await wb.xlsx.write(res); return res.end();
  }
  if (format === 'pdf') {
    const doc = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${file}.pdf"`);
    doc.pipe(res);
    doc.fontSize(16).text(`S.B. Jain Institute - ${title}`).fontSize(8).fillColor('#555').text(`Generated ${new Date().toLocaleString()}`).moveDown();
    const w = (doc.page.width - 72) / columns.length;
    const line = (vals, bold) => { const y = doc.y; doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8).fillColor('#000'); let h = 0;
      vals.forEach((v, i) => { const t = String(v ?? ''); doc.text(t, 36 + i * w, y, { width: w - 4 }); h = Math.max(h, doc.heightOfString(t, { width: w - 4 })); });
      doc.y = y + h + 4; if (doc.y > doc.page.height - 50) doc.addPage(); };
    line(columns.map(c => c.header), true);
    rows.forEach(r => line(columns.map(c => r[c.key])));
    return doc.end();
  }
  res.json({ success: true, title, columns, data: rows });
}
module.exports = { sendReport };
