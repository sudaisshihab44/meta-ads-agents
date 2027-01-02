-- 0006_agent_chats.sql
-- One row per question an agent answered. Each person sees only their own chats.

create table agent_messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id),
  user_id uuid not null references users(id),
  client_id uuid, -- null means all clients
  agent text not null check (length(agent) between 1 and 60),
  question text not null check (length(question) between 1 and 4000),
  answer text not null check (length(answer) between 1 and 60000),
  ending text not null check (ending in ('done', 'cut', 'stopped')),
  took_ms integer not null check (took_ms >= 0),
  kept boolean not null default false, -- saved to Results
  settled smallint[] not null default '{}', -- hand-offs already approved or dismissed, by position
  created_at timestamptz not null default now(),
  foreign key (client_id, org_id) references clients (id, org_id) on delete cascade
);
create index agent_messages_thread on agent_messages (user_id, agent, created_at desc);

alter table agent_messages enable row level security;

create policy agent_messages_own on agent_messages for all
  using (user_id = app_current_user_id() and app_agency_role(org_id) is not null)
  with check (user_id = app_current_user_id() and app_agency_role(org_id) is not null);

grant select, insert, update, delete on agent_messages to control_app;
