#!/usr/bin/env bash
# Restore the files backed up by install.sh.
# Usage: sudo bash restore.sh <backup .tar.gz> [panel directory]
set -euo pipefail

BACKUP="${1:-}"
PANEL="${2:-/var/www/pterodactyl}"
HERE="$(cd "$(dirname "$0")" && pwd)"

die() { printf '\033[1;31m錯誤：\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "請用 sudo 執行此腳本。"
[ -f "$BACKUP" ] || die "找不到備份檔：$BACKUP"
[ -f "$PANEL/artisan" ] || die "在 $PANEL 找不到面板。"
# Absolute paths: the script works from inside the panel directory.
BACKUP="$(cd "$(dirname "$BACKUP")" && pwd)/$(basename "$BACKUP")"
PANEL="$(cd "$PANEL" && pwd)"

cd "$PANEL"
# Roll back the theme's own tables (quotas, usage statistics) while their migration
# files are still in place. Only migrations shipped by the theme are touched.
# The migrator is called directly: the panel refuses migrate:reset / migrate:rollback
# in production (DB::prohibitDestructiveCommands).
MIGRATIONS=""
for m in "$HERE"/files/database/migrations/*.php; do
    [ -f "database/migrations/$(basename "$m")" ] || continue
    MIGRATIONS="$MIGRATIONS'database/migrations/$(basename "$m")',"
done
if [ -n "$MIGRATIONS" ]; then
    php artisan tinker --execute="app('migrator')->reset(array_map('base_path', [$MIGRATIONS]));" >/dev/null \
        || die "無法移除主題建立的資料表，檔案尚未還原。請檢查資料庫連線後再執行一次。"
fi

# Remove files that did not exist before the theme was installed.
if [ -f "$BACKUP.new-files" ]; then
    while IFS= read -r f; do
        if [ -n "$f" ]; then rm -f "$PANEL/$f"; fi
    done < "$BACKUP.new-files"
    # Drop folders that are now empty (e.g. resources/lang/zh), deepest first.
    while IFS= read -r f; do
        if [ -n "$f" ]; then dirname "$f"; fi
    done < "$BACKUP.new-files" | sort -u -r | while IFS= read -r d; do
        while [ "$d" != "." ] && rmdir "$PANEL/$d" 2>/dev/null; do d="$(dirname "$d")"; done
    done
fi
# Swap back the panel's own build; extension builds in public/assets/extensions stay.
find "$PANEL/public/assets" -mindepth 1 -maxdepth 1 ! -name extensions -exec rm -rf {} +
tar xzf "$BACKUP" -C "$PANEL"
# Originals of files that a later update touched for the first time.
for extra in "$BACKUP".extra-*.tar.gz; do
    [ -f "$extra" ] && tar xzf "$extra" -C "$PANEL"
done
rm -f "$PANEL/.glass-zh-new-files" "$PANEL/.glass-zh-backup"

OWNER="$(stat -c '%u:%g' "$PANEL/artisan")"
chown -R "$OWNER" "$PANEL/app" "$PANEL/config" "$PANEL/database" "$PANEL/resources" "$PANEL/routes" "$PANEL/public"

# Accounts switched to Chinese would otherwise point at a language that no longer exists.
php artisan tinker --execute="Pterodactyl\Models\User::query()->where('language', 'zh')->update(['language' => 'en']);" >/dev/null || true
# The same goes for the panel default set by install.sh (the stock panel ships English only).
if [ -f .env ] && grep -q '^APP_LOCALE=zh' .env; then
    sed -i 's/^APP_LOCALE=zh.*/APP_LOCALE=en/' .env
fi
# Appearance and quota options saved by the theme.
php artisan tinker --execute="Illuminate\Support\Facades\DB::table('settings')->where('key', 'like', 'settings::glass:%')->orWhere('key', 'settings::pterodactyl:appearance')->delete();" >/dev/null || true
php artisan optimize:clear >/dev/null
echo "已還原為原本的面板。"
