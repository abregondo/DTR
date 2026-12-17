import { jsPDF } from 'jspdf'
import type { HistoryRow, Profile } from '../../types'

const BLACK: [number, number, number] = [0, 0, 0]
const GREY: [number, number, number] = [100, 100, 100]

/** Standard daily office hours used to compute undertime. */
const STANDARD_DAY_MINUTES = 8 * 60

const MONTH_NAMES = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
]

interface DtrPdfOptions {
  profile: Profile
  records: HistoryRow[]
  from: string
  to: string
}

interface MonthKey {
  year: number
  month: number // 1-12
}

/**
 * Civil Service Form No. 48 style DTR: one page per month covered by the
 * selected range, with the official day grid (A.M./P.M. arrival-departure
 * and UNDERTIME columns), certification, and signature blocks.
 */
export function generateDtrPdf({ profile, records, from, to }: DtrPdfOptions): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const months = monthsBetween(from, to)
  const byDate = new Map<string, HistoryRow>()
  for (const r of records) byDate.set(r.attendance_date, r)

  months.forEach((mk, i) => {
    if (i > 0) doc.addPage()
    drawFormPage(doc, profile, mk, byDate, i + 1, months.length)
  })

  const safeId = profile.student_id.replace(/[^A-Za-z0-9-]/g, '')
  doc.save(`DTR_${safeId}_${from}_to_${to}.pdf`)
}

function drawFormPage(
  doc: jsPDF,
  profile: Profile,
  mk: MonthKey,
  byDate: Map<string, HistoryRow>,
  pageNo: number,
  pageCount: number,
): void {
  const pageW = doc.internal.pageSize.getWidth()
  const M = 14
  const W = pageW - 2 * M

  doc.setTextColor(...BLACK)
  doc.setDrawColor(...BLACK)

  // ---------------------------------------------------------------- header
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text('CIVIL SERVICE FORM No. 48', pageW / 2, 14, { align: 'center' })

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text('DAILY TIME RECORD', pageW / 2, 23, { align: 'center' })

  doc.setFontSize(11)
  doc.text((profile.full_name || '—').toUpperCase(), pageW / 2, 30.5, { align: 'center' })
  doc.setLineWidth(0.3)
  doc.line(38, 32, pageW - 38, 32)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.text('(Name)', pageW / 2, 35.5, { align: 'center' })

  // month line + regular days / Saturdays counts
  const counts = monthCounts(mk)
  const monthY = 41
  doc.setFontSize(9)
  doc.setFont('helvetica', 'bold')
  const prefix = 'For the month of '
  doc.text(prefix, M, monthY)
  const prefixW = doc.getTextWidth(prefix)
  doc.setFont('helvetica', 'normal')
  doc.text(`${MONTH_NAMES[mk.month - 1]} ${mk.year}`, M + prefixW, monthY)
  doc.text(
    `${counts.regularDays} Regular days / ${counts.saturdays} Saturdays`,
    M + W,
    monthY,
    { align: 'right' },
  )

  // ------------------------------------------------------------ table grid
  const colW = [16, 27, 27, 27, 27, 29, 29] // Day, AM In, AM Out, PM In, PM Out, UT Hrs, UT Min
  const xs: number[] = []
  let cursor = M
  for (const w of colW) {
    xs.push(cursor)
    cursor += w
  }
  const xEnd = cursor
  const edges = [...xs, xEnd]

  const headTop = 46
  const groupH = 6
  const dataTop = headTop + groupH * 2
  const totalTop = 218
  const totalH = 7
  const rowH = (totalTop - dataTop) / 31

  doc.setLineWidth(0.4)
  doc.rect(M, headTop, W, totalTop + totalH - headTop)
  doc.setLineWidth(0.25)

  // group row divider (Day cell spans both header rows)
  doc.line(xs[1], headTop + groupH, xEnd, headTop + groupH)

  // data row dividers (incl. top of TOTAL row)
  for (let k = 0; k <= 31; k++) {
    const ly = dataTop + k * rowH
    doc.line(M, ly, xEnd, ly)
  }

  // full-height group boundaries: Day|A.M., A.M.|P.M., P.M.|UNDERTIME
  for (const i of [1, 3, 5]) doc.line(xs[i], headTop, xs[i], totalTop)
  // internal dividers: only in sub-header row and data area
  for (const i of [2, 4, 6]) {
    doc.line(xs[i], headTop + groupH, xs[i], dataTop)
    doc.line(xs[i], dataTop, xs[i], totalTop)
  }
  // TOTAL row: split hours | minutes only
  doc.line(xs[5], totalTop, xs[5], totalTop + totalH)

  // ----------------------------------------------------------- header text
  const baseline = (top: number, h: number, fs: number) => top + h / 2 + fs * 0.124
  const centerIn = (x1: number, x2: number) => (x1 + x2) / 2

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.text('Day', centerIn(xs[0], xs[1]), baseline(headTop, groupH * 2, 9), { align: 'center' })
  doc.text('A.M.', centerIn(xs[1], xs[3]), baseline(headTop, groupH, 9), { align: 'center' })
  doc.text('P.M.', centerIn(xs[3], xs[5]), baseline(headTop, groupH, 9), { align: 'center' })
  doc.text('UNDERTIME', centerIn(xs[5], xEnd), baseline(headTop, groupH, 9), { align: 'center' })

  doc.setFontSize(8)
  const subLabels = ['Arrival', 'Departure', 'Arrival', 'Departure', 'Hours', 'Minutes']
  subLabels.forEach((label, i) => {
    doc.text(label, centerIn(edges[i + 1], edges[i + 2]), baseline(headTop + groupH, groupH, 8), {
      align: 'center',
    })
  })

  // -------------------------------------------------------------- day rows
  const monthPrefix = `${mk.year}-${String(mk.month).padStart(2, '0')}-`
  const dim = daysInMonth(mk)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(...BLACK)

  let monthUndertimeMin = 0

  for (let d = 1; d <= 31; d++) {
    const top = dataTop + (d - 1) * rowH
    const y = baseline(top, rowH, 7.5)
    if (d > dim) continue

    doc.text(String(d), centerIn(xs[0], xs[1]), y, { align: 'center' })

    const rec = byDate.get(monthPrefix + String(d).padStart(2, '0'))
    if (!rec) continue

    const times = [
      rec.morning_time_in,
      rec.morning_time_out,
      rec.afternoon_time_in,
      rec.afternoon_time_out,
    ]
    times.forEach((t, i) => {
      if (t) doc.text(t.slice(0, 5), centerIn(xs[i + 1], xs[i + 2]), y, { align: 'center' })
    })

    const workedMin = Math.round(Number(rec.total_hours) * 60)
    const utMin = Math.max(0, STANDARD_DAY_MINUTES - workedMin)
    monthUndertimeMin += utMin
    doc.text(String(Math.floor(utMin / 60)), centerIn(xs[5], xs[6]), y, { align: 'center' })
    doc.text(String(utMin % 60).padStart(2, '0'), centerIn(xs[6], xEnd), y, { align: 'center' })
  }

  // ------------------------------------------------------------- TOTAL row
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text('TOTAL', centerIn(M, xs[5]), baseline(totalTop, totalH, 10), { align: 'center' })
  doc.setFontSize(9)
  doc.text(
    String(Math.floor(monthUndertimeMin / 60)),
    centerIn(xs[5], xs[6]),
    baseline(totalTop, totalH, 9),
    { align: 'center' },
  )
  doc.text(
    String(monthUndertimeMin % 60).padStart(2, '0'),
    centerIn(xs[6], xEnd),
    baseline(totalTop, totalH, 9),
    { align: 'center' },
  )

  // --------------------------------------------------------- certification
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...BLACK)
  const cert =
    'I CERTIFY on my honor that the above is a true and correct report of the hours of ' +
    'work performed, record of which was made daily at the time of arrival and departure ' +
    'from office.'
  doc.text(doc.splitTextToSize(cert, W), M, 231)

  // ------------------------------------------------------- signature blocks
  const sigY = 258
  doc.setLineWidth(0.3)

  // employee (left)
  doc.line(M, sigY, M + 70, sigY)
  doc.setFontSize(8)
  doc.text((profile.full_name || '').toUpperCase(), M + 35, sigY + 4.5, {
    align: 'center',
    maxWidth: 68,
  })

  // in-charge (right)
  doc.setFontSize(7.5)
  doc.text('Verified as to the prescribed office hours.', M + 78, sigY - 7)
  doc.line(M + 96, sigY, M + W, sigY)
  doc.text('In-Charge', M + 96 + (W - 96) / 2, sigY + 4.5, { align: 'center' })

  // ---------------------------------------------------------------- footer
  const bcY = 270
  drawBarcode(doc, M, bcY, 8, `${profile.student_id}${mk.year}${String(mk.month).padStart(2, '0')}`)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.5)
  doc.setTextColor(...GREY)
  doc.text(profile.student_id, M, bcY + 11)

  doc.setFontSize(7)
  doc.text('(See Instruction on back)', pageW / 2, 286, { align: 'center' })
  doc.text(`Page ${pageNo} of ${pageCount}`, M + W, 286, { align: 'right' })
}

