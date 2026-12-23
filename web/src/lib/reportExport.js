const currencyFormat = '"S/ "#,##0.00';
const money = (value) => `S/ ${Number(value).toFixed(2)}`;
const dateTime = (value) => new Date(value).toLocaleString('es-PE', { timeZone: 'America/Lima', dateStyle: 'short', timeStyle: 'short' });
const stateLabel = (value) => ({ pendiente: 'Pendiente', confirmada: 'Confirmada', realizada: 'Realizada', cancelada: 'Cancelada', no_asistio: 'No asistió', pagada: 'Pagada', anulada: 'Anulada' }[value] || value);

// A single snapshot feeds both formats so the exported amounts reconcile.
export function reportSections({ sales, appointments, clients, barberNames, days }) {
  const paid = sales.filter((sale) => sale.estado === 'pagada');
  const gross = paid.reduce((sum, sale) => sum + Number(sale.total), 0);
  const tips = paid.reduce((sum, sale) => sum + Number(sale.propina), 0);
  return [
    { name: 'Resumen', head: ['Indicador', 'Valor'], rows: [
      ['Ingresos cobrados (S/)', gross], ['Propinas (S/)', tips],
      ['Total recibido con propinas (S/)', gross + tips], ['Ventas pagadas', paid.length],
      ['Promedio por venta (S/)', paid.length ? gross / paid.length : 0],
      ['Citas del periodo', appointments.length], ['Clientes registrados (total actual)', clients],
    ] },
    { name: 'Ingresos diarios', head: ['Fecha', 'Ingresos cobrados'], rows: days.map((day) => [day.key, day.sum]), currency: [1] },
    { name: 'Métodos de pago', head: ['Método', 'Ventas pagadas', 'Ingresos', 'Propinas'], rows: ['efectivo', 'yape', 'plin', 'tarjeta'].map((method) => {
      const items = paid.filter((sale) => sale.metodo_pago === method);
      return [method, items.length, items.reduce((n, item) => n + Number(item.total), 0), items.reduce((n, item) => n + Number(item.propina), 0)];
    }), currency: [2, 3] },
    { name: 'Estado de citas', head: ['Estado', 'Cantidad'], rows: ['pendiente', 'confirmada', 'realizada', 'cancelada', 'no_asistio'].map((state) => [stateLabel(state), appointments.filter((item) => item.estado === state).length]) },
    { name: 'Citas por barbero', head: ['Barbero', 'Citas del periodo'], rows: Object.entries(appointments.reduce((counts, item) => {
      const key = item.barbero_id || 'sin-asignar'; counts[key] = (counts[key] || 0) + 1; return counts;
    }, {})).sort((a, b) => b[1] - a[1]).map(([id, count]) => [barberNames[id] || 'Sin asignar', count]) },
    { name: 'Detalle de ventas', head: ['Fecha (Perú)', 'Venta', 'Estado', 'Pago', 'Importe', 'Propina', 'Total recibido'], rows: sales.map((sale) => [dateTime(sale.creado_en), sale.id, stateLabel(sale.estado), sale.metodo_pago, Number(sale.total), Number(sale.propina), sale.estado === 'pagada' ? Number(sale.total) + Number(sale.propina) : 0]), currency: [4, 5, 6] },
    { name: 'Detalle de citas', head: ['Fecha (Perú)', 'Cita', 'Barbero', 'Servicio', 'Estado'], rows: appointments.map((item) => [dateTime(item.inicia_en), item.id, barberNames[item.barbero_id] || 'Sin asignar', item.servicios?.nombre || 'Sin servicio', stateLabel(item.estado)]) },
  ];
}

