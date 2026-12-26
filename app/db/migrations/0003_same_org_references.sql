-- 0003_same_org_references.sql
-- A row may only point at a row in the same org. RLS checks the caller's org, not the
-- referenced row's org, so the database enforces it with composite foreign keys.
-- A null client_id skips the check (MATCH SIMPLE), which is what memberships need for agency roles.

alter table clients add constraint clients_id_org_key unique (id, org_id);
alter table competitors add constraint competitors_id_org_key unique (id, org_id);
alter table competitor_ads add constraint competitor_ads_id_org_key unique (id, org_id);

alter table memberships add constraint memberships_client_same_org
  foreign key (client_id, org_id) references clients (id, org_id);

alter table competitors add constraint competitors_client_same_org
  foreign key (client_id, org_id) references clients (id, org_id);

alter table competitor_ads add constraint competitor_ads_competitor_same_org
  foreign key (competitor_id, org_id) references competitors (id, org_id);

alter table ad_tags add constraint ad_tags_ad_same_org
  foreign key (competitor_ad_id, org_id) references competitor_ads (id, org_id) on delete cascade;

alter table ad_scores add constraint ad_scores_ad_same_org
  foreign key (competitor_ad_id, org_id) references competitor_ads (id, org_id) on delete cascade;
