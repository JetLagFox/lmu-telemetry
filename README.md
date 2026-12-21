# LMU Telemetry

A **free** telemetry analyzer for **Le Mans Ultimate**: racing line, braking, throttle, steering, RPM, gears, tyres, brakes, suspension, energy… point by point, plus lap comparison against your own laps or other drivers'.

> Community project, not affiliated with Motorsport Games, Studio 397, the ACO or the FIA WEC.

![Player view: track map with the real racing line and synchronized telemetry](docs/screenshots/player.png)

<table>
  <tr>
    <td><img src="docs/screenshots/laps.png" alt="Lap selector with sectors and ideal lap" /></td>
    <td><img src="docs/screenshots/records.png" alt="Personal bests by track and class" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Every lap with S1 / S2 / S3, best sectors and ideal lap</sub></td>
    <td align="center"><sub>Personal bests by track and car class</sub></td>
  </tr>
</table>

## Windows app (recommended)

1. Go to **Releases** and download the latest `LMU-Telemetry-Setup-x.y.z.exe` (installer) or `LMU-Telemetry-x.y.z-portable.exe` (no install needed).
2. Open it. The first thing it asks for is the game folders. If Le Mans Ultimate is in the usual Steam location, it finds them on its own:
   - `…\Le Mans Ultimate\UserData\Telemetry`
   - `…\Le Mans Ultimate\UserData\Log`
3. That's it. The app watches those folders and **every new session shows up automatically** as soon as the game finishes writing it. Nothing to upload.

Everything is read from your PC: there is no server and no cloud database. Only a local cache (IndexedDB) is kept so sessions open instantly. You can change the folders at any time under *Folders*.

The executable is not code-signed, so the first time Windows may show "Windows protected your PC": click *More info → Run anyway*.

Languages: English (default), Español, Português (Portugal), Português (Brasil) and Italiano.

## Features

- **Automatic import** (desktop app) or drag & drop of `.duckdb` / `.txt` / `.lmulap` files (web). Files are processed locally with DuckDB-WASM and never leave your computer.
- **Player view**: full-screen track map with your real racing line, a camera that follows the car, and synchronized telemetry charts (speed, throttle, brake, steering, gear, RPM and any other channel). Scroll to zoom the charts like a video-editing timeline; click or drag to move the playhead.
- **Laps and sectors**: automatic lap and sector detection, pit in/out, ideal lap, best sectors highlighted, consistency, top speed, fuel and tyre wear per lap, track-limit excursions (≥3 wheels on grass, dirt or gravel).
- **Personal bests**: best lap, sectors and ideal lap for every track and car class (Hypercar, LMP2, GTE, GT3…), across all your sessions.
- **Full session** (time axis): timeline with every lap, pit stops, off-tracks and log events; playback from 0.25× to 30× (space bar).
- **Data at any point**: HUD (speed, gear, RPM, pedals, steering, G-G) and the value of **every** channel at the playhead, with all four wheels in a grid and search.
- **Comparison**: against other laps from the same session, your other sessions on the same layout, or `.lmulap` files shared by other drivers. Time delta by distance.
- **Car setup** and **log events** (contacts, penalties, damage, game version).

## Files it uses

| Game folder | File | What it provides |
|---|---|---|
| `UserData\Telemetry` | `<Track>_<Session>_<date>.duckdb` | All telemetry (~66 channels at 1–100 Hz + ~40 event series: lap, sector, gear, ABS, pits…), metadata and car setup |
| `UserData\Log` | `trace_YYYY_MM_DD_HH_MM_SS-xx.txt` | Optional: game version, contacts, penalties, damage, best sectors and session changes. Matched to its session automatically by date/time |

Enable telemetry in the game first (Settings → Telemetry).

LMU `.duckdb` format: each channel is a `value` table (or `value1..4` for the four wheels FL/FR/RL/RR), sampled at the rate listed in `channelsList`, starting at the first `GPS Time` value. Events are `(ts, value)` tables.

## Development

```bash
npm install
npm run dev
```

In development, if you copy your own files into `public/__samples/` (git-ignored, and stripped from every build), a button appears to load them all at once.

## Desktop app (Electron)

```bash
npm run desktop       # build and open the app
npm run desktop:dev   # use the dev server (run npm run dev in another terminal)
npm run dist:win      # build release/*.exe (installer and portable; needs Windows or an x86 toolchain)
```

Pushing a `v*` tag (`git tag v0.2.0 && git push origin v0.2.0`) triggers `.github/workflows/release.yml`, which builds the `.exe` files on Windows and attaches them to a GitHub Release.

## Web version (optional)

```bash
npm run build   # outputs dist/
```

`dist/` is a static site (hash routing, relative base) that runs on GitHub Pages, Netlify or Vercel free tiers. The `Web` workflow publishes it to GitHub Pages on demand (Actions → Web → Run workflow).
Note: the DuckDB-WASM engine is a ~36 MB file; Cloudflare Pages caps files at 25 MB, so it won't fit there as is.

## Community (optional, off by default)

Out of the box the app is 100% local, and laps are shared as `.lmulap` files (*Export lap* button). To enable an online lap exchange:

1. Create a free project at [supabase.com](https://supabase.com).
2. Under *Authentication → Sign In / Providers*, enable **Anonymous sign-ins**.
3. Run [`supabase/schema.sql`](supabase/schema.sql) in the *SQL Editor* (`laps` table, `laps` bucket and RLS policies: public read, each user can only publish/delete their own).
4. Copy `.env.example` to `.env` with the project URL and *anon key*, and rebuild.

Only the selected lap is published, resampled every 2 m (~0.5 MB), under the public name the driver chooses. Logs and full files are never uploaded.

## Credits

Car brand logos come from [Simple Icons](https://simpleicons.org) (CC0-1.0) and, for Lexus and Mercedes-Benz, from Wikimedia Commons (public domain). All brand names and logos are trademarks of their respective owners; this project is not affiliated with them or with Le Mans Ultimate.
