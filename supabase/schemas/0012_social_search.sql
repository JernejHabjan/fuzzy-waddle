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
