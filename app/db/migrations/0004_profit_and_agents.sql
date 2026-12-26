-- 0004_profit_and_agents.sql
-- What one order earns and costs, per client (entered by hand), and which agents and skills an agency uses.
-- Money is integer minor units (paise). Rates are basis points: 100 = 1%.

create table unit_economics (
  client_id uuid primary key,
  org_id uuid not null references orgs(id),
  currency char(3) not null default 'INR',
  order_value_minor bigint not null check (order_value_minor > 0),
  margin_bp integer not null check (margin_bp between 0 and 10000),
  fulfilment_minor bigint not null check (fulfilment_minor >= 0),
  return_rate_bp integer not null check (return_rate_bp between 0 and 10000),
  return_cost_minor bigint not null check (return_cost_minor >= 0),
  ad_tax_bp integer not null check (ad_tax_bp between 0 and 10000),
  agency_fee_minor bigint not null check (agency_fee_minor >= 0),
  updated_at timestamptz not null default now(),
  foreign key (client_id, org_id) references clients (id, org_id) on delete cascade
);

create table capability_settings (
  org_id uuid not null references orgs(id),
  capability text not null check (length(capability) between 1 and 60),
  enabled boolean not null,
  updated_at timestamptz not null default now(),
  primary key (org_id, capability)
);

alter table unit_economics enable row level security;
alter table capability_settings enable row level security;

create policy unit_economics_select on unit_economics for select using (app_agency_role(org_id) is not null);
create policy unit_economics_write on unit_economics for all
  using (app_agency_role(org_id) in ('owner', 'manager'))
  with check (app_agency_role(org_id) in ('owner', 'manager'));
create policy capability_settings_select on capability_settings for select using (app_agency_role(org_id) is not null);
create policy capability_settings_write on capability_settings for all
  using (app_agency_role(org_id) in ('owner', 'manager'))
  with check (app_agency_role(org_id) in ('owner', 'manager'));

grant select, insert, update, delete on unit_economics, capability_settings to control_app;
