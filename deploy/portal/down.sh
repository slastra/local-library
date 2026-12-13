#!/bin/bash
# Take the open "Local Library" Wi-Fi down. Run as root: pkexec deploy/portal/down.sh
# The app keeps its portal setting; it does nothing while no request arrives on that address.
IFACE=${1:-}
CON=local-library-portal
systemctl stop local-library-portal-dns.service 2>/dev/null
nmcli connection down "$CON" >/dev/null 2>&1
nmcli connection delete "$CON" >/dev/null 2>&1
nft delete table inet local_library_portal 2>/dev/null
rm -rf /run/local-library-portal
[[ ${2:-} = quiet ]] || echo "the Local Library Wi-Fi is down${IFACE:+ ($IFACE)}"
exit 0
