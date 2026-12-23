// FinLis: безопасная регистрация (Supabase Edge Function «register»).
// Зачем: капча от Cloudflare в РФ не работает, встроенная капча Supabase поддерживает только Cloudflare/hCaptcha.
// Здесь своя проверка «вы не человек-робот»: сервер рисует картинку с буквами, подписывает ответ секретом
// и принимает регистрацию только с правильным ответом. Регистрация «напрямую» в Supabase при этом отключается
// (Authentication -> Sign In / Providers -> «Allow new users to sign up» = выкл.), поэтому обойти капчу нельзя.
//
// Действия (POST, JSON):  {action:"challenge"}  -> {id, img}
//                         {action:"signup", id, answer, email, password, nick, hp, t}  -> {ok:true} | {error, msg}
// Секреты: CAPTCHA_SECRET (любая длинная случайная строка). SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY
// Supabase подставляет в функцию сам — вручную их нигде вставлять не нужно.
// Деплой: supabase functions deploy register --no-verify-jwt
// Нужны таблицы из supabase_patch5.sql (captcha_used, signup_log).

const SECRET = Deno.env.get("CAPTCHA_SECRET") ?? "";
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const DOMAIN = Deno.env.get("EMAIL_DOMAIN") ?? "finlis.app";
const TTL_MS = 5 * 60_000;            // картинка действует 5 минут
const MIN_MS = 1500;                  // быстрее 1,5 с человек не отвечает
const PER_IP_HOUR = 40;               // школа за одним роутером: даём запас
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // без похожих O/0, I/1

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json" } });

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const b64u = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));

let keyP: Promise<CryptoKey> | null = null;
function key() {
  keyP ??= crypto.subtle.importKey("raw", enc.encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return keyP;
}
async function hmac(s: string): Promise<string> { return hex(await crypto.subtle.sign("HMAC", await key(), enc.encode(s))); }
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const rnd = (n: number) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };

export function svgCaptcha(text: string): string {
  const W = 210, H = 70, col = ["#1b3a57", "#6a1b4d", "#2e5d1f", "#7a3b00", "#3b2a7a"];
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#f4f1e8"/>`;
  for (let i = 0; i < 9; i++) s += `<path d="M${rnd(W)} ${rnd(H)} Q${rnd(W)} ${rnd(H)} ${rnd(W)} ${rnd(H)}" stroke="${col[rnd(5)]}" stroke-opacity=".55" stroke-width="${1 + rnd(2)}" fill="none"/>`;
  for (let i = 0; i < 40; i++) s += `<circle cx="${rnd(W)}" cy="${rnd(H)}" r="${1 + rnd(2)}" fill="${col[rnd(5)]}" fill-opacity=".45"/>`;
  [...text].forEach((ch, i) => {
    const x = 20 + i * 34 + rnd(6), y = 46 + rnd(10), r = rnd(50) - 25, fs = 34 + rnd(8);
    s += `<text x="${x}" y="${y}" font-size="${fs}" font-weight="700" font-family="Verdana,Arial,sans-serif" fill="${col[rnd(5)]}" transform="rotate(${r} ${x} ${y})">${ch}</text>`;
  });
  return s + "</svg>";
}

async function challenge() {
  let text = ""; for (let i = 0; i < 5; i++) text += ALPHA[rnd(ALPHA.length)];
  const n = hex(crypto.getRandomValues(new Uint8Array(12)).buffer), e = Date.now() + TTL_MS;
  const h = await hmac(`ans|${n}|${e}|${text}`);
  const payload = b64u(JSON.stringify({ n, e, h, c: Date.now() }));
  const id = payload + "." + await hmac("id|" + payload);
  return { id, img: "data:image/svg+xml;base64," + btoa(svgCaptcha(text)) };
}

