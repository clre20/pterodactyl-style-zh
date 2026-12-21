#!/usr/bin/env bash
# pterodactyl-style-zh host stats agent (v1.5.3)
#
# Runs beside Wings and pushes host-level usage (CPU model, per-core CPU, memory, disk, CPU temperature,
# load, uptime) to the panel every HOSTSTATS_INTERVAL seconds:
#   POST {remote}/api/remote/host-stats   Authorization: Bearer {token_id}.{token}
# remote / token_id / token / system.data are read from the Wings config.
#
# Needs only bash, curl, awk and coreutils (or BusyBox). Installed as a systemd service by
# install.sh next to this file.
#
# Usage: hoststats.sh [--once] [--print]
#   --once    take one reading (after a 1 s priming sample) and exit
#   --print   print the JSON payload to stdout instead of sending it
#
# Environment:
#   WINGS_CONFIG         Wings config file (default /etc/pterodactyl/config.yml)
#   HOSTSTATS_INTERVAL   seconds between readings (default 10, minimum 2)
#   HOSTSTATS_INSECURE   1 = do not verify the panel's TLS certificate
set -u
export LC_ALL=C

AGENT_VERSION="1.5.3"
# Sensors are read below this sysfs root (tests point it at a fake tree).
SYSFS="${HOSTSTATS_SYSFS:-/sys}"
# Test hooks: CPU info file and machine architecture used for the CPU model.
CPUINFO="${HOSTSTATS_CPUINFO:-/proc/cpuinfo}"
ARCH="${HOSTSTATS_ARCH:-$(uname -m 2>/dev/null)}"
CONFIG="${WINGS_CONFIG:-/etc/pterodactyl/config.yml}"
INTERVAL="${HOSTSTATS_INTERVAL:-10}"
ONCE=0
PRINT=0

for arg in "$@"; do
    case "$arg" in
        --once) ONCE=1 ;;
        --print) PRINT=1 ;;
        -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
        *) echo "hoststats: unknown option: $arg" >&2; exit 2 ;;
    esac
done

case "$INTERVAL" in
    ''|*[!0-9]*) INTERVAL=10 ;;
esac
[ "$INTERVAL" -ge 2 ] || INTERVAL=2

log() { printf 'hoststats: %s\n' "$*" >&2; }

# ---------------------------------------------------------------- config

