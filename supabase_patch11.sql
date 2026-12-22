-- FinLis · патч 11: «Забыли пароль?» (резервные коды) и статистика Telegram-бота
-- Запускать после патчей 1–10, один раз в Supabase → SQL Editor → Run. Безопасно выполнять повторно.
-- Все таблицы закрыты для всех (RLS включён, политик нет): читают и пишут только Edge Functions (service role).

-- 1) резервные коды для сброса пароля (хранятся только хэши)
create table if not exists public.recovery_codes (
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now(),
  used_at timestamptz,
  primary key (user_id, code_hash)
);
alter table public.recovery_codes enable row level security;

-- журнал неудачных попыток сброса (для ограничения перебора)
create table if not exists public.recover_log (
  id bigserial primary key,
  ip text not null,
  nick_key text not null,
  ts timestamptz not null default now()
);
create index if not exists recover_log_ts on public.recover_log (ts);
create index if not exists recover_log_ip on public.recover_log (ip, ts);
create index if not exists recover_log_nick on public.recover_log (nick_key, ts);
alter table public.recover_log enable row level security;

-- 2) статистика Telegram-бота (без текстов сообщений: только числа и id чата)
create table if not exists public.bot_users (
  chat_id bigint primary key,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  msgs integer not null default 0,
  lang text
);
alter table public.bot_users enable row level security;

create table if not exists public.bot_events (
  day date not null default current_date,
  cmd text not null,
  n integer not null default 0,
  primary key (day, cmd)
);
alter table public.bot_events enable row level security;

-- учёт одного обращения: вызывается функцией tgbot
create or replace function public.bot_touch(p_chat bigint, p_cmd text, p_lang text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.bot_users (chat_id, msgs, lang) values (p_chat, 1, left(p_lang, 8))
    on conflict (chat_id) do update set last_seen = now(), msgs = public.bot_users.msgs + 1, lang = coalesce(left(p_lang, 8), public.bot_users.lang);
  insert into public.bot_events (day, cmd, n) values (current_date, left(coalesce(p_cmd, 'other'), 24), 1)
    on conflict (day, cmd) do update set n = public.bot_events.n + 1;
end $$;
revoke all on function public.bot_touch(bigint, text, text) from public, anon, authenticated;

-- сводка для /stats и для SQL Editor: select * from public.bot_stats();
create or replace function public.bot_stats()
returns table (total bigint, today bigint, d7 bigint, d30 bigint, new7 bigint, msgs_total bigint)
language sql security definer set search_path = public as $$
  select count(*), count(*) filter (where last_seen >= date_trunc('day', now())),
         count(*) filter (where last_seen >= now() - interval '7 days'),
         count(*) filter (where last_seen >= now() - interval '30 days'),
         count(*) filter (where first_seen >= now() - interval '7 days'),
         coalesce(sum(msgs), 0)::bigint
  from public.bot_users
$$;
revoke all on function public.bot_stats() from public, anon, authenticated;

-- 3) чистка журналов старше 30 дней (по желанию: можно вызывать вручную)
create or replace function public.cleanup_logs() returns void language sql security definer set search_path = public as $$
  delete from public.recover_log where ts < now() - interval '30 days';
  delete from public.bot_events where day < current_date - 90;
$$;
revoke all on function public.cleanup_logs() from public, anon, authenticated;

grant execute on function public.bot_touch(bigint, text, text) to service_role;
grant execute on function public.bot_stats() to service_role;
grant execute on function public.cleanup_logs() to service_role;

-- Необязательно: ежедневная очистка журналов (политика данных обещает хранить журнал попыток не дольше 30 дней).
-- Включите расширение: Database → Extensions → pg_cron, затем выполните:
-- select cron.schedule('finlis-cleanup', '17 3 * * *', 'select public.cleanup_logs()');
