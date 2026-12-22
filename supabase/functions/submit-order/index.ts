// =====================================================================
// تقنيات الرشاقة والجمال — submit-order edge function
//
// Request (sent by js/store.js → submitOrder):
//   POST /functions/v1/submit-order
//   headers: apikey + Authorization: Bearer <anon key>
//   body:    { order: { full_name, phone, backup_phone, email, governorate, city,
//                       address, address_notes, notes, region, payment_method,
//                       payment_channel, deposit_amount, items[], promo_code, ... },
//              turnstileToken: string }
// Response 200: { order: { order_number, order_password, ...full order } }
// Response 4xx/5xx: { code, message_ar, details? }
//   codes used by the front-end: OUT_OF_STOCK (details: product_name, selected_color,
//   available), ORDER_SAVE_FAILED, ORDER_VERIFY_FAILED, TURNSTILE_REQUIRED
//
// After a saved order (in the background, the customer never waits for it):
//   - confirmation email to the customer (Brevo)
//   - alert to the owner by email (Brevo) and / or WhatsApp (CallMeBot), as set in
//     the admin page «إشعارات الطلبات» (settings_private, row 'notify')
//
// Admin only: body { action: "notify_test", channel: "whatsapp" | "email" } with the
// admin's session token sends a sample alert through the same code
// → { ok, message_ar }.
//
// Prices, shipping, coupon discount and deposit are RECOMPUTED here from the
// database; whatever the browser sent for money fields is ignored.
// Turnstile is verified only when the TURNSTILE_SECRET env var is set.
// Secrets come from the function environment (SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically).
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
  });
}
function fail(status: number, code: string, message_ar: string, details?: unknown): Response {
  return json(status, details === undefined ? { code, message_ar } : { code, message_ar, details });
}

type Json = Record<string, any>;

const PAY_METHODS = new Set(["cod", "cod_deposit", "online_full"]);
const PAY_CHANNELS = new Set(["", "vodafone", "instapay"]);
const PHONE_RE = /^01[0-9]{9}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;

function str(v: unknown, max: number): string {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}
function effectivePrice(p: Json): number {
  const price = Number(p.price) || 0;
  const d = Number(p.discount_percent) || 0;
  return d > 0 && d < 100 ? Math.round(price * (1 - d / 100)) : price;
}
function orderNumber(): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-6);
  const rnd = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(3, "0").slice(-3);
  return `SBT-${ts}${rnd}`;
}
function orderPassword(): string {
  // 6 digits (track.html accepts up to 10 characters)
  return String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
}

function escHtml(v: unknown): string {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

// ---------- Messages: customer confirmation + owner alerts ----------
// Sent from the server so the Brevo / CallMeBot keys never reach a visitor's browser.
type SendResult = { ok: boolean; detail: string };

const DEFAULT_BRAND = "تقنيات الرشاقة والجمال";
const WA_PHONE_RE = /^[1-9][0-9]{7,14}$/;
const money = (n: unknown) => `${Number(n || 0).toLocaleString("ar-EG")} ج.م`;
const payLabel = (o: Json) =>
  (o.payment_method === "online_full" ? "أونلاين كامل" : o.payment_method === "cod_deposit" ? "استلام + ديبوزت" : "الدفع عند الاستلام") +
  (Number(o.deposit_amount) > 0 ? ` (ديبوزت ${money(o.deposit_amount)})` : "");

async function loadPrivate(supabase: any): Promise<{ brevoKey: string; notify: Json }> {
  const { data, error } = await supabase.from("settings_private").select("id, data").in("id", ["main", "notify"]);
  if (error) throw error;
  const row = (id: string): Json => (data || []).find((r: Json) => r.id === id)?.data || {};
  return { brevoKey: String(row("main").brevo_api_key || "").trim(), notify: row("notify") };
}

async function sendMail(cfg: { key: string; sender: string; senderName: string }, to: Json, subject: string, htmlContent: string): Promise<SendResult> {
  try {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: { "api-key": cfg.key, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: { email: cfg.sender, name: cfg.senderName }, to: [to], subject, htmlContent }),
    });
    if (r.ok) return { ok: true, detail: "" };
    const out = await r.json().catch(() => ({}));
    return { ok: false, detail: str(out?.message || `HTTP ${r.status}`, 160) };
  } catch (e) {
    return { ok: false, detail: e instanceof DOMException && e.name === "TimeoutError" ? "الخدمة ما ردتش" : "تعذر الاتصال" };
  }
}