/** Decorative barcode-style bars (deterministic from the seed text). */
function drawBarcode(doc: jsPDF, x: number, y: number, h: number, seed: string): void {
  doc.setFillColor(0, 0, 0)
  let cx = x
  for (const ch of seed) {
    const c = ch.charCodeAt(0)
    const barW = 0.4 + (c % 3) * 0.25
    const gapW = 0.35 + ((c >> 2) % 3) * 0.2
    doc.rect(cx, y, barW, h, 'F')
    cx += barW + gapW
  }
}

function monthsBetween(from: string, to: string): MonthKey[] {
  const [fy, fm] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  const out: MonthKey[] = []
  let y = fy
  let m = fm
  while (y < ty || (y === ty && m <= tm)) {
    out.push({ year: y, month: m })
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
  }
  return out.length > 0 ? out : [{ year: fy || new Date().getFullYear(), month: fm || 1 }]
}

function daysInMonth(mk: MonthKey): number {
  return new Date(mk.year, mk.month, 0).getDate()
}

function monthCounts(mk: MonthKey): { regularDays: number; saturdays: number } {
  const dim = daysInMonth(mk)
  let regularDays = 0
  let saturdays = 0
  for (let d = 1; d <= dim; d++) {
    const dow = new Date(mk.year, mk.month - 1, d).getDay()
    if (dow >= 1 && dow <= 5) regularDays += 1
    else if (dow === 6) saturdays += 1
  }
  return { regularDays, saturdays }
}
