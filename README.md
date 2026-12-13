# local-library

A family web app for an offline library: ask a local AI, search, and read with no internet.

![The home page: emergency guides, the ask box, recent questions, and the shelves](docs/screenshots/home.png)

It runs on one computer at home and anyone on the local network opens it at `http://library.local`.
Behind it are Kiwix archives (Wikipedia, medical references, repair guides, textbooks, survival
guides) and a local model that answers questions from those archives and shows its sources.

> [!WARNING]
> **Not medical advice.** In an emergency, call 911 (or your local emergency number) first. The
> emergency guides open published first-aid text, but the AI can be wrong even when it cites a
> source. Check its answer against the source before acting on it.

## Features

- **Ask.** Questions go into one shared queue. The answer is written on the server, so closing the
  tab or locking a phone loses nothing, and every device can follow it live.
- **Shared and public.** One common list of questions, no accounts. "Don't save this one" keeps a
  question off the list and deletes it after a day.
- **Emergency guides.** Eight topics (CPR, bleeding, choking, burns, poisoning, heat and cold,
  snakebite, safe water) open hand-picked sections at once with no AI involved. One self-contained
  page holds all of them to save on a phone or print when the library cannot be reached.
- **Search and reader.** Past answers appear first, then the library. Articles open in large type
  with pictures, tables, formulas, and a contents list beside the text. Videos play with subtitles,
  chapters, and playlists; PDFs open as text or page images; interactive collections run inside the
  reader.
- **Ask beside the article.** A panel beside the text (a sheet on phones) carries the open article,
  so "what does this mean?" needs no explaining.
- **Shelves.** Collections are grouped by subject, each with links to browse as published or search
  inside it.
- **Command palette.** `Ctrl`/`Cmd`+`K`, `/`, or the search button jumps across guides, past
  answers, library results, pages, and "Ask the AI" for whatever was typed.
- **Read aloud.** Uses the device's own voice (Web Speech API). Nothing leaves the device.
- **AI on demand.** The model unloads after ten idle minutes and reloads for the next question. The
  cloud logo shows its state: still when ready or asleep, fading in and out while waking, and
  bobbing while answering.
- **The House shelf.** The family's own material next to the archives: written notes and
  checklists, photos, PDFs, audio, and video. Notes and PDF text are searchable, and the AI reads
  them and cites them as the house's.
- **Who's here.** A household list of names and colors, picked per device with no passwords.
  The sidebar shows who is on the library now and what they're reading, unless they turn that off.
- **Open Wi-Fi (optional).** A spare Wi-Fi adapter can broadcast an open `Local Library` network
  whose sign-in page is the library, for guests or neighbors when the power is out.
- **Fully offline.** Fonts and icons ship with the app. The build runs with networking blocked.

| Ask, with sources | Reader, with the ask panel | House shelf |
|---|---|---|
| ![An answer that cites a House shelf note](docs/screenshots/answer.png) | ![A Wikipedia article in the reader with the ask panel open](docs/screenshots/reader.png) | ![The House shelf with notes, a recipe, and a PDF](docs/screenshots/house.png) |

<p align="center"><img src="docs/screenshots/phone.png" alt="The home page on a phone" width="280"></p>

## Security

The app is built for a home network and has no accounts. **Never expose it to the internet**: no
port forwarding, public address, or tunnel.

- Anyone who can reach it can ask questions, add names to the household list, and add to the
  House shelf. With the open Wi-Fi on, that means anyone in range. Uploads have size and rate
  limits, and files are served so that an uploaded page or script cannot run.
- The admin page (rename people, hide or delete questions and House items) works only from a
  browser on the library computer itself.
- The open Wi-Fi reaches only the web app: no internet, no home LAN, and no device-to-device
  traffic (see [docs/portal.md](docs/portal.md)).

## Hardware

Measured on a desktop with an RTX 4080 SUPER (16 GB VRAM) and 62 GB RAM:

