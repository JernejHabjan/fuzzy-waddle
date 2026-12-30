-- Share the online-access rule with party and friend actions. A timed ban stores
-- "limited" and a deadline. Access returns at the deadline without a row update.
create or replace function public.social_assert_active_user(p_user_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.user_profiles
    where id = p_user_id and account_status <> 'disabled'
      and (banned_until is null or banned_until <= now())
  ) then
    raise exception 'social_user_unavailable' using errcode = 'P0001';
  end if;
end;
$$;

-- Keep account moderation distinct from individual message moderation. A deadline
-- or explicit unban restores only messages that remain individually visible.
create function public.chat_visible_messages(p_channel uuid)
returns setof public.chat_messages language sql stable set search_path = ''
as $$
  select message.*
  from public.chat_messages message
  where message.channel_id = p_channel and message.message_status = 'visible'
    and not exists (
      select 1 from public.user_profiles author
      where author.id = message.sender_user_id
        and (author.account_status = 'disabled' or author.banned_until > now())
    )
$$;

create function public.set_user_moderation(
  p_user uuid, p_ban boolean, p_online uuid[],
  p_until timestamptz default null, p_note text default null
)
returns uuid[] language plpgsql security definer set search_path = ''
as $$
declare
  current_party uuid;
  affected_users uuid[];
begin
  -- Match the social block path's lock order. Party commands serialize on
  -- this advisory lock and only need key-share when inserting profile references.
  perform 1 from public.user_profiles where id = p_user for no key update;
  if not found then
    raise exception 'moderated_user_not_found' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(72646910);

  update public.user_profiles
  set account_status = case
        when not p_ban then 'active'::public.user_account_status
        when p_until is null then 'disabled'::public.user_account_status
        else 'limited'::public.user_account_status
      end,
    banned_until = case when p_ban then p_until end,
    moderation_note = case when p_ban then p_note end
  where id = p_user;

  select party_id into current_party from public.social_party_members where user_id = p_user;
  select array(
    select p_user
    union select user_id from public.social_party_members where party_id = current_party
    union select case when inviter_id = p_user then invitee_id else inviter_id end
      from public.social_party_invites
      where status = 'pending' and (p_user in (inviter_id, invitee_id) or party_id = current_party)
    union select case when user_low_id = p_user then user_high_id else user_low_id end
      from public.friend_relationships where p_user in (user_low_id, user_high_id)
  ) into affected_users;

  if p_ban and (p_until is null or p_until > now()) then
    update public.social_party_invites set status = 'revoked'
      where status = 'pending' and p_user in (inviter_id, invitee_id);
    if current_party is not null then
      delete from public.social_party_members where user_id = p_user;
      update public.social_parties set revision = revision + 1 where id = current_party;
      perform public.social_party_reconcile(current_party, array_remove(p_online, p_user));
    end if;
  end if;

  return affected_users;
end;
$$;

revoke all on function public.chat_visible_messages(uuid) from public, anon, authenticated;
revoke all on function public.set_user_moderation(uuid, boolean, uuid[], timestamptz, text) from public, anon, authenticated;
grant execute on function public.chat_visible_messages(uuid) to service_role;
grant execute on function public.set_user_moderation(uuid, boolean, uuid[], timestamptz, text) to service_role;