// разбор id картинки: подпись, срок, минимальное время (ответ ещё не проверяется)
export async function parseId(id: string): Promise<{ ok: boolean; p?: { n: string; e: number; h: string; c: number }; why?: string }> {
  const [payload, sig] = String(id || "").split(".");
  if (!payload || !sig || !same(await hmac("id|" + payload), sig)) return { ok: false, why: "bad" };
  let p: { n: string; e: number; h: string; c: number };
  try { p = JSON.parse(unb64u(payload)); } catch { return { ok: false, why: "bad" }; }
  if (Date.now() > p.e) return { ok: false, why: "expired" };
  if (Date.now() - p.c < MIN_MS) return { ok: false, why: "fast" };
  return { ok: true, p };
}
// сам ответ (вызывается ПОСЛЕ того, как картинка помечена использованной: одна попытка на картинку)
export async function answerOk(p: { n: string; e: number; h: string }, answer: string): Promise<boolean> {
  const a = String(answer || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return same(await hmac(`ans|${p.n}|${p.e}|${a}`), p.h);
}

async function sb(path: string, init: RequestInit & { headers?: Record<string, string> } = {}) {
  return await fetch(SB_URL + path, {
    ...init,
    headers: { apikey: SB_KEY, authorization: "Bearer " + SB_KEY, "content-type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(10000),
  });
}

async function emailForNick(nick: string): Promise<string> {
  const h = hex(await crypto.subtle.digest("SHA-256", enc.encode("finlis-nick:" + nick.normalize("NFC").toLowerCase())));
  return "n" + h.slice(0, 32) + "@" + DOMAIN;
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!SECRET || SECRET.length < 16 || !SB_URL || !SB_KEY) return json({ error: "config", msg: "Сервер регистрации не настроен" }, 500);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "bad", msg: "Неверный запрос" }, 400); }

  if (b.action === "challenge") return json(await challenge());
  if (b.action !== "signup") return json({ error: "bad", msg: "Неверный запрос" }, 400);

  // 1. ловушка для ботов и формат данных
  if (b.hp) return json({ error: "bad", msg: "Ошибка" }, 400);
  const nick = String(b.nick ?? ""), email = String(b.email ?? ""), password = String(b.password ?? "");
  if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(nick)) return json({ error: "nick", msg: "Логин: 3–20 букв, цифр, «_» или «-»" }, 400);
  if (!/^[0-9a-f]{64}$/.test(password)) return json({ error: "bad", msg: "Ошибка" }, 400);
  if (email !== await emailForNick(nick)) return json({ error: "bad", msg: "Ошибка" }, 400);   // почта обязана соответствовать логину

  // 2. капча: картинка действительна, и её использовали впервые (одна попытка на картинку)
  const c = await parseId(String(b.id ?? ""));
  if (!c.ok || !c.p) return json({ error: "captcha", why: c.why, msg: c.why === "expired" ? "Картинка устарела" : "Ошибка проверки" }, 400);
  const used = await sb("/rest/v1/captcha_used", { method: "POST", headers: { prefer: "return=minimal" }, body: JSON.stringify({ nonce: c.p.n }) });
  if (used.status === 409) return json({ error: "captcha", why: "used", msg: "Картинка уже использована" }, 400);
  if (!used.ok) return json({ error: "server", msg: "Сервер временно недоступен" }, 503);
  if (!await answerOk(c.p, String(b.answer ?? ""))) return json({ error: "captcha", why: "wrong", msg: "Неверные символы" }, 400);

  // 3. лимит по IP
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 64) || "?";
  const since = new Date(Date.now() - 3600_000).toISOString();
  const cnt = await sb(`/rest/v1/signup_log?select=ip&ip=eq.${encodeURIComponent(ip)}&ts=gte.${since}&limit=${PER_IP_HOUR + 1}`);
  if (cnt.ok && ((await cnt.json()) as unknown[]).length >= PER_IP_HOUR) return json({ error: "rate", msg: "Слишком много регистраций с вашего адреса, попробуйте позже" }, 429);
  await sb("/rest/v1/signup_log", { method: "POST", headers: { prefer: "return=minimal" }, body: JSON.stringify({ ip }) });

  // 4. создаём пользователя (подтверждение почты не нужно: почты нет)
  const r = await sb("/auth/v1/admin/users", {
    method: "POST",
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { nick } }),
  });
  if (r.ok) return json({ ok: true });
  const t = await r.text();
  if (r.status === 422 || /already|exist/i.test(t)) return json({ error: "taken", msg: "Такой логин уже занят" }, 409);
  if (/database error/i.test(t)) return json({ error: "reserved", msg: "Этот логин недоступен, выберите другой" }, 400);
  return json({ error: "server", msg: "Не удалось создать аккаунт" }, 500);
}

if (import.meta.main) Deno.serve(handle);
