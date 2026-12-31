create or replace function public.generate_unique_username(p_seed text, p_user_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  base text;
  candidate text;
  suffix integer;
begin
  base := lower(coalesce(p_seed, ''));
  base := regexp_replace(base, '[^a-z0-9_-]+', '_', 'g');
  base := regexp_replace(base, '_{2,}', '_', 'g');
  base := btrim(base, '_-');
  base := regexp_replace(base, '^-+', '');
  if length(base) < 3 then
    base := 'player_' || substr(replace(p_user_id::text, '-', ''), 1, 8);
  end if;
  base := left(base, 30);

  candidate := base;
  if not exists (select 1 from public.user_profiles where lower(username) = candidate and id <> p_user_id) then
    return candidate;
  end if;

  candidate := left(base, 25) || '_' || substr(replace(p_user_id::text, '-', ''), 1, 4);
  if not exists (select 1 from public.user_profiles where lower(username) = candidate and id <> p_user_id) then
    return candidate;
  end if;

  for suffix in 2..99 loop
    candidate := left(base, 29 - length(suffix::text)) || '_' || suffix;
    if not exists (select 1 from public.user_profiles where lower(username) = candidate and id <> p_user_id) then
      return candidate;
    end if;
  end loop;

  return 'p_' || substr(replace(p_user_id::text, '-', ''), 1, 28);
end;
$$;

revoke all on function public.generate_unique_username(text, uuid) from public, anon, authenticated;

create or replace function public.handle_new_user()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  metadata jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  generated_name text;
  generated_username text;
begin
  generated_name := coalesce(
    nullif(btrim(metadata ->> 'full_name'), ''),
    nullif(btrim(metadata ->> 'name'), ''),
    nullif(btrim(metadata ->> 'user_name'), ''),
    nullif(btrim(metadata ->> 'preferred_username'), ''),
    nullif(split_part(new.email, '@', 1), ''),
    'Player ' || substr(replace(new.id::text, '-', ''), 1, 8)
  );

  generated_username := public.generate_unique_username(
    coalesce(
      nullif(btrim(metadata ->> 'preferred_username'), ''),
      nullif(btrim(metadata ->> 'user_name'), ''),
      generated_name
    ),
    new.id
  );

  insert into public.user_profiles (
    id,
    email,
    display_name,
    username,
    avatar_url,
    locale
  )
  values (
    new.id,
    nullif(lower(new.email), ''),
    generated_name,
    generated_username,
    coalesce(nullif(metadata ->> 'avatar_url', ''), nullif(metadata ->> 'picture', '')),
    nullif(metadata ->> 'locale', '')
  )
  on conflict (id) do update
    set display_name = excluded.display_name,
        username = coalesce(public.user_profiles.username, excluded.username),
        email = coalesce(public.user_profiles.email, excluded.email),
        avatar_url = coalesce(public.user_profiles.avatar_url, excluded.avatar_url),
        locale = coalesce(public.user_profiles.locale, excluded.locale);

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

do $$
declare
  rec record;
begin
  for rec in
    select id, display_name, email
    from public.user_profiles
    where username is null
    order by created_at, id
  loop
    update public.user_profiles
    set username = public.generate_unique_username(
      coalesce(nullif(btrim(rec.display_name), ''), split_part(rec.email, '@', 1)),
      rec.id
    )
    where id = rec.id and username is null;
  end loop;
end;
$$;

create or replace function public.social_search_users(p_actor_user_id uuid, p_query text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  term text := lower(btrim(p_query));
  handle_term text := ltrim(lower(btrim(p_query)), '@');
  has_handle_term boolean := length(handle_term) >= 3;
begin
  perform public.social_assert_active_user(p_actor_user_id);
  if term is null or length(term) not between 3 and 80 then return '[]'::jsonb; end if;

  return (
    select coalesce(jsonb_agg(candidate.profile order by candidate.rank, candidate.name, candidate.id), '[]'::jsonb)
    from (
      select p.id, lower(p.display_name) as name,
        case
          when has_handle_term and lower(p.username) = handle_term then 0
          when (has_handle_term and starts_with(lower(p.username), handle_term))
            or starts_with(lower(p.display_name), term) then 1
          else 2
        end as rank,
        jsonb_build_object('id', p.id, 'username', p.username, 'displayName', p.display_name, 'avatarUrl', p.avatar_url) as profile
      from public.user_profiles p
      where p.id <> p_actor_user_id
        and p.account_status <> 'disabled' and (p.banned_until is null or p.banned_until <= now())
        and (
          (has_handle_term and strpos(lower(p.username), handle_term) > 0)
          or strpos(lower(p.display_name), term) > 0
        )
        and not exists (
          select 1 from public.user_blocks b
          where (b.blocker_id = p_actor_user_id and b.blocked_user_id = p.id)
             or (b.blocker_id = p.id and b.blocked_user_id = p_actor_user_id)
        )
      order by rank, name, p.id
      limit 20
    ) candidate
  );
end;
$$;

revoke all on function public.social_search_users(uuid, text) from public, anon, authenticated;
grant execute on function public.social_search_users(uuid, text) to service_role;
