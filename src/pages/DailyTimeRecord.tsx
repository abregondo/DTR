import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  History,
  Moon,
  Sun,
} from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Alert } from '../components/Alert'
import { StatCard } from '../components/StatCard'
import { Spinner } from '../components/Spinner'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import type { AttendanceRecord } from '../types'
import {
  computeDayHours,
  normalizeTime,
  validateTimes,
  type TimeFields,
} from '../utils/attendance'
import { formatDuration, formatHours } from '../utils/hours'
import { formatDate, formatTime, manilaTime, manilaToday } from '../utils/time'
import { StatusBadge } from './Dashboard'

const emptyTimes: TimeFields = {
  morning_time_in: null,
  morning_time_out: null,
  afternoon_time_in: null,
  afternoon_time_out: null,
}

type PunchField = keyof TimeFields

export function DailyTimeRecordPage() {
  const { profile, refreshProfile, session } = useAuth()
  const today = manilaToday()

  const [record, setRecord] = useState<AttendanceRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [clock, setClock] = useState(() => manilaTime())
  const [manual, setManual] = useState<Record<string, string>>({})

  useEffect(() => {
    const id = setInterval(() => setClock(manilaTime()), 1000)
    return () => clearInterval(id)
  }, [])

  const loadToday = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('attendance_records')
      .select('*')
      .eq('attendance_date', today)
      .maybeSingle()

    if (err) {
      setError(err.message)
    } else {
      setRecord((data as AttendanceRecord | null) ?? null)
    }
    setLoading(false)
  }, [today])

  useEffect(() => {
    loadToday()
  }, [loadToday])

  const times: TimeFields = {
    morning_time_in: record?.morning_time_in ?? null,
    morning_time_out: record?.morning_time_out ?? null,
    afternoon_time_in: record?.afternoon_time_in ?? null,
    afternoon_time_out: record?.afternoon_time_out ?? null,
  }

  const dayHours = computeDayHours(times)
  const allPunched =
    times.morning_time_in &&
    times.morning_time_out &&
    times.afternoon_time_in &&
    times.afternoon_time_out

  async function persist(edits: Partial<TimeFields>) {
    setError(null)
    setSuccess(null)

    const merged: TimeFields = { ...times, ...edits }
    const nowMinutes = toMinutesSafe(clock)
    const check = validateTimes(merged, { nowMinutes })
    if (!check.ok) {
      setError(check.error ?? 'Invalid time entries.')
      return
    }

    setSaving(true)
    try {
      if (record) {
        const { data, error: err } = await supabase
          .from('attendance_records')
          .update(edits)
          .eq('id', record.id)
          .select()
          .single()
        if (err) throw new Error(err.message)
        setRecord(data as AttendanceRecord)
      } else {
        const { data, error: err } = await supabase
          .from('attendance_records')
          .insert({
            user_id: session?.user.id,
            attendance_date: today,
            ...Object.fromEntries(
              Object.entries(edits).map(([k, v]) => [k, v ? normalizeTime(v) : null]),
            ),
          })
          .select()
          .single()
        if (err) throw new Error(err.message)
        setRecord(data as AttendanceRecord)
      }
      setManual({})
      setSuccess('Attendance saved.')
      await refreshProfile()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save attendance.')
    } finally {
      setSaving(false)
    }
  }

  function punch(field: PunchField) {
    void persist({ [field]: clock } as Partial<TimeFields>)
  }

  function handleManualSave(e: FormEvent) {
    e.preventDefault()
    const edits: Partial<TimeFields> = {}
    for (const key of Object.keys(emptyTimes) as PunchField[]) {
      if (!times[key] && manual[key]) edits[key] = normalizeTime(manual[key])
    }
    if (Object.keys(edits).length === 0) {
      setError('Enter a time for at least one empty slot.')
      return
    }
    void persist(edits)
  }

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    )
  }

  const required = Number(profile?.required_hours ?? 486)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Daily Time Record</h1>
          <p className="text-sm text-slate-500">
            {formatDate(today)} · Philippine Standard Time
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5">
          <Clock className="h-4.5 w-4.5 text-maroon-800" />
          <span className="font-mono text-lg font-bold tabular-nums text-slate-900">{clock}</span>
        </div>
      </div>

      {error && (
        <Alert>
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </span>
        </Alert>
      )}
      {success && <Alert type="success">{success}</Alert>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard icon={Clock} label="Today's Hours" value={`${formatHours(dayHours)} hrs`} />
        <StatCard
          icon={CalendarDays}
          label="Today's Date"
          value={formatDate(today)}
          sub={allPunched ? 'Day complete' : 'In progress'}
          accent="slate"
        />
        <StatCard
          icon={CheckCircle2}
          label="Required Hours"
          value={`${required} hrs`}
          sub="OJT requirement"
          accent="emerald"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SessionCard
          title="Morning Session"
          icon={<Sun className="h-5 w-5" />}
          inLabel="Time In"
          outLabel="Time Out"
          timeIn={times.morning_time_in}
          timeOut={times.morning_time_out}
          onPunchIn={() => punch('morning_time_in')}
          onPunchOut={() => punch('morning_time_out')}
          inDisabled={!!times.morning_time_in}
          outDisabled={!times.morning_time_in || !!times.morning_time_out}
          saving={saving}
        />
        <SessionCard
          title="Afternoon Session"
          icon={<Moon className="h-5 w-5" />}
          inLabel="Time In"
          outLabel="Time Out"
          timeIn={times.afternoon_time_in}
          timeOut={times.afternoon_time_out}
          onPunchIn={() => punch('afternoon_time_in')}
          onPunchOut={() => punch('afternoon_time_out')}
          inDisabled={!times.morning_time_out || !!times.afternoon_time_in}
          outDisabled={!times.afternoon_time_in || !!times.afternoon_time_out}
          saving={saving}
        />
      </div>

      <div className="card p-5">
        <div className="flex items-center gap-2">
          <History className="h-4.5 w-4.5 text-maroon-800" />
          <h2 className="font-semibold text-slate-900">Manual Entry</h2>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Fill any empty slot manually. Recorded times are locked and can only be corrected by your
          administrator.
        </p>

        <form onSubmit={handleManualSave} className="mt-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(Object.keys(emptyTimes) as PunchField[]).map((key) => (
              <div key={key}>
                <label className="label">{fieldLabels[key]}</label>
                <input
                  type="time"
                  className="input"
                  value={manual[key] ?? (times[key] ? times[key].slice(0, 5) : '')}
                  disabled={saving || !!times[key]}
                  onChange={(e) => setManual((m) => ({ ...m, [key]: e.target.value }))}
                />
                {times[key] && (
                  <p className="mt-1 text-xs text-emerald-600">Recorded · {formatTime(times[key])}</p>
                )}
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save Entries'}
            </button>
            {allPunched && (
              <span className="text-sm font-medium text-emerald-700">
                All four punches recorded for today.
              </span>
            )}
          </div>
        </form>
      </div>

      {record && (
        <div className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Today's Summary</h2>
              <p className="text-sm text-slate-500">
                Rendered: <span className="font-semibold text-maroon-800">{formatHours(record.total_hours)} hrs</span>
                {' · '}
                {formatDuration(record.total_hours)}
              </p>
            </div>
            <StatusBadge status={record.status} />
          </div>
        </div>
      )}
    </div>
  )
}

