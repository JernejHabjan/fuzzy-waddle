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
