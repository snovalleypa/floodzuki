# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Git directives

- **Never commit `docs/`.** It is intentionally gitignored (local-only specs, design notes, etc.). Do not stage or commit files under `docs/`, and never use `git add -f` to bypass the ignore for them.

## Project Overview

Floodzuki is the mobile/web client for the **Floodzilla Gauge Monitoring System**, operated by the Snoqualmie Valley Preservation Alliance (SVPA). It monitors river gauges on the Snoqualmie River and provides flood predictions and alerts. The app runs on iOS, Android, and Web via Expo/React Native.

## Commands

```bash
# Install dependencies
npm install

# Start dev server (requires dev-client build on device)
npm start

# Run on specific platform
npm run ios
npm run android
npm run web

# Export web build
npx expo export

# Serve web build locally
npx serve dist --single

# EAS mobile build (preview profile for both platforms)
eas build --profile preview --platform all

# Publish OTA update
eas update --channel production

# Run tests
npm test

# Lint
npm run lint
npm run lint:fix

# Type check
npx tsc --noEmit
```

Automated checks: `npm test` (Jest 29 via `jest-expo` preset, `@testing-library/react-native` available), `npm run lint` (ESLint flat config with `eslint-config-expo` + prettier, `curly` enforced as error), `npx tsc --noEmit`. For UI changes, also verify manually in the browser or on device.

### Environment variables for local dev

Create a `.env` file or pass inline:

```bash
BUILD_ENV="local" SENTRY_AUTH_TOKEN="" GOOGLE_AUTH_CLIENT_SECRET="" GOOGLE_RECAPTCH_SITE_KEY="" GOOGLE_AUTH_EXPO_ID="" GOOGLE_AUTH_WEB_ID="" GOOGLE_AUTH_IOS_ID="" GOOGLE_AUTH_ANDROID_ID="" GOOGLE_MAPS_IOS_API_KEY="" GOOGLE_MAPS_ANDROID_API_KEY="" GOOGLE_MAPS_WEB_API_KEY="" NAVU_SITE_CODE="" GA_TRACKING_ID="" APPLE_APP_ID="" GOOGLE_PLAY_PACKAGE="" npx expo start
```

