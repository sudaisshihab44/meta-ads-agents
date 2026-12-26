-- Creates the local test database and its two logins. Safe to run again.
-- Run it once as the postgres superuser, with psql:
--   psql -U postgres -h localhost -f db/setup-local.sql
-- psql asks for each new password and hides what you type. No password is kept in this file.
-- Use letters and numbers only: the passwords also go inside a web-style address.
\set ON_ERROR_STOP on

-- Owner: creates the tables and the test data.
select 'create role control_owner login createdb'
 where not exists (select from pg_roles where rolname = 'control_owner') \gexec

-- App: the restricted login the app uses, always subject to the row-level rules.
select 'create role control_app login nobypassrls'
 where not exists (select from pg_roles where rolname = 'control_app') \gexec

\echo 'Choose a password for control_owner:'
\password control_owner
\echo 'Choose a password for control_app:'
\password control_app

select 'create database control_test owner control_owner'
 where not exists (select from pg_database where datname = 'control_test') \gexec

\echo 'Done: control_test, control_owner and control_app are ready.'
