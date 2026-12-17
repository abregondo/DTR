import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { HistoryRow, Profile } from '../../types'
import { formatHours } from '../hours'
import { formatDate, formatDay, formatTime } from '../time'

const MAROON: [number, number, number] = [128, 0, 0]
const DARK: [number, number, number] = [30, 30, 30]
const GREY: [number, number, number] = [110, 110, 110]

interface DtrPdfOptions {
  profile: Profile
  records: HistoryRow[]
  from: string
  to: string
}

export function generateDtrPdf({ profile, records, from, to }: DtrPdfOptions): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const margin = 14
  const contentW = pageW - margin * 2

  let y = drawHeader(doc, pageW, margin)
  y = drawInfoBlock(doc, profile, from, to, margin, y, contentW)

  let finalY = y + 4
  autoTable(doc, {
    startY: finalY,
    margin: { left: margin, right: margin, top: 24, bottom: 20 },
    head: [
      [
        '#',
        'Date',
        'Day',
        'AM In',
        'AM Out',
        'PM In',
        'PM Out',
        'Hrs',
        'Cum. Hrs',
      ],
    ],
    body: records.map((r, i) => [
      String(i + 1),
      formatDate(r.attendance_date),
      formatDay(r.attendance_date),
      formatTime(r.morning_time_in),
      formatTime(r.morning_time_out),
      formatTime(r.afternoon_time_in),
      formatTime(r.afternoon_time_out),
      formatHours(r.total_hours),
      formatHours(r.accumulated_hours),
    ]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 1.6,
      lineColor: [200, 200, 200],
      lineWidth: 0.1,
      textColor: DARK,
      halign: 'center',
      valign: 'middle',
    },
    headStyles: {
      fillColor: MAROON,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: { fillColor: [253, 243, 243] },
    columnStyles: {
      0: { cellWidth: 10 },
      1: { cellWidth: 32, halign: 'left' },
      2: { cellWidth: 18 },
      3: { cellWidth: 22 },
      4: { cellWidth: 22 },
      5: { cellWidth: 22 },
      6: { cellWidth: 22 },
      7: { cellWidth: 16, fontStyle: 'bold' },
      8: { cellWidth: 18, fontStyle: 'bold', textColor: MAROON },
    },
    didDrawPage: (data) => {
      finalY = data.cursor?.y ?? finalY
      if (data.pageNumber > 1) {
        drawContinuationHeader(doc, pageW, margin)
      }
      drawPageFooter(doc, pageW, pageH, margin)
    },
  })

  const totalHours = records.reduce((s, r) => s + Number(r.total_hours), 0)
  y = drawTotals(doc, records.length, totalHours, margin, finalY + 6, contentW)
  y = drawSignatures(doc, profile, margin, y + 12, contentW, pageH)
  drawDatePrepared(doc, margin, pageH)

  const safeId = profile.student_id.replace(/[^A-Za-z0-9-]/g, '')
  doc.save(`DTR_${safeId}_${from}_to_${to}.pdf`)
}

function drawHeader(doc: jsPDF, pageW: number, margin: number): number {
  doc.setFillColor(...MAROON)
  doc.rect(0, 0, pageW, 24, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text('DAILY TIME RECORD', margin, 11)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text('On-the-Job Training · Philippine Standard Time (Asia/Manila)', margin, 17.5)

  doc.setFontSize(8)
  doc.text('OJT DTR Management System', pageW - margin, 17.5, { align: 'right' })

  return 32
}

function drawInfoBlock(
  doc: jsPDF,
  profile: Profile,
  from: string,
  to: string,
  margin: number,
  startY: number,
  contentW: number,
): number {
  const colW = contentW / 2
  const rows: Array<[string, string]> = [
    ['Student Name', profile.full_name || '—'],
    ['Student ID', profile.student_id || '—'],
    ['School', profile.school || '—'],
    ['Course', profile.course || '—'],
    ['Company / Agency', profile.company_name || '—'],
    ['Supervisor', profile.supervisor_name || '—'],
    ['Training Period', `${formatDate(from)} – ${formatDate(to)}`],
    ['Required Hours', formatHours(profile.required_hours)],
  ]

  let y = startY
  doc.setTextColor(...DARK)

  rows.forEach(([label, value], i) => {
    const col = i % 2
    const row = Math.floor(i / 2)
    const x = margin + col * colW
    const rowY = y + row * 7

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...GREY)
    doc.text(label.toUpperCase(), x, rowY)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(...DARK)
    const clipped = doc.splitTextToSize(value, colW - 6)[0] ?? value
    doc.text(clipped, x, rowY + 4.5)
  })

  doc.setDrawColor(220, 220, 220)
  doc.setLineWidth(0.2)
  doc.line(margin, y - 3, margin + contentW, y - 3)

  return y + 4 * 7 - 1
}

