// =====================================================================
// SLIMNESS & BEAUTY TECHNOLOGIES — trigger-seo-build edge function
//
// Called by the admin button «تحديث صفحات جوجل» (js/admin.js → NanoStore.requestSeoBuild).
//   POST /functions/v1/trigger-seo-build
//   headers: apikey: <anon key>, Authorization: Bearer <admin's session JWT>
// 1. verifies the JWT (Supabase Auth) and that the user is in public.admin_users
// 2. refuses a second run within COOLDOWN_SECONDS
// 3. sends a GitHub repository_dispatch (event_type "seo-build") →
//    .github/workflows/seo-build.yml runs `npm run build:seo` and deploys to Firebase
// 4. writes the status to public.settings (id = 'seo_build'); the workflow
//    updates it to success / failed when it ends.
//
// Secrets (supabase secrets set …) — never in the browser:
//   GITHUB_TOKEN_SEO  fine-grained token, repository access: this repo only,
//                     permission "Contents: Read and write" (needed for repository_dispatch)
//   GITHUB_REPO       "owner/repo"
//   ALLOWED_ORIGIN    optional, e.g. https://your-domain.com (default *)
// SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
//
// Deploy (later):  supabase functions deploy trigger-seo-build
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const COOLDOWN_SECONDS = 120;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
  });
}
const fail = (status: number, code: string, message_ar: string) => json(status, { code, message_ar });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "METHOD_NOT_ALLOWED", "الطلب لازم يكون POST");

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const GH_TOKEN = Deno.env.get("GITHUB_TOKEN_SEO") || "";
  const GH_REPO = (Deno.env.get("GITHUB_REPO") || "").trim();
  if (!SUPABASE_URL || !ANON || !SERVICE) return fail(500, "SERVER_CONFIG", "إعدادات السيرفر ناقصة");
  if (!GH_TOKEN || !/^[\w.-]+\/[\w.-]+$/.test(GH_REPO)) {
    return fail(500, "GITHUB_NOT_CONFIGURED", "لسه ما اتضبطش ربط GitHub (GITHUB_TOKEN_SEO / GITHUB_REPO)");
  }

  // 1) who is calling?
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt || jwt === ANON) return fail(401, "UNAUTHORIZED", "لازم تسجل دخول بحساب أدمن");
  const userClient = createClient(SUPABASE_URL, ANON, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser(jwt);
  const user = userData?.user;
  if (userErr || !user) return fail(401, "UNAUTHORIZED", "الجلسة انتهت، سجل دخول تاني");

  const admin = createClient(SUPABASE_URL, SERVICE, { auth: { persistSession: false } });
  const { data: adminRow, error: adminErr } = await admin
    .from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  if (adminErr) return fail(500, "ADMIN_CHECK_FAILED", "تعذر التحقق من صلاحية الأدمن");
  if (!adminRow) return fail(403, "FORBIDDEN", "الحساب ده مش أدمن");

  // 2) cool-down
  const { data: prev } = await admin.from("settings").select("data").eq("id", "seo_build").maybeSingle();
  const prevState = (prev?.data || {}) as Record<string, unknown>;
  const last = Date.parse(String(prevState.requested_at || ""));
  if (!isNaN(last) && Date.now() - last < COOLDOWN_SECONDS * 1000 &&
      (prevState.status === "queued" || prevState.status === "running")) {
    return fail(429, "TOO_SOON", "فيه تحديث شغال بالفعل، استنى دقيقتين وجرب تاني");
  }

  // 3) GitHub repository_dispatch
  const requested_at = new Date().toISOString();
  const gh = await fetch(`https://api.github.com/repos/${GH_REPO}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${GH_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "sbt-trigger-seo-build",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ event_type: "seo-build", client_payload: { requested_at } }),
  });
  if (gh.status !== 204) {
    const detail = (await gh.text()).slice(0, 300);
    const state = { status: "failed", requested_at, finished_at: requested_at, message: `GitHub ${gh.status}` };
    await admin.from("settings").upsert({ id: "seo_build", data: state });
    console.error("[trigger-seo-build] GitHub dispatch failed", gh.status, detail);
    return fail(502, "GITHUB_DISPATCH_FAILED", "GitHub رفض الطلب — راجع GITHUB_TOKEN_SEO و GITHUB_REPO");
  }

  // 4) status for the admin panel
  const state = { status: "queued", requested_at, message: "" };
  const { error: saveErr } = await admin.from("settings").upsert({ id: "seo_build", data: state });
  if (saveErr) console.error("[trigger-seo-build] could not save status", saveErr);
  return json(200, { ok: true, state });
});
