#!/bin/sh
# BGPV връзка: joins the controller to the BGPV network with the key that
# BGPV PRO puts into the options. No browser login. State stays in /data.
OPT=/data/options.json
KEY=$(jq -r '.auth_key // ""' "$OPT")
HOST=$(jq -r '.hostname // ""' "$OPT")
TAGS=$(jq -r '.tags // ""' "$OPT")
SOCK=/var/run/tailscale/tailscaled.sock

# Модулите на BGPV в контролера:
#   bgpv_prava   - ограничени права на клиентите (спазват се от самия контролер)
#   bgpv_katalog - интеграциите се теглят при нужда от хранилището на BGPV
HA=/homeassistant
if [ -d "$HA" ]; then
  mkdir -p "$HA/custom_components"
  for M in bgpv_prava bgpv_katalog; do
    rm -rf "$HA/custom_components/$M"
    cp -r "/bgpv/$M" "$HA/custom_components/$M"
    if ! grep -q "^$M:" "$HA/configuration.yaml" 2>/dev/null; then
      printf '\n# BGPV: %s\n%s:\n' "$M" "$M" >> "$HA/configuration.yaml"
    fi
    echo "BGPV: модулът $M е на място"
  done
fi
mkdir -p /data/state /var/run/tailscale

tailscaled --statedir=/data/state --socket="$SOCK" --tun=userspace-networking --no-logs-no-support &
PID=$!

i=0
while [ ! -S "$SOCK" ] && [ $i -lt 60 ]; do sleep 1; i=$((i+1)); done

state() { tailscale --socket="$SOCK" status --json 2>/dev/null | jq -r '.BackendState // ""'; }

i=0
while [ -z "$(state)" ] || [ "$(state)" = "NoState" ]; do
  sleep 1; i=$((i+1)); [ $i -ge 30 ] && break
done

if [ "$(state)" != "Running" ]; then
  if [ -z "$KEY" ]; then
    echo "BGPV: няма ключ. Добави обекта от BGPV PRO."
  else
    echo "BGPV: свързване към мрежата..."
    set -- --authkey="$KEY" --accept-dns=false --reset
    [ -n "$HOST" ] && set -- "$@" --hostname="$HOST"
    [ -n "$TAGS" ] && set -- "$@" --advertise-tags="$TAGS"
    until tailscale --socket="$SOCK" up "$@"; do
      echo "BGPV: няма връзка, нов опит след 30 s"
      sleep 30
    done
  fi
fi

IP=$(tailscale --socket="$SOCK" ip -4 2>/dev/null)
[ -n "$IP" ] && echo "BGPV: свързан $IP"
wait $PID
