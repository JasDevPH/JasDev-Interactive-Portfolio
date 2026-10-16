-- Least-privilege roles. Runs once, on first init of the data volume, as the bootstrap
-- superuser. Credentials come from the container env (no secrets here).
--
--   migrator  owns the schema objects and runs migrations (DDL). Used only by the one-shot
--             migrate job, never by a long-running service.
--   app       used by the running services. Data access only (DML): it cannot create,
--             alter or drop tables, create databases, or create roles.
\set ON_ERROR_STOP on
\getenv app_user APP_DB_USER
\getenv app_password APP_DB_PASSWORD
\getenv migrator_user MIGRATOR_DB_USER
\getenv migrator_password MIGRATOR_DB_PASSWORD
\getenv db_name POSTGRES_DB

-- Managed Postgres (Neon) runs this as a non-superuser CREATEROLE owner. Since PG16 such a
-- creator only gets ADMIN on new roles; it also needs SET to hand them the schema below and
-- to set their default privileges. Ignored for superusers (local docker).
SET createrole_self_grant = 'set, inherit';

CREATE ROLE :"migrator_user" WITH
  LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT
  CONNECTION LIMIT 5
  PASSWORD :'migrator_password';

CREATE ROLE :"app_user" WITH
  LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT
  CONNECTION LIMIT 20
  PASSWORD :'app_password';

-- Nobody connects by default; only these two roles are let in.
REVOKE ALL ON DATABASE :"db_name" FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE :"db_name" TO :"app_user";
-- CREATE on the database lets the migrator create schemas (Drizzle runs
-- CREATE SCHEMA IF NOT EXISTS for its journal). It still cannot create databases.
GRANT CONNECT, CREATE ON DATABASE :"db_name" TO :"migrator_user";

-- Schema: the migrator owns `public` (DDL); the app may only use it.
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO :"migrator_user";
GRANT USAGE ON SCHEMA public TO :"app_user";

-- Every table/sequence the migrator creates is automatically usable (DML only) by the app.
ALTER DEFAULT PRIVILEGES FOR ROLE :"migrator_user" IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app_user";
ALTER DEFAULT PRIVILEGES FOR ROLE :"migrator_user" IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO :"app_user";
