# OJT Daily Time Record (DTR) Management System

A complete, responsive OJT attendance system built with **React + Vite + TypeScript + Tailwind CSS** and **Supabase** (PostgreSQL, Auth, Row Level Security, Edge Functions). Includes jsPDF-based official DTR generation.

## Features

- **Student ID login** — no public registration; accounts are created by the administrator
- **Dashboard** — accumulated/remaining hours, completion %, attendance days, recent records
- **Daily Time Record** — one-click punches (Asia/Manila) + manual entry, server-validated
- **Attendance History** — filtering, search, monthly summaries, running totals, pagination
- **Generate DTR** — monthly or custom-range PDF with signatures and totals
- **Security** — RLS on every table, append-only same-day records, server-side hour calculation, admin-only adjustments with audit trail

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, TypeScript, Tailwind CSS 4 |
| Routing | React Router 7 |
| Database | Supabase PostgreSQL + RLS + triggers + RPCs |
| Auth | Supabase Auth (internal email mapping for Student IDs) |
| Server | Supabase Edge Functions (Deno) |
| PDF | jsPDF + jspdf-autotable |

---

## 1. Prerequisites

- Node.js 20+ and npm
- A Supabase project (this repo is pre-wired for project ref `focmqiogdrbtqdphswhn`)
- (Optional) Supabase CLI for deploying Edge Functions: `npm install -g supabase`

## 2. Local installation

```powershell
npm install
copy .env.example .env    # then fill in your project values
npm run dev               # http://localhost:5173
```

`.env` (frontend only — publishable key is safe here):

```env
VITE_SUPABASE_URL=https://focmqiogdrbtqdphswhn.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

> Never put `sb_secret_...` keys or `ADMIN_SECRET` in `.env` files used by Vite. Secret keys bypass RLS and must only exist in Edge Function secrets.

## 3. Database setup

1. Open **Supabase Dashboard → SQL Editor → New query**
2. Paste the entire contents of [`supabase/schema.sql`](supabase/schema.sql)
3. Click **Run**

This creates:

| Object | Purpose |
|---|---|
| `profiles` | Student information (read-only for students) |
| `attendance_records` | Daily punches; unique per student/day |
| `attendance_adjustments` | Admin audit trail (service-role only) |
| `tg_attendance_guard` trigger | Sequence validation, future-punch blocking, **server-side hour calculation** |
| `attendance_history(from, to)` RPC | Own records + running accumulated hours |
| `admin_adjust_attendance(...)` RPC | Atomic admin correction + audit row (rejected for `anon`/`authenticated` roles) |
| RLS policies | Students see only their own rows; no profile writes; no deletes |

## 4. Edge Functions setup

Functions live in `supabase/functions/`:

- `admin-students` — `create`, `update`, `disable`, `enable`, `reset_password`
- `adjust-attendance` — correct an existing record with a mandatory reason (writes the audit row)

### 4a. Set secrets

```powershell
npx supabase login
npx supabase link --project-ref focmqiogdrbtqdphswhn
npx supabase secrets set ADMIN_SECRET="<long-random-string>" SUPABASE_SECRET_KEY="sb_secret_..."
```

### 4b. Deploy

```powershell
npx supabase functions deploy admin-students --no-verify-jwt
npx supabase functions deploy adjust-attendance --no-verify-jwt
```

No CLI? Paste each `index.ts` into **Dashboard → Edge Functions → New function** (set both secrets in Function Settings), with **Verify JWT off** (the functions authenticate via the `x-admin-secret` header instead).

## 5. Creating student accounts (administrator)

Accounts are never created from the UI. Use the Edge Function with your admin secret:

```powershell
# Create a student
curl -X POST "https://focmqiogdrbtqdphswhn.supabase.co/functions/v1/admin-students" `
  -H "Content-Type: application/json" `
  -H "x-admin-secret: YOUR_ADMIN_SECRET" `
  -d '{
    "action": "create",
    "student_id": "2024-00123",
    "full_name": "Juan Dela Cruz",
    "password": "ChangeMe123!",
    "school": "Polytechnic University",
    "course": "BS Information Technology",
    "company_name": "Acme Solutions Inc.",
    "supervisor_name": "Maria Santos",
    "training_start_date": "2026-01-05",
    "training_end_date": "2026-06-30",
    "required_hours": 486
  }'
```

