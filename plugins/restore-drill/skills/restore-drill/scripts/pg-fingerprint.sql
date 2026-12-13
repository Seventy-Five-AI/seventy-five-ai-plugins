-- Row count and content checksum for every user table, one line per table:
--   schema.table|rows|md5
-- Run the same file against the source (or the backup's source) and the restored target,
-- then diff the two outputs. Read-only: it only runs SELECTs.
--
--   psql -X -At -v ON_ERROR_STOP=1 -f pg-fingerprint.sql "<connection>" > fingerprint.txt
--
-- The checksum is order-independent (rows are hashed, then the hashes are sorted), so physical
-- row order does not matter. Row text depends on server settings, so run both sides with the
-- same major version and the same DateStyle, TimeZone and extra_float_digits.
-- shortcut: it reads every row of every table; on large databases pass only the key tables
-- (edit the WHERE clause) and rely on row counts for the rest.
SET search_path = pg_catalog;
SET DateStyle = 'ISO, YMD';
SET TimeZone = 'UTC';
SET extra_float_digits = 3;
SELECT format(
  'SELECT %L || ''|'' || count(*) || ''|'' || md5(coalesce(string_agg(h, '''' ORDER BY h), '''')) FROM (SELECT md5(t::text) AS h FROM %I.%I t) s',
  schemaname || '.' || tablename, schemaname, tablename)
FROM pg_tables
WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
  AND schemaname NOT LIKE 'pg_toast%'
ORDER BY schemaname, tablename
\gexec
