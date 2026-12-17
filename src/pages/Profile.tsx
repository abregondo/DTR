import {
  Building2,
  CalendarDays,
  GraduationCap,
  Hash,
  Hourglass,
  IdCard,
  School,
  User,
} from 'lucide-react'
import { Alert } from '../components/Alert'
import { useAuth } from '../context/AuthContext'
import { Spinner } from '../components/Spinner'
import { formatHours } from '../utils/hours'
import { formatDate } from '../utils/time'

export function ProfilePage() {
  const { profile, profileLoading, session } = useAuth()

  if (profileLoading && !profile) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    )
  }

  if (!profile) {
    return (
      <Alert>
        Your student profile could not be loaded. Please contact your administrator — your account
        may not be fully set up yet.
      </Alert>
    )
  }

  const required = Number(profile.required_hours ?? 486)
  const email = session?.user?.email ?? '—'

  const details = [
    { icon: IdCard, label: 'Student ID', value: profile.student_id },
    { icon: School, label: 'School', value: profile.school || '—' },
    { icon: GraduationCap, label: 'Course', value: profile.course || '—' },
    { icon: Building2, label: 'Company / Agency', value: profile.company_name || '—' },
    { icon: User, label: 'Supervisor', value: profile.supervisor_name || '—' },
    {
      icon: CalendarDays,
      label: 'Training Period',
      value:
        profile.training_start_date && profile.training_end_date
          ? `${formatDate(profile.training_start_date)} – ${formatDate(profile.training_end_date)}`
          : '—',
    },
    { icon: Hourglass, label: 'Required Hours', value: `${formatHours(required)} hrs` },
    { icon: Hash, label: 'Login Account', value: email },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Profile</h1>
        <p className="text-sm text-slate-500">
          Your student information is maintained by the administrator.
        </p>
      </div>

      <div className="card overflow-hidden">
        <div className="bg-maroon-800 px-6 py-6 text-white sm:px-8">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 text-2xl font-bold">
              {profile.full_name
                .split(' ')
                .map((p) => p[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()}
            </div>
            <div>
              <h2 className="text-xl font-bold">{profile.full_name}</h2>
              <p className="text-sm text-maroon-200">
                {profile.student_id} · {profile.course || 'Student'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-px bg-slate-100 sm:grid-cols-2">
          {details.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-start gap-3 bg-white px-5 py-4">
              <div className="rounded-lg bg-maroon-50 p-2 text-maroon-800">
                <Icon className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {label}
                </p>
                <p className="mt-0.5 break-words text-sm font-semibold text-slate-800">{value}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card p-5">
        <p className="text-sm font-medium text-slate-500">Account standing</p>
        <p className="mt-2 text-sm text-slate-600">
          Account created {profile.created_at ? formatDate(profile.created_at.slice(0, 10)) : '—'}.
          Contact your administrator to update your details, required hours, or to report incorrect
          attendance entries.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-3 text-center text-sm">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Required</p>
            <p className="font-bold text-slate-800">{formatHours(required)} hrs</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Account</p>
            <p className="font-bold text-emerald-700">Active</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Role</p>
            <p className="font-bold text-maroon-800">Trainee</p>
          </div>
        </div>
      </div>
    </div>
  )
}
