-- FinLis · патч 10: администратор может называть клуб и тег зарезервированными словами (например, «FinLis»)
-- Запускать после патчей 1–9. Безопасно выполнять повторно.

create or replace function public.create_club(p_name text, p_tag text, p_descr text, p_invite boolean default false,
    p_emoji text default '🛡', p_color text default '#7a6aa8', p_banner text default 'b1', p_motto text default '')
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; n text := btrim(coalesce(p_name, '')); g text := btrim(coalesce(p_tag, ''));
begin
  if auth.uid() is null then raise exception 'Нужен вход'; end if;
  if char_length(n) < 3 or char_length(n) > 24 then raise exception 'Название: от 3 до 24 знаков'; end if;
  if char_length(g) < 2 or char_length(g) > 6 then raise exception 'Тег: от 2 до 6 знаков'; end if;
  -- служебные слова (FinLis, Admin, Support…) могут использовать только администраторы проекта
  if not public.is_admin() and (public.nick_reserved(n) or public.nick_reserved(g)) then raise exception 'Это название или тег недоступны'; end if;
  if exists (select 1 from public.club_members where user_id = auth.uid()) then raise exception 'Вы уже в клубе'; end if;
  if exists (select 1 from public.clubs where lower(name) = lower(n)) then raise exception 'Такое название уже занято'; end if;
  if exists (select 1 from public.clubs where lower(tag) = lower(g)) then raise exception 'Такой тег уже занят'; end if;
  insert into public.clubs (name, tag, descr, owner, invite_only, emoji, color, banner, motto)
  values (n, g, left(coalesce(p_descr, ''), 300), auth.uid(), coalesce(p_invite, false),
          coalesce(nullif(left(btrim(coalesce(p_emoji, '')), 8), ''), '🛡'),
          case when coalesce(p_color, '') ~ '^#[0-9a-fA-F]{6}$' then p_color else '#7a6aa8' end,
          case when coalesce(p_banner, '') ~ '^b[0-9]{1,2}$' then p_banner else 'b1' end,
          left(btrim(coalesce(p_motto, '')), 60))
  returning id into v_id;
  insert into public.club_members (club_id, user_id, role) values (v_id, auth.uid(), 'owner');
  return v_id;
end $$;
revoke all on function public.create_club(text, text, text, boolean, text, text, text, text) from public, anon;
grant execute on function public.create_club(text, text, text, boolean, text, text, text, text) to authenticated;
