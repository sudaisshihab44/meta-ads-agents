-- 0001_foundation.sql
-- Foundation tables for Control with row-level security.
-- Local runs use plain Postgres. In Supabase, app_current_user_id() should read auth.uid() instead
-- (see docs/ARCHITECTURE.md section 2). Money is integer minor units; times are UTC.

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now()
);

create table orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table clients (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id),
  name text not null,
  created_at timestamptz not null default now()
);

create table memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id),
  user_id uuid not null references users(id),
  role text not null check (role in ('owner', 'manager', 'analyst', 'client_admin', 'client_viewer')),
  client_id uuid references clients(id),
  created_at timestamptz not null default now(),
  unique (org_id, user_id, client_id),
  check ((role in ('client_admin', 'client_viewer')) = (client_id is not null))
);

-- Append-only: the app role may insert and read, never update or delete.
create table audit_log (
  id bigint generated always as identity primary key,
  org_id uuid not null references orgs(id),
  actor_user_id uuid references users(id),
  action text not null,
  created_at timestamptz not null default now()
);

create or replace function audit_log_block_change() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is append-only';
end;
$$;

create trigger audit_log_no_update before update or delete on audit_log
  for each row execute function audit_log_block_change();

-- Current user, set per transaction by the app: select set_config('app.user_id', '<uuid>', true).
create or replace function app_current_user_id() returns uuid
language sql stable as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

-- Agency roles in an org. Security definer avoids recursive policy checks on memberships.
create or replace function app_agency_role(p_org uuid) returns text
language sql stable security definer set search_path = public as $$
  select m.role from memberships m
  where m.org_id = p_org and m.user_id = app_current_user_id()
    and m.role in ('owner', 'manager', 'analyst')
  limit 1
$$;

create or replace function app_is_member_of_org(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m
    where m.org_id = p_org and m.user_id = app_current_user_id()
  )
$$;

alter table orgs enable row level security;
alter table clients enable row level security;
alter table memberships enable row level security;
alter table audit_log enable row level security;

-- orgs: visible to anyone with a membership in it.
create policy orgs_select on orgs for select
  using (app_is_member_of_org(id));

-- clients: agency members see all clients in their org; client users see only their own client.
create policy clients_select on clients for select
  using (
    app_agency_role(org_id) is not null
    or exists (
      select 1 from memberships m
      where m.client_id = clients.id and m.user_id = app_current_user_id()
    )
  );

-- clients: only owner and manager create, change or delete clients.
create policy clients_insert on clients for insert
  with check (app_agency_role(org_id) in ('owner', 'manager'));

create policy clients_update on clients for update
  using (app_agency_role(org_id) in ('owner', 'manager'))
  with check (app_agency_role(org_id) in ('owner', 'manager'));

create policy clients_delete on clients for delete
  using (app_agency_role(org_id) in ('owner', 'manager'));

-- memberships: users see their own rows; agency members see their org's rows.
create policy memberships_select on memberships for select
  using (user_id = app_current_user_id() or app_agency_role(org_id) is not null);

-- memberships: only owner changes who belongs to an org.
create policy memberships_insert on memberships for insert
  with check (app_agency_role(org_id) = 'owner');

create policy memberships_update on memberships for update
  using (app_agency_role(org_id) = 'owner')
  with check (app_agency_role(org_id) = 'owner');

create policy memberships_delete on memberships for delete
  using (app_agency_role(org_id) = 'owner');

-- audit_log: agency members read their org's log and write to it. No update or delete policy.
create policy audit_log_select on audit_log for select
  using (app_agency_role(org_id) is not null);

create policy audit_log_insert on audit_log for insert
  with check (app_agency_role(org_id) is not null);

-- Grants: the app role gets only what the policies allow.
-- The owner role runs migrations.
grant usage on schema public to control_app;
grant select on users to control_app;
grant select, insert, update, delete on orgs, clients, memberships to control_app;
grant select, insert on audit_log to control_app;
grant usage, select on sequence audit_log_id_seq to control_app;
grant execute on function app_current_user_id(), app_agency_role(uuid), app_is_member_of_org(uuid) to control_app;
