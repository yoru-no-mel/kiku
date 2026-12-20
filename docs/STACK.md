# Kikoeru V2 — framework and technology stack

**Proposed stack:** Nuxt 4, TypeScript and Node.js 24 LTS, with native SQLite and no ORM. V2 runs locally as one application with one dependency installation, one build and one listening port.

See [Features and business rules](FEATURES.md) for the existing product behaviour. This document describes the proposed rewrite, not the setup of the current project.

## Technology choices

| Area | Choice | Purpose |
| --- | --- | --- |
| Application | Nuxt 4 with its built-in Node server (Nitro) | Serve the interface, library operations, media and scan events from one address. |
| Runtime and language | Node.js 24 LTS and TypeScript | Use the same language for browser, server and background work. |
| Interface | Vue 3, Nuxt UI and Tailwind CSS | Build responsive library, player, file browser and administration screens. |
| Rendering | Client-side rendering | Keep the player mounted as pages change. The private catalogue does not need search-engine indexing. |
| Player state | Pinia | Share queue, active track, playback mode and subtitle controls across pages. |
| Storage | `node:sqlite` with parameterized SQL | Keep the catalogue and personal records in a local file without a database service or ORM. |
| Validation | Zod | Validate settings, incoming actions and metadata from external providers. |
| Playback | Native HTML audio and video, Media Session | Play and seek MP3, WAV and FLAC audio and MP4 video. Synchronize lyrics and support system playback controls where available. |
| TXT and image viewer | Browser text decoding and image display | Render plain text with line breaks preserved and display images in the gallery. |
| PDF reader | PDF.js (`pdfjs-dist`) | Render pages inside the app with zoom, page counts and separate controls for changing pages and files. |
| File inspection | FFprobe | Read audio and video duration during local scans. This is a separate executable required on the host or in the image. |
| Metadata | Built-in `fetch` and Cheerio | Retrieve provider data and extract metadata from product pages. |
| Background work | Node.js worker threads | Run scans and heavy synchronous database work away from playback requests. |
| Live updates | Server-Sent Events (SSE) | Stream progress, per-work logs and completion notices. Regular requests start or cancel jobs. |
| Tooling | pnpm; optional Docker image | Manage one dependency tree and deploy one application. |

## Project layout

All folders belong to the same Nuxt project. Only the project root has a package manifest and lockfile.

```text
kikoeru-v2/
├── app/                   Pages, layouts, components and player state
├── server/
│   ├── api/               Library, media, settings and scan actions
│   ├── database/          Connection, SQL queries and numbered migrations
│   ├── services/          Discovery, metadata, covers and streaming
│   └── workers/           Background jobs
├── shared/                Types and validation rules used on both sides
├── public/                Static application assets
├── docs/                  Product and technical documentation
├── data/                  Persistent local state, outside the build output
├── nuxt.config.ts
├── package.json
└── pnpm-lock.yaml
```

## Runtime behaviour

- **Local access:** bind to `127.0.0.1` by default. For Docker, publish the port on the host’s loopback address. Local-only access still allows outbound metadata and cover requests. Local playback should continue when providers are unavailable.
- **Identity:** a single-user setup can use one local profile. If V2 retains multiple accounts, keep personal records keyed by account and work, and enforce administrator permissions on the server.
- **Playback:** mount one audio element above the changing page content. Pinia holds shared controls and queue state. Serve files with byte-range support so seeking does not require downloading the entire track.
- **Scanning:** allow one maintenance job at a time. Keep job state independent of the open page so reconnecting listeners can retrieve a snapshot and resume live updates.
- **Persistence:** keep the database, covers, settings and cache under `data/`. Leave original media in separately configured library folders. Replacing a build must not replace the library or its saved state.

### Media support

Follow the [V2 media requirements](FEATURES.md#v2-media-requirements) for Previous and Next controls. Load PDF.js and its worker only when opening a PDF, and package both with the app for offline reading.

Verify playback and seeking with real MP3, PCM WAV, FLAC and MP4 (H.264/AAC) files on supported browsers. WAV and MP4 can contain different codecs, so file extension alone does not establish playability. If decoding fails, show an explanation and offer a download.

## SQLite without an ORM

The local deployment removes the need for a separate database server. The decision to skip an ORM is about keeping dependencies small and queries explicit. The tradeoff is maintaining SQL migrations and result types directly.

- Use prepared statements for values and an allowlist for selectable sort fields.
- Enable foreign keys on every connection. Use write-ahead logging (WAL) and a busy timeout so reads can continue during scans. SQLite still allows only one writer at a time.
- Keep write transactions short. Fetch metadata and inspect media before opening a transaction.
- Apply numbered migrations in order at startup and record the installed schema version. Test upgrades on a copy of an existing library before adopting V1 data.
- Start with the search rules in [Library and discovery](FEATURES.md#2-library-and-discovery). Consider FTS5 only after testing partial matches and Japanese titles; token-based search can change existing results.

## Development and deployment

These commands describe the intended V2 project once scaffolded.

| Task | Command |
| --- | --- |
| Install dependencies | `pnpm install` |
| Start development | `pnpm dev` |
| Build for production | `pnpm build` |
| Run the production build on a local host | `NITRO_HOST=127.0.0.1 node .output/server/index.mjs` |

Development uses one command for both the interface and server. Production still requires a build, but Nuxt packages both into `.output/`. There is no separate frontend checkout, second installation or manual copy into `dist/`.

For deployment, verify that the production output includes the worker entry points and SQL migrations, and that FFprobe is available. Keep `data/` and the media roots outside `.output/` so upgrades preserve them.
