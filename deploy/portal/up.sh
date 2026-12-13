#!/bin/bash
# The open "Local Library" Wi-Fi with a captive portal. Run as root:
#   pkexec deploy/portal/up.sh <wifi-interface>      (an adapter that can be an access point)
# Anyone in range can join without a password. Their phone shows the library as the
# network's sign-in page. The network reaches only the library: no internet, no home
# network, and devices on it cannot see each other.
#   dnsmasq    every name answers with the library's address; DHCP for clients
#   nftables   clients may use DHCP, DNS and the web app on port 80; nothing is forwarded
#   app        LIBRARY_PORTAL_ADDRESS makes it answer phones' online checks with a redirect
# deploy/portal/down.sh takes it all down again.
set -euo pipefail
IFACE=${1:?usage: up.sh <wifi-interface>}
SSID=${PORTAL_SSID:-Local Library}
ADDR=${PORTAL_ADDRESS:-10.97.0.1}
NET=${ADDR%.*}
CHANNEL=${PORTAL_CHANNEL:-11}
APP_UNIT=${PORTAL_APP_UNIT:-local-library-app.service}
CON=local-library-portal
RUN=/run/local-library-portal

[[ $(id -u) = 0 ]] || { echo "run as root (pkexec)"; exit 1; }
ip link show "$IFACE" >/dev/null 2>&1 || { echo "$IFACE not present"; exit 1; }
iw phy "$(cat /sys/class/net/$IFACE/phy80211/name)" info | grep -q '^\s*\* AP$' || { echo "$IFACE cannot be an access point"; exit 1; }

"$(dirname "$0")/down.sh" "$IFACE" quiet || true

# Firewall first, so the network is never open without it.
nft -f - <<NFT
table inet local_library_portal {
  chain input {
    type filter hook input priority -10; policy accept;
    iifname "$IFACE" udp dport 67 accept
    iifname "$IFACE" ip daddr $ADDR meta l4proto { tcp, udp } th dport 53 accept
    iifname "$IFACE" ip daddr $ADDR tcp dport 80 accept
    # Multicast DNS, so phones can look up library.local (deploy/library-mdns.py).
    iifname "$IFACE" udp dport 5353 accept
    iifname "$IFACE" ct state established,related accept
    # Refuse rather than ignore: a phone trying https gives up at once instead of hanging.
    iifname "$IFACE" meta l4proto tcp reject with tcp reset
    iifname "$IFACE" reject
  }
  chain forward {
    type filter hook forward priority -10; policy accept;
    iifname "$IFACE" drop
    oifname "$IFACE" drop
  }
}
NFT

# The access point: open, 2.4 GHz (reaches further through walls), clients isolated.
nmcli connection add type wifi ifname "$IFACE" con-name "$CON" autoconnect no ssid "$SSID" \
  802-11-wireless.mode ap 802-11-wireless.band bg 802-11-wireless.channel "$CHANNEL" \
  802-11-wireless.ap-isolation yes \
  ipv4.method manual ipv4.addresses "$ADDR/24" ipv6.method disabled >/dev/null
nmcli connection up "$CON" >/dev/null

# DHCP and DNS for the portal network only. Every name, every record type, points here.
mkdir -p "$RUN"
cat > "$RUN/dnsmasq.conf" <<CONF
interface=$IFACE
bind-interfaces
listen-address=$ADDR
except-interface=lo
no-resolv
no-hosts
address=/#/$ADDR
dhcp-range=$NET.10,$NET.250,255.255.255.0,1h
dhcp-option=option:router,$ADDR
dhcp-option=option:dns-server,$ADDR
dhcp-authoritative
dhcp-leasefile=$RUN/leases
log-dhcp
CONF
systemd-run --quiet --collect --unit=local-library-portal-dns \
  /usr/bin/dnsmasq --keep-in-foreground --conf-file="$RUN/dnsmasq.conf"

# Tell the app its portal address, once.
dropin=/etc/systemd/system/$APP_UNIT.d/portal.conf
want="[Service]
Environment=LIBRARY_PORTAL_ADDRESS=$ADDR"
if [[ "$(cat "$dropin" 2>/dev/null)" != "$want" ]] && systemctl cat "$APP_UNIT" >/dev/null 2>&1; then
  mkdir -p "$(dirname "$dropin")"
  printf '%s\n' "$want" > "$dropin"
  systemctl daemon-reload
  systemctl restart "$APP_UNIT"
fi

echo "\"$SSID\" is up on $IFACE (channel $CHANNEL), at $ADDR. Phones find it as http://library.local"