create or replace function public.social_get_snapshot(p_actor_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.social_assert_active_user(p_actor_user_id);
  return jsonb_build_object(
    'relationships', coalesce((
      select jsonb_agg(public.social_relationship_projection(r.id, p_actor_user_id) order by r.updated_at desc)
      from public.friend_relationships r
      join public.user_profiles other_profile on other_profile.id = case
        when r.user_low_id = p_actor_user_id then r.user_high_id else r.user_low_id end
      where p_actor_user_id in (r.user_low_id, r.user_high_id)
        and (r.status = 'accepted' or (other_profile.account_status <> 'disabled'
          and (other_profile.banned_until is null or other_profile.banned_until <= now())))
    ), '[]'::jsonb),
    'blocks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user', jsonb_build_object(
          'id', p.id,
          'username', p.username,
          'displayName', p.display_name,
          'avatarUrl', p.avatar_url
        ),
        'createdAt', b.created_at
      ) order by b.created_at desc)
      from public.user_blocks b
      join public.user_profiles p on p.id = b.blocked_user_id
      where b.blocker_id = p_actor_user_id
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.social_apply_friend_action(
  p_actor_user_id uuid,
  p_action public.social_friend_action,
  p_target_user_id uuid default null,
  p_relationship_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  relationship public.friend_relationships%rowtype;
  low_user_id uuid;
  high_user_id uuid;
begin
  perform public.social_assert_active_user(p_actor_user_id);

  if p_action in ('send_request', 'block', 'unblock') then
    if p_target_user_id is null or p_target_user_id = p_actor_user_id then
      raise exception 'social_self_action' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.user_profiles where id = p_target_user_id) then
      raise exception 'social_user_unavailable' using errcode = 'P0001';
    end if;
  else
    if p_relationship_id is null then
      raise exception 'social_relationship_not_found' using errcode = 'P0001';
    end if;
  end if;

  -- Serialize every pair-targeted mutation on the same two profile rows, always locking the
  -- lexicographically lower id first. This closes both the race where a request could pass its
  -- block check while a concurrent block was being committed, and cross-transaction deadlocks
  -- that a single unordered "in (...) for update" statement cannot guarantee.
  if p_action in ('send_request', 'block', 'unblock') then
    perform 1 from public.user_profiles where id = least(p_actor_user_id, p_target_user_id) for update;
    perform 1 from public.user_profiles where id = greatest(p_actor_user_id, p_target_user_id) for update;
  end if;

  if p_action = 'send_request' then
    perform public.social_assert_active_user(p_actor_user_id);
    perform public.social_assert_active_user(p_target_user_id);
    if exists (
      select 1 from public.user_blocks
      where (blocker_id = p_actor_user_id and blocked_user_id = p_target_user_id)
         or (blocker_id = p_target_user_id and blocked_user_id = p_actor_user_id)
    ) then
      raise exception 'social_interaction_blocked' using errcode = 'P0001';
    end if;

    low_user_id := least(p_actor_user_id, p_target_user_id);
    high_user_id := greatest(p_actor_user_id, p_target_user_id);
    insert into public.friend_relationships(user_low_id, user_high_id, requester_id)
    values (low_user_id, high_user_id, p_actor_user_id)
    on conflict (user_low_id, user_high_id) do nothing;

    select * into relationship from public.friend_relationships
    where user_low_id = low_user_id and user_high_id = high_user_id for update;
    if relationship.status = 'pending' and relationship.requester_id <> p_actor_user_id then
      update public.friend_relationships
      set status = 'accepted', accepted_at = now()
      where id = relationship.id returning * into relationship;
    end if;
    return public.social_relationship_projection(relationship.id, p_actor_user_id);
  end if;

  if p_action = 'block' then
    insert into public.user_blocks(blocker_id, blocked_user_id)
    values (p_actor_user_id, p_target_user_id)
    on conflict (blocker_id, blocked_user_id) do nothing;
    delete from public.friend_relationships
    where user_low_id = least(p_actor_user_id, p_target_user_id)
      and user_high_id = greatest(p_actor_user_id, p_target_user_id);
    return null;
  end if;

  if p_action = 'unblock' then
    delete from public.user_blocks
    where blocker_id = p_actor_user_id and blocked_user_id = p_target_user_id;
    return null;
  end if;

  select * into relationship from public.friend_relationships
  where id = p_relationship_id for update;
  if relationship.id is null or p_actor_user_id not in (relationship.user_low_id, relationship.user_high_id) then
    raise exception 'social_relationship_not_found' using errcode = 'P0001';
  end if;

  if p_action = 'accept_request' then
    perform public.social_assert_active_user(relationship.requester_id);
    if relationship.status = 'accepted' then
      return public.social_relationship_projection(relationship.id, p_actor_user_id);
    end if;
    if relationship.requester_id = p_actor_user_id then
      raise exception 'social_request_not_inbound' using errcode = 'P0001';
    end if;
    update public.friend_relationships set status = 'accepted', accepted_at = now()
    where id = relationship.id returning * into relationship;
    return public.social_relationship_projection(relationship.id, p_actor_user_id);
  end if;

  if p_action = 'decline_request' then
    if relationship.status <> 'pending' or relationship.requester_id = p_actor_user_id then
      raise exception 'social_request_not_inbound' using errcode = 'P0001';
    end if;
    delete from public.friend_relationships where id = relationship.id;
    return null;
  end if;

  if p_action = 'cancel_request' then
    if relationship.status <> 'pending' or relationship.requester_id <> p_actor_user_id then
      raise exception 'social_request_not_outbound' using errcode = 'P0001';
    end if;
    delete from public.friend_relationships where id = relationship.id;
    return null;
  end if;

  if p_action = 'remove_friend' then
    if relationship.status <> 'accepted' then
      raise exception 'social_relationship_not_accepted' using errcode = 'P0001';
    end if;
    delete from public.friend_relationships where id = relationship.id;
    return null;
  end if;

  raise exception 'social_action_unsupported' using errcode = 'P0001';