- **Default model (`Qwen3.5-9B`, Q4_K_M):** About 6 GB VRAM fully on the GPU (fits an 8 GB card),
  76 tok/s, and about 28 s per question through the app (eval: 0.97 key facts, 1.00 researched,
  1.00 cited, 0.98 grounded, 0 invented sources, 0 failures).
- **Optional larger model (`Qwen4-35B-A3B`, Q4_K_M):** For 16 GB cards (commented in
  `deploy/local-library-llama.service`). With a 4 GB VRAM margin and idle unload, uses about 6 GB
  VRAM and 25 GB RAM while loaded (0.3 GB VRAM and 1 GB RAM asleep), wakes in about 15 s,
  generates at 31 tok/s, and finishes a question through the app in about 38 s (eval: 0.98 key
  facts, 0.94 cited, 0 invented sources).
- **Disk:** The app itself is small. Plan space for your ZIM collections (a starter set is tens of
  GB; a full multi-subject library can reach hundreds of GB, such as 742 GB across 94 collections)
  and 5 to 20 GB per model.
- **CPU only:** Works without a GPU, but expect each answer to take minutes.

## Install

### Requirements

- Node.js 26 or newer to run (uses built-in `node:sqlite`), and Bun to install and build
- [kiwix-tools](https://github.com/kiwix/kiwix-tools) serving your ZIM files
- [kiwix-mcp](https://github.com/slastra/kiwix-mcp) v0.3.0 or newer (the reader uses its
  `/api/read` endpoint)
- llama.cpp's `llama-server` with a tool-calling model (tested with Qwen3.5-9B and Qwen4-35B-A3B)
- Optional, for the House shelf: poppler's `pdftotext` to search the text of PDFs, and libheif's
  `heif-convert` to show iPhone photos (HEIC). Without them, those files are kept and viewable
  but not searchable or converted.
- `avahi-daemon` (and Python `dbus` bindings) to announce `library.local` over mDNS

```sh
bun install
bun run build
node .output/server/index.mjs
```

## Usage

Open `http://library.local` in any browser on the local network. Type a question and press **Ask**,
or press **Search** for an instant lookup.

- `/card` renders a printable address card with a QR code drawn on the server from `LIBRARY_ADDRESS`
  (`/qr.svg`).
- `http://library.local/admin`, opened on the server itself, hides or deletes conversations.

## Configuration

Settings come from environment variables (see [.env.example](.env.example)).

| Variable | Default | Description |
|---|---|---|
| `HOST`, `PORT` | `0.0.0.0`, `3000` | Address and port the app listens on |
| `LIBRARY_DB` | `.data/library.db` | Path to the SQLite database |
| `LIBRARY_LLAMA_URL` | `http://127.0.0.1:8080` | `llama-server` base URL |
| `LIBRARY_MCP_URL` | `http://127.0.0.1:8091/mcp` | `kiwix-mcp` MCP endpoint |
| `LIBRARY_KIWIX_URL` | `http://127.0.0.1:8090` | `kiwix-serve` base URL (started with `--urlRootLocation=/kiwix`) |
| `LIBRARY_ADDRESS` | Request origin | Address printed on `/card` and used by the portal redirect (e.g. `http://library.local`) |
| `LIBRARY_LLAMA_UNIT` | Unset | Systemd unit for `llama-server`; restarts a sleeping model fresh instead of waking in place |
| `LIBRARY_PORTAL_ADDRESS` | Unset | IPv4 address for the optional open Wi-Fi captive portal (see [docs/portal.md](docs/portal.md)) |
| `LIBRARY_MOCK` | Unset | Set to `1` for a scripted model and library (tests and UI work) |

The emergency topics live in `app/data/emergency.ts`. Run `bun run check:emergency <url>` to confirm
every entry opens against a running app.

## How it works

```
phone ── http://library.local ──> local-library (Nuxt on Node)        the only LAN-facing service
                                    ├─ SQLite (questions, answers, full-text index)
                                    ├─ answer worker, one at a time ──> llama-server 127.0.0.1:8080
                                    ├─ MCP client ───────────────────> kiwix-mcp    127.0.0.1:8091
                                    └─ /kiwix/** proxy ──────────────> kiwix-serve  127.0.0.1:8090
```

A `POST` stores the question and returns immediately. One worker processes questions in order, runs
the model with the library's search and read tools, and saves the answer as it streams. Each browser
tab holds one event stream carrying the list, queue, model state, and open conversation as full
snapshots with a rising revision number, so late-joining or reconnecting tabs need no replay.

Model output is treated as untrusted: it renders through a tag allowlist, links may only point
inside the app, and images are dropped.

## Development

```sh
bun run dev                    # LIBRARY_MOCK=1 bun run dev needs no model or library
bun run lint
bun run typecheck
bun run test                   # Vitest, uses a temporary database per run
bun run build                  # production build (also checked in CI)
bun run check:emergency <url>  # verifies every emergency guide against a running app
```

CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs install, lint, typecheck, tests
(`LIBRARY_MOCK=1`), and `bun run build` on every push and pull request.

Answer quality is measured with `kiwix-mcp`'s evaluation set through the app:
`eval/run.py run --name app --app http://127.0.0.1:<port>` against a test instance with its own
database. Use a built copy (`node .output/server/index.mjs`), not `bun run dev`: the dev server
hides the caller's address, and the route that evaluation reads answers from is local-only.

## Deploying

### Systemd (current)

The `deploy/` folder holds reference systemd units and scripts for a single Linux host (update the
user, paths, and address for your machine):

- `deploy/deploy.sh` runs lint and tests, builds the app, swaps it into the live directory,
  restarts the service, and checks the emergency guides.
- `pkexec deploy/install.sh` (first-time setup) installs five system services
  (`local-library-kiwix`, `local-library-mcp`, `local-library-llama`, `local-library-app`,
  `local-library-mdns`) that start at boot with nobody logged in, plus a polkit rule letting the
  service user restart them without a password.
- `local-library-mdns` (`deploy/library-mdns.py`) publishes `library.local` through Avahi on each
  active private IPv4 interface with that network's own address. Using `.local` lets plain HTTP
  open without a warning (Chrome 154's ask-before-HTTP exempts non-unique names like `.local`,
  while a public domain over HTTP warns) and avoids TLS certificates that expire offline. Limits:
  Android before 12 cannot resolve `.local`, and announcing mDNS from a container requires host
  networking.
- `local-library-llama` keeps 4 GB of VRAM free for the desktop (`--fit-target 4096`) and unloads
  the model when idle (`--sleep-idle-seconds`). Because `llama-server` applies that margin only on
  startup and a wake reuses the first layout, the app restarts the unit when a question finds the
  model asleep, which takes about as long as a wake.
- Optional open Wi-Fi captive portal (`deploy/portal/`): see [docs/portal.md](docs/portal.md) to
  broadcast an isolated `Local Library` access point that opens `/welcome` as its sign-in page.

### Containers (planned)

A Linux Docker Compose deployment bundling `kiwix-serve`, `kiwix-mcp`, `llama.cpp`, and the app
(NVIDIA via the Container Toolkit, AMD/Intel via Vulkan) is planned; an untested draft lives in
`deploy/container/`.

## Credits

Built on [Nuxt UI](https://ui.nuxt.com) and its chat components, the [AI SDK](https://ai-sdk.dev),
[Kiwix](https://kiwix.org), and [llama.cpp](https://github.com/ggml-org/llama.cpp). The emergency
guides are sections of [MedlinePlus](https://medlineplus.gov) and
[Ready.gov](https://www.ready.gov). The cloud logo was drawn for the project. The icons are
[Lucide](https://lucide.dev) (ISC). The House shelf's note editor is built after the
[Nuxt UI editor template](https://github.com/nuxt-ui-templates/editor) (MIT, © 2025 Nuxt UI Templates).
The reader screenshot shows the Wikipedia article
[Bowline](https://en.wikipedia.org/wiki/Bowline) (CC BY-SA 4.0). The people, notes, and questions
in the screenshots are made up for the demo.

## License

MIT © 2026 Shaun Lastra. See [LICENSE](LICENSE).
