#!/usr/bin/env bash
# Host monitoring agent for pterodactyl-style-zh (v1.5.3): run on every Wings node.
# Usage: sudo bash install.sh [--force]
#   --force   install even when wings.service is not found
#
# Installs hoststats.sh as the systemd service wings-hoststats.service, which starts and
# stops together with Wings and pushes host CPU (per core), memory, disk and CPU temperature
# to the panel every 10 seconds. Running it again upgrades the agent.
# Environment: WINGS_CONFIG (default /etc/pterodactyl/config.yml).
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
CONFIG="${WINGS_CONFIG:-/etc/pterodactyl/config.yml}"
# The path is written into the systemd unit, so it must be a single plain word.
case "$CONFIG" in /*) ;; *) printf '錯誤：WINGS_CONFIG 必須是絕對路徑。\n' >&2; exit 1 ;; esac
case "$CONFIG" in *[[:space:]\"\'\\%\$]*) printf '錯誤：WINGS_CONFIG 不能含有空白或特殊字元。\n' >&2; exit 1 ;; esac
LIBDIR=/usr/local/lib/pterodactyl-style-zh
SCRIPT="$LIBDIR/hoststats.sh"
UNIT=/etc/systemd/system/wings-hoststats.service
FORCE=0

say() { printf '\033[1;36m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m注意：\033[0m %s\n' "$*" >&2; }
die() { printf '\033[1;31m錯誤：\033[0m %s\n' "$*" >&2; exit 1; }

for arg in "$@"; do
    case "$arg" in
        --force) FORCE=1 ;;
        -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
        *) die "不認識的參數：$arg（可用：--force）" ;;
    esac
done

[ "$(id -u)" -eq 0 ] || die "請用 sudo 執行此腳本。"
[ -f "$HERE/hoststats.sh" ] || die "在 $HERE 找不到 hoststats.sh，請在主題的 node 資料夾內執行。"
command -v systemctl >/dev/null 2>&1 || die "找不到 systemctl，此安裝程式需要 systemd。"
command -v curl >/dev/null 2>&1 || die "找不到 curl，請先安裝（例如 apt install curl 或 dnf install curl）。"
command -v awk >/dev/null 2>&1 || die "找不到 awk，請先安裝。"

if ! systemctl cat wings.service >/dev/null 2>&1; then
    if [ "$FORCE" = 1 ]; then
        warn "找不到 wings.service，因為使用了 --force 仍繼續安裝。主機監控會立即啟動，裝好 Wings 後會隨 Wings 一起啟動與停止。"
    else
        die "找不到 wings.service，這台機器似乎沒有安裝 Wings。若確定要安裝，請加上 --force。"
    fi
fi

[ -r "$CONFIG" ] || die "無法讀取 Wings 設定檔 $CONFIG。"
# Same parser as the agent: refuse to install when it cannot find the panel address or token.
if ! WINGS_CONFIG="$CONFIG" bash "$HERE/hoststats.sh" --once --print >/dev/null 2>&1; then
    die "主機監控程式無法在這台機器上取得資料（/proc 無法讀取？）。"
fi
for key in remote token_id token; do
    grep -Eq "^${key}:[[:space:]]*[^[:space:]]" "$CONFIG" || die "Wings 設定檔 $CONFIG 缺少 ${key}，請先在面板的節點「設定」頁產生設定檔。"
done

UPGRADE=0
[ -f "$SCRIPT" ] && UPGRADE=1

say "安裝主機監控程式到 $SCRIPT"
install -d -m 0755 "$LIBDIR"
install -m 0755 "$HERE/hoststats.sh" "$SCRIPT.new"
mv -f "$SCRIPT.new" "$SCRIPT"

say "寫入 systemd 服務 $UNIT"
ENV_LINE=""
if [ "$CONFIG" != /etc/pterodactyl/config.yml ]; then
    ENV_LINE="Environment=WINGS_CONFIG=$CONFIG
"
fi
cat > "$UNIT.new" <<EOF
# Installed by pterodactyl-style-zh node/install.sh; remove with node/uninstall.sh.
[Unit]
Description=Pterodactyl host stats agent (pterodactyl-style-zh)
After=wings.service network-online.target
Wants=network-online.target
PartOf=wings.service

[Service]
Type=simple
User=root
ExecStart=$SCRIPT
${ENV_LINE}Restart=always
RestartSec=10
# Only reads /proc, /sys and the Wings config; everything else is locked down.
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
RestrictNamespaces=yes
LockPersonality=yes
# AF_NETLINK: glibc getaddrinfo() uses it to check local addresses.
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX AF_NETLINK
CapabilityBoundingSet=CAP_DAC_READ_SEARCH
Nice=10

[Install]
WantedBy=wings.service
EOF
mv -f "$UNIT.new" "$UNIT"
chmod 0644 "$UNIT"

say "重新載入 systemd 並啟動服務"
systemctl daemon-reload
systemctl enable --now wings-hoststats.service
# Upgrade: pick up the new script.
[ "$UPGRADE" = 1 ] && systemctl restart wings-hoststats.service
systemctl is-active --quiet wings.service 2>/dev/null || warn "Wings 目前沒有在執行；主機監控仍會回報，之後會隨 Wings 一起啟動與停止。"

echo
systemctl --no-pager --lines=5 status wings-hoststats.service || true

echo
say "目前這台主機的讀數（只顯示，不會傳送）："
WINGS_CONFIG="$CONFIG" "$SCRIPT" --once --print || true

echo
if [ "$UPGRADE" = 1 ]; then
    say "主機監控已更新完成。"
else
    say "主機監控安裝完成。"
fi
echo "面板會在約 10 秒內顯示這個節點的 CPU（每個核心）、記憶體、磁碟與 CPU 溫度。"
echo "查看紀錄：journalctl -u wings-hoststats -f"
echo "移除：sudo bash $HERE/uninstall.sh"
