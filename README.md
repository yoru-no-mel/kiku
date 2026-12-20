# 聴 Kiku

Kiku is a local audio library for works identified by DLsite RJ codes. It indexes the files you already own, plays them in your browser, and stores your favourites, reviews and listening statuses locally.

## Run Kiku

Install Node.js 24 LTS, pnpm and FFprobe (included with FFmpeg). Then run:

```sh
pnpm install
pnpm dev
```

Open **http://127.0.0.1:5232**. In **Administration**, add an absolute path to a parent folder and save it. Run **Scan local files**. Kiku looks for folder names containing an uppercase RJ code, such as `Audio drama [RJ123456]`. Your original audio stays in place. Turn off **Fetch metadata during scans** for a fully offline scan. Online scans and metadata refreshes automatically use `cookie.txt` in the project root if present. To use a different file, enter its absolute path in scan settings. JSON browser exports, Netscape files, and raw Cookie headers are supported.

For a production build:

```sh
pnpm build
pnpm start
```

Kiku uses a single local profile and binds to loopback by default. Keep it on loopback for that access model. `NITRO_PORT` sets the production port; `KIKU_DATA_DIR` changes where Kiku stores its SQLite catalogue and artwork (default: `data/` in the working directory). Back up that directory separately from the original media.

Browser codec support determines which formats can be played in place. Original files are always available to download when the library path is online.