// https://www.callmebot.com/blog/free-api-whatsapp-messages/
async function sendWhatsapp(phone: string, key: string, text: string): Promise<SendResult> {
  try {
    const r = await fetch("https://api.callmebot.com/whatsapp.php?" + new URLSearchParams({ phone: "+" + phone, text, apikey: key }), {
      signal: AbortSignal.timeout(20000),
    });
    // it can answer 200 with the refusal in the page text, after repeating the message
    const reply = (await r.text()).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").split(key).join("***").trim();
    const at = reply.search(/invalid|error|not (?:found|valid|allowed|authorized)|denied|paused|blocked|wrong/i);
    return { ok: r.status === 200 && at < 0, detail: reply.slice(Math.max(0, at - 60), Math.max(0, at) + 100) || `HTTP ${r.status}` };
  } catch (e) {
    return { ok: false, detail: e instanceof DOMException && e.name === "TimeoutError" ? "الخدمة ما ردتش" : "تعذر الاتصال" };
  }
}

function itemRows(order: Json): string {
  return (order.items || []).map((it: Json) =>
    `<tr><td style="padding:8px;border:1px solid #D6E6EC;">${escHtml(it.product_name)}${it.selected_color ? ` (${escHtml(it.selected_color)})` : ""}</td>` +
    `<td style="padding:8px;border:1px solid #D6E6EC;text-align:center;">${escHtml(it.quantity)}</td>` +
    `<td style="padding:8px;border:1px solid #D6E6EC;">${money(it.line_total)}</td></tr>`).join("");
}
function customerHtml(order: Json, brandName: string): string {
  return `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#F4F8FA;padding:24px;">
      <div style="max-width:640px;margin:auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #D6E6EC;">
        <div style="background:#12284F;color:#fff;padding:20px 24px;"><b>${escHtml(brandName)}</b><h2 style="margin:8px 0 0;">تم استلام طلبك</h2></div>
        <div style="padding:20px 24px;color:#0F1D33;line-height:1.9;">
          <p>أهلاً ${escHtml(order.full_name)}، شكراً لطلبك.</p>
          <p>رقم الطلب: <b>${escHtml(order.order_number)}</b><br>كلمة سر التتبع: <b>${escHtml(order.order_password)}</b></p>
          <table style="width:100%;border-collapse:collapse;font-size:14px;">${itemRows(order)}</table>
          <p>الشحن: ${money(order.shipping)}<br><b>الإجمالي: ${money(order.total)}</b></p>
          <p>هنكلمك قريب لتأكيد الطلب.</p>
        </div>
      </div></div>`;
}
function ownerHtml(order: Json): string {
  return `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;line-height:1.9;color:#0F1D33;">
        <h2 style="color:#12284F;">طلب جديد ${escHtml(order.order_number)}</h2>
        <p>العميل: <b>${escHtml(order.full_name)}</b> — ${escHtml(order.phone)}<br>
        العنوان: ${escHtml(order.governorate)}، ${escHtml(order.city)}، ${escHtml(order.address)}<br>
        طريقة الدفع: ${payLabel(order)}</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">${itemRows(order)}</table>
        <p>الشحن: ${money(order.shipping)}<br><b>الإجمالي: ${money(order.total)}</b></p>
      </div>`;
}
// WhatsApp turns any address in a message into a link, so what the customer typed
// is kept on one line and its web addresses are broken up.
function plain(v: unknown, max: number): string {
  return str(v, max).replace(/https?:\/\/|www\./gi, "").replace(/\.(?=\S)/g, ". ").replace(/\s+/g, " ");
}
function ownerText(order: Json): string {
  const items: Json[] = order.items || [];
  const lines = items.slice(0, 6).map((it) =>
    `• ${plain(it.product_name, 60)}${it.selected_color ? ` (${plain(it.selected_color, 30)})` : ""} × ${Number(it.quantity) || 1}`);
  if (items.length > 6) lines.push(`• + ${items.length - 6}`);
  return [
    `*طلب جديد ${order.order_number}*`,
    `${plain(order.full_name, 80)} - ${order.phone}`,
    `${plain(order.governorate, 40)}، ${plain(order.city, 60)}`,
    ...lines,
    `الإجمالي: ${money(order.total)}`,
    `الدفع: ${payLabel(order)}`,
  ].join("\n");
}

