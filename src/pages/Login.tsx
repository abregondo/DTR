import { GraduationCap, Lock, IdCard } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Alert } from '../components/Alert'
import { useAuth } from '../context/AuthContext'

export function LoginPage() {
  const { signInWithStudentId } = useAuth()
  const [studentId, setStudentId] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!studentId.trim()) {
      setError('Please enter your Student ID.')
      return
    }
    if (!password) {
      setError('Please enter your password.')
      return
    }
    setSubmitting(true)
    try {
      await signInWithStudentId(studentId, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <div className="flex flex-1 flex-col justify-center bg-maroon-800 px-6 py-12 text-white sm:px-12 lg:flex-none lg:basis-2/5">
        <div className="mx-auto w-full max-w-md">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-white/10 p-3">
              <GraduationCap className="h-7 w-7" strokeWidth={2} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">OJT DTR System</h1>
              <p className="text-sm text-maroon-200">Daily Time Record Management</p>
            </div>
          </div>
          <p className="mt-8 text-sm leading-relaxed text-maroon-100">
            Log in with your Student ID number to record your daily attendance, track your
            accumulated training hours, and generate your official DTR documents.
          </p>
          <div className="mt-8 space-y-2 text-xs text-maroon-200">
            <p>· Accounts are created by your administrator</p>
            <p>· Attendance follows Philippine Standard Time</p>
            <p>· Required training hours: 486</p>
          </div>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-md">
          <h2 className="text-xl font-bold text-slate-900">Student Login</h2>
          <p className="mt-1 text-sm text-slate-500">
            Enter your credentials to access your dashboard.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            {error && <Alert>{error}</Alert>}

            <div>
              <label className="label" htmlFor="student-id">
                Student ID Number
              </label>
              <div className="relative">
                <IdCard className="pointer-events-none absolute left-3 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="student-id"
                  className="input pl-10"
                  type="text"
                  autoComplete="username"
                  placeholder="e.g. 2024-00123"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  disabled={submitting}
                />
              </div>
            </div>

            <div>
              <label className="label" htmlFor="password">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  className="input pl-10"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                />
              </div>
            </div>

            <button type="submit" className="btn-primary w-full" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-400">
            Trouble logging in? Contact your OJT coordinator.
          </p>
        </div>
      </div>
    </div>
  )
}
