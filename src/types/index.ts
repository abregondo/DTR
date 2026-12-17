export type AttendanceStatus = 'complete' | 'partial'

export interface Profile {
  id: string
  student_id: string
  full_name: string
  school: string
  course: string
  company_name: string
  supervisor_name: string
  training_start_date: string | null
  training_end_date: string | null
  required_hours: number
  created_at: string
}

export interface AttendanceRecord {
  id: string
  user_id: string
  attendance_date: string
  morning_time_in: string | null
  morning_time_out: string | null
  afternoon_time_in: string | null
  afternoon_time_out: string | null
  total_hours: number
  status: AttendanceStatus
  created_at: string
  updated_at: string
}

export interface HistoryRow extends AttendanceRecord {
  accumulated_hours: number
}

export interface MonthSummary {
  month: string
  days: number
  hours: number
}