# yaml_get KEY: prints a scalar from the Wings config. KEY is "top" or "parent.child".
# Handles what Wings (Go yaml) and the panel (Symfony Yaml) generate: block mappings,
# plain / 'single' / "double" quoted scalars, comments, CRLF.
yaml_get() {
    awk -v want="$1" '
        function unquote(v,    q, out, i, c, n) {
            q = substr(v, 1, 1)
            if (q == "\"") {
                out = ""; n = length(v)
                for (i = 2; i <= n; i++) {
                    c = substr(v, i, 1)
                    if (c == "\\" && i < n) {
                        i++; c = substr(v, i, 1)
                        if (c == "n") c = "\n"; else if (c == "t") c = "\t"
                        out = out c; continue
                    }
                    if (c == "\"") break
                    out = out c
                }
                return out
            }
            if (q == "\047") {
                out = ""; n = length(v)
                for (i = 2; i <= n; i++) {
                    c = substr(v, i, 1)
                    if (c == "\047") {
                        if (substr(v, i + 1, 1) == "\047") { out = out c; i++; continue }
                        break
                    }
                    out = out c
                }
                return out
            }
            sub(/[ \t]+#.*$/, "", v)
            sub(/[ \t]+$/, "", v)
            if (v == "~" || v == "null") return ""
            return v
        }
        BEGIN { parent = ""; child = -1 }
        { sub(/\r$/, "") }
        /^[ \t]*(#.*)?$/ || /^(---|\.\.\.)/ { next }
        {
            match($0, /^ */); ind = RLENGTH; line = substr($0, ind + 1)
            if (ind == 0) { parent = ""; child = -1 }
            if (line !~ /^[A-Za-z0-9_.-]+:([ \t]|$)/) next
            key = line; sub(/:.*$/, "", key)
            val = line; sub(/^[^:]*:[ \t]*/, "", val)
            if (ind == 0) {
                if (key == want) { print unquote(val); exit }
                if (val == "" || val ~ /^#/) parent = key
                next
            }
            if (parent == "") next
            if (child < 0) child = ind
            if (ind == child && parent "." key == want) { print unquote(val); exit }
        }
    ' "$CONFIG" 2>/dev/null
}

REMOTE="" TOKEN_ID="" TOKEN="" DATA_DIR=""
if [ -r "$CONFIG" ]; then
    REMOTE="$(yaml_get remote)"
    TOKEN_ID="$(yaml_get token_id)"
    TOKEN="$(yaml_get token)"
    DATA_DIR="$(yaml_get system.data)"
elif [ "$PRINT" -eq 0 ]; then
    log "cannot read Wings config $CONFIG (set WINGS_CONFIG)"
    exit 1
fi
DATA_DIR="${DATA_DIR:-/var/lib/pterodactyl/volumes}"
REMOTE="${REMOTE%/}"

if [ "$PRINT" -eq 0 ]; then
    [ -n "$REMOTE" ] || { log "no 'remote' in $CONFIG"; exit 1; }
    [ -n "$TOKEN_ID" ] && [ -n "$TOKEN" ] || { log "no 'token_id' / 'token' in $CONFIG"; exit 1; }
    # A line break would add lines to the curl config the token is passed through.
    case "$TOKEN_ID$TOKEN$REMOTE" in *[$'\r\n']*) log "invalid 'remote' / 'token_id' / 'token' in $CONFIG"; exit 1 ;; esac
    command -v curl >/dev/null 2>&1 || { log "curl is not installed"; exit 1; }
    [ "${HOSTSTATS_INSECURE:-0}" = 1 ] && log "warning: HOSTSTATS_INSECURE=1, the panel's TLS certificate is not verified"
fi

# ---------------------------------------------------------------- readings

# "name total idle" per cpu line; guest time is already part of user/nice.
cpu_snapshot() {
    awk '/^cpu/ {
        t = 0
        for (i = 2; i <= 9 && i <= NF; i++) t += $i
        printf "%s %.0f %.0f\n", $1, t, $5 + (NF >= 6 ? $6 : 0)
    }' /proc/stat 2>/dev/null
}

# cpu_usage PREV CUR -> "average c0,c1,..." (percent, one decimal)
cpu_usage() {
    printf '%s\n' "$2" | awk -v prev="$1" '
        function pct(name, t, idle,    dt, di, p) {
            if (!(name in pt)) return 0
            dt = t - pt[name]; di = idle - pi[name]
            if (dt <= 0) return 0
            p = (dt - di) * 100 / dt
            return p < 0 ? 0 : (p > 100 ? 100 : p)
        }
        BEGIN { n = split(prev, l, "\n"); for (i = 1; i <= n; i++) { split(l[i], f, " "); pt[f[1]] = f[2]; pi[f[1]] = f[3] } }
        NF >= 3 {
            p = pct($1, $2, $3)
            if ($1 == "cpu") { avg = p; next }
            if (nc >= 1024) next
            cores = cores (nc ? "," : "") sprintf("%.1f", p); nc++
        }
        END { if (!nc) cores = sprintf("%.1f", avg); printf "%.1f %s\n", avg, cores }
    '
}

# "used total" in bytes
mem_usage() {
    awk '
        /^MemTotal:/ { t = $2 } /^MemAvailable:/ { a = $2; ha = 1 }
        /^MemFree:/ { f = $2 } /^Buffers:/ { b = $2 } /^Cached:/ { c = $2 }
        END {
            if (!ha) a = f + b + c
            u = t - a; if (u < 0) u = 0
            printf "%.0f %.0f\n", u * 1024, t * 1024
        }
    ' /proc/meminfo 2>/dev/null
}

# "used total" in bytes of the filesystem holding DATA_DIR (or its nearest existing parent)
disk_usage() {
    local dir="$DATA_DIR" out
    while [ ! -e "$dir" ] && [ "$dir" != "/" ] && [ -n "$dir" ]; do dir="$(dirname "$dir")"; done
    [ -n "$dir" ] || dir=/
    out="$(df -B1 -P "$dir" 2>/dev/null | awk 'NR == 2 && $2 ~ /^[0-9]+$/ { printf "%.0f %.0f\n", $3, $2 }')"
    if [ -z "$out" ]; then
        out="$(df -P -k "$dir" 2>/dev/null | awk 'NR == 2 && $2 ~ /^[0-9]+$/ { printf "%.0f %.0f\n", $3 * 1024, $2 * 1024 }')"
    fi
    printf '%s\n' "${out:-0 0}"
}

# Reads sensor files; prints the chosen value in degrees C with one decimal, or nothing.
# $1 = mode: "label:<regex>" (first input whose label matches) or "max"
read_temps() {
    local mode="$1"; shift
    awk -v mode="$mode" '
        function norm(v) { v += 0; if (v > 200 || v < -200) v /= 1000; return v }
        FNR == 1 {
            v = $1
            if (v !~ /^-?[0-9]+$/ || v + 0 == 0) next
            v = norm(v)
            if (v <= -50 || v >= 150) next
            if (mode == "max") { if (!seen || v > best) best = v; seen = 1; next }
            lab = FILENAME; sub(/_input$/, "_label", lab)
            label = ""
            if ((getline label < lab) > 0) close(lab)
            re = substr(mode, 7)
            if (label ~ re && !seen) { best = v; seen = 1 }
        }
        END { if (seen) printf "%.1f\n", best }
    ' "$@" 2>/dev/null
}

cpu_temperature() {
    local want d name dir t z type
    # hwmon drivers, most specific first.
    for want in coretemp k10temp zenpower cpu_thermal soc_thermal; do
        for d in "$SYSFS"/class/hwmon/hwmon*; do
            [ -e "$d" ] || continue
            name=""
            if [ -r "$d/name" ]; then read -r name < "$d/name"
            elif [ -r "$d/device/name" ]; then read -r name < "$d/device/name"
            fi
            [ "$name" = "$want" ] || continue
            dir="$d"
            ls "$dir"/temp*_input >/dev/null 2>&1 || dir="$d/device"
            ls "$dir"/temp*_input >/dev/null 2>&1 || continue
            t=""
            case "$want" in
                coretemp) t="$(read_temps 'label:^Package id 0$' "$dir"/temp*_input)" ;;
                k10temp|zenpower)
                    t="$(read_temps 'label:^Tdie$' "$dir"/temp*_input)"
                    [ -n "$t" ] || t="$(read_temps 'label:^Tctl$' "$dir"/temp*_input)" ;;
            esac
            [ -n "$t" ] || t="$(read_temps max "$dir"/temp*_input)"
            if [ -n "$t" ]; then printf '%s\n' "$t"; return; fi
        done
    done
    # Thermal zones.
    for want in x86_pkg_temp cpu-thermal cpu_thermal soc-thermal soc_thermal acpitz; do
        for z in "$SYSFS"/class/thermal/thermal_zone*; do
            [ -r "$z/type" ] && [ -r "$z/temp" ] || continue
            read -r type < "$z/type"
            [ "$type" = "$want" ] || continue
            t="$(read_temps max "$z/temp")"
            if [ -n "$t" ]; then printf '%s\n' "$t"; return; fi
        done
    done
}

