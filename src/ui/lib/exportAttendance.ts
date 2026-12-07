/**
 * Exportación del Registro de Asistencia en el formato institucional
 * (ESPOCH · Facultad de Mecánica), a PDF y Excel.
 * Soporta un día individual o TODO el período (una hoja por fecha de clase).
 *
 * Las librerías (jspdf, xlsx) se cargan bajo demanda con import() dinámico
 * para no engordar el bundle inicial de la aplicación.
 */
import type { jsPDF } from 'jspdf'
import type autoTableType from 'jspdf-autotable'
import type * as XLSXType from 'xlsx'
import type { AttendanceReport } from '@/application/use-cases/getAttendanceReport'

const formatDate = (isoDate: string) => {
  const [y, m, d] = isoDate.split('-')
  return `${d}/${m}/${y}`
}

/** «Miércoles, 10/06/2026» — la fecha de clase siempre visible al imprimir. */
const formatClassDate = (isoDate: string) => {
  const weekday = new Date(`${isoDate}T12:00:00`).toLocaleDateString('es-EC', { weekday: 'long' })
  const capitalized = weekday.charAt(0).toUpperCase() + weekday.slice(1)
  return `${capitalized}, ${formatDate(isoDate)}`
}

const todayIso = () => new Date().toISOString().slice(0, 10)

const subjectSlug = (subject: string) =>
  subject.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\W+/g, '_').toLowerCase()

export interface AttendanceExportOptions {
  /** Nombre del técnico responsable que firma el reporte. */
  technicianName: string
}

// ---------- PDF ----------

async function loadPdf(): Promise<{ jsPDF: typeof jsPDF; autoTable: typeof autoTableType }> {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  return { jsPDF, autoTable: autoTableModule.default }
}

/** Dibuja UNA hoja de asistencia (formato institucional) en la página actual. */
function renderAttendancePage(
  doc: jsPDF,
  autoTable: typeof autoTableType,
  report: AttendanceReport,
  options: AttendanceExportOptions,
): void {
  const pageWidth = doc.internal.pageSize.getWidth()
  const center = pageWidth / 2

  // Encabezado institucional
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('Escuela Superior Politécnica de Chimborazo', center, 18, { align: 'center' })
  doc.setFontSize(12)
  doc.setFont('helvetica', 'normal')
  doc.text('Facultad de Mecánica', center, 25, { align: 'center' })
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('Registro de Asistencia de Estudiantes', center, 33, { align: 'center' })

  // Fecha de clase: SIEMPRE visible y destacada al imprimir
  doc.setFontSize(11)
  doc.setFont('helvetica', 'bold')
  doc.text(`Fecha de Clase: ${formatClassDate(report.attendanceDate)}`, center, 41, {
    align: 'center',
  })

  // Metadatos
  doc.setFontSize(10)
  let y = 52
  const meta: [string, string][] = [
    ['Carrera:', report.career],
    ['Asignatura:', report.subject],
    ['Docente:', report.teacher],
    ['Laboratorio:', report.laboratory],
    ['Período:', report.period],
    ['Fecha de Generación:', formatDate(todayIso())],
    ['Fecha de Asistencia:', formatDate(report.attendanceDate)],
  ]
  for (const [label, value] of meta) {
    doc.setFont('helvetica', 'bold')
    doc.text(label, 16, y)
    doc.setFont('helvetica', 'normal')
    doc.text(value, 16 + doc.getTextWidth(label) + 2, y)
    y += 6
  }

  // Tabla de asistencia
  autoTable(doc, {
    startY: y + 3,
    head: [['No.', 'NOMBRES', 'APELLIDOS', 'CÓDIGO', 'CHECK']],
    body: report.rows.map((r) => [String(r.no), r.firstName, r.lastName, r.studentCode, '']),
    styles: { fontSize: 9.5, cellPadding: 2.5, lineColor: [60, 60, 60], lineWidth: 0.2 },
    headStyles: {
      fillColor: [37, 41, 60],
      textColor: 255,
      fontSize: 9.5,
      halign: 'center',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 14 },
      3: { halign: 'center', cellWidth: 26 },
      4: { halign: 'center', cellWidth: 22 },
    },
    theme: 'grid',
    // Dibuja el visto (✓) como vector para evitar problemas de fuente
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        const { x, y: cy, width, height } = data.cell
        const cx = x + width / 2
        const cyy = cy + height / 2
        doc.setDrawColor(20, 120, 60)
        doc.setLineWidth(0.5)
        doc.line(cx - 2.2, cyy + 0.2, cx - 0.6, cyy + 1.8)
        doc.line(cx - 0.6, cyy + 1.8, cx + 2.4, cyy - 1.8)
      }
    },
  })

  // Firma del técnico responsable
  const tableEnd = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
  const signY = Math.min(tableEnd + 35, doc.internal.pageSize.getHeight() - 25)
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.text('……………………………………………………..', center, signY, { align: 'center' })
  doc.setFont('helvetica', 'bold')
  doc.text(options.technicianName, center, signY + 6, { align: 'center' })
  doc.setFont('helvetica', 'normal')
  doc.text('Técnico Responsable del Laboratorio', center, signY + 12, { align: 'center' })
}

