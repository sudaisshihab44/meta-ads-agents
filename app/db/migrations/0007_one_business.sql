-- 0007_one_business.sql
-- Control now works for one business and its team. The business is the row in clients marked is_main,
-- or the oldest one when none is marked. Other saved rows are kept and can be switched to.

alter table clients add column is_main boolean not null default false;
create unique index clients_one_main on clients (org_id) where is_main;

-- People can only look up others in their own business.
alter table users enable row level security;
create policy users_select on users for select
  using (
    id = app_current_user_id()
    or exists (select 1 from memberships m where m.user_id = users.id and app_agency_role(m.org_id) is not null)
  );

-- An invitation is a private link for one email address. Only a fingerprint of the link is stored.
create table invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id),
  email text not null check (email = lower(email) and length(email) between 3 and 254),
  role text not null check (role in ('owner', 'manager', 'analyst')),
  token_hash text not null unique check (length(token_hash) = 64),
  invited_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  unique (org_id, email)
);
alter table invites enable row level security;
create policy invites_owner on invites for all
  using (app_agency_role(org_id) = 'owner')
  with check (app_agency_role(org_id) = 'owner' and invited_by = app_current_user_id());
grant select, insert, update, delete on invites to control_app;

-- What the holder of a link may see before joining.
create or replace function app_invite_info(p_hash text) returns table (business text, email text, role text)
language sql stable security definer set search_path = public as $$
  select o.name, i.email, i.role from invites i join orgs o on o.id = i.org_id
  where i.token_hash = p_hash and i.expires_at > now()
$$;

-- Turns a link into a place on the team, once, for the signed-in person it was made for.
create or replace function app_accept_invite(p_hash text, p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := app_current_user_id();
  found_invite invites%rowtype;
begin
  if me is null then return 'signed-out'; end if;
  perform pg_advisory_xact_lock(hashtext('join:' || me::text)); -- two links opened at once cannot both join
  select * into found_invite from invites where token_hash = p_hash and expires_at > now() for update;
  if not found then return 'ended'; end if;
  if lower(p_email) <> found_invite.email then return 'other-email'; end if;
  if exists (select 1 from memberships m where m.user_id = me) then return 'already'; end if;
  insert into users (id, email) values (me, found_invite.email) on conflict (id) do update set email = excluded.email;
  insert into memberships (org_id, user_id, role) values (found_invite.org_id, me, found_invite.role);
  delete from invites i where i.id = found_invite.id;
  return 'joined';
end;
$$;

revoke all on function app_invite_info(text), app_accept_invite(text, text) from public;
grant execute on function app_invite_info(text), app_accept_invite(text, text) to control_app;