# cpuinfo_field REGEX: value of the first /proc/cpuinfo line whose key matches REGEX.
cpuinfo_field() {
    awk -v re="$1" '{ k = $0; sub(/[ \t]*:.*$/, "", k) } k ~ re && /:/ { sub(/^[^:]*:[ \t]*/, ""); if ($0 != "") { print; exit } }' "$CPUINFO" 2>/dev/null
}

# Prints the CPU model as a JSON string, or null. Read once at startup.
# x86: /proc/cpuinfo "model name". Others (ARM...): lscpu "Model name", /proc/cpuinfo
# "Hardware" / "model name", then the device tree model (e.g. "Raspberry Pi 4 Model B Rev 1.4").
cpu_model_json() {
    local m=""
    case "$ARCH" in
        x86_64|amd64|i?86) m="$(cpuinfo_field '^model name$')" ;;
    esac
    if [ -z "$m" ] && command -v lscpu >/dev/null 2>&1; then
        m="$(lscpu 2>/dev/null | awk '/^[ \t]*Model name[ \t]*:/ { sub(/^[^:]*:[ \t]*/, ""); if ($0 != "" && $0 != "-") { print; exit } }')"
    fi
    [ -n "$m" ] || m="$(cpuinfo_field '^(Hardware|model name|cpu model|Processor)$')"
    if [ -z "$m" ] && [ -r "$SYSFS/firmware/devicetree/base/model" ]; then
        m="$(tr -d '\000' < "$SYSFS/firmware/devicetree/base/model" 2>/dev/null)"
    fi
    # Non-printable / non-ASCII bytes become spaces (keeps the JSON valid UTF-8), whitespace is
    # collapsed and trimmed, capped at 120 characters, then \ and " are escaped.
    printf '%s\n' "$m" | awk '
        { s = s (NR > 1 ? " " : "") $0 }
        END {
            gsub(/[^ -~]/, " ", s); gsub(/ +/, " ", s); sub(/^ /, "", s)
            s = substr(s, 1, 120); sub(/ $/, "", s)
            if (s == "") { print "null"; exit }
            out = ""
            for (i = 1; i <= length(s); i++) {
                c = substr(s, i, 1)
                out = out ((c == "\\" || c == "\"") ? "\\" : "") c
            }
            printf "\"%s\"\n", out
        }'
}

load_avg() {
    awk '{ printf "%.2f,%.2f,%.2f\n", $1, $2, $3 }' /proc/loadavg 2>/dev/null || echo "0,0,0"
}

uptime_seconds() {
    awk '{ printf "%.0f\n", $1 }' /proc/uptime 2>/dev/null || echo 0
}

