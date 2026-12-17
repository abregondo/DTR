export const REQUIRED_HOURS_DEFAULT = 486

/** Format hours as a fixed 2-decimal number string. */
export function formatHours(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '0.00'
  return value.toFixed(2)
}

/** Format hours as e.g. "12h 30m". */
export function formatDuration(hours: number): string {
  const h = Math.floor(hours)
  const m = Math.round((hours - h) * 60)
  if (h === 0) return `${m}m`
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

/** Completion percentage clamped to 0-100. */
export function completionPercent(accumulated: number, required: number): number {
  if (required <= 0) return 0
  return Math.min(100, Math.max(0, (accumulated / required) * 100))
}

export function remainingHours(accumulated: number, required: number): number {
  return Math.max(0, required - accumulated)
}