/** PDF de un solo día. */
export async function exportAttendancePdf(
  report: AttendanceReport,
  options: AttendanceExportOptions,
): Promise<void> {
  const { jsPDF, autoTable } = await loadPdf()
  const doc = new jsPDF({ orientation: 'portrait', format: 'a4' })
  renderAttendancePage(doc, autoTable, report, options)
  doc.save(`registro_asistencia_${report.attendanceDate.replaceAll('-', '')}.pdf`)
}

/** PDF de TODO el período: una hoja de asistencia por cada fecha de clase. */
export async function exportPeriodAttendancePdf(
  days: AttendanceReport[],
  options: AttendanceExportOptions,
): Promise<void> {
  if (days.length === 0) return
  const { jsPDF, autoTable } = await loadPdf()
  const doc = new jsPDF({ orientation: 'portrait', format: 'a4' })
  days.forEach((report, i) => {
    if (i > 0) doc.addPage()
    renderAttendancePage(doc, autoTable, report, options)
  })
  doc.save(`registro_asistencia_periodo_${subjectSlug(days[0].subject)}.pdf`)
}

// ---------- Excel ----------

function attendanceSheet(
  XLSX: typeof XLSXType,
  report: AttendanceReport,
  options: AttendanceExportOptions,
): XLSXType.WorkSheet {
  const header: (string | number)[][] = [
    ['Escuela Superior Politécnica de Chimborazo'],
    ['Facultad de Mecánica'],
    ['Registro de Asistencia de Estudiantes'],
    ['Fecha de Clase:', formatClassDate(report.attendanceDate)],
    [],
    ['Carrera:', report.career],
    ['Asignatura:', report.subject],
    ['Docente:', report.teacher],
    ['Laboratorio:', report.laboratory],
    ['Período:', report.period],
    ['Fecha de Generación:', formatDate(todayIso())],
    ['Fecha de Asistencia:', formatDate(report.attendanceDate)],
    [],
    ['No.', 'NOMBRES', 'APELLIDOS', 'CÓDIGO', 'CHECK'],
  ]
  const body = report.rows.map((r) => [r.no, r.firstName, r.lastName, r.studentCode, '✓'])
  const footer: (string | number)[][] = [
    [],
    [],
    ['', '', '……………………………………………………..'],
    ['', '', options.technicianName],
    ['', '', 'Técnico Responsable del Laboratorio'],
  ]
  const worksheet = XLSX.utils.aoa_to_sheet([...header, ...body, ...footer])
  worksheet['!cols'] = [{ wch: 6 }, { wch: 26 }, { wch: 26 }, { wch: 10 }, { wch: 8 }]
  return worksheet
}

/** Excel de un solo día. */
export async function exportAttendanceExcel(
  report: AttendanceReport,
  options: AttendanceExportOptions,
): Promise<void> {
  const XLSX = await import('xlsx')
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, attendanceSheet(XLSX, report, options), 'Asistencia')
  XLSX.writeFile(workbook, `registro_asistencia_${report.attendanceDate.replaceAll('-', '')}.xlsx`)
}

/**
 * Excel de TODO el período: una hoja «Resumen» (clases por fecha) +
 * una hoja de asistencia por cada fecha de clase.
 */
export async function exportPeriodAttendanceExcel(
  days: AttendanceReport[],
  options: AttendanceExportOptions,
): Promise<void> {
  if (days.length === 0) return
  const XLSX = await import('xlsx')
  const workbook = XLSX.utils.book_new()

  const summary = XLSX.utils.aoa_to_sheet([
    ['Registro de Asistencia — Resumen del período'],
    ['Asignatura:', days[0].subject],
    ['Docente:', days[0].teacher],
    ['Laboratorio:', days[0].laboratory],
    ['Período:', days[0].period],
    [],
    ['Fecha', 'Estudiantes'],
    ...days.map((d) => [formatDate(d.attendanceDate), d.rows.length]),
    [],
    ['Total de clases:', days.length],
  ])
  summary['!cols'] = [{ wch: 24 }, { wch: 14 }]
  XLSX.utils.book_append_sheet(workbook, summary, 'Resumen')

  for (const day of days) {
    XLSX.utils.book_append_sheet(
      workbook,
      attendanceSheet(XLSX, day, options),
      formatDate(day.attendanceDate).replaceAll('/', '-'),
    )
  }

  XLSX.writeFile(workbook, `registro_asistencia_periodo_${subjectSlug(days[0].subject)}.xlsx`)
}
