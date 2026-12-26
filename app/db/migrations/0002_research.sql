-- 0002_research.sql: competitor research tables. Agency roles only; clients do not see research.
-- Money is not stored here. Times are UTC.

create table competitors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id),
  client_id uuid not null references clients(id),
  name text not null,
  page_id text not null,
  country char(2) not null,
  created_at timestamptz not null default now(),
  unique (org_id, client_id, page_id, country)
);

create table competitor_ads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id),
  competitor_id uuid not null references competitors(id),
  ad_id text not null,
  page_id text not null,
  page_name text not null,
  link_title text not null default '',
  body_text text,
  delivery_start_ms bigint not null,
  snapshot_url text not null,
  source text not null check (source in ('meta_mcp', 'ads_archive', 'manual')),
  fetched_at timestamptz not null default now(),
  unique (org_id, ad_id)
);

create table ad_tags (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id),
  competitor_ad_id uuid not null references competitor_ads(id) on delete cascade,
  cache_key text not null,
  prompt_version text not null,
  tag jsonb not null,
  created_at timestamptz not null default now(),
  unique (org_id, cache_key)
);

create table ad_scores (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id),
  competitor_ad_id uuid not null references competitor_ads(id) on delete cascade,
  longevity numeric(5,2) not null check (longevity between 0 and 40),
  hook_repetition numeric(5,2) not null check (hook_repetition between 0 and 20),
  fit numeric(5,2) not null check (fit between 0 and 40),
  fit_rating smallint not null check (fit_rating between 0 and 4),
  fit_reason text not null default '',
  total numeric(5,2) generated always as (longevity + hook_repetition + fit) stored,
  computed_at timestamptz not null default now(),
  unique (org_id, competitor_ad_id)
);

alter table competitors enable row level security;
alter table competitor_ads enable row level security;
alter table ad_tags enable row level security;
alter table ad_scores enable row level security;

-- Any agency role in the org reads research.
create policy competitors_select on competitors for select using (app_agency_role(org_id) is not null);
create policy competitor_ads_select on competitor_ads for select using (app_agency_role(org_id) is not null);
create policy ad_tags_select on ad_tags for select using (app_agency_role(org_id) is not null);
create policy ad_scores_select on ad_scores for select using (app_agency_role(org_id) is not null);

-- Owner, manager and analyst add and change research. Each write must stay in the caller's org.
create policy competitors_write on competitors for all
  using (app_agency_role(org_id) in ('owner', 'manager', 'analyst'))
  with check (app_agency_role(org_id) in ('owner', 'manager', 'analyst'));
create policy competitor_ads_write on competitor_ads for all
  using (app_agency_role(org_id) in ('owner', 'manager', 'analyst'))
  with check (app_agency_role(org_id) in ('owner', 'manager', 'analyst'));
create policy ad_tags_write on ad_tags for all
  using (app_agency_role(org_id) in ('owner', 'manager', 'analyst'))
  with check (app_agency_role(org_id) in ('owner', 'manager', 'analyst'));
create policy ad_scores_write on ad_scores for all
  using (app_agency_role(org_id) in ('owner', 'manager', 'analyst'))
  with check (app_agency_role(org_id) in ('owner', 'manager', 'analyst'));

grant select, insert, update, delete on competitors, competitor_ads, ad_tags, ad_scores to control_app;
