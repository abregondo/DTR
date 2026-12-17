import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Hourglass,
  Percent,
  Target,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '../components/Alert'
import { EmptyState } from '../components/EmptyState'
import { ProgressBar } from '../components/ProgressBar'
import { StatCard } from '../components/StatCard'
import { Spinner } from '../components/Spinner'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import type { AttendanceRecord } from '../types'
import { completionPercent, formatDuration, formatHours, remainingHours } from '../utils/hours'
import { formatDate, formatTime } from '../utils/time'

interface DashboardData {
  records: AttendanceRecord[]
  accumulated: number
}

export function DashboardPage() {
  const { profile } = useAuth()
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)
      const { data: rows, error: err } = await supabase
        .from('attendance_records')
        .select('*')
        .order('attendance_date', { ascending: false })
        .limit(500)

      if (cancelled) return
      if (err) {
        setError(err.message)
        setLoading(false)
        return
      }
      const records = (rows ?? []) as AttendanceRecord[]
      const accumulated = records.reduce((sum, r) => sum + Number(r.total_hours), 0)
      setData({ records, accumulated })
      setLoading(false)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [])

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    )
  }

  const required = Number(profile?.required_hours ?? 486)
  const accumulated = data?.accumulated ?? 0
  const remaining = remainingHours(accumulated, required)
  const percent = completionPercent(accumulated, required)
  const recent = data?.records.slice(0, 7) ?? []
  const totalDays = data?.records.length ?? 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">
            Welcome back{profile ? `, ${profile.full_name.split(' ')[0]}` : ''}. Here is your
            training progress.
          </p>
        </div>
        <Link to="/dtr" className="btn-primary">
          <Clock className="h-4 w-4" />
          Record Attendance
        </Link>
      </div>

      {error && <Alert>Failed to load attendance: {error}</Alert>}

      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-500">Training Progress</p>
            <p className="mt-1 text-3xl font-bold text-slate-900">
              {formatHours(accumulated)}
              <span className="text-base font-medium text-slate-400"> / {required} hrs</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-3xl font-bold text-maroon-800">{percent.toFixed(1)}%</p>
            <p className="text-xs text-slate-500">completed</p>
          </div>
        </div>
        <ProgressBar percent={percent} className="mt-4" />
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Required</p>
            <p className="font-semibold text-slate-800">{required} hrs</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Accumulated</p>
            <p className="font-semibold text-maroon-800">{formatHours(accumulated)} hrs</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Remaining</p>
            <p className="font-semibold text-slate-800">{formatHours(remaining)} hrs</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Attendance Days</p>
            <p className="font-semibold text-slate-800">{totalDays}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Target} label="Required Hours" value={`${required}`} sub="OJT requirement" />
        <StatCard
          icon={Hourglass}
          label="Accumulated Hours"
          value={formatDuration(accumulated)}
          sub={`${formatHours(accumulated)} hrs rendered`}
          accent="emerald"
        />
        <StatCard
          icon={Clock}
          label="Remaining Hours"
          value={formatDuration(remaining)}
          sub={remaining <= 0 ? 'Requirement met!' : 'Keep rendering'}
        />
        <StatCard
          icon={CalendarDays}
          label="Attendance Days"
          value={String(totalDays)}
          sub="Total days logged"
          accent="slate"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="font-semibold text-slate-900">Recent Attendance</h2>
            <Link to="/history" className="text-sm font-medium text-maroon-700 hover:underline">
              View all
            </Link>
          </div>

          {recent.length === 0 ? (
            <EmptyState
              title="No attendance recorded yet"
              message="Start by recording your first time in."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-3">Date</th>
                    <th className="px-3 py-3">AM In</th>
                    <th className="px-3 py-3">AM Out</th>
                    <th className="px-3 py-3">PM In</th>
                    <th className="px-3 py-3">PM Out</th>
                    <th className="px-3 py-3 text-right">Hours</th>
                    <th className="px-5 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((r) => (
                    <tr key={r.id} className="border-b border-slate-50 hover:bg-slate-50/60">
                      <td className="px-5 py-3 font-medium text-slate-800">
                        {formatDate(r.attendance_date)}
                      </td>
                      <td className="px-3 py-3 text-slate-600">{formatTime(r.morning_time_in)}</td>
                      <td className="px-3 py-3 text-slate-600">{formatTime(r.morning_time_out)}</td>
                      <td className="px-3 py-3 text-slate-600">{formatTime(r.afternoon_time_in)}</td>
                      <td className="px-3 py-3 text-slate-600">{formatTime(r.afternoon_time_out)}</td>
                      <td className="px-3 py-3 text-right font-semibold text-slate-800">
                        {formatHours(r.total_hours)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
            <h2 className="font-semibold text-slate-900">Quick Summary</h2>
          </div>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Full Name</dt>
              <dd className="text-right font-medium text-slate-800">{profile?.full_name}</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Student ID</dt>
              <dd className="text-right font-medium text-slate-800">{profile?.student_id}</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Company</dt>
              <dd className="text-right font-medium text-slate-800">
                {profile?.company_name || '—'}
              </dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Supervisor</dt>
              <dd className="text-right font-medium text-slate-800">
                {profile?.supervisor_name || '—'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Training Period</dt>
              <dd className="text-right font-medium text-slate-800">
                {profile?.training_start_date && profile?.training_end_date
                  ? `${formatDate(profile.training_start_date)} – ${formatDate(profile.training_end_date)}`
                  : '—'}
              </dd>
            </div>
          </dl>
          <div className="mt-4 rounded-lg bg-maroon-50 p-3 text-xs text-maroon-900">
            <Percent className="mb-1 h-4 w-4" />
            You have completed <span className="font-bold">{percent.toFixed(1)}%</span> of your
            required {required} training hours.
          </div>
        </div>
      </div>
    </div>
  )
}

export function StatusBadge({ status }: { status: 'complete' | 'partial' }) {
  if (status === 'complete') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="h-3 w-3" /> Complete
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
      <Clock className="h-3 w-3" /> Partial
    </span>
  )
}
