-- Party rows and invitations are projected only through the authenticated application API.
-- Serialize mutations and block cleanup together so invites and membership cannot race a block.
create table public.social_parties (
  id uuid primary key default gen_random_uuid(),
  leader_id uuid references public.user_profiles(id) on delete set null,
  revision integer not null default 1,
  touched_at timestamptz not null default now()
);

create table public.social_party_members (
  party_id uuid not null references public.social_parties(id) on delete cascade,
  user_id uuid primary key references public.user_profiles(id) on delete cascade,
  join_order bigint generated always as identity
);
create index social_party_members_party_idx on public.social_party_members(party_id, join_order);

create table public.social_party_invites (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.social_parties(id) on delete cascade,
  inviter_id uuid not null references public.user_profiles(id) on delete cascade,
  invitee_id uuid not null references public.user_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '5 minutes',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'revoked')),
  check (inviter_id <> invitee_id)
);
create unique index social_party_invites_pending_pair_idx
  on public.social_party_invites(party_id, invitee_id) where status = 'pending';
create index social_party_invites_recipient_idx on public.social_party_invites(invitee_id, expires_at);
create index social_party_invites_inviter_idx on public.social_party_invites(inviter_id, created_at);

alter table public.social_parties enable row level security;
alter table public.social_party_members enable row level security;
alter table public.social_party_invites enable row level security;
revoke all on table public.social_parties, public.social_party_members, public.social_party_invites
  from anon, authenticated;

create function public.social_party_profile(p_profile public.user_profiles)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object('id', p_profile.id, 'username', p_profile.username,
    'displayName', p_profile.display_name, 'avatarUrl', p_profile.avatar_url)
$$;

create function public.social_party_snapshot(p_actor uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'party', (
      select jsonb_build_object('id', party.id, 'leaderId', party.leader_id, 'revision', party.revision,
        'members', (select jsonb_agg(public.social_party_profile(profile) order by member.join_order)
          from public.social_party_members member join public.user_profiles profile on profile.id = member.user_id
          where member.party_id = party.id))
      from public.social_parties party join public.social_party_members self on self.party_id = party.id
      where self.user_id = p_actor
    ),
    'invitations', coalesce((
      select jsonb_agg(jsonb_build_object('id', invite.id, 'partyId', invite.party_id,
        'inviter', public.social_party_profile(profile), 'expiresAt', invite.expires_at) order by invite.created_at)
      from public.social_party_invites invite join public.user_profiles profile on profile.id = invite.inviter_id
      where invite.invitee_id = p_actor and invite.status = 'pending' and invite.expires_at > now()
    ), '[]'::jsonb)
  )
$$;

-- An offline leader stays suspended until an eligible member is online. Empty parties dissolve.
create function public.social_party_reconcile(p_party uuid, p_online uuid[])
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