const fieldLabels: Record<PunchField, string> = {
  morning_time_in: 'Morning Time In',
  morning_time_out: 'Morning Time Out',
  afternoon_time_in: 'Afternoon Time In',
  afternoon_time_out: 'Afternoon Time Out',
}

function toMinutesSafe(time: string): number {
  const [h, m, s] = time.split(':').map(Number)
  return h * 60 + m + (s || 0) / 60
}

interface SessionCardProps {
  title: string
  icon: ReactNode
  inLabel: string
  outLabel: string
  timeIn: string | null
  timeOut: string | null
  onPunchIn: () => void
  onPunchOut: () => void
  inDisabled: boolean
  outDisabled: boolean
  saving: boolean
}

function SessionCard({
  title,
  icon,
  inLabel,
  outLabel,
  timeIn,
  timeOut,
  onPunchIn,
  onPunchOut,
  inDisabled,
  outDisabled,
  saving,
}: SessionCardProps) {
  const hours =
    timeIn && timeOut
      ? computeDayHours({ morning_time_in: timeIn, morning_time_out: timeOut })
      : null

  return (
    <div className="card p-5">
      <div className="flex items-center gap-3">
        <div className="rounded-lg bg-maroon-50 p-2.5 text-maroon-800">{icon}</div>
        <div>
          <h2 className="font-semibold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500">
            {hours != null
              ? `${formatHours(hours)} hrs rendered`
              : timeIn || timeOut
                ? 'Session in progress'
                : 'Not started'}
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{inLabel}</p>
          <p className="mt-1 font-mono text-lg font-bold text-slate-900">{formatTime(timeIn)}</p>
          <button
            className="btn-primary mt-3 w-full py-2 text-xs"
            disabled={inDisabled || saving}
            onClick={onPunchIn}
          >
            Punch {inLabel}
          </button>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{outLabel}</p>
          <p className="mt-1 font-mono text-lg font-bold text-slate-900">{formatTime(timeOut)}</p>
          <button
            className="btn-secondary mt-3 w-full py-2 text-xs"
            disabled={outDisabled || saving}
            onClick={onPunchOut}
          >
            Punch {outLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