`MAP_TILER_KEY` (web) and `MAP_TILER_KEY_NATIVE` (iOS/Android) enable the Map-tab satellite layer; without them the Map/Satellite toggle is hidden. They are two distinct keys with different MapTiler Cloud restrictions — see [Satellite base layer (MapTiler) — why there are two keys](#satellite-base-layer-maptiler--why-there-are-two-keys) under Maps.

Google Auth only works in the browser via secure tunnel:

```bash
EXPO_TUNNEL_SUBDOMAIN="floodzuki" npx expo start --tunnel --web
```

## Architecture

### Tech stack

- **Expo SDK 55** with **React Native 0.83** and new architecture enabled (`newArchEnabled: true`)
- **Expo Router** (file-based routing under `app/`)
- **MobX State Tree** for global state management
- **apisauce** for HTTP requests
- **NativeWind** (Tailwind CSS for React Native) + custom design system in `src/common-ui/`
- **MapLibre** for maps (platform-split: `@maplibre/maplibre-react-native` on mobile, `@vis.gl/react-maplibre` on web)
- **Highcharts** (web) and **Victory Native** (mobile) for charts — the chart components are split by platform
- **i18n-js** for localization with `dayjs` for date/time

### TypeScript conventions

- For closed sets of string values, prefer **string enums** (`enum Severity { None = "none", ... }`) over string-literal union types (`type Severity = "none" | ...`). Enables `Severity.None` comparisons and a single source of truth across stores, components, and tests.

### Directory structure

```
app/                    # Expo Router screens (file-based routing)
  _layout.tsx           # Root layout — providers, fonts, splash screen, ROUTES enum
  (root)/               # Main tab group
    _layout.tsx         # Tab bar (gage, forecast, user tabs)
    gage/               # Gauge list and detail screens
    forecast/           # Forecast screens
    user/               # Auth, profile, alerts, settings screens

src/
  models/               # MobX State Tree stores
    RootStore.ts        # Root store composing all sub-stores
    Gage.ts             # Gauge data store
    GageReading.ts      # Reading/chart data store
    Forecasts.ts        # Forecast data store
    Region.ts           # Region metadata store
    LocationInfo.ts     # Location metadata store
    AuthSession.ts      # Auth token/session store
    helpers/            # useStores hook, store persistence
  services/
    api.ts              # Singleton Api class (apisauce) — all backend calls
    apiProblem.ts       # API error normalization
    expoUpdates.ts      # OTA update logic
    pushNotifications.ts
  components/           # App-specific components (charts, maps, cards)
  common-ui/            # Design system (platform-agnostic)
    components/         # Button, Text, Card, Icon, Screen, Conditional, Common (Row/Cell/Spacer)
    constants/          # Colors, Spacing, Typography
    contexts/           # AssetsContext, DatePickerContext, GoogleAuthContext, LocaleContext
    utils/              # responsive helpers, color utilities
  config/
    config.base.ts      # All API endpoints, base URLs, timing constants
    config.dev.ts       # Dev overrides
    config.prod.ts      # Prod overrides
    config.ts           # Merges base + dev/prod based on __DEV__
  i18n/                 # Translation strings
  utils/                # sentry, misc helpers
```

### Path aliases (tsconfig.json)

| Alias           | Path               |
| --------------- | ------------------ |
| `@models/*`     | `src/models/*`     |
| `@services/*`   | `src/services/*`   |
| `@components/*` | `src/components/*` |
| `@common-ui/*`  | `src/common-ui/*`  |
| `@config/*`     | `src/config/*`     |
| `@i18n/*`       | `src/i18n/*`       |
| `@utils/*`      | `src/utils/*`      |

### State management pattern

The single `RootStore` (MST) is initialized once and provided via a `useStores()` hook (from `@models/helpers/useStores`). Each sub-store has a `fetchData()` action. `RootStore.fetchMainData()` orchestrates the initial data load sequence: region → location info → gages → forecasts.

The `authSessionStore` stores the JWT and manages login/logout; the API singleton (`@services/api`) handles auth headers by calling `api.setHeader()` / `api.removeHeader()`.

**Persistence is split into two AsyncStorage keys** ([storageKeys.ts](src/models/helpers/storageKeys.ts), [setupRootStore.ts](src/models/helpers/setupRootStore.ts)):

- `store-user-v1` — `authSessionStore` + `showHiddenOffline`. Survives upgrades, so a shape change here needs a migration (bump the key and read the old one, like the `root-v3`/`root-v2` migration in `loadUserState`).
- `store-cache-<app version>-<OTA update id>` — everything else (gauges, readings, forecasts, region). Discarded automatically on every release, so it never needs backward compatibility. Don't bump anything by hand.

New root-level state that users would miss after an upgrade (a preference, not fetched data) belongs in the user bucket: add it to `splitSnapshot`. Keys are `store-`-prefixed because on web AsyncStorage is the origin's shared localStorage and stale-key cleanup must only touch keys it owns.

### API layer

`src/services/api.ts` exports a singleton `api` instance. The `Api` class has two base URLs — `Config.BASE_URL` (floodzilla.com) and `Config.READING_BASE_URL` (Azure reading service) — and switches between them per call. All responses go through `getGeneralApiProblem()` for normalized error handling.

### Flood-prediction constants (remote)

The regression-derived constants that drive the flood-probability cards (per-gauge slope/intercept and p50/p90/p99 distributions) are **not bundled with the app**. `src/services/floodPrediction/constantsSource.ts` loads the last known-good copy from AsyncStorage (key `flood-prediction-constants-v1`), then refreshes from `https://floodzilla.com/files/prediction/flood-prediction-constants-region-{regionId}.json`. Loading is kicked off non-blocking (`void loadFloodPredictionConstants(...)`) from `RootStore.fetchMainData`, so a slow or down host never delays boot; it degrades to the flood-probability cards simply being absent for gauges without validated constants — there is no bundled fallback. The data is validated defensively on the way in (dropping a gauge rather than risking a `NaN%` or false-high reading) and held in a module-level mobx `observable.box` outside MST, so it never enters the persisted snapshot. The file is generated upstream by `notebooks/svpa-forecast-regression.ipynb` and must not be hand-edited; the only in-repo copy is the test fixture at `src/services/floodPrediction/__tests__/fixtures/floodPredictionConstants.json`.

The USGS rating tables (flow → stage) the probabilities depend on are loaded in `floodPredictionService.ts` from, in order: the floodzilla.com mirror (`Config.RATING_TABLE_MIRROR_BASE_URL` + `<site_no>.txt`, same "exsa" text as USGS), USGS directly via the Water Data STAC file endpoint (`Config.USGS_RATING_TABLE_BASE_URL` + `USGS.<site_no>.exsa.rdb`), then the last good copy in AsyncStorage (`flood-prediction-rating-v1-<site_no>`). The STAC endpoint is CORS-open with no API key and no WAF bot challenge (it replaced `nwisweb/get_ratings`, which USGS retired and now 403s); the mirror still goes first for resilience against USGS rate limits and outages, and is refreshed from that endpoint in the svpa-static-files repo. A table that fails to load or parse must reject, never compute: an empty table makes every height NaN, which `heightToProbability` reads as the 0.9 clamp (a false ">90%"). The NOAA map-quantiles payload is validated the same way (`parseMapQuantiles` returns null unless both the 5- and 10-day windows have finite flows matching the exceedance quantiles — a 2xx error body or null flows otherwise reads as a false "Low"), and `computeFloodProbability` throws on any non-finite stage or curve height rather than letting it fall through a clamp. Failed gauges show "—" on the Forecast flood cards (`isFloodForecastUnavailable`), with a one-line "temporarily unavailable" card footer when any row failed; the gauge-details card shows the same as a "—" row with the note instead of hiding the row. With no forecast (loading or failed), `combineFloodChance` shows the current-reading ("observed") chance only when it is Medium+ (>30%): a Low current reading is just a lower bound and can't vouch for the days-out chance.

### Dev mode: flood replay (`src/services/mockReplay/`)

A developer tool to replay historical river data as if it were happening live, for building/debugging flood + forecast features out of season. Activate by URL param: `?mock=<scenarioId>` for a named scenario, or `?mock=<YYYY-MM-DDTHH:mm:ss>` (full ISO, gauge tz) to spin up an ad-hoc scenario anchored at that datetime with the default forecast knobs in `DEFAULT_AD_HOC_SCENARIO` (`?mock=reset` clears; persists 24h, all builds). Named scenarios (`mockNow` + forecast age + deviation) and the `resolveScenario` token resolver live in `src/services/mockReplay/scenarios.ts`.

- **How it works:** the engine preloads real history once at boot (`RootStore.fetchMainData`), captures a fixed `delta = realNow − mockNow`, and **time-shifts** readings forward so `mockNow` appears live now (it does NOT mock the global clock — existing `dayjs()`/charts/"today" logic work unchanged). Refresh advances the clock; a full reload restarts at `mockNow`.
- **Interception seam:** `mockReplayEngine.isActive()` branches inside `api.ts` for the live data calls (`getStatusAndRecentReadings`, `getGageReadings` when `includePredictions`, `getReadings`/`getForecasts` v2) and `floodPrediction/floodPredictionService.ts` (`fetchMapQuantiles`) for bands. Historical date-range / flood-event fetches (`includePredictions===false`) pass through to real data.
- **When adding a data-driven feature:** verify it under a replay scenario, and if it reads a new field/shape from the data API, add it to the matching `engine.ts` `build*` function (the engine reconstructs each store's response shape). Gotchas the engine already handles: recent readings are **newest-first**; V2 `ReadingModel.waterHeights` is a strict `number[]` (the flow-only "sum of forks" metagage has no stage → coerce to 0); the metagage's slash id (`A/B/C`) must stay intact (split gageIds on `,` only) and its series is the **sum** of component forks' discharge; `getGageReadings` `predictions` is a 6h/15-min trend nowcast (not the 10-day forecast). Pure logic is unit-tested under `src/services/mockReplay/__tests__/` with `TZ=UTC`.

### Platform-split components

Several components have native/web variants:

- `GageMap.tsx` (router) → `MapLibreMobileGageMap.tsx` / `MapLibreWebGageMap.tsx`
- `ForecastChart.tsx` / `ForecastChartNative.tsx`
- `GageDetailsChart.tsx` / `GageDetailsChartNative.tsx`

Check `src/common-ui/utils/responsive.ts` for the `isWeb` flag used to branch rendering.

### Routes

All routes are defined as the `ROUTES` enum in `app/_layout.tsx`. The three main tabs are **Gages** (`/gage`), **Forecast** (`/forecast`), and **User** (`/user`). Use the `ROUTES` enum rather than hardcoded strings when navigating.

### Localization

All user-visible strings go through the `useLocale()` hook (`t("key")`). Translation files live in `src/i18n/`. `LocaleContext.tsx` wraps the app at the root level.

### Maps

Maps use MapLibre with tile URLs from `Config.DEFAULT_MAP_TILE_BASE_URL`. The `MAP_TILE_URL_BASE` env var overrides the tile source at build time (exposed via `app.config.ts` extra). Maps are not supported in standalone dev builds — only Expo Go and browser.

#### maplibre-gl 6 on web: worker file and `import.meta`

`maplibre-gl` 6 ships ESM-only and spawns its web worker from a URL derived from `import.meta.url`. Two things make that work under Metro, and both must stay in place:

- `babel.config.js` enables `unstable_transformImportMeta` for **web only**. Metro serves lazily loaded modules as classic scripts, where a bare `import.meta` is a `SyntaxError`, so without it the map silently never mounts (no console error, no `.maplibregl-map` element).
- `tools/copy-maplibre-worker.js` (run from `postinstall`) copies `maplibre-gl-worker.mjs` into `public/` so it is served from our origin, and [MapLibreWebGageMap.tsx](src/components/MapLibreWebGageMap.tsx) calls `setWorkerUrl()` with that path. The copy is gitignored; never commit or hand-edit it. (`scripts/` is gitignored in this repo, which is why the helper lives in `tools/`.)

Jest cannot load the ESM-only package, so `maplibre-gl` is mapped to `__mocks__/maplibre-gl.js`. The shared layer-prop objects (`roadClosures.ts`, `townLabels.ts`, …) use `satisfies` rather than a type annotation so they stay assignable to both the web and native `<Layer>` even when the two map libraries pin different `/maplibre-gl-style-spec` versions.

The map _style_ (layer colors, label sizes, zoom rules) is normally fetched from `https://floodzilla.com/maps/{regionId}/webstyles`. To iterate locally on the style JSON, set `MAP_STYLE_LOCAL=1` — the app will use the checked-in copy at `src/components/mapStyles/floodzilla-webstyles.json` instead. Save the file and reload to see changes. Hand the file off to the backend developer to deploy (same content goes into both the `WebStyles` and `MobileStyles` DB records).

#### Satellite base layer (MapTiler) — why there are two keys

The Map tab has a Map/Satellite toggle ([MapBaseLayerToggle.tsx](src/components/MapBaseLayerToggle.tsx)). "Satellite" swaps the basemap to MapTiler's hybrid style (`Config.MAPTILER_HYBRID_STYLE_URL` + `?key=`). The key selection lives in [mapTilerStyle.ts](src/components/mapTilerStyle.ts) (`getMapTilerKey()`), which picks **one of two keys by platform** — there is no cross-platform fallback (each key 403s on the other platform):

- **Web → `MAP_TILER_KEY`** (exposed as `extra.mapTilerKey`). Restricted in MapTiler Cloud by **allowed domains/referrers** (`localhost`, `floodzilla.com`, …). This works because browsers automatically send a `Referer` header that MapTiler can check.
- **Native (iOS/Android) → `MAP_TILER_KEY_NATIVE`** (exposed as `extra.mapTilerKeyNative`). Native HTTP requests **cannot send a `Referer`**, so a domain-restricted key always 403s on device. Instead this key is restricted in MapTiler Cloud by an **allowed User-Agent substring** (case-sensitive). [MapLibreMobileGageMap.tsx](src/components/MapLibreMobileGageMap.tsx) registers a `TransformRequestManager` header that tags only `api.maptiler.com` requests with `User-Agent: FloodzillaApp/1.0`; the dashboard substring is `FloodzillaApp`. If you change `MAPTILER_USER_AGENT` in that file, update the dashboard to match.

So: two keys because MapTiler can only restrict browser traffic by domain and native traffic by User-Agent — a single key can't be locked down for both. A platform whose key is unset simply hides the toggle (`isSatelliteAvailable()`), it doesn't fall back to the other key. MapTiler reference: <https://docs.maptiler.com/guides/maps-apis/maps-platform/how-to-protect-your-map-key/>.

### OTA Updates

The app uses `expo-updates` with channel `production`. OTA updates are published with `eas update --channel production`. All environment variables must be passed at update time since EAS secrets are not available locally.

### Timezone and time display

**The gauge's timezone is the only timezone that matters anywhere in the app.** The user's device timezone is irrelevant — it must never influence what's displayed, what's interpreted from user input, what's sent to the API, or what's compared against. Readings and forecasts represent physical events at a specific location on Earth (the Snoqualmie Valley), and dates and times the user picks or types are questions _about_ that location.

The mental model: if a user asks for the time of sunrise in Cairo on May 30, the answer is in Cairo's timezone regardless of where the asker is sitting. "May 30" means May 30 in Cairo, not May 30 in the asker's tz. Same here — "March 1 to March 7" means those calendar days in the gauge's tz, the chart's "today" means today in the gauge's tz, and a time like "8:00 AM" means 8 AM at the gauge.

This applies in three directions:

- **Display (out):** every formatted timestamp must be rendered in gauge tz. Use the utility functions in `src/utils/useTimeFormat.ts` (`formatDateTime`, `formatReadingTime`) — they already follow this pattern. Get the timezone via `rootStore.getTimezone()` (from `@models/helpers/useStores`), which returns the region timezone from the API (e.g. `"America/Los_Angeles"`) with a Pacific fallback. Use `dayjs(timestamp).tz(tz)` to convert a UTC or offset-aware string to the location timezone. Do **not** use `dayjs.tz(timestamp)` (the static form) — it does not convert UTC strings correctly; it displays the raw UTC value instead of converting it.
- **User input (in):** dates and times the user picks, types, or selects must be interpreted as gauge tz, not device tz. A user picking "May 15" on a native date picker is asking for May 15 _at the gauge_, even if their phone is in another timezone. URL params (`from=2026-05-01`), date pickers, range shortcuts, and "today" comparisons must all be evaluated in gauge tz. See [SingleDatePickerNative.tsx](src/common-ui/components/SingleDatePickerNative.tsx) for the pattern: extract the device-tz calendar components from the OS-emitted Date, then rebuild as gauge-tz midnight.
- **Construction:** when building a Dayjs from a date string in code (in components, stores, tests), construct it in gauge tz from the start: `localDayJs.tz("2026-05-01", "YYYY-MM-DD", timezone)`. A bare `dayjs("2026-05-01")` is midnight in the _system_ tz and will silently produce the wrong day when system tz != gauge tz.

**Testing:** the Jest suite runs with `TZ=UTC` so any code that silently relies on system tz matching gauge tz will fail in tests. When writing tz-sensitive tests, never construct dates with bare `dayjs(string)` or `new Date(string)` — always specify the tz explicitly.

### Localization

All user-visible strings go through the `useLocale()` hook (`t("key")`). Translation files live in `src/i18n/`. `LocaleContext.tsx` wraps the app at the root level.

- +**Spanish (`es.ts`) conventions** — see [docs/spanish-translation-review.md](docs/spanish-translation-review.md) for the full review and rationale:
  +- Audience is the local Latino community (predominantly Mexican-origin) → use **Latin American Spanish, informal `tú` register**. Avoid peninsular forms (`vale`, `vosotros`) and `usted` imperatives. Don't mix registers within a screen.
  +- For hydrology, river flow/discharge is **`caudal`**, not `descarga` (which means "download" in everyday Spanish) or `flujo` (flow).
  +- For OS-style labels (login, about, settings), match Apple/Google Spanish localizations (e.g. `Iniciar sesión`, `Acerca de`).
  +- Spanish requires paired punctuation: `¡...!` and `¿...?` — both marks, not just the closing one.
  +- UI labels omit leading definite articles (`Medidor río arriba`, not `El medidor río arriba`).