create function public.social_party_command(
  p_actor uuid, p_action text, p_online uuid[],
  p_target uuid default null, p_invite uuid default null, p_revision integer default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  party public.social_parties%rowtype;
  invite public.social_party_invites%rowtype;
  changed_users uuid[];
  old_party uuid;
begin
  -- Read-only callers do not contend with membership changes or maintenance.
  if p_action = 'snapshot' then
    perform public.social_assert_active_user(p_actor);
    return jsonb_build_object('snapshot', public.social_party_snapshot(p_actor), 'partyId', null, 'affected', '[]'::jsonb);
  end if;
  perform pg_advisory_xact_lock(72646910);
  if p_action <> 'reconcile' then perform public.social_assert_active_user(p_actor); end if;

  select p.* into party from public.social_parties p
  join public.social_party_members m on m.party_id = p.id where m.user_id = p_actor;
  old_party := party.id;

  if p_action = 'create' then
    if party.id is null then
      insert into public.social_parties(leader_id) values (p_actor) returning * into party;
      insert into public.social_party_members(party_id, user_id) values (party.id, p_actor);
    end if;
  elsif p_action in ('accept', 'decline') then
    select * into invite from public.social_party_invites where id = p_invite and invitee_id = p_actor;
    if invite.id is null or invite.expires_at <= now() or invite.status not in ('pending', 'accepted') then
      raise exception 'party_invitation_unavailable' using errcode = 'P0001';
    end if;
    if invite.status = 'accepted' then
      if p_action <> 'accept' or party.id is distinct from invite.party_id then
        raise exception 'party_invitation_unavailable' using errcode = 'P0001';
      end if;
    elsif p_action = 'decline' then
      update public.social_party_invites set status = 'declined' where id = invite.id;
    else
      if party.id is not null then raise exception 'party_already_joined' using errcode = 'P0001'; end if;
      select * into party from public.social_parties where id = invite.party_id;
      perform public.social_assert_active_user(invite.inviter_id);
      if party.leader_id is distinct from invite.inviter_id
        or not exists (select 1 from public.friend_relationships
          where user_low_id = least(p_actor, invite.inviter_id)
            and user_high_id = greatest(p_actor, invite.inviter_id) and status = 'accepted')
        or exists (select 1 from public.social_party_members member join public.user_blocks block
          on (block.blocker_id = p_actor and block.blocked_user_id = member.user_id)
          or (block.blocked_user_id = p_actor and block.blocker_id = member.user_id)
          where member.party_id = party.id) then
        raise exception 'party_invitation_unavailable' using errcode = 'P0001';
      end if;
      if (select count(*) from public.social_party_members where party_id = party.id) >= 8 then
        raise exception 'party_full' using errcode = 'P0001';
      end if;
      insert into public.social_party_members(party_id, user_id) values (party.id, p_actor);
      update public.social_party_invites set status = 'accepted' where id = invite.id;
      update public.social_parties set revision = revision + 1, touched_at = now() where id = party.id;
    end if;
  elsif p_action in ('leave', 'reconcile') then
    if party.id is not null then
      if p_action = 'leave' then
        delete from public.social_party_members where user_id = p_actor;
        update public.social_parties set revision = revision + 1 where id = party.id;
      end if;
      perform public.social_party_reconcile(party.id, p_online);
    end if;
  else
    if party.id is null or party.leader_id is distinct from p_actor or not p_actor = any(p_online) then
      raise exception 'party_leader_required' using errcode = 'P0001';
    end if;
    if party.revision is distinct from p_revision then
      raise exception 'party_revision_conflict' using errcode = 'P0001';
    end if;
    if p_action = 'invite' then
      perform public.social_assert_active_user(p_target);
      if (select count(*) from public.social_party_members where party_id = party.id) >= 8 then
        raise exception 'party_full' using errcode = 'P0001';
      end if;
      if not exists (select 1 from public.friend_relationships
        where user_low_id = least(p_actor, p_target) and user_high_id = greatest(p_actor, p_target) and status = 'accepted')
        or exists (select 1 from public.social_party_members where user_id = p_target) then
        raise exception 'party_invitation_unavailable' using errcode = 'P0001';
      end if;
      update public.social_party_invites set status = 'revoked'
        where party_id = party.id and invitee_id = p_target and status = 'pending' and expires_at <= now();
      if not exists (select 1 from public.social_party_invites
        where party_id = party.id and invitee_id = p_target and status = 'pending') then
        if (select count(*) from public.social_party_invites
          where inviter_id = p_actor and created_at > now() - interval '1 minute') >= 8 then
          raise exception 'party_invitation_rate_limited' using errcode = 'P0001';
        end if;
        insert into public.social_party_invites(party_id, inviter_id, invitee_id) values (party.id, p_actor, p_target);
      end if;
    elsif p_action in ('kick', 'transfer') then
      if p_target is null or p_target = p_actor or not exists (
        select 1 from public.social_party_members where party_id = party.id and user_id = p_target
      ) then raise exception 'party_member_unavailable' using errcode = 'P0001'; end if;
      if p_action = 'kick' then
        delete from public.social_party_members where party_id = party.id and user_id = p_target;
        update public.social_parties set revision = revision + 1, touched_at = now() where id = party.id;
      else
        if not p_target = any(p_online) then raise exception 'party_member_unavailable' using errcode = 'P0001'; end if;
        update public.social_parties set leader_id = p_target, revision = revision + 1, touched_at = now()
          where id = party.id;
        update public.social_party_invites set status = 'revoked' where party_id = party.id and status = 'pending';
      end if;
    elsif p_action = 'disband' then
      select array_agg(user_id) into changed_users from public.social_party_members where party_id = party.id;
      delete from public.social_parties where id = party.id;
    else
      raise exception 'party_action_invalid' using errcode = 'P0001';
    end if;
  end if;

  return jsonb_build_object('snapshot', public.social_party_snapshot(p_actor), 'partyId', coalesce(party.id, old_party),
    'affected', (select coalesce(jsonb_agg(distinct affected), '[]'::jsonb)
      from unnest(coalesce(changed_users, array[]::uuid[]) || array[p_actor, p_target, invite.inviter_id] ||
        array(select user_id from public.social_party_members where party_id = coalesce(party.id, old_party))) affected
      where affected is not null));
end;
$$;

-- Block cleanup uses the same lock as acceptance. An existing shared party is separated by removing
-- the blocker, leaving the other members' state private and preserving any match already underway.
create function public.social_party_apply_block()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  shared_party uuid;
begin
  perform pg_advisory_xact_lock(72646910);
  update public.social_party_invites set status = 'revoked' where status = 'pending' and (
    (inviter_id = new.blocker_id and invitee_id = new.blocked_user_id)
    or (inviter_id = new.blocked_user_id and invitee_id = new.blocker_id)
  );
  select self.party_id into shared_party from public.social_party_members self
  join public.social_party_members other on other.party_id = self.party_id
  where self.user_id = new.blocker_id and other.user_id = new.blocked_user_id;
  if shared_party is not null then
    delete from public.social_party_members where user_id = new.blocker_id;
    update public.social_parties set revision = revision + 1,
      leader_id = case when leader_id = new.blocker_id then null else leader_id end where id = shared_party;
  end if;
  return new;
end;
$$;
create trigger social_party_on_block after insert on public.user_blocks
  for each row execute function public.social_party_apply_block();

create function public.social_party_maintain(p_online uuid[])
returns void language plpgsql security definer set search_path = ''
as $$
declare
  pending_party uuid;
begin
  perform pg_advisory_xact_lock(72646910);
  for pending_party in select id from public.social_parties loop
    perform public.social_party_reconcile(pending_party, p_online);
  end loop;
  delete from public.social_parties where leader_id is null and touched_at < now() - interval '24 hours';
  delete from public.social_party_invites where expires_at < now() - interval '1 day';
end;
$$;

revoke all on function public.social_party_profile(public.user_profiles) from public, anon, authenticated;
revoke all on function public.social_party_snapshot(uuid) from public, anon, authenticated;
revoke all on function public.social_party_reconcile(uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.social_party_apply_block() from public, anon, authenticated;
revoke all on function public.social_party_command(uuid, text, uuid[], uuid, uuid, integer)
  from public, anon, authenticated;
revoke all on function public.social_party_maintain(uuid[]) from public, anon, authenticated;
grant execute on function public.social_party_command(uuid, text, uuid[], uuid, uuid, integer) to service_role;
grant execute on function public.social_party_maintain(uuid[]) to service_role;