# build_payload PREV_CPU CUR_CPU
build_payload() {
    local cpu avg cores mem mused mtotal disk dused dtotal temp load up
    cpu="$(cpu_usage "$1" "$2")"
    avg="${cpu%% *}"; cores="${cpu#* }"
    mem="$(mem_usage)"; mused="${mem%% *}"; mtotal="${mem#* }"
    disk="$(disk_usage)"; dused="${disk%% *}"; dtotal="${disk#* }"
    temp="$(cpu_temperature)"
    load="$(load_avg)"
    up="$(uptime_seconds)"
    printf '{"version":1,"agent":"%s","cpu":{"model":%s,"average":%s,"cores":[%s]},"memory":{"used_bytes":%s,"total_bytes":%s},"disk":{"used_bytes":%s,"total_bytes":%s},"temperature":{"cpu":%s},"load":[%s],"uptime":%s}\n' \
        "$AGENT_VERSION" "${CPU_MODEL:-null}" "${avg:-0}" "${cores:-0}" "${mused:-0}" "${mtotal:-0}" "${dused:-0}" "${dtotal:-0}" "${temp:-null}" "${load:-0,0,0}" "${up:-0}"
}

# ---------------------------------------------------------------- sending

# Escapes a value for a curl config file ("..." string).
curl_quote() { local s="${1//\\/\\\\}"; printf '"%s"' "${s//\"/\\\"}"; }

LAST_LOG=0
SUPPRESSED=0
FAILING=0
# Logs at most once a minute so a down panel does not flood the journal.
fail() {
    local now
    now="$(date +%s)"
    FAILING=1
    if [ $((now - LAST_LOG)) -ge 60 ]; then
        if [ "$SUPPRESSED" -gt 0 ]; then
            log "$* ($SUPPRESSED similar failures not shown)"
        else
            log "$*"
        fi
        LAST_LOG="$now"; SUPPRESSED=0
    else
        SUPPRESSED=$((SUPPRESSED + 1))
    fi
}

send() {
    local payload="$1" out code body insecure=()
    [ "${HOSTSTATS_INSECURE:-0}" = 1 ] && insecure=(--insecure)
    # The token goes through a config file descriptor, never the command line (visible in ps).
    out="$(curl --max-time 5 --silent --show-error ${insecure[@]+"${insecure[@]}"} \
        -K <(printf 'header = %s\n' "$(curl_quote "Authorization: Bearer $TOKEN_ID.$TOKEN")") \
        -H 'Accept: application/json' -H 'Content-Type: application/json' \
        -A "pterodactyl-style-zh-hoststats/$AGENT_VERSION" \
        -X POST --data-binary "$payload" \
        -w '\n%{http_code}' "$REMOTE/api/remote/host-stats" 2>&1)"
    local rc=$?
    code="${out##*$'\n'}"
    body="${out%$'\n'*}"
    [ "$body" = "$out" ] && body=""
    if [ "$rc" -ne 0 ]; then
        fail "POST $REMOTE/api/remote/host-stats failed: $(printf '%s' "$out" | head -n 1)"
        return 1
    fi
    case "$code" in
        2??)
            if [ "$FAILING" = 1 ]; then log "panel reachable again (HTTP $code)"; FAILING=0; SUPPRESSED=0; LAST_LOG=0; fi
            return 0 ;;
    esac
    fail "POST $REMOTE/api/remote/host-stats: HTTP $code $(printf '%s' "$body" | tr -d '\n' | cut -c1-300)"
    return 1
}

# ---------------------------------------------------------------- main

[ -r /proc/stat ] || { log "/proc/stat is not readable"; exit 1; }

CPU_MODEL="$(cpu_model_json)"

prev="$(cpu_snapshot)"
if [ "$ONCE" -eq 1 ]; then
    sleep 1
    cur="$(cpu_snapshot)"
    payload="$(build_payload "$prev" "$cur")"
    if [ "$PRINT" -eq 1 ]; then printf '%s\n' "$payload"; exit 0; fi
    LAST_LOG=0
    send "$payload"
    exit $?
fi

[ "$PRINT" -eq 1 ] || log "agent $AGENT_VERSION started: every ${INTERVAL}s to $REMOTE (data dir $DATA_DIR)"
trap 'exit 0' TERM INT
spent=0
while :; do
    # Keep the cadence close to INTERVAL even when the previous send took a while.
    pause=$((INTERVAL - spent))
    [ "$pause" -ge 1 ] || pause=1
    sleep "$pause" &
    wait $!
    started="$(date +%s)"
    cur="$(cpu_snapshot)"
    payload="$(build_payload "$prev" "$cur")"
    prev="$cur"
    if [ "$PRINT" -eq 1 ]; then printf '%s\n' "$payload"; else send "$payload"; fi
    spent=$(( $(date +%s) - started ))
done
