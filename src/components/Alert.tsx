import type { ReactNode } from 'react'

interface AlertProps {
  type?: 'error' | 'success' | 'info'
  children: ReactNode
}

const styles = {
  error: 'border-red-200 bg-red-50 text-red-700',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  info: 'border-slate-200 bg-slate-100 text-slate-600',
}

export function Alert({ type = 'error', children }: AlertProps) {
  return (
    <div className={`rounded-lg border px-4 py-3 text-sm ${styles[type]}`} role="alert">
      {children}
    </div>
  )
}
