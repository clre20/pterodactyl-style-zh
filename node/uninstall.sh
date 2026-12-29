#!/usr/bin/env bash
# Removes the pterodactyl-style-zh host monitoring agent (wings-hoststats.service).
# Usage: sudo bash uninstall.sh
set -euo pipefail

LIBDIR=/usr/local/lib/pterodactyl-style-zh
UNIT=/etc/systemd/system/wings-hoststats.service

say() { printf '\033[1;36m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m錯誤：\033[0m %s\n' "$*" >&2; exit 1; }

case "${1:-}" in
    '') ;;
    -h|--help) sed -n '2,3p' "$0"; exit 0 ;;
    *) die "不認識的參數：$1" ;;
esac

[ "$(id -u)" -eq 0 ] || die "請用 sudo 執行此腳本。"
command -v systemctl >/dev/null 2>&1 || die "找不到 systemctl，此腳本需要 systemd。"

say "停止並停用 wings-hoststats 服務"
systemctl disable --now wings-hoststats.service >/dev/null 2>&1 || true

say "移除服務檔與程式"
rm -f "$UNIT"
rm -f "$LIBDIR/hoststats.sh" "$LIBDIR/hoststats.sh.new"
rmdir "$LIBDIR" 2>/dev/null || true

systemctl daemon-reload
systemctl reset-failed wings-hoststats.service >/dev/null 2>&1 || true

say "主機監控已移除。面板上這個節點會在約 1 分鐘後顯示「未安裝主機監控或已離線」。"
