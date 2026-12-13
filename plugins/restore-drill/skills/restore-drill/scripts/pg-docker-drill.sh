#!/usr/bin/env bash
# Local restore-drill rehearsal: pg_dump from one throwaway Postgres container, pg_restore into a
# second, verify, measure RTO/RPO, tear down. Synthetic data only. It never connects to any
# database it did not create: both containers are made here, named restore-drill-src-<id> and
# restore-drill-tgt-<id>, labelled restore-drill=<id>, and run with --network none.
#
# Run one stage at a time so a human can approve every create and delete:
#   pg-docker-drill.sh plan                 # prints the plan, creates nothing
#   pg-docker-drill.sh create-source        # CREATE: source container + synthetic data
#   pg-docker-drill.sh backup               # pg_dump -Fc of the source (read-only on source)
#   pg-docker-drill.sh create-target        # CREATE: empty target container (declares T0)
#   pg-docker-drill.sh restore              # pg_restore into the target
#   pg-docker-drill.sh verify               # fingerprints, health check, RTO/RPO, summary
#   pg-docker-drill.sh teardown             # DELETE: both containers and the dump file
# State lives in $DRILL_DIR (default ./restore-drill-work). Needs: docker, bash, diff, GNU date
# (Linux, Git Bash; on macOS use coreutils' gdate) for millisecond timings.
set -euo pipefail
export MSYS_NO_PATHCONV=1   # keep Git Bash on Windows from rewriting container paths

IMAGE="${DRILL_IMAGE:-postgres:17-alpine}"
DIR="${DRILL_DIR:-./restore-drill-work}"
STATE="$DIR/state.env"
HERE="$(cd "$(dirname "$0")" && pwd)"
FP_SQL="$HERE/pg-fingerprint.sql"

now_iso() { date -u +%Y-%m-%dT%H:%M:%SZ; }
now_ms() { echo $(( $(date +%s%N) / 1000000 )); }
save() { echo "$1=$2" >> "$STATE"; }
load() { [ -f "$STATE" ] || { echo "No drill state in $DIR. Run create-source first." >&2; exit 1; }; . "$STATE"; }
psql_in() { docker exec -i "$1" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d drilldb "${@:2}"; }
wait_ready() {
  for _ in $(seq 1 60); do
    docker exec "$1" pg_isready -U postgres -d drilldb >/dev/null 2>&1 && return 0
    sleep 1
  done
  echo "Container $1 did not become ready" >&2; exit 1
}
run_container() {  # name role; trust auth is safe only because the container has no network
  docker run -d --name "$1" --label "restore-drill=$ID" --label "restore-drill-role=$2" \
    --network none -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=drilldb "$IMAGE" >/dev/null
  wait_ready "$1"
  # pg images restart once during init; wait again so the next command hits the final server
  sleep 2; wait_ready "$1"
}

case "${1:-plan}" in
plan)
  cat <<EOF
Restore drill rehearsal (local, synthetic data)
  Image:   $IMAGE      Work dir: $DIR
  1. CREATE  container restore-drill-src-<id> (--network none), seed synthetic accounts/orders
  2. READ    pg_dump -Fc from the source to $DIR/backup.dump; fingerprint the source first
  3. WRITE   5 more orders on the source after the dump (so the drill shows a non-zero RPO)
  4. CREATE  container restore-drill-tgt-<id> (--network none); this declares T0
  5. RESTORE pg_restore --no-owner --single-transaction into the target
  6. VERIFY  per-table row counts and checksums vs. the backup-time fingerprint, health query
  7. DELETE  both containers and $DIR/backup.dump
Nothing outside these two containers is touched.
EOF
  ;;
create-source)
  [ -f "$STATE" ] && { echo "Drill state already exists in $DIR; run teardown first." >&2; exit 1; }
  mkdir -p "$DIR"
  ID="$(date +%H%M%S)$RANDOM"
  save ID "$ID"; save SRC "restore-drill-src-$ID"; save TGT "restore-drill-tgt-$ID"
  . "$STATE"
  run_container "$SRC" source
  psql_in "$SRC" <<'SQL'
CREATE TABLE accounts (id int PRIMARY KEY, name text NOT NULL, state char(2) NOT NULL,
  phone text NOT NULL, created_at timestamptz NOT NULL);
CREATE TABLE orders (id bigserial PRIMARY KEY, account_id int NOT NULL REFERENCES accounts(id),
  amount_cents int NOT NULL CHECK (amount_cents >= 0), created_at timestamptz NOT NULL);
INSERT INTO accounts
  SELECT g, 'HTEST Account ' || g, 'ZZ', '555-01' || lpad((g % 100)::text, 2, '0'),
         now() - interval '30 days' + g * interval '1 minute'
  FROM generate_series(1, 10000) g;
INSERT INTO orders (account_id, amount_cents, created_at)
  SELECT 1 + (g % 10000), (g * 37) % 50000, now() - (25000 - g) * interval '1 second'
  FROM generate_series(1, 25000) g;
