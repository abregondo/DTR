import { CalendarRange, Filter, Search, TrendingUp } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Alert } from '../components/Alert'
import { EmptyState } from '../components/EmptyState'
import { Pagination } from '../components/Pagination'
import { Spinner } from '../components/Spinner'
import { supabase } from '../lib/supabase'
import type { AttendanceStatus, HistoryRow, MonthSummary } from '../types'
import { formatDuration, formatHours } from '../utils/hours'
import { formatDate, formatDay, formatTime, manilaMonth, monthRange } from '../utils/time'
import { StatusBadge } from './Dashboard'

const PAGE_SIZE = 10

export function AttendanceHistoryPage() {
  const [month, setMonth] = useState(() => manilaMonth())
  const [status, setStatus] = useState<AttendanceStatus | 'all'>('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<HistoryRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)

    const { from, to } = monthRange(month)
    supabase
      .rpc('attendance_history', { p_from: from, p_to: to })
      .then(({ data, error: err }) => {
        if (cancelled) return
        if (err) {
          setError(err.message)
          setRows([])
        } else {
          setRows(((data ?? []) as HistoryRow[]).slice().reverse())
        }
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [month])

  useEffect(() => {
    setPage(1)
  }, [month, status, query])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((r) => {
      if (status !== 'all' && r.status !== status) return false
      if (!q) return true
      return (
        r.attendance_date.includes(q) ||
        formatDate(r.attendance_date).toLowerCase().includes(q) ||
        formatDay(r.attendance_date).toLowerCase().includes(q)
      )
    })
  }, [rows, status, query])

  const summaries = useMemo(() => {
    const byMonth = new Map<string, MonthSummary>()
    for (const r of rows) {
      const key = r.attendance_date.slice(0, 7)
      const entry = byMonth.get(key) ?? { month: key, days: 0, hours: 0 }
      entry.days += 1
      entry.hours += Number(r.total_hours)
      byMonth.set(key, entry)
    }
    return [...byMonth.values()].sort((a, b) => b.month.localeCompare(a.month))
  }, [rows])

  const totalHours = filtered.reduce((s, r) => s + Number(r.total_hours), 0)
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Attendance History</h1>
        <p className="text-sm text-slate-500">
          Complete records with running accumulated hours and monthly summaries.
        </p>
      </div>

      {error && <Alert>Failed to load history: {error}</Alert>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {summaries.length === 0 ? (
          <div className="card flex items-center gap-3 p-4 text-sm text-slate-500 sm:col-span-3">
            <TrendingUp className="h-4.5 w-4.5 text-slate-400" />
            No attendance recorded for {month}.
          </div>
        ) : (
          summaries.map((s) => (
            <div key={s.month} className="card p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-900">
                  {new Date(Number(s.month.slice(0, 4)), Number(s.month.slice(5, 7)) - 1, 1).toLocaleDateString(
                    'en-US',
                    { month: 'long', year: 'numeric' },
                  )}
                </p>
                <span className="rounded-full bg-maroon-50 px-2.5 py-0.5 text-xs font-semibold text-maroon-800">
                  {s.days} day{s.days === 1 ? '' : 's'}
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-maroon-800">
                {formatHours(s.hours)}
                <span className="text-sm font-medium text-slate-400"> hrs</span>
              </p>
              <p className="text-xs text-slate-500">
                Average {formatHours(s.days ? s.hours / s.days : 0)} hrs/day
              </p>
            </div>
          ))
        )}
      </div>

      <div className="card">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-end">
          <div>
            <label className="label" htmlFor="month">
              <span className="flex items-center gap-1.5">
                <CalendarRange className="h-3.5 w-3.5" /> Month
              </span>
            </label>
            <input
              id="month"
              type="month"
              className="input lg:w-44"
              value={month}
              onChange={(e) => setMonth(e.target.value || manilaMonth())}
            />
          </div>

          <div>
            <label className="label" htmlFor="status">
              <span className="flex items-center gap-1.5">
                <Filter className="h-3.5 w-3.5" /> Status
              </span>
            </label>
            <select
              id="status"
              className="input lg:w-40"
              value={status}
              onChange={(e) => setStatus(e.target.value as AttendanceStatus | 'all')}
            >
              <option value="all">All</option>
              <option value="complete">Complete</option>
              <option value="partial">Partial</option>
            </select>
          </div>

          <div className="flex-1">
            <label className="label" htmlFor="search">
              <span className="flex items-center gap-1.5">
                <Search className="h-3.5 w-3.5" /> Search date
              </span>
            </label>
            <input
              id="search"
              type="text"
              className="input"
              placeholder="e.g. 2026-12 or Dec 17"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="rounded-lg bg-slate-100 px-4 py-2.5 text-center lg:mb-0.5">
            <p className="text-xs text-slate-500">Filtered total</p>
            <p className="font-bold text-slate-900">{formatHours(totalHours)} hrs</p>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner />
          </div>
        ) : pageRows.length === 0 ? (
          <EmptyState
            title="No records found"
            message="Try a different month, status, or search term."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-3 py-3">AM In</th>
                  <th className="px-3 py-3">AM Out</th>
                  <th className="px-3 py-3">PM In</th>
                  <th className="px-3 py-3">PM Out</th>
                  <th className="px-3 py-3 text-right">Hours</th>
                  <th className="px-3 py-3 text-right">Accumulated</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => (
                  <tr key={r.id} className="border-b border-slate-50 hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{formatDate(r.attendance_date)}</p>
                      <p className="text-xs text-slate-400">{formatDay(r.attendance_date)}</p>
                    </td>
                    <td className="px-3 py-3 text-slate-600">{formatTime(r.morning_time_in)}</td>
                    <td className="px-3 py-3 text-slate-600">{formatTime(r.morning_time_out)}</td>
                    <td className="px-3 py-3 text-slate-600">{formatTime(r.afternoon_time_in)}</td>
                    <td className="px-3 py-3 text-slate-600">{formatTime(r.afternoon_time_out)}</td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-800">
                      {formatHours(r.total_hours)}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-maroon-800">
                      {formatHours(r.accumulated_hours)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination page={page} pageCount={pageCount} total={filtered.length} onPageChange={setPage} />
      </div>

      <p className="text-xs text-slate-400">
        Showing {formatHours(totalHours)} filtered hours · {formatDuration(totalHours)} total ·
        accumulated values run from your first recorded day.
      </p>
    </div>
  )
}
