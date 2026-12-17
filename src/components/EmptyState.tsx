interface EmptyStateProps {
  title: string
  message?: string
}

export function EmptyState({ title, message }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-4 py-12 text-center">
      <p className="font-medium text-slate-600">{title}</p>
      {message && <p className="text-sm text-slate-400">{message}</p>}
    </div>
  )
}
