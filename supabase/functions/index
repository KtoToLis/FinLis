// FinLis: «Забыли пароль?» (Supabase Edge Function «recover»).
// У игры нет настоящей почты (вход по нику), поэтому пароль сбрасывается по РЕЗЕРВНЫМ КОДАМ:
// 8 одноразовых кодов игрок получает в настройках и хранит у себя. На сервере лежат только их хэши.
//
// Действия (POST, JSON):
//   {action:"codes"}                       + заголовок Authorization: Bearer <токен игрока>  -> {codes:[…8 штук…]}  (новый набор, старый аннулируется)
//   {action:"count"}                       + Authorization                                    -> {left:N}
//   {action:"reset", nick, code, password, totp?}                                             -> {ok:true} | {error, msg}
//     password = производная пароля (64 hex), её считает сама игра так же, как при регистрации.
//
// 2FA: если у аккаунта включена серверная 2FA (TOTP), для сброса нужен и резервный код, и текущий код из приложения.
//   Код из приложения проверяется на сервере: без него пароль не меняется. Так сброс по резервному коду 2FA не обходит.
// Секреты: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY подставляет сам Supabase. Своих секретов функции не нужно.
// Деплой: supabase functions deploy recover --no-verify-jwt   (Verify JWT выключен: сброс вызывают без входа; для "codes" токен проверяется внутри)
// Нужны таблицы из supabase_patch11.sql.

