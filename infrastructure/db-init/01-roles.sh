#!/bin/sh
# Runs once on an empty data volume.
# school_owner runs migrations. school_app is the runtime role and cannot bypass RLS.
set -eu

psql -v ON_ERROR_STOP=1 --username postgres \
  -v owner_password="$DB_OWNER_PASSWORD" -v app_password="$DB_APP_PASSWORD" <<'SQL'
CREATE ROLE school_owner LOGIN PASSWORD :'owner_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE school_app LOGIN PASSWORD :'app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE DATABASE school OWNER school_owner;
CREATE DATABASE school_test OWNER school_owner;
REVOKE ALL ON DATABASE school FROM PUBLIC;
REVOKE ALL ON DATABASE school_test FROM PUBLIC;
GRANT CONNECT ON DATABASE school TO school_app;
GRANT CONNECT ON DATABASE school_test TO school_app;
SQL