async function sendOrderMessages(supabase: any, settings: Json, order: Json): Promise<void> {
  try {
    const { brevoKey, notify } = await loadPrivate(supabase);
    const emailCfg: Json = settings.email || {};
    const brandName = String(settings.brand?.name_ar || DEFAULT_BRAND);
    const mail = { key: brevoKey, sender: String(emailCfg.brevo_sender_email || "").trim(), senderName: String(emailCfg.brevo_sender_name || brandName) };
    const canMail = !!mail.key && !!mail.sender;
    const jobs: [string, Promise<SendResult>][] = [];
    if (canMail && order.email && emailCfg.notify_order_confirm !== false) {
      jobs.push(["customer email", sendMail(mail, { email: order.email, name: order.full_name }, `تأكيد طلبك ${order.order_number} | ${brandName}`, customerHtml(order, brandName))]);
    }
    if (canMail && notify.notify_email === true && EMAIL_RE.test(String(notify.owner_email || ""))) {
      jobs.push(["owner email", sendMail(mail, { email: notify.owner_email }, `طلب جديد ${order.order_number} | ${brandName}`, ownerHtml(order))]);
    }
    if (notify.notify_whatsapp === true && WA_PHONE_RE.test(String(notify.whatsapp_phone || "")) && notify.whatsapp_apikey) {
      jobs.push(["owner whatsapp", sendWhatsapp(notify.whatsapp_phone, String(notify.whatsapp_apikey), ownerText(order))]);
    }
    for (const [name, job] of jobs) {
      const r = await job;
      if (!r.ok) console.error(`[submit-order] ${name} not sent for ${order.order_number}`); // no customer data in the logs
    }
  } catch (e) {
    console.error("[submit-order] order messages failed", e);
  }
}

// keep the function alive until the messages are out, without making the customer wait
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
async function inBackground(p: Promise<unknown>): Promise<void> {
  if (typeof EdgeRuntime !== "undefined" && typeof EdgeRuntime.waitUntil === "function") EdgeRuntime.waitUntil(p);
  else await p;
}

// ---------- Admin: «ابعت تجربة» ----------
const SAMPLE_ORDER: Json = {
  order_number: "(تجربة)", full_name: "عميل تجربة", phone: "01000000000",
  governorate: "القاهرة", city: "مدينة نصر", address: "عنوان تجربة", payment_method: "cod",
  items: [{ product_name: "جهاز تجربة", quantity: 1, line_total: 1000 }], shipping: 50, total: 1050,
};
async function notifyTest(req: Request, channel: string): Promise<Response> {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data: who, error: whoErr } = jwt ? await supabase.auth.getUser(jwt) : { data: null, error: true };
  if (whoErr || !who?.user) return fail(401, "UNAUTHORIZED", "الجلسة انتهت، سجل دخول تاني");
  const { data: adminRow, error: adminErr } = await supabase.from("admin_users").select("user_id").eq("user_id", who.user.id).maybeSingle();
  if (adminErr) return fail(500, "ADMIN_CHECK_FAILED", "تعذر التحقق من صلاحية الأدمن");
  if (!adminRow) return fail(403, "FORBIDDEN", "الحساب ده مش أدمن");
  const { data: allowed, error: rlErr } = await supabase.rpc("sbt_rate_hit", {
    p_kind: "notify_test", p_key: who.user.id, p_max: 10, p_window_seconds: 3600, p_record: true,
  });
  if (rlErr || allowed === false) return fail(429, "RATE_LIMIT", "جرّبت كتير في وقت قصير. استنى شوية وجرّب تاني.");

  const { brevoKey, notify } = await loadPrivate(supabase);
  if (channel === "whatsapp") {
    if (!WA_PHONE_RE.test(String(notify.whatsapp_phone || "")) || !notify.whatsapp_apikey) {
      return fail(400, "NOT_CONFIGURED", "احفظ رقم الواتساب والمفتاح الأول");
    }
    const r = await sendWhatsapp(notify.whatsapp_phone, String(notify.whatsapp_apikey), "رسالة تجربة، مش طلب حقيقي\n" + ownerText(SAMPLE_ORDER));
    return json(200, { ok: r.ok, message_ar: r.ok ? "اتبعتت. المفروض توصلك على واتساب خلال دقيقة" : `CallMeBot رفض الرسالة: ${r.detail}` });
  }
  if (channel === "email") {
    const { data: row } = await supabase.from("settings").select("data").eq("id", "main").maybeSingle();
    const emailCfg: Json = row?.data?.email || {};
    const sender = String(emailCfg.brevo_sender_email || "").trim();
    if (!brevoKey || !sender) return fail(400, "NOT_CONFIGURED", "اربط Brevo الأول من صفحة «إيميلات بريفو» (المفتاح وإيميل المرسل)");
    if (!EMAIL_RE.test(String(notify.owner_email || ""))) return fail(400, "NOT_CONFIGURED", "احفظ الإيميل اللي هيوصله الإشعار الأول");
    const brandName = String(row?.data?.brand?.name_ar || DEFAULT_BRAND);
    const r = await sendMail({ key: brevoKey, sender, senderName: String(emailCfg.brevo_sender_name || brandName) },
      { email: notify.owner_email }, `رسالة تجربة | ${brandName}`, ownerHtml(SAMPLE_ORDER));
    return json(200, { ok: r.ok, message_ar: r.ok ? "اتبعت. راجع الإيميل، ولو مش موجود شوف الـ Spam" : `Brevo رفض الإيميل: ${r.detail}` });
  }
  return fail(400, "BAD_CHANNEL", "طريقة إشعار غير معروفة");
}

