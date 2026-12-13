#!/usr/bin/python3
"""Announce library.local over multicast DNS (Bonjour), on each network with that network's
own address: the desk's address at home, 10.97.0.1 on the open Local Library Wi-Fi.

Phones resolve .local names this way, without any DNS server, and browsers treat them as
private names, so http://library.local opens without an https warning. Publishing goes
through the avahi daemon on D-Bus, so this runs as an ordinary user. Interfaces come and go
(the Wi-Fi is started on demand); they are checked every few seconds.

  LIBRARY_MDNS_NAME        the name to announce (default library.local)
  LIBRARY_MDNS_INTERFACES  space-separated interfaces (default: every interface that is up
                           and has a private IPv4 address, except Docker and VPN links)
"""
import ipaddress
import os
import re
import socket
import subprocess
import sys
import time

import dbus

NAME = os.environ.get('LIBRARY_MDNS_NAME', 'library.local')
ONLY = os.environ.get('LIBRARY_MDNS_INTERFACES', '').split()
SKIP = re.compile(r'^(lo|docker\d*|br-|veth|tailscale|wg|tun|virbr)')
PROTO_INET = 0  # avahi: IPv4
# The desk's own name already owns the reverse (address to name) records for these addresses.
NO_REVERSE = 16
COLLISION, FAILURE = 3, 4  # avahi entry group states


def wanted() -> set[tuple[int, str, str]]:
    """(interface index, name, IPv4) for every interface to announce on."""
    out = subprocess.run(['ip', '-4', '-o', 'addr', 'show', 'up'], capture_output=True, text=True).stdout
    found = set()
    for line in out.splitlines():
        m = re.match(r'\d+:\s+(\S+)\s+inet\s+([\d.]+)/', line)
        if not m:
            continue
        iface, ip = m.groups()
        if ONLY and iface not in ONLY:
            continue
        if not ONLY and (SKIP.match(iface) or not ipaddress.ip_address(ip).is_private):
            continue
        found.add((socket.if_nametoindex(iface), iface, ip))
    return found


def publish(server, bus, entries):
    group = dbus.Interface(bus.get_object('org.freedesktop.Avahi', server.EntryGroupNew()), 'org.freedesktop.Avahi.EntryGroup')
    for index, iface, ip in sorted(entries):
        group.AddAddress(dbus.Int32(index), dbus.Int32(PROTO_INET), dbus.UInt32(NO_REVERSE), NAME, ip)
    group.Commit()
    print(f'{NAME}: ' + ', '.join(f'{ip} on {iface}' for _, iface, ip in sorted(entries)), flush=True)
    return group


def main():
    group, current = None, set()
    while True:
        try:
            bus = dbus.SystemBus()
            server = dbus.Interface(bus.get_object('org.freedesktop.Avahi', '/'), 'org.freedesktop.Avahi.Server')
            group, current = None, set()
            while True:
                now = wanted()
                if now != current:
                    if group is not None:
                        group.Free()
                        group = None
                    if now:
                        group = publish(server, bus, now)
                    current = now
                if group is not None and group.GetState() in (COLLISION, FAILURE):
                    print(f'{NAME}: another device on the network already uses this name', file=sys.stderr, flush=True)
                    group.Free()
                    group, current = None, set()
                    time.sleep(60)
                time.sleep(5)
        except dbus.DBusException as e:
            # avahi restarted or is not running yet: start over.
            print(f'avahi: {e.get_dbus_message()}', file=sys.stderr, flush=True)
            time.sleep(10)


if __name__ == '__main__':
    main()