const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const PER_IP_HOUR = 30;      // неудачных попыток с одного адреса в час (школа за одним роутером: запас)
const PER_NICK_HOUR = 8;     // неудачных попыток на один логин в час
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // без похожих O/0, I/1
const N_CODES = 8;

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json" } });

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function sha(s: string): Promise<string> { return hex(await crypto.subtle.digest("SHA-256", enc.encode(s))); }
const rnd = (n: number) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const normCode = (c: unknown) => String(c ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const codeHash = (uid: string, code: string) => sha(`finlis-rc:${uid}:${normCode(code)}`);
function newCode(): string { let s = ""; for (let i = 0; i < 12; i++) s += ALPHA[rnd(ALPHA.length)]; return s.slice(0, 4) + "-" + s.slice(4, 8) + "-" + s.slice(8); }

async function sb(path: string, init: RequestInit & { headers?: Record<string, string> } = {}) {
  return await fetch(SB_URL + path, {
    ...init,
    headers: { apikey: SB_KEY, authorization: "Bearer " + SB_KEY, "content-type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(10000),
  });
}

type Factor = { id: string; factor_type?: string; status?: string };
const verifiedTotp = (fs: Factor[] | undefined) => (fs ?? []).find((f) => f.factor_type === "totp" && f.status === "verified");

function jwtAal(tok: string): string {
  try { return JSON.parse(atob(tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal ?? ""; } catch { return ""; }
}

// игрок по его токену (токен проверяет сам Supabase)
async function userOf(req: Request): Promise<{ id: string; factors: Factor[]; aal: string } | null> {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!tok) return null;
  const r = await fetch(SB_URL + "/auth/v1/user", { headers: { apikey: SB_KEY, authorization: "Bearer " + tok }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) return null;
  const u = await r.json();
  return u?.id ? { id: u.id, factors: u.factors ?? [], aal: jwtAal(tok) } : null;
}

async function codesAction(req: Request): Promise<Response> {
  const u = await userOf(req);
  if (!u) return json({ error: "auth", msg: "Нужен вход в аккаунт" }, 401);
  // при включённой 2FA новые коды выдаём только сессии, прошедшей и код из приложения (иначе украденная сессия заменила бы коды)
  if (verifiedTotp(u.factors) && u.aal !== "aal2") return json({ error: "need2fa", msg: "Подтвердите вход кодом из приложения" }, 403);
  const codes = Array.from({ length: N_CODES }, newCode);
  const rows = await Promise.all(codes.map(async (c) => ({ user_id: u.id, code_hash: await codeHash(u.id, c) })));
  const del = await sb(`/rest/v1/recovery_codes?user_id=eq.${u.id}`, { method: "DELETE", headers: { prefer: "return=minimal" } });
  if (!del.ok) return json({ error: "server", msg: "Не удалось создать коды" }, 500);
  const ins = await sb("/rest/v1/recovery_codes", { method: "POST", headers: { prefer: "return=minimal" }, body: JSON.stringify(rows) });
  if (!ins.ok) return json({ error: "server", msg: "Не удалось создать коды" }, 500);
  return json({ codes });
}

async function countAction(req: Request): Promise<Response> {
  const u = await userOf(req);
  if (!u) return json({ error: "auth", msg: "Нужен вход в аккаунт" }, 401);
  const r = await sb(`/rest/v1/recovery_codes?select=code_hash&user_id=eq.${u.id}&used_at=is.null`);
  if (!r.ok) return json({ error: "server" }, 500);
  return json({ left: ((await r.json()) as unknown[]).length });
}

// проверка кода из приложения на сервере: временный вход без пароля (magic link от имени сервера), затем челлендж TOTP
async function checkTotp(uid: string, email: string, factor: Factor, code: string): Promise<"ok" | "bad" | "unavailable"> {
  try {
    const g = await sb("/auth/v1/admin/generate_link", { method: "POST", body: JSON.stringify({ type: "magiclink", email }) });
    if (!g.ok) return "unavailable";
    const gj = await g.json();
    const th = gj?.hashed_token ?? gj?.properties?.hashed_token;
    if (!th) return "unavailable";
    const v = await sb("/auth/v1/verify", { method: "POST", body: JSON.stringify({ type: "magiclink", token_hash: th }) });
    if (!v.ok) return "unavailable";
    const vj = await v.json();
    const at = vj?.access_token;
    if (!at || vj?.user?.id !== uid) return "unavailable";
    const hdr = { authorization: "Bearer " + at };
    const ch = await sb(`/auth/v1/factors/${factor.id}/challenge`, { method: "POST", headers: hdr, body: "{}" });
    if (!ch.ok) return "unavailable";
    const cj = await ch.json();
    const ok = await sb(`/auth/v1/factors/${factor.id}/verify`, { method: "POST", headers: hdr, body: JSON.stringify({ challenge_id: cj.id, code }) });
    await sb("/auth/v1/logout?scope=local", { method: "POST", headers: hdr, body: "{}" }).catch(() => {});   // временную сессию закрываем
    if (ok.ok) return "ok";
    return ok.status === 400 || ok.status === 422 ? "bad" : "unavailable";
  } catch { return "unavailable"; }
}

async function resetAction(req: Request, b: Record<string, unknown>): Promise<Response> {
  const nick = String(b.nick ?? "").trim(), password = String(b.password ?? ""), code = normCode(b.code), totp = String(b.totp ?? "").replace(/\D/g, "");
  if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(nick) || !/^[0-9a-f]{64}$/.test(password) || code.length !== 12)
    return json({ error: "bad", msg: "Проверьте логин и резервный код" }, 400);
  const nickKey = nick.normalize("NFC").toLowerCase();
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 64) || "?";

  // лимиты неудачных попыток
  const since = new Date(Date.now() - 3600_000).toISOString();
  const [ci, cn] = await Promise.all([
    sb(`/rest/v1/recover_log?select=id&ip=eq.${encodeURIComponent(ip)}&ts=gte.${since}&limit=${PER_IP_HOUR + 1}`),
    sb(`/rest/v1/recover_log?select=id&nick_key=eq.${encodeURIComponent(nickKey)}&ts=gte.${since}&limit=${PER_NICK_HOUR + 1}`),
  ]);
  if (!ci.ok || !cn.ok) return json({ error: "server", msg: "Сервер временно недоступен" }, 503);
  if (((await ci.json()) as unknown[]).length >= PER_IP_HOUR || ((await cn.json()) as unknown[]).length >= PER_NICK_HOUR)
    return json({ error: "rate", msg: "Слишком много попыток. Подождите час и попробуйте снова" }, 429);
  const fail = async (msg = "Неверный логин или резервный код", status = 400, extra: Record<string, unknown> = {}) => {
    await sb("/rest/v1/recover_log", { method: "POST", headers: { prefer: "return=minimal" }, body: JSON.stringify({ ip, nick_key: nickKey }) });
    return json({ error: "bad", msg, ...extra }, status);
  };

  // игрок по нику (регистр не важен); символ «_» в ilike — подстановка, поэтому точное совпадение проверяем сами
  const pr = await sb(`/rest/v1/profiles?select=id,nick&nick=ilike.${encodeURIComponent(nick.replace(/[%*]/g, ""))}&limit=10`);
  if (!pr.ok) return json({ error: "server", msg: "Сервер временно недоступен" }, 503);
  const prof = ((await pr.json()) as { id: string; nick: string }[]).find((p) => p.nick.normalize("NFC").toLowerCase() === nickKey);
  if (!prof) return await fail();
  const uid = prof.id;

  // резервный код
  const h = await codeHash(uid, code);
  const cr = await sb(`/rest/v1/recovery_codes?select=code_hash&user_id=eq.${uid}&code_hash=eq.${h}&used_at=is.null`);
  if (!cr.ok) return json({ error: "server", msg: "Сервер временно недоступен" }, 503);
  if (((await cr.json()) as unknown[]).length !== 1) return await fail();

  // 2FA аккаунта
  const ur = await sb(`/auth/v1/admin/users/${uid}`);
  if (!ur.ok) return json({ error: "server", msg: "Сервер временно недоступен" }, 503);
  const user = await ur.json();
  const f = verifiedTotp(user?.factors);
  if (f) {
    if (totp.length !== 6) return json({ error: "need2fa", msg: "Введите ещё и 6-значный код из приложения-аутентификатора" }, 400);
    const res = await checkTotp(uid, String(user.email ?? ""), f, totp);
    if (res === "unavailable") return json({ error: "mfa_unavailable", msg: "Сейчас нельзя проверить код 2FA. Пароль не изменён, попробуйте позже" }, 503);
    if (res === "bad") return await fail("Неверный код из приложения", 400, { error: "bad2fa" });
  }

  // списываем код (одноразовый) и меняем пароль
  const use = await sb(`/rest/v1/recovery_codes?user_id=eq.${uid}&code_hash=eq.${h}&used_at=is.null`, { method: "PATCH", headers: { prefer: "return=representation" }, body: JSON.stringify({ used_at: new Date().toISOString() }) });
  if (!use.ok || ((await use.json()) as unknown[]).length !== 1) return await fail();
  const up = await sb(`/auth/v1/admin/users/${uid}`, { method: "PUT", body: JSON.stringify({ password }) });
  if (!up.ok) {
    await sb(`/rest/v1/recovery_codes?user_id=eq.${uid}&code_hash=eq.${h}`, { method: "PATCH", headers: { prefer: "return=minimal" }, body: JSON.stringify({ used_at: null }) });
    return json({ error: "server", msg: "Не удалось сменить пароль" }, 500);
  }
  const left = await sb(`/rest/v1/recovery_codes?select=code_hash&user_id=eq.${uid}&used_at=is.null`);
  return json({ ok: true, left: left.ok ? ((await left.json()) as unknown[]).length : null });
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!SB_URL || !SB_KEY) return json({ error: "config", msg: "Сервер не настроен" }, 500);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "bad", msg: "Неверный запрос" }, 400); }
  try {
    if (b.action === "codes") return await codesAction(req);
    if (b.action === "count") return await countAction(req);
    if (b.action === "reset") return await resetAction(req, b);
  } catch (e) { console.error("recover", String(e)); return json({ error: "server", msg: "Ошибка сервера" }, 500); }
  return json({ error: "bad", msg: "Неверный запрос" }, 400);
}

if (import.meta.main) Deno.serve(handle);