function download(buffer, type, name) {
  const url = URL.createObjectURL(new Blob([buffer], { type }));
  const link = document.createElement('a'); link.href = url; link.download = name;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function createReportWorkbook(report) {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = report.business; workbook.created = new Date();
  const sections = reportSections(report);
  for (const section of sections) {
    const sheet = workbook.addWorksheet(section.name, { views: [{ state: 'frozen', ySplit: 5 }], pageSetup: { paperSize: 9, orientation: section.head.length > 4 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    const count = section.head.length;
    sheet.columns = section.head.map((label, index) => ({ width: label === 'Venta' || label === 'Cita' ? 39 : index === 0 ? 29 : 25 }));
    sheet.mergeCells(1, 1, 1, count); sheet.getCell('A1').value = report.business;
    sheet.mergeCells(2, 1, 2, count); sheet.getCell('A2').value = `Reporte operativo - ${section.name}`;
    sheet.mergeCells(3, 1, 3, count); sheet.getCell('A3').value = `Periodo: ${report.period} (Perú)`;
    sheet.mergeCells(4, 1, 4, count); sheet.getCell('A4').value = `Generado: ${dateTime(workbook.created)}`;
    sheet.getRow(1).font = { name: 'Calibri', size: 18, bold: true, color: { argb: 'FF243447' } };
    sheet.getRow(1).height = 30; sheet.getRow(2).font = { name: 'Calibri', size: 13, bold: true };
    sheet.getRow(2).height = 25;
    sheet.getRow(5).values = section.head;
    sheet.getRow(5).height = 28;
    sheet.getRow(5).eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF243447' } }; cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }; });
    for (const [index, values] of section.rows.entries()) {
      const excelValues = [...values];
      if (section.name === 'Ingresos diarios') excelValues[0] = new Date(`${values[0]}T00:00:00Z`);
      // Excel has no timezone. Store Peru wall time and label the column accordingly.
      if (section.name === 'Detalle de ventas') excelValues[0] = new Date(new Date(report.sales[index].creado_en).getTime() - 5 * 60 * 60 * 1000);
      if (section.name === 'Detalle de citas') excelValues[0] = new Date(new Date(report.appointments[index].inicia_en).getTime() - 5 * 60 * 60 * 1000);
      const row = sheet.addRow(excelValues); row.height = 32;
      row.eachCell((cell) => {
        cell.font = { name: 'Calibri', size: 11 };
        cell.alignment = { vertical: 'middle', wrapText: true };
        if (index % 2 === 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F4F8' } };
      });
      for (const col of section.currency || []) row.getCell(col + 1).numFmt = currencyFormat;
      if (excelValues[0] instanceof Date) row.getCell(1).numFmt = section.name === 'Ingresos diarios' ? 'dd/mm/yyyy' : 'dd/mm/yyyy hh:mm';
      if (section.name === 'Resumen' && values[0].includes('(S/)')) row.getCell(2).numFmt = currencyFormat;
    }
    if (!section.rows.length) sheet.addRow(['Sin registros en el periodo.']);
    sheet.autoFilter = { from: { row: 5, column: 1 }, to: { row: Math.max(5, sheet.rowCount), column: count } };
    sheet.pageSetup.printTitlesRow = '1:5';
    sheet.headerFooter.oddFooter = '&LReporte operativo&R Página &P de &N';
  }
  return workbook;
}

export async function createReportPdf(report) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setProperties({ title: `Reporte operativo - ${report.period}`, author: report.business });
  let y = 38;
  for (const section of reportSections(report)) {
    if (y > 155) { doc.addPage(); y = 38; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(36, 52, 71);
    doc.text(section.name, 14, y);
    const rows = section.rows.map((row) => row.map((value, index) => (section.currency || []).includes(index) || (section.name === 'Resumen' && index === 1 && row[0].includes('(S/)')) ? money(value) : String(value)));
    autoTable(doc, {
      startY: y + 4, head: [section.head], body: rows.length ? rows : [['Sin registros en el periodo.']],
      theme: 'striped', margin: { top: 38, bottom: 16, left: 14, right: 14 },
      styles: { font: 'helvetica', fontSize: 9, cellPadding: 3, overflow: 'linebreak' },
      headStyles: { fillColor: [36, 52, 71], textColor: 255 }, alternateRowStyles: { fillColor: [240, 244, 248] },
      rowPageBreak: 'avoid',
      columnStyles: Object.fromEntries((section.currency || []).map((index) => [index, { halign: 'right' }])),
    });
    y = doc.lastAutoTable.finalY + 14;
  }
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(36, 52, 71);
    doc.text(doc.splitTextToSize(report.business, 265)[0], 14, 14);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.text(`Reporte operativo | Periodo: ${report.period} (Perú)`, 14, 22);
    doc.setDrawColor(190, 160, 100); doc.line(14, 28, 283, 28);
    doc.setFontSize(8); doc.setTextColor(90);
    doc.text(`Generado: ${dateTime(new Date())} | Ingresos de ventas pagadas; propinas separadas.`, 14, 202);
    doc.text(`Página ${page} de ${pageCount}`, 283, 202, { align: 'right' });
  }
  return doc;
}

export async function exportReport(format, report) {
  const filename = `reporte_${report.filePeriod}`;
  if (format === 'xlsx') {
    const workbook = await createReportWorkbook(report);
    download(await workbook.xlsx.writeBuffer(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', `${filename}.xlsx`);
  } else {
    const doc = await createReportPdf(report); doc.save(`${filename}.pdf`);
  }
}