CREATE INDEX orders_account_idx ON orders(account_id);
SQL
  echo "Created $SRC with synthetic data (10000 accounts, 25000 orders)."
  ;;
backup)
  load
  psql_in "$SRC" -At -f - < "$FP_SQL" > "$DIR/fingerprint-source-at-backup.txt"
  save BACKUP_TIME "$(now_iso)"; save BACKUP_START_MS "$(now_ms)"
  docker exec "$SRC" pg_dump -U postgres -d drilldb -Fc > "$DIR/backup.dump"
  save BACKUP_END_MS "$(now_ms)"
  sleep 2
  psql_in "$SRC" -c "INSERT INTO orders (account_id, amount_cents, created_at)
    SELECT g, 100, clock_timestamp() FROM generate_series(1, 5) g;"
  echo "Backup written: $DIR/backup.dump ($(wc -c < "$DIR/backup.dump") bytes). 5 writes made after it."
  ;;
create-target)
  load
  save T0_ISO "$(now_iso)"; save T0_MS "$(now_ms)"
  run_container "$TGT" target
  save TARGET_READY_MS "$(now_ms)"
  echo "Created empty target $TGT (no network). T0 declared."
  ;;
restore)
  load
  save RESTORE_START_MS "$(now_ms)"
  docker exec -i "$TGT" pg_restore -U postgres -d drilldb --no-owner --single-transaction < "$DIR/backup.dump"
  save RESTORE_END_MS "$(now_ms)"
  echo "Restore finished into $TGT."
  ;;
verify)
  load
  psql_in "$TGT" -At -f - < "$FP_SQL" > "$DIR/fingerprint-target.txt"
  if diff "$DIR/fingerprint-source-at-backup.txt" "$DIR/fingerprint-target.txt" > "$DIR/fingerprint.diff"; then
    FP=match; else FP=MISMATCH; fi
  # health check: the queries the application depends on must run and return sane results
  ORPHANS="$(psql_in "$TGT" -At -c "SELECT count(*) FROM orders o LEFT JOIN accounts a ON a.id = o.account_id WHERE a.id IS NULL;")"
  INVALID="$(psql_in "$TGT" -At -c "SELECT count(*) FROM pg_index WHERE NOT indisvalid;")"
  LATEST="$(psql_in "$TGT" -At -c "SET TimeZone = 'UTC'; SELECT max(created_at) FROM orders;")"
  LOST="$(psql_in "$SRC" -At -c "SELECT count(*) FROM orders WHERE created_at > '$LATEST'::timestamptz;")"
  [ "$FP" = match ] && [ "$ORPHANS" = 0 ] && [ "$INVALID" = 0 ] && HEALTH=pass || HEALTH=FAIL
  VERIFIED_MS="$(now_ms)"; save VERIFIED_MS "$VERIFIED_MS"
  RTO_S="$(awk "BEGIN{printf \"%.1f\", ($VERIFIED_MS-$T0_MS)/1000}")"
  RPO_S="$(psql_in "$TGT" -At -c "SELECT round(extract(epoch FROM '$T0_ISO'::timestamptz - max(created_at))) FROM orders;")"
  cat <<EOF | tee "$DIR/summary.txt"
drill_id: $ID
backup: pg_dump -Fc of $SRC at $BACKUP_TIME (dump took $(( BACKUP_END_MS - BACKUP_START_MS )) ms)
target: $TGT (--network none, image $IMAGE)
t0: $T0_ISO
target_ready_ms_after_t0: $(( TARGET_READY_MS - T0_MS ))
restore_ms: $(( RESTORE_END_MS - RESTORE_START_MS ))
tables_compared: $(wc -l < "$DIR/fingerprint-target.txt")
fingerprints: $FP
fk_orphans: $ORPHANS
invalid_indexes: $INVALID
health: $HEALTH
latest_restored_write: $LATEST
writes_lost_since_backup: $LOST
rto_seconds: $RTO_S
rpo_seconds: $RPO_S   (t0 minus latest_restored_write)
EOF
  cat "$DIR/fingerprint-target.txt"
  [ "$HEALTH" = pass ]
  ;;
teardown)
  load
  # only containers carrying this drill's label are removed
  for c in $(docker ps -aq --filter "label=restore-drill=$ID"); do docker rm -f "$c" >/dev/null; done
  rm -f "$DIR/backup.dump"
  LEFT="$(docker ps -aq --filter "label=restore-drill=$ID" | wc -l)"
  echo "teardown_at: $(now_iso)" | tee -a "$DIR/summary.txt"
  echo "containers_left: $LEFT" | tee -a "$DIR/summary.txt"
  mv "$STATE" "$DIR/state-$ID.done"
  ;;
*) echo "Unknown stage: $1 (plan|create-source|backup|create-target|restore|verify|teardown)" >&2; exit 2 ;;
esac
