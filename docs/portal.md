# Open Wi-Fi captive portal

`deploy/portal/up.sh` turns a spare Wi-Fi adapter into an open access point named **Local Library**
with a captive portal. Anyone in range can join without a password, and their phone opens the
library's welcome page as the network's sign-in screen.

The portal network reaches only the library web app: no internet, no access to the home LAN, and
no device-to-device traffic.

## Requirements

- Linux host running the web app on port 80 (by default `local-library-app.service`)
- A Wi-Fi adapter that supports AP mode (`up.sh` checks `iw phy <phy> info` for `* AP`)
- NetworkManager (`nmcli`), `dnsmasq`, `nftables` (`nft`), `iw`, and `systemd` (`systemd-run`)
- `avahi-daemon` and `local-library-mdns.service` (`deploy/library-mdns.py`) to announce
  `library.local` on the portal interface

## Usage

Start the open Wi-Fi on a Wi-Fi interface (for example `wlan0`):

```sh
pkexec deploy/portal/up.sh <wifi-interface>
```

Take it down when finished:

```sh
pkexec deploy/portal/down.sh
```

`down.sh` stops the portal `dnsmasq` unit, removes the NetworkManager connection, deletes the
`nftables` table, and cleans `/run/local-library-portal`. It leaves `LIBRARY_PORTAL_ADDRESS` set
on the app service; that setting does nothing when no request arrives on the portal IP.

### Options

`up.sh` reads optional environment variables:

| Variable | Default | Description |
|---|---|---|
| `PORTAL_SSID` | `Local Library` | Wi-Fi network name |
| `PORTAL_ADDRESS` | `10.97.0.1` | IPv4 address for the host on the portal subnet (`/24`) |
| `PORTAL_CHANNEL` | `11` | 2.4 GHz Wi-Fi channel |
| `PORTAL_APP_UNIT` | `local-library-app.service` | Systemd unit that receives the `LIBRARY_PORTAL_ADDRESS` drop-in |

## How it works

1. **Access point (`nmcli`).** Creates a non-autoconnecting 2.4 GHz open access point (`2.4 GHz`
   reaches further through walls) with client isolation (`802-11-wireless.ap-isolation yes`),
   IPv4 `10.97.0.1/24`, and IPv6 disabled.
2. **DHCP and wildcard DNS (`dnsmasq`).** Runs a transient `local-library-portal-dns.service` unit
   bound only to the portal interface. It hands out addresses from `.10` to `.250` (1 hour leases)
   and answers every DNS lookup with the portal IP (`address=/#/10.97.0.1`).
3. **Multicast DNS (`local-library-mdns.service`).** `deploy/library-mdns.py` watches active
   interfaces and publishes `library.local` through Avahi on the portal interface with `10.97.0.1`
   (and on the home LAN with the host's LAN IP).
4. **Captive-portal sign-in (`server/middleware/portal.ts`, `app/pages/welcome.vue`).** `up.sh`
   adds a systemd drop-in setting `LIBRARY_PORTAL_ADDRESS` on the app unit and restarts it once.
   The middleware treats both the portal IP (`10.97.0.1`) and `LIBRARY_ADDRESS`'s hostname
   (`library.local`) as the library itself. For any other host (such as a phone's connectivity
   check to `connectivitycheck.gstatic.com`, `captive.apple.com`, or `msftconnecttest.com`):
   - Before the device taps **Enter the library** on `/welcome`, the app redirects (`302`,
     `Cache-Control: no-store`) to `http://library.local/welcome` (or the portal IP if
     `LIBRARY_ADDRESS` is unset), so the address bar shows the name people should use.
   - `/welcome` shows the centered logo and an **Enter the library** button. Tapping it posts to
     `/api/portal/done` (remembered for 24 hours per client IP) and opens `/`.
   - After sign-in, OS connectivity checks receive the success response they expect (Android `204`,
     Apple `Success`, Microsoft Connect Test / NCSI, Firefox), and any other typed host redirects
     to `http://library.local/`, so the phone stops prompting and stays on the Wi-Fi. Requests on
     the home network or loopback are left alone.

## Why `library.local`

Browsers treat `.local` as a private, non-unique name. Chrome 154's ask-before-HTTP check exempts
non-unique names like `.local`, while a public domain served over plain HTTP triggers a warning.
Staying on plain HTTP also means there is no TLS certificate that can expire while offline.

## Firewall rules

`up.sh` loads an `nftables` table (`inet local_library_portal`) **before** bringing up the access
point, so the Wi-Fi is never open without rules:

- **Nothing is forwarded.** Both incoming and outgoing traffic on the portal interface are dropped
  in the `forward` chain. Portal clients cannot reach the internet or the home LAN.
- **Clients cannot see each other.** `ap-isolation yes` blocks direct Wi-Fi traffic between
  connected devices.
- **Only four services are reachable on this host.** The `input` chain allows DHCP (UDP 67), DNS
  (TCP/UDP 53 to the portal IP), the web app (TCP 80 to the portal IP), multicast DNS (UDP 5353,
  so phones can resolve `library.local`), and established replies.
- **Everything else is refused immediately.** Other TCP connections receive a TCP reset and other
  protocols are rejected rather than silently dropped, so phones trying HTTPS fail right away
  instead of hanging.

## Known limits

- **Android before 12 cannot resolve `.local`.** Older Android versions do not resolve mDNS names
  natively, so `http://library.local` will not resolve on Android 11 and older (on the portal
  Wi-Fi, wildcard DNS answers `.local` only when a client queries unicast DNS rather than mDNS).
- **Phones with cellular data on may keep using cellular.** Because the portal network has no
  internet, iOS and Android may route requests over mobile data or disconnect unless the user
  chooses to stay on the Wi-Fi without internet or disables cellular data.
- **The sign-in window is a cut-down browser.** Operating-system captive-portal sheets often limit
  downloads (such as saving offline emergency guides), printing, read-aloud voices, media playback,
  and local storage. Tap **Enter the library** to finish signing in, and open
  `http://library.local` in a regular browser for the full app.
- **Anyone in range can use the AI.** Because the Wi-Fi has no password, anyone within radio range
  can join, view the shared question list, and submit questions to the local model (limited only by
  the per-device pending check and the 20-question queue cap). Run `deploy/portal/down.sh` when you
  do not want the open network running.
- **Containers need host networking for mDNS.** In a containerized deployment, announcing
  `library.local` on host interfaces requires host networking (a bridge network cannot broadcast
  mDNS onto the LAN or Wi-Fi).