function drawTotals(
  doc: jsPDF,
  days: number,
  totalHours: number,
  margin: number,
  startY: number,
  contentW: number,
): number {
  let y = startY
  doc.setFillColor(253, 243, 243)
  doc.roundedRect(margin, y, contentW, 12, 2, 2, 'F')

  doc.setTextColor(...MAROON)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text(`Total Rendered Hours: ${formatHours(totalHours)}`, margin + 4, y + 7.5)

  doc.setTextColor(...DARK)
  doc.text(`Days Attended: ${days}`, margin + contentW - 4, y + 7.5, { align: 'right' })

  return y + 12
}

function drawContinuationHeader(doc: jsPDF, pageW: number, margin: number): void {
  doc.setFillColor(...MAROON)
  doc.rect(0, 0, pageW, 14, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text('DAILY TIME RECORD (continued)', margin, 9)
}

function drawSignatures(
  doc: jsPDF,
  profile: Profile,
  margin: number,
  startY: number,
  contentW: number,
  pageH: number,
): number {
  let y = startY
  if (y > pageH - 45) {
    doc.addPage()
    y = 30
  }

  const colW = contentW / 2 - 8
  const cols = [
    { x: margin + contentW / 4 - colW / 2 + 8, name: profile.full_name, role: 'Trainee / Student' },
    {
      x: margin + (contentW * 3) / 4 - colW / 2 - 8,
      name: profile.supervisor_name || '________________________',
      role: 'Supervisor / OJT Coordinator',
    },
  ]

  doc.setTextColor(...DARK)
  for (const col of cols) {
    const lineY = y + 20
    doc.setDrawColor(60, 60, 60)
    doc.setLineWidth(0.3)
    doc.line(col.x, lineY, col.x + colW, lineY)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.text(col.name, col.x + colW / 2, lineY + 4.5, { align: 'center', maxWidth: colW })

    doc.setFontSize(8)
    doc.setTextColor(...GREY)
    doc.text(col.role, col.x + colW / 2, lineY + 9, { align: 'center' })
    doc.setTextColor(...DARK)
  }

  doc.setFontSize(8)
  doc.setTextColor(...GREY)
  doc.text('Signature over printed name', margin, y + 34)
  doc.text(
    'Signature over printed name',
    margin + contentW,
    y + 34,
    { align: 'right' },
  )

  return y + 38
}

function drawDatePrepared(doc: jsPDF, margin: number, pageH: number): void {
  const now = new Date()
  const prepared = new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(now)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...GREY)
  doc.text(`Date prepared: ${prepared}`, margin, pageH - 10)
}

function drawPageFooter(doc: jsPDF, pageW: number, pageH: number, margin: number): void {
  const page = doc.getCurrentPageInfo().pageNumber
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...GREY)
  doc.text(`Page ${page}`, pageW - margin, pageH - 10, { align: 'right' })
  doc.setDrawColor(220, 220, 220)
  doc.setLineWidth(0.2)
  doc.line(margin, pageH - 14, pageW - margin, pageH - 14)
}
