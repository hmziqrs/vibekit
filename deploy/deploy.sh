#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/vibekit}"
STATE_DIR="${STATE_DIR:-/var/lib/vibekit}"
APP_USER="${APP_USER:-vibekit}"
SERVICE="${SERVICE:-vibekit}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"
HEALTH_ATTEMPTS="${HEALTH_ATTEMPTS:-30}"
LOCK_FILE="${LOCK_FILE:-/run/vibekit-deploy.lock}"
KEPT_DEPLOY_BACKUPS=7

database="$STATE_DIR/vibekit.db"
release="$STATE_DIR/release"
backups="$STATE_DIR/backups/deploy"
previous_commit=""
snapshot=""
migrating=0

as_app() {
	runuser -u "$APP_USER" -- "$@"
}

say() {
	printf 'deploy: %s\n' "$*" >&2
}

healthy() {
	local attempt
	for ((attempt = 1; attempt <= HEALTH_ATTEMPTS; attempt++)); do
		if curl --fail --silent --output /dev/null --max-time 5 "$HEALTH_URL"; then
			return 0
		fi
		sleep 1
	done
	return 1
}

restore_database() {
	as_app cp "$snapshot" "$database.restore"
	as_app rm -f "$database-wal" "$database-shm"
	as_app mv "$database.restore" "$database"
}

restore_release() {
	if [[ -e .git && -n "$previous_commit" ]]; then
		as_app git reset --keep "$previous_commit"
		as_app bun install --frozen-lockfile
	else
		say "no earlier commit on record: restoring the previous build only, source files stay as they are"
	fi
	as_app rm -rf build
	as_app cp -a "$release/build" build
}

roll_back() {
	local status=$?
	trap - EXIT
	set +e
	say "failed with status $status, rolling back"
	systemctl stop "$SERVICE"
	if ((migrating)) && [[ -n "$snapshot" ]]; then
		if ! (set -e && restore_database); then
			say "database restore failed, service left stopped, backup is $snapshot"
			exit 1
		fi
		say "database restored from $snapshot"
	fi
	if [[ ! -d "$release/build" ]]; then
		say "no earlier release to return to, service left stopped"
		exit 1
	fi
	if ! (set -e && restore_release); then
		say "restoring the previous release failed, service left stopped"
		exit 1
	fi
	systemctl start "$SERVICE"
	if healthy; then
		say "previous release is running again"
	else
		say "previous release also fails its health check"
	fi
	exit 1
}

save_release() {
	as_app rm -rf "$release/build.new"
	as_app cp -a build "$release/build.new"
	as_app rm -rf "$release/build"
	as_app mv "$release/build.new" "$release/build"
	if [[ -e .git ]]; then
		as_app git rev-parse HEAD | as_app tee "$release/commit" >/dev/null
	fi
}

prune_deploy_backups() {
	local directories=("$backups"/*/)
	local excess=$((${#directories[@]} - KEPT_DEPLOY_BACKUPS))
	local index
	for ((index = 0; index < excess; index++)); do
		as_app rm -rf "${directories[index]}"
	done
}

exec 9>"$LOCK_FILE"
if ! flock -n 9; then
	say "another deploy is running"
	exit 1
fi

cd "$APP_DIR"
as_app mkdir -p "$release" "$backups"

if [[ -f "$release/commit" ]]; then
	previous_commit="$(<"$release/commit")"
fi

if [[ -e .git ]]; then
	as_app git pull --ff-only
fi

trap roll_back EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

systemctl stop "$SERVICE"
as_app bun install --frozen-lockfile
as_app bun run build

if [[ -f "$database" ]]; then
	snapshot="$(as_app env DATABASE_PATH="$database" BACKUP_DIR="$backups/$(date -u +%Y%m%dT%H%M%SZ)-$$" bun --no-env-file scripts/backup.ts)"
	say "database backed up to $snapshot"
	prune_deploy_backups || say "old backups were not pruned"
fi

migrating=1
as_app env DATABASE_PATH="$database" bun run db:migrate

systemctl start "$SERVICE"
healthy

trap 'say "the new release is running, but its copy was not saved"' EXIT
save_release
trap - EXIT
say "done"
