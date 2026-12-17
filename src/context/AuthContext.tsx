import type { Session } from '@supabase/supabase-js'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { supabase, toLoginEmail } from '../lib/supabase'
import type { Profile } from '../types'

interface AuthContextValue {
  session: Session | null
  profile: Profile | null
  loading: boolean
  profileLoading: boolean
  signInWithStudentId: (studentId: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function extractAuthError(error: { message: string }): Error {
  const msg = error.message || 'Unable to sign in'
  if (/Invalid login credentials/i.test(msg)) {
    return new Error('Invalid Student ID or password.')
  }
  if (/Email not confirmed/i.test(msg)) {
    return new Error('This account has not been verified. Contact your administrator.')
  }
  if (/banned/i.test(msg)) {
    return new Error('This account has been disabled. Contact your administrator.')
  }
  return new Error(msg)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [profileLoading, setProfileLoading] = useState(false)

  const loadProfile = useCallback(async (userId: string) => {
    setProfileLoading(true)
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle()
      if (error) throw error
      setProfile(data ?? null)
    } finally {
      setProfileLoading(false)
    }
  }, [])

  const refreshProfile = useCallback(async () => {
    if (session?.user) await loadProfile(session.user.id)
  }, [session, loadProfile])

  useEffect(() => {
    let cancelled = false

    supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled) return
      setSession(data.session)
      if (data.session) await loadProfile(data.session.user.id)
      if (!cancelled) setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (cancelled) return
      setSession(newSession)
      if (newSession) {
        // Fire and forget: never await supabase calls inside this callback.
        void loadProfile(newSession.user.id)
      } else {
        setProfile(null)
      }
      setLoading(false)
    })

    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [loadProfile])

  const signInWithStudentId = useCallback(async (studentId: string, password: string) => {
    const trimmed = studentId.trim()
    if (!trimmed) throw new Error('Student ID is required.')

    const { data, error } = await supabase.auth.signInWithPassword({
      email: toLoginEmail(trimmed),
      password,
    })
    if (error) throw extractAuthError(error)
    if (data.session) await loadProfile(data.session.user.id)
  }, [loadProfile])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }, [])

  const value = useMemo(
    () => ({
      session,
      profile,
      loading,
      profileLoading,
      signInWithStudentId,
      signOut,
      refreshProfile,
    }),
    [session, profile, loading, profileLoading, signInWithStudentId, signOut, refreshProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
