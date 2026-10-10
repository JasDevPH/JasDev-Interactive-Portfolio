-- Least-privilege application role. Runs once, on first init of the data volume,
-- as the bootstrap superuser. Credentials come from the container env (no secrets here).
\set ON_ERROR_STOP on
\getenv app_user APP_DB_USER
\getenv app_password APP_DB_PASSWORD
\getenv db_name POSTGRES_DB

CREATE ROLE :"app_user" WITH
  LOGIN
  NOSUPERUSER
  NOCREATEDB
  NOCREATEROLE
  NOREPLICATION
  NOBYPASSRLS
  NOINHERIT
  CONNECTION LIMIT 20
  PASSWORD :'app_password';

-- Nobody connects or creates temp tables by default; only the app role is let in.
REVOKE ALL ON DATABASE :"db_name" FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE :"db_name" TO :"app_user";

-- Schema access: the app role may create its own tables (Drizzle migrations, Phase 3)
-- but holds no privileges on anything else.
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO :"app_user";
