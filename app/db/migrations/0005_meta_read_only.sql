-- 0005_meta_read_only.sql
-- One read-only Meta login per agency, one ad account per client, and what was last read from Meta.
-- Money is in hundredths of the ad account's currency. Days are in the ad account's time zone.

create table meta_connections (
  org_id uuid primary key references orgs(id),
  token_cipher text not null, -- AES-256-GCM; the key is in .env.local, never here
  meta_user_name text not null,
  expires_at timestamptz,
  needs_reconnect boolean not null default false,
  connected_by uuid not null references users(id),
  connected_at timestamptz not null default now()
);

create table ad_accounts (
  client_id uuid primary key,
  org_id uuid not null references orgs(id),
  account_id text not null check (account_id ~ '^[0-9]{1,30}$'),
  name text not null,
  currency char(3) not null,
  time_zone text not null,
  synced_at timestamptz,
  synced_from date,
  synced_to date,
  sync_error text,
  unique (org_id, account_id),
  unique (client_id, org_id),
  foreign key (client_id, org_id) references clients (id, org_id) on delete cascade
);

create table meta_campaigns (
  client_id uuid not null,
  org_id uuid not null references orgs(id),
  campaign_id text not null,
  name text not null,
  status text not null,
  daily_budget_minor bigint,
  lifetime_budget_minor bigint,
  primary key (client_id, campaign_id),
  foreign key (client_id, org_id) references ad_accounts (client_id, org_id) on delete cascade
);

create table insights_daily (
  client_id uuid not null,
  org_id uuid not null references orgs(id),
  campaign_id text not null,
  day date not null,
  spend_minor bigint not null,
  impressions bigint not null,
  link_clicks bigint not null,
  purchases numeric(14, 2) not null,
  purchase_value_minor bigint not null,
  primary key (client_id, campaign_id, day),
  foreign key (client_id, campaign_id) references meta_campaigns (client_id, campaign_id) on delete cascade,
  foreign key (client_id, org_id) references ad_accounts (client_id, org_id) on delete cascade
);

alter table meta_connections enable row level security;
alter table ad_accounts enable row level security;
alter table meta_campaigns enable row level security;
alter table insights_daily enable row level security;

-- The encrypted key is visible to owners and managers only. Analysts can read the results.
create policy meta_connections_all on meta_connections for all
  using (app_agency_role(org_id) in ('owner', 'manager'))
  with check (app_agency_role(org_id) in ('owner', 'manager'));

create policy ad_accounts_select on ad_accounts for select using (app_agency_role(org_id) is not null);
create policy ad_accounts_write on ad_accounts for all
  using (app_agency_role(org_id) in ('owner', 'manager')) with check (app_agency_role(org_id) in ('owner', 'manager'));
create policy meta_campaigns_select on meta_campaigns for select using (app_agency_role(org_id) is not null);
create policy meta_campaigns_write on meta_campaigns for all
  using (app_agency_role(org_id) in ('owner', 'manager')) with check (app_agency_role(org_id) in ('owner', 'manager'));
create policy insights_daily_select on insights_daily for select using (app_agency_role(org_id) is not null);
create policy insights_daily_write on insights_daily for all
  using (app_agency_role(org_id) in ('owner', 'manager')) with check (app_agency_role(org_id) in ('owner', 'manager'));

grant select, insert, update, delete on meta_connections, ad_accounts, meta_campaigns, insights_daily to control_app;
