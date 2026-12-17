// =============================================================================
// Edge Function: admin-students
// Secure server-side student account management (service role stays here).
//
// Actions: create | update | disable | enable | reset_password
// Auth:    x-admin-secret header must match the ADMIN_SECRET env secret.
//
// Deploy:  supabase functions deploy admin-students --no-verify-jwt
// Secrets: supabase secrets set ADMIN_SECRET=... DTR_SERVICE_KEY=...
// =============================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-admin-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const LOGIN_EMAIL_DOMAIN = "ojt.local";
const STUDENT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,29}$/;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function loginEmail(studentId: string): string {
  return `${studentId.trim().toLowerCase()}@${LOGIN_EMAIL_DOMAIN}`;
}

function clean(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

interface ProfileRow {
  id: string;
  student_id: string;
  full_name: string;
  [key: string]: unknown;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function findProfile(
  admin: ReturnType<typeof createClient>,
  identifier: string,
): Promise<ProfileRow | null> {
  const id = identifier.trim();
  const query = admin.from("profiles").select("*");
  const { data, error } = await (UUID_RE.test(id)
    ? query.eq("id", id)
    : query.eq("student_id", id)
  ).maybeSingle();
  if (error) throw new Error(error.message);
  return data as ProfileRow | null;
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

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  try {
    switch (payload.action) {
      case "create":
        return await createStudent(admin, payload);
      case "update":
        return await updateStudent(admin, payload);
      case "disable":
        return await setDisabled(admin, payload, true);
      case "enable":
        return await setDisabled(admin, payload, false);
      case "reset_password":
        return await resetPassword(admin, payload);
      default:
        return json({ error: "Unknown action. Use create|update|disable|enable|reset_password" }, 400);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error";
    return json({ error: message }, 400);
  }
});

async function createStudent(
  admin: ReturnType<typeof createClient>,
  p: Record<string, unknown>,
): Promise<Response> {
  const studentId = clean(p.student_id);
  const fullName = clean(p.full_name);
  const password = clean(p.password);

  if (!STUDENT_ID_RE.test(studentId)) {
    return json({ error: "Invalid student ID (3-30 letters, numbers, dots, dashes, underscores)" }, 400);
  }
  if (fullName.length < 3 || fullName.length > 120) {
    return json({ error: "Full name must be 3-120 characters" }, 400);
  }
  if (password.length < 8) {
    return json({ error: "Password must be at least 8 characters" }, 400);
  }

  const email = loginEmail(studentId);

  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { student_id: studentId, full_name: fullName },
  });

  if (authError) {
    if (/already registered|already been registered/i.test(authError.message)) {
      return json({ error: `An account for student ID ${studentId} already exists` }, 409);
    }
    return json({ error: authError.message }, 400);
  }

  const profile = {
    id: created.user.id,
    student_id: studentId,
    full_name: fullName,
    school: clean(p.school),
    course: clean(p.course),
    company_name: clean(p.company_name),
    supervisor_name: clean(p.supervisor_name),
    training_start_date: clean(p.training_start_date) || null,
    training_end_date: clean(p.training_end_date) || null,
    required_hours: typeof p.required_hours === "number" ? p.required_hours : 486,
  };

  const { data: row, error: insertError } = await admin
    .from("profiles")
    .insert(profile)
    .select()
    .single();

  if (insertError) {
    // Roll back the auth account so retries stay clean.
    await admin.auth.admin.deleteUser(created.user.id).catch(() => undefined);
    return json({ error: insertError.message }, 400);
  }

  return json({ ok: true, user: { id: created.user.id, email }, profile: row }, 201);
}

async function updateStudent(
  admin: ReturnType<typeof createClient>,
  p: Record<string, unknown>,
): Promise<Response> {
  const identifier = clean(p.identifier);
  if (!identifier) return json({ error: "Provide student_id or id to identify the student" }, 400);

  const profile = await findProfile(admin, identifier);
  if (!profile) return json({ error: "Student profile not found" }, 404);

  const patch: Record<string, unknown> = {};
  const updatable = [
    "full_name",
    "school",
    "course",
    "company_name",
    "supervisor_name",
    "training_start_date",
    "training_end_date",
    "required_hours",
  ] as const;

  for (const field of updatable) {
    if (p[field] !== undefined) {
      patch[field] = field === "required_hours" ? Number(p[field]) : clean(p[field]);
    }
  }

  if (p.full_name !== undefined) {
    const name = clean(p.full_name);
    if (name.length < 3) return json({ error: "Full name must be at least 3 characters" }, 400);
    patch.full_name = name;
  }

  let newStudentId: string | null = null;
  if (p.student_id !== undefined) {
    const sid = clean(p.student_id);
    if (!STUDENT_ID_RE.test(sid)) return json({ error: "Invalid student ID" }, 400);
    if (sid !== profile.student_id) newStudentId = sid;
  }

  if (Object.keys(patch).length === 0 && !newStudentId) {
    return json({ error: "Nothing to update" }, 400);
  }

  if (newStudentId) patch.student_id = newStudentId;

  const { data: row, error } = await admin
    .from("profiles")
    .update(patch)
    .eq("id", profile.id)
    .select()
    .single();

  if (error) return json({ error: error.message }, 400);

  // Keep the internal login email in sync when the student ID changes.
  if (newStudentId) {
    const { error: emailError } = await admin.auth.admin.updateUserById(profile.id, {
      email: loginEmail(newStudentId),
      email_confirm: true,
    });
    if (emailError) return json({ error: `Profile updated but login email failed: ${emailError.message}` }, 400);
  }

  return json({ ok: true, profile: row });
}

async function setDisabled(
  admin: ReturnType<typeof createClient>,
  p: Record<string, unknown>,
  disable: boolean,
): Promise<Response> {
  const identifier = clean(p.identifier);
  if (!identifier) return json({ error: "Provide student_id or id" }, 400);

  const profile = await findProfile(admin, identifier);
  if (!profile) return json({ error: "Student profile not found" }, 404);

  const { error } = await admin.auth.admin.updateUserById(profile.id, {
    ban_duration: disable ? "876000h" : "none",
  });
  if (error) return json({ error: error.message }, 400);

  return json({ ok: true, student_id: profile.student_id, disabled: disable });
}

async function resetPassword(
  admin: ReturnType<typeof createClient>,
  p: Record<string, unknown>,
): Promise<Response> {
  const identifier = clean(p.identifier);
  const password = clean(p.password);
  if (!identifier) return json({ error: "Provide student_id or id" }, 400);
  if (password.length < 8) return json({ error: "Password must be at least 8 characters" }, 400);

  const profile = await findProfile(admin, identifier);
  if (!profile) return json({ error: "Student profile not found" }, 404);

  const { error } = await admin.auth.admin.updateUserById(profile.id, { password });
  if (error) return json({ error: error.message }, 400);

  return json({ ok: true, student_id: profile.student_id, password_reset: true });
}
