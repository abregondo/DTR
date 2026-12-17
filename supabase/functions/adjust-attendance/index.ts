// =============================================================================
// Edge Function: adjust-attendance
// Administrator correction of an existing attendance record.
// The record update and the attendance_adjustments audit row are written
// atomically by the admin_adjust_attendance() database function, which also
// recomputes hours and enforces the same validation rules as normal punches.
//
// Body: {
//   attendance_id: string,
//   reason: string (min 3 chars),
//   morning_time_in?: string | null,    // "HH:MM" or "HH:MM:SS"
//   morning_time_out?: string | null,
//   afternoon_time_in?: string | null,
//   afternoon_time_out?: string | null
// }
//
// Deploy:  supabase functions deploy adjust-attendance --no-verify-jwt
// Secrets: supabase secrets set ADMIN_SECRET=... DTR_SERVICE_KEY=...
// =============================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-admin-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function normalizeTime(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !TIME_RE.test(value)) {
    throw new Error(`Invalid time value: ${String(value)} (expected HH:MM or HH:MM:SS)`);
  }
  return value.length === 5 ? `${value}:00` : value;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const expected = Deno.env.get("ADMIN_SECRET");
  const provided = req.headers.get("x-admin-secret");
  if (!expected || !provided || provided !== expected) {
    return json({ error: "Unauthorized" }, 401);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey =
    Deno.env.get("DTR_SERVICE_KEY") ??
    Deno.env.get("SUPABASE_SECRET_KEY") ??
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    return json({ error: "Server is missing Supabase secrets" }, 500);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const attendanceId = payload.attendance_id;
  const reason = typeof payload.reason === "string" ? payload.reason.trim() : "";

  if (typeof attendanceId !== "string" || !attendanceId) {
    return json({ error: "attendance_id is required" }, 400);
  }
  if (reason.length < 3) {
    return json({ error: "A reason of at least 3 characters is required" }, 400);
  }

  let morningIn: string | null;
  let morningOut: string | null;
  let afternoonIn: string | null;
  let afternoonOut: string | null;
  try {
    morningIn = normalizeTime(payload.morning_time_in);
    morningOut = normalizeTime(payload.morning_time_out);
    afternoonIn = normalizeTime(payload.afternoon_time_in);
    afternoonOut = normalizeTime(payload.afternoon_time_out);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Invalid time value" }, 400);
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await admin.rpc("admin_adjust_attendance", {
    p_attendance_id: attendanceId,
    p_morning_time_in: morningIn,
    p_morning_time_out: morningOut,
    p_afternoon_time_in: afternoonIn,
    p_afternoon_time_out: afternoonOut,
    p_reason: reason,
  });

  if (error) {
    return json({ error: error.message }, 400);
  }

  return json({ ok: true, record: data, adjusted_by: "admin" });
});