Other actions:

```json
{ "action": "update",   "identifier": "2024-00123", "full_name": "Juan D. Cruz", "company_name": "New Co." }
{ "action": "disable",  "identifier": "2024-00123" }
{ "action": "enable",   "identifier": "2024-00123" }
{ "action": "reset_password", "identifier": "2024-00123", "password": "NewPass123!" }
```

**How Student ID login works:** the account email is internally mapped to `2024-00123@ojt.local`. Students never see or type the email — they enter their Student ID, the client maps it, signs in, then loads the real name from `profiles`.

Adjusting a past attendance record:

```powershell
curl -X POST "https://focmqiogdrbtqdphswhn.supabase.co/functions/v1/adjust-attendance" `
  -H "Content-Type: application/json" `
  -H "x-admin-secret: YOUR_ADMIN_SECRET" `
  -d '{
    "attendance_id": "<uuid>",
    "reason": "Forgot to punch afternoon time out",
    "morning_time_in": "08:00:00",
    "morning_time_out": "12:00:00",
    "afternoon_time_in": "13:00:00",
    "afternoon_time_out": "17:00:00"
  }'
```

## 6. Rules enforced by the database

- One attendance record per student per day (unique constraint)
- Punch chain: AM In → AM Out → PM In → PM Out (each requires the previous)
- No overlapping periods, no negative/zero-length sessions, no future punches
- Daily total capped at **16 hours**; `total_hours` and `status` are **always recomputed** by trigger — client values are ignored
- Students can record/update **only today's** record, and recorded times are append-only (locked)
- Past-record corrections require the `adjust-attendance` Edge Function and are logged in `attendance_adjustments`
- Students cannot read/write other students' rows, cannot update their profile (`student_id`, `required_hours` are untouchable), and cannot delete attendance

## 7. Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start dev server |
| `npm run build` | Type-check + production build |
| `npm run lint` | oxlint |
| `npm run preview` | Preview production build |

## 8. Project structure

```
├── index.html
├── .env.example
├── supabase/
│   ├── schema.sql                    # full database schema (run in SQL Editor)
│   ├── config.toml
│   └── functions/
│       ├── admin-students/index.ts   # create/update/disable/reset student accounts
│       └── adjust-attendance/index.ts# audited attendance corrections
└── src/
    ├── App.tsx                       # routes
    ├── main.tsx
    ├── index.css                     # Tailwind 4 + maroon theme
    ├── lib/supabase.ts               # client + Student ID → email mapping
    ├── context/AuthContext.tsx       # session, profile, sign in/out
    ├── components/                   # Sidebar, layout, cards, tables…
    ├── pages/                        # Login, Dashboard, DTR, History, Generate, Profile
    └── utils/                        # Manila time helpers, validation, PDF generator
```

## 9. Security notes

- Frontend uses only the **publishable key**; RLS is the enforcement layer
- The **secret key** and `ADMIN_SECRET` exist only as Edge Function secrets
- `admin_adjust_attendance` rejects calls from `anon`/`authenticated` DB roles
- Disabling a user bans the auth account (`ban_duration`); existing access tokens expire within the JWT lifetime (default 1 hour)
- Rotate the admin secret if it ever leaks; all function calls are logged by Supabase

## 10. Verification checklist

1. Login with a created student → redirected to dashboard
2. Wrong password → friendly error; no registration UI anywhere
3. Punch AM In → appears; punching AM Out before AM In is impossible (disabled + DB rejected)
4. Manually PATCH a future time via API → rejected by trigger
5. Second record for today → rejected (unique constraint)
6. Login as student A, request student B's record via REST → empty/denied
7. PATCH `required_hours` on own profile → blocked (no UPDATE policy)
8. Generate monthly PDF → totals match history page
