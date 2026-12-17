import { CalendarRange, Download, FileText, Layers } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Alert } from '../components/Alert'
import { Spinner } from '../components/Spinner'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import type { HistoryRow } from '../types'
import { formatDuration, formatHours } from '../utils/hours'
import { generateDtrPdf } from '../utils/pdf/dtrPdf'
import { formatDate, manilaMonth, manilaToday, monthRange } from '../utils/time'

type Mode = 'month' | 'custom'

export function GenerateDtrPage() {
  const { profile } = useAuth()
  const [mode, setMode] = useState<Mode>('month')
  const [month, setMonth] = useState(() => manilaMonth())
  const [from, setFrom] = useState(() => manilaMonth() + '-01')
  const [to, setTo] = useState(() => manilaToday())
  const [records, setRecords] = useState<HistoryRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const range = mode === 'month' ? monthRange(month) : { from, to }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setSuccess(null)

    supabase
      .rpc('attendance_history', { p_from: range.from, p_to: range.to })
      .then(({ data, error: err }) => {
        if (cancelled) return
        if (err) {
          setError(err.message)
          setRecords([])
        } else {
          setRecords((data ?? []) as HistoryRow[])
        }
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [range.from, range.to])

  const totalHours = records.reduce((s, r) => s + Number(r.total_hours), 0)

  function handleGenerate() {
    setError(null)
    setSuccess(null)
    if (!profile) {
      setError('Profile not loaded.')
      return
    }
    if (new Date(range.from) > new Date(range.to)) {
      setError('The start date must be on or before the end date.')
      return
    }
    if (records.length === 0) {
      setError('No attendance records found for the selected period.')
      return
    }
    try {
      generateDtrPdf({ profile, records, from: range.from, to: range.to })
      setSuccess('DTR generated. Check your downloads folder.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to generate the PDF.')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Generate DTR</h1>
        <p className="text-sm text-slate-500">
          Export an official, printable Daily Time Record as a PDF document.
        </p>
      </div>

      {error && <Alert>{error}</Alert>}
      {success && <Alert type="success">{success}</Alert>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-1">
          <div className="flex items-center gap-2">
            <CalendarRange className="h-4.5 w-4.5 text-maroon-800" />
            <h2 className="font-semibold text-slate-900">Report Period</h2>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
            <button
              className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                mode === 'month' ? 'bg-white text-maroon-800 shadow-sm' : 'text-slate-500'
              }`}
              onClick={() => setMode('month')}
            >
              Monthly
            </button>
            <button
              className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                mode === 'custom' ? 'bg-white text-maroon-800 shadow-sm' : 'text-slate-500'
              }`}
              onClick={() => setMode('custom')}
            >
              Custom Range
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {mode === 'month' ? (
              <div>
                <label className="label" htmlFor="dtr-month">
                  Month
                </label>
                <input
                  id="dtr-month"
                  type="month"
                  className="input"
                  value={month}
                  onChange={(e) => setMonth(e.target.value || manilaMonth())}
                />
              </div>
            ) : (
              <>
                <div>
                  <label className="label" htmlFor="dtr-from">
                    From
                  </label>
                  <input
                    id="dtr-from"
                    type="date"
                    className="input"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="dtr-to">
                    To
                  </label>
                  <input
                    id="dtr-to"
                    type="date"
                    className="input"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>

          <div className="mt-5 rounded-lg bg-maroon-50 p-4 text-sm text-maroon-900">
            <p className="font-semibold">
              {formatDate(range.from)} – {formatDate(range.to)}
            </p>
            <p className="mt-1 text-xs">
              {records.length} attendance record{records.length === 1 ? '' : 's'} ·{' '}
              {formatDuration(totalHours)} rendered
            </p>
          </div>

          <button className="btn-primary mt-4 w-full" onClick={handleGenerate} disabled={loading}>
            <Download className="h-4 w-4" />
            Generate PDF
          </button>
        </div>

        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <FileText className="h-4.5 w-4.5 text-maroon-800" />
              <h2 className="font-semibold text-slate-900">Preview</h2>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              {records.length} rows
            </span>
          </div>

          {loading ? (
            <div className="flex justify-center py-16">
              <Spinner />
            </div>
          ) : records.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
              <Layers className="h-8 w-8 text-slate-300" />
              <p className="font-medium text-slate-600">No records in this period</p>
              <p className="text-sm text-slate-400">
                Choose a different month or date range with recorded attendance.
              </p>
            </div>
          ) : (
            <div className="max-h-[540px] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-white">
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-3">#</th>
                    <th className="px-3 py-3">Date</th>
                    <th className="px-3 py-3">AM In</th>
                    <th className="px-3 py-3">AM Out</th>
                    <th className="px-3 py-3">PM In</th>
                    <th className="px-3 py-3">PM Out</th>
                    <th className="px-3 py-3 text-right">Hrs</th>
                    <th className="px-4 py-3 text-right">Cum.</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r, i) => (
                    <tr key={r.id} className="border-b border-slate-50">
                      <td className="px-4 py-2.5 text-slate-400">{i + 1}</td>
                      <td className="px-3 py-2.5 font-medium text-slate-800">
                        {formatDate(r.attendance_date)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {r.morning_time_in?.slice(0, 5) ?? '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {r.morning_time_out?.slice(0, 5) ?? '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {r.afternoon_time_in?.slice(0, 5) ?? '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {r.afternoon_time_out?.slice(0, 5) ?? '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-800">
                        {formatHours(r.total_hours)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-maroon-800">
                        {formatHours(r.accumulated_hours)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
            <span>
              Total: <strong className="text-maroon-800">{formatHours(totalHours)} hrs</strong> over{' '}
              {records.length} day{records.length === 1 ? '' : 's'}
            </span>
            <span>Includes student &amp; supervisor signature blocks</span>
          </div>
        </div>
      </div>
    </div>
  )
}
