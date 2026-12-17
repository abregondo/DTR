export interface TimeFields {
  morning_time_in: string | null
  morning_time_out: string | null
  afternoon_time_in: string | null
  afternoon_time_out: string | null
}

/** Parse "HH:MM" or "HH:MM:SS" into minutes since midnight. */
export function toMinutes(value: string): number {
  const [h, m, s] = value.split(':').map(Number)
  if (Number.isNaN(h)) return Number.NaN
  return h * 60 + (m || 0) + (s || 0) / 60
}

/** Duration in hours between two time strings (null when incomplete). */
export function hoursBetween(from: string, to: string): number | null {
  const a = toMinutes(from)
  const b = toMinutes(to)
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return null
  return (b - a) / 60
}

/** Daily rendered hours from the four time slots (0 when incomplete/invalid). */
export function computeDayHours(times: Partial<TimeFields>): number {
  let total = 0
  if (times.morning_time_in && times.morning_time_out) {
    const h = hoursBetween(times.morning_time_in, times.morning_time_out)
    if (h != null) total += h
  }
  if (times.afternoon_time_in && times.afternoon_time_out) {
    const h = hoursBetween(times.afternoon_time_in, times.afternoon_time_out)
    if (h != null) total += h
  }
  return Math.round(total * 100) / 100
}

export interface SequenceResult {
  ok: boolean
  error?: string
}

/**
 * Client-side preview of the same rules enforced by the database:
 * chain order, positive durations, no overlap, no future punches.
 */
export function validateTimes(
  times: Partial<TimeFields>,
  opts: { nowMinutes?: number; requireComplete?: boolean } = {},
): SequenceResult {
  const { morning_time_in, morning_time_out, afternoon_time_in, afternoon_time_out } = times

  if (morning_time_out && !morning_time_in) {
    return { ok: false, error: 'Morning time out requires a morning time in.' }
  }
  if (afternoon_time_in && !morning_time_out) {
    return { ok: false, error: 'Afternoon session requires the morning session to be completed.' }
  }
  if (afternoon_time_out && !afternoon_time_in) {
    return { ok: false, error: 'Afternoon time out requires an afternoon time in.' }
  }

  if (morning_time_in && morning_time_out) {
    const h = hoursBetween(morning_time_in, morning_time_out)
    if (h == null) return { ok: false, error: 'Morning time out must be after time in.' }
  }
  if (morning_time_out && afternoon_time_in) {
    if (toMinutes(afternoon_time_in) < toMinutes(morning_time_out)) {
      return { ok: false, error: 'Afternoon time in cannot overlap the morning session.' }
    }
  }
  if (afternoon_time_in && afternoon_time_out) {
    const h = hoursBetween(afternoon_time_in, afternoon_time_out)
    if (h == null) return { ok: false, error: 'Afternoon time out must be after time in.' }
  }

  const dayTotal = computeDayHours(times)
  if (dayTotal > 16) {
    return { ok: false, error: 'Daily rendered hours cannot exceed 16 hours.' }
  }

  if (opts.nowMinutes != null) {
    for (const [label, value] of Object.entries(times)) {
      if (!value) continue
      const mins = toMinutes(value)
      if (mins > opts.nowMinutes + 2) {
        const pretty = label.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
        return { ok: false, error: `${pretty} cannot be in the future.` }
      }
    }
  }

  if (opts.requireComplete && dayTotal <= 0) {
    return { ok: false, error: 'Enter at least a morning time in and out.' }
  }

  return { ok: true }
}

/** Normalize "HH:MM" to "HH:MM:SS" for the database `time` type. */
export function normalizeTime(value: string): string {
  const parts = value.split(':')
  if (parts.length === 2) return `${parts[0]}:${parts[1]}:00`
  return value
}
