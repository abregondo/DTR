import type { LucideIcon } from 'lucide-react'

interface StatCardProps {
  icon: LucideIcon
  label: string
  value: string
  sub?: string
  accent?: 'maroon' | 'slate' | 'emerald'
}

const accents = {
  maroon: 'bg-maroon-50 text-maroon-800',
  slate: 'bg-slate-100 text-slate-600',
  emerald: 'bg-emerald-50 text-emerald-700',
}

export function StatCard({ icon: Icon, label, value, sub, accent = 'maroon' }: StatCardProps) {
  return (
    <div className="card flex items-start gap-4 p-4 sm:p-5">
      <div className={`rounded-lg p-2.5 ${accents[accent]}`}>
        <Icon className="h-5 w-5" strokeWidth={2} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-1 truncate text-2xl font-bold text-slate-900">{value}</p>
        {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
      </div>
    </div>
  )
}