end;
$$;

create or replace function public.social_find_user_by_username
(p_actor_user_id uuid, p_username text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile public.user_profiles%rowtype;
begin
  perform public.social_assert_active_user(p_actor_user_id);
  select * into profile
  from public.user_profiles
  where username is not null
    and lower(username) = lower(btrim(p_username))
    and account_status <> 'disabled'
    and (banned_until is null or banned_until <= now())
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = p_actor_user_id and b.blocked_user_id = user_profiles.id)
         or (b.blocker_id = user_profiles.id and b.blocked_user_id = p_actor_user_id)
    )
  limit 1;

  if profile.id is null then return null; end if;
  return jsonb_build_object(
    'id', profile.id,
    'username', profile.username,
    'displayName', profile.display_name,
    'avatarUrl', profile.avatar_url
  );
end;
$$;

create or replace function public.social_party_reconcile
(p_party uuid, p_online uuid[])
returns void language plpgsql security definer set search_path = ''
as $$
declare
  current_leader uuid;
  next_leader uuid;
begin
  if not exists (select 1 from public.social_party_members where party_id = p_party) then
    delete from public.social_parties where id = p_party;
    return;
  end if;

  select leader_id into current_leader from public.social_parties where id = p_party;
  if current_leader = any(p_online) and exists (
    select 1 from public.social_party_members where party_id = p_party and user_id = current_leader
  ) then
    update public.social_parties set touched_at = now() where id = p_party;
    return;
  end if;

  select member.user_id into next_leader
  from public.social_party_members member join public.user_profiles profile on profile.id = member.user_id
  where member.party_id = p_party and member.user_id = any(p_online)
    and profile.account_status <> 'disabled' and (profile.banned_until is null or profile.banned_until <= now())
  order by member.join_order limit 1;

  if current_leader is distinct from next_leader then
    update public.social_parties set leader_id = next_leader, revision = revision + 1,
      touched_at = case when next_leader is null then touched_at else now() end where id = p_party;
    update public.social_party_invites set status = 'revoked' where party_id = p_party and status = 'pending';
  end if;
end;
$$;

-- Keep the report and its hidden message in the same commit, so active
-- subscribers only receive invalidation after both changes succeed.
create function public.apply_chat_report_status(
  p_report bigint, p_actor uuid, p_status public.chat_report_status
)
returns jsonb language plpgsql set search_path = ''
as $$
declare
  target_message bigint;
  target_channel uuid;
begin
  update public.chat_message_reports
  set report_status = p_status, reviewed_at = now(), reviewed_by = p_actor
  where id = p_report returning message_id into target_message;
  if not found then
    raise exception 'chat_report_not_found' using errcode = 'P0001';
  end if;
  if p_status = 'actioned' then
    update public.chat_messages
    set message_status = 'hidden', moderation_reason = 'Reported message actioned by moderator'
    where id = target_message and message_status = 'visible'
    returning channel_id into target_channel;
  end if;
  return (
    select jsonb_build_object('messageId', target_message, 'channelType', channel_type, 'gameInstanceId', external_session_id)
    from public.chat_channels where id = target_channel
  );
end;
$$;

revoke all on function public.apply_chat_report_status(bigint, uuid, public.chat_report_status) from public, anon, authenticated;
grant execute on function public.apply_chat_report_status(bigint, uuid, public.chat_report_status) to service_role;