async function verifyTurnstile(token: string, ip: string | null): Promise<boolean> {
  const secret = Deno.env.get("TURNSTILE_SECRET");
  if (!secret) return true; // Turnstile disabled
  if (!token || token.length > 2048) return false;
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    const out = await r.json();
    return !!out.success;
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "METHOD_NOT_ALLOWED", "طريقة الطلب غير مسموحة");

  let body: Json;
  try {
    const raw = await req.text();
    if (raw.length > 200_000) return fail(413, "ORDER_SAVE_FAILED", "حجم الطلب كبير جداً");
    body = JSON.parse(raw);
  } catch {
    return fail(400, "ORDER_SAVE_FAILED", "بيانات الطلب غير صالحة");
  }
  if (body && body.action === "notify_test") return await notifyTest(req, String(body.channel || ""));
  const o: Json = body && typeof body.order === "object" && body.order ? body.order : null as any;
  if (!o) return fail(400, "ORDER_SAVE_FAILED", "بيانات الطلب غير صالحة");

  // ---- Turnstile (only when TURNSTILE_SECRET is set) ----
  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  if (!(await verifyTurnstile(String(body.turnstileToken || ""), ip))) {
    return fail(400, "TURNSTILE_REQUIRED", "يرجى إكمال التحقق الأمني قبل تأكيد الطلب");
  }

  // ---- Customer fields ----
  const full_name = str(o.full_name, 80);
  const phone = str(o.phone, 11);
  const backup_phone = str(o.backup_phone, 20); // optional, free text (the storefront does not validate it)
  const email = str(o.email, 254).toLowerCase();
  const governorate = str(o.governorate || o.region, 40);
  const city = str(o.city, 60);
  const address = str(o.address, 300);
  const notes = str(o.notes || o.address_notes, 600);
  const payment_method = str(o.payment_method, 20) || "cod";
  const payment_channel = str(o.payment_channel, 20);

  if (full_name.length < 2 || !governorate || !city || address.length < 3) {
    return fail(400, "ORDER_SAVE_FAILED", "املأ كل البيانات المطلوبة");
  }
  if (!PHONE_RE.test(phone)) return fail(400, "ORDER_SAVE_FAILED", "رقم الموبايل غير صحيح");
  if (email && !EMAIL_RE.test(email)) return fail(400, "ORDER_SAVE_FAILED", "الإيميل غير صحيح");
  if (!PAY_METHODS.has(payment_method) || !PAY_CHANNELS.has(payment_channel)) {
    return fail(400, "ORDER_SAVE_FAILED", "طريقة الدفع غير صحيحة");
  }
  if (payment_method !== "cod" && !payment_channel) {
    return fail(400, "ORDER_SAVE_FAILED", "اختر وسيلة التحويل (فودافون أو إنستاباي)");
  }

  const rawItems: Json[] = Array.isArray(o.items) ? o.items : [];
  if (!rawItems.length || rawItems.length > 50) return fail(400, "ORDER_SAVE_FAILED", "السلة فاضية أو كبيرة جداً");
  const wanted: { product_id: string; quantity: number; selected_color: string }[] = [];
  for (const it of rawItems) {
    const product_id = str(it?.product_id, 120);
    const quantity = Number(it?.quantity ?? it?.qty);
    const selected_color = str(it?.selected_color ?? it?.color, 80);
    if (!product_id || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      return fail(400, "ORDER_SAVE_FAILED", "منتج أو كمية غير صحيحة في السلة");
    }
    wanted.push({ product_id, quantity, selected_color });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // ---- Settings (shop) ----
  const { data: settingsRow } = await supabase.from("settings").select("data").eq("id", "main").maybeSingle();
  const shop: Json = (settingsRow?.data?.shop as Json) || {};
  if (shop.open === false) return fail(400, "SHOP_CLOSED", "المتجر مقفول حالياً، جرّب بعدين");
  if (payment_method === "cod" && shop.enable_cod === false) return fail(400, "ORDER_SAVE_FAILED", "الدفع عند الاستلام غير متاح");
  if (payment_method === "cod_deposit" && shop.enable_deposit === false) return fail(400, "ORDER_SAVE_FAILED", "الديبوزت غير متاح");
  if (payment_method === "online_full" && shop.enable_online_full === false) return fail(400, "ORDER_SAVE_FAILED", "الدفع أونلاين غير متاح");

  // ---- Products: recompute every price from the database ----
  const ids = [...new Set(wanted.map((w) => w.product_id))];
  const { data: rows, error: pErr } = await supabase.from("products").select("id, data").in("id", ids);
  if (pErr) return fail(500, "ORDER_SAVE_FAILED", "تعذر حفظ الطلب، يرجى المحاولة مرة أخرى");
  const byId = new Map<string, Json>((rows || []).map((r: Json) => [r.id, r.data || {}]));

  const items: Json[] = [];
  let sub = 0;
  let originalSum = 0;
  for (const w of wanted) {
    const p = byId.get(w.product_id);
    if (!p || p.active === false) {
      return fail(400, "OUT_OF_STOCK", "منتج في السلة مش متاح دلوقتي", {
        product_name: p?.name || "منتج", selected_color: w.selected_color, available: 0,
      });
    }
    if (w.selected_color && Array.isArray(p.variants) && p.variants.length &&
        !p.variants.some((v: Json) => v && v.name === w.selected_color)) {
      return fail(400, "ORDER_SAVE_FAILED", `الاختيار "${w.selected_color}" مش متاح للمنتج "${p.name}"`);
    }
    const unit = effectivePrice(p);
    const variant = w.selected_color && Array.isArray(p.variants) ? p.variants.find((v: Json) => v && v.name === w.selected_color) : null;
    const line = unit * w.quantity;
    sub += line;
    originalSum += (Number(p.price) || 0) * w.quantity;
    items.push({
      product_id: w.product_id,
      product_name: p.name || "",
      product_image: (variant && variant.image_url) || p.image_url || "",
      unit_price: unit,
      original_price: Number(p.price) || 0,
      discount_percent: Number(p.discount_percent) || 0,
      quantity: w.quantity,
      line_total: line,
      selected_color: w.selected_color,
      made_to_order: !!p.made_to_order,
      // legacy aliases the admin / invoices read
      name: p.name || "", color: w.selected_color, qty: w.quantity, price: unit,
    });
  }

  // ---- Coupon (validated, consumed atomically in rody_create_order) ----
  let promo = 0;
  let promo_code = "";
  const code = str(o.promo_code, 40).toUpperCase();
  if (code) {
    const { data: cRows } = await supabase.from("coupons").select("data");
    const c: Json | undefined = (cRows || []).map((r: Json) => r.data || {}).find((d: Json) => String(d.code || "").toUpperCase() === code);
    const valid = c && c.active !== false &&
      !(c.expires_at && new Date(c.expires_at).getTime() < Date.now()) &&
      (Number(c.used_count) || 0) < (Number(c.max_uses) || 1) &&
      !(Number(c.min_total) > 0 && sub < Number(c.min_total));
    if (valid) {
      promo = c!.type === "percent" ? Math.round(sub * ((Number(c!.value) || 0) / 100)) : Math.min(Number(c!.value) || 0, sub);
      promo_code = String(c!.code);
    }
  }

  // ---- Shipping (same rules as the storefront) ----
  const freeOver = Number(shop.free_shipping_over) || 0;
  const rates: Json = shop.shipping_rates || {};
  let ship = 0;
  if (!(freeOver > 0 && sub >= freeOver)) {
    const perRegion = Object.prototype.hasOwnProperty.call(rates, governorate) ? Number(rates[governorate]) : NaN;
    ship = !Number.isNaN(perRegion) && perRegion >= 0 ? perRegion : (Number(shop.shipping_cost) || 0);
  }
  const total = Math.max(0, sub - promo) + ship;
  const deposit = payment_method === "cod_deposit" ? Math.round(Math.max(0, sub - promo) / 2) + ship : 0;

  const now = new Date().toISOString();
  const order: Json = {
    order_number: orderNumber(),
    order_password: orderPassword(),
    full_name, phone, backup_phone, email,
    governorate, region: governorate, city, address,
    address_notes: notes, notes,
    payment_method, payment_channel,
    deposit_amount: deposit,
    items,
    items_count: items.length,
    total_quantity: items.reduce((s, it) => s + it.quantity, 0),
    sub_total: sub, subtotal: sub,
    shipping: ship, shipping_cost: ship,
    discount_amount: (originalSum - sub) + promo,
    total, total_amount: total,
    promo_code,
    currency: "EGP",
    payment_status: "pending",
    shipping_status: "pending",
    created_at: now,
    source: "web",
  };

  // ---- Rate limit per IP (10 orders/hour); per phone is enforced in the database ----
  {
    const { data: allowed, error: rlErr } = await supabase.rpc("sbt_rate_hit", {
      p_kind: "order_ip", p_key: ip || "unknown", p_max: 10, p_window_seconds: 3600, p_record: true,
    });
    if (!rlErr && allowed === false) {
      return fail(429, "RATE_LIMIT", "طلبات كتير في وقت قصير. استنى شوية أو كلمنا على واتساب.");
    }
  }

  // ---- Save (stock check + decrement + coupon + insert in one transaction) ----
  let saved: Json | null = null;
  for (let attempt = 0; attempt < 3 && !saved; attempt++) {
    const { data, error } = await supabase.rpc("rody_create_order", { p_order: order });
    if (error) {
      if (/duplicate key/i.test(error.message || "") && attempt < 2) { order.order_number = orderNumber(); continue; }
      if (/RATE_LIMIT/.test(error.message || "")) {
        return fail(429, "RATE_LIMIT", "فيه طلبات كتير من نفس الرقم في وقت قصير. استنى شوية أو كلمنا على واتساب.");
      }
      console.error("rody_create_order failed", error);
      return fail(500, "ORDER_SAVE_FAILED", "تعذر حفظ الطلب، يرجى المحاولة مرة أخرى");
    }
    if (data && data.ok === false) {
      if (data.code === "OUT_OF_STOCK") return fail(409, "OUT_OF_STOCK", "الكمية المطلوبة مش متاحة", data.details);
      if (data.code === "COUPON_INVALID") {
        return fail(409, "COUPON_INVALID", "كود الخصم خلص أو انتهى قبل ما الطلب يتسجل. امسحه وجرّب تاني.");
      }
      return fail(400, "ORDER_SAVE_FAILED", "تعذر حفظ الطلب، يرجى المحاولة مرة أخرى");
    }
    saved = data && data.order ? data.order : null;
  }
  if (!saved || !saved.order_number || !saved.order_password) {
    return fail(500, "ORDER_VERIFY_FAILED", "تعذر التحقق من نتيجة حفظ الطلب. تواصل مع إدارة المتجر قبل إعادة الإرسال");
  }
  await inBackground(sendOrderMessages(supabase, (settingsRow?.data as Json) || {}, saved));
  return json(200, { order: { ...saved, _docId: saved.order_number } });
});
