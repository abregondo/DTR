import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing Supabase configuration. Copy .env.example to .env and fill in VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
  )
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'ojt-dtr-auth',
  },
})

/** Internal email mapping used for Student ID logins. */
export const LOGIN_EMAIL_DOMAIN = 'ojt.local'

export function toLoginEmail(studentId: string): string {
  return `${studentId.trim().toLowerCase()}@${LOGIN_EMAIL_DOMAIN}`
}
