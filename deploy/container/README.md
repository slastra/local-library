# Container deployment (draft)

Status: **draft, Linux only (host networking).**

This folder holds a Docker Compose stack for all five services, matching the systemd layout:

- `app` (`Dockerfile`): builds the Nuxt app with Bun, runs on Node 26 (`node:sqlite`), and binds
  `0.0.0.0:${PORT}` (the only LAN-facing service; `NET_BIND_SERVICE` lets it bind port 80 as a
  non-root user).
- `kiwix-serve`: serves ZIM archives under `/kiwix` on `127.0.0.1:${KIWIX_PORT}` from `ZIM_DIR`.
- `kiwix-mcp` (`Dockerfile.kiwix-mcp`): builds `kiwix-mcp` from a local checkout via BuildKit
  `additional_contexts` and binds `127.0.0.1:${MCP_PORT}`.
- `llama`: runs `llama-server` on `127.0.0.1:${LLAMA_PORT}` with a VRAM margin (`--fit-target`)
  and idle unload (`--sleep-idle-seconds`), defaulting to **Qwen3.5-9B** (8 GB GPU) on NVIDIA via
  the Container Toolkit, with a commented Vulkan setup for AMD/Intel (`/dev/dri`).
- `mdns` (`Dockerfile.mdns`): runs `deploy/library-mdns.py` against the host's `avahi-daemon`
  through `/run/dbus/system_bus_socket` to announce `library.local` on each active private IPv4
  network.

## Why host networking

All five services use `network_mode: host` (Linux only). That keeps loopback-only paths working
identically to the systemd deployment without NAT surprises:

- `kiwix-serve`, `kiwix-mcp`, and `llama` bind `127.0.0.1` and are never exposed on the LAN.
- `kiwix-mcp`'s loopback-only `/api/read` and the app's loopback-only `/admin` and
  `/api/chats/:id/record` routes work directly.
- The captive portal middleware (`server/middleware/portal.ts`) sees the real socket local address
  (such as `10.97.0.1`), which bridge NAT would hide.
- `mdns` sees the host's real network interfaces when announcing `library.local`.

## Model profiles

- **Default (8 GB GPU, Qwen3.5-9B):**
  ```sh
  docker compose up -d
  ```
- **High (16 GB GPU, Qwen4-35B-A3B):** layers `compose.high.yaml` so the model filename,
  `--mmproj`, and `--reasoning-effort low` stay matched:
  ```sh
  docker compose -f compose.yaml -f compose.high.yaml up -d
  ```

## Captive portal on containers

`deploy/portal/up.sh` manages NetworkManager, `dnsmasq`, and `nftables`, so it stays a host script
run next to the container stack. Set `LIBRARY_PORTAL_ADDRESS=10.97.0.1` in `deploy/container/.env`
so the `app` container redirects portal traffic to `/welcome`.

## Notes and known limits

1. **Model wake VRAM sizing.** On systemd, `LIBRARY_LLAMA_UNIT` restarts `llama-server` when a
   question arrives while the model is asleep so `--fit-target` re-measures free VRAM. Inside a
   container there is no systemd unit, so the model wakes in place and `--fit-target` is measured
   only at container start.
2. **BuildKit requirement.** `Dockerfile.kiwix-mcp` uses `additional_contexts` (Docker Compose
   v2.17+ with BuildKit enabled).
3. **Host `avahi-daemon` required for `mdns`.** The `mdns` container mounts
   `/run/dbus/system_bus_socket` and expects `avahi-daemon` running on the host. If the host
   already runs `local-library-mdns.service`, do not start the `mdns` container alongside it.
4. **Testing alongside a live instance.** Override `PORT`, `KIWIX_PORT`, `MCP_PORT`, and
   `LLAMA_PORT` in `.env` so nothing binds live ports (`80`, `8080`, `8090`, `8091`), and test
   without a second GPU model by setting `LIBRARY_MOCK=1` and starting only `kiwix-serve`,
   `kiwix-mcp`, and `app`:
   ```sh
   docker compose up -d kiwix-serve kiwix-mcp
   docker compose up -d --no-deps app
   ```
5. **Live verification status.** The `llama` GPU container and full stack still need a coordinated
   live test pass (checking `kiwix-serve` healthcheck tools and NVIDIA/Vulkan passthrough).
