# Meridian Health — Hospital Appointment Booking Portal

A production-ready hospital appointment booking frontend built with React, TypeScript, Tailwind CSS, and hardened browser storage persistence (`localStorage` for cross-session filters and doctor/clinic bookmarks; `sessionStorage` for tab-scoped booking drafts).

---

## 1. One-Command Execution

### Local Node.js (Install, Test, Security Check, Build & Preview)
```bash
npm install && npm test && npm run security-check && npm run build && npm run preview
```
Or using the bundled convenience script:
```bash
npm run launch
```
The preview server binds strictly to loopback (`http://127.0.0.1:4173`) with security headers enabled.

### Production Express Server (Least-Privilege Runtime)
```bash
npm install && npm run build && npm run build:server && npm start
```
Binds to `127.0.0.1:3000` by default (configurable via `HOST` / `PORT`).

### Docker Compose (One-Command Containerized Build & Run)
```bash
docker compose up --build
```
Exposes the app exclusively on host loopback `http://127.0.0.1:3000` with a non-root container user (`appuser`), read-only root filesystem, `cap_drop: ALL`, and `no-new-privileges:true`.

---

## 2. Design Notes & Persistence Architecture

### Storage Scope Separation
- **Persistent Preferences (`localStorage`)**:
  - `meridian.hospital.filters.v1`: Stores active directory filters (`searchQuery`, `specialty`, `clinicId`, `visitMode`, `availableTodayOnly`, `bookmarkedOnly`, `sortBy`).
  - `meridian.hospital.bookmarks.v1`: Stores bookmarked specialist IDs (`doctorIds`) and clinic campus IDs (`clinicIds`).
  - Cross-tab updates are synchronized via the browser `storage` event, with incoming payloads re-validated before updating React state.
- **Tab-Scoped Booking Draft (`sessionStorage`)**:
  - `meridian.hospital.bookingDraft.v1`: Stores active slot selection and non-sensitive scheduling contact fields (`doctorId`, `clinicId`, `slotId`, `appointmentDate`, `visitType`, `visitCategory`, `patientName`, `patientEmail`, `patientPhone`, `schedulingNote`, `consentConfirmed`).
  - Opening a second tab keeps an independent booking draft while sharing filters and bookmarks.

### Resilience & Fallback (`SafeStorageAdapter`)
1. **Startup Probe**: On initialization, `SafeStorageAdapter` probes `localStorage` and `sessionStorage` to verify read/write access (detecting `SecurityError` in restricted/private contexts).
2. **Quota & Failure Fallback**: If `setItem` throws `QuotaExceededError` or storage is unavailable, the adapter transparently transitions to an in-memory `Map<string, string>` fallback, records a `StorageDomainError`, and surfaces a dismissible notice banner so booking workflows never crash or lose state in-session.
3. **Corruption Quarantine**: Every read runs `JSON.parse` + strict `schemaVersion` + exact-key allowlist validation. Corrupted or tampered payloads are removed and replaced with safe defaults (`STORAGE_CORRUPTED`).

---

## 3. Report: Trade-offs, Storage Limits, and Next Improvements

### Trade-offs
- **Web Storage vs. Backend Database**: `localStorage` and `sessionStorage` provide zero-latency client-side persistence without requiring login or network round-trips for browsing filters and drafts. The trade-off is that bookmarks and drafts are tied to a single browser profile/device and cannot survive clearing browser site data.
- **Synchronous I/O vs. Asynchronous APIs**: Both Web Storage APIs execute synchronously on the main thread. This is ideal for small JSON payloads (< 2 KB), where serialization + validation completes in microseconds, but unsuitable for large datasets.
- **Strict Data Minimization**: Excluding clinical/PHI fields from web storage protects patient privacy against shared-machine inspection and XSS, at the cost of deferring clinical intake questionnaires until after authenticated server-side booking handoff.

### Storage Limits
- **Browser Origin Quota**: Most browsers cap `localStorage` and `sessionStorage` at **~5 MiB per origin** (UTF-16 string storage).
- **Configured Application Guardrails**: To keep serialization instantaneous and prevent quota exhaustion, `appConfig` enforces `VITE_MAX_STORAGE_BYTES=32768` (32 KiB per key) and `VITE_MAX_BOOKMARKS=24` by default.
- **Tab Lifecycle**: `sessionStorage` survives soft reloads within a tab, is cloned only on explicit duplicate-tab actions in some browsers, and is purged when the tab closes.

### Next Improvements
1. **IndexedDB for Larger Offline Catalogs**: Move full multi-week slot schedules and clinic maps to IndexedDB (async, larger quota) while keeping lightweight filter/draft pointers in Web Storage.
2. **BroadcastChannel Cross-Tab Sync**: Add `BroadcastChannel` notifications to coordinate bookmark updates cleanly without relying solely on `window` `storage` events.
3. **Authenticated EHR / FHIR Integration**: Pair the client booking draft with an OIDC/PKCE-authenticated backend endpoint (`POST /api/appointments`) backed by server-side rate limiting, FHIR R4 slot locking, and encrypted database persistence for clinical intake.

---

## 4. Security Notes & Controls

1. **Zero Hardcoded Secrets & Build-Time Env Guard**:
   - All client-exposed settings use non-secret `VITE_*` variables documented in `.env.example`.
   - `assertNoSecretViteEnvKeys()` (runtime) and `npm run security-check` (build/CI) reject any `VITE_*` variable containing secret-like names (`SECRET`, `API_KEY`, `PRIVATE_KEY`, `TOKEN`, `PASSWORD`, `CREDENTIAL`, `AUTH_KEY`) and scan source + built `dist/` bundles for credential patterns or unsafe DOM sinks (`dangerouslySetInnerHTML`, `innerHTML`, `eval`, `document.write`).
2. **Strict Input & Stored-State Sanitization**:
   - `stripControlAndCrlf()` removes ASCII control bytes (`0x00–0x1F`, `0x7F`) and normalizes `\r`/`\n`/`\t` to single spaces.
   - `assertNoHtmlAngleBrackets()` rejects `<` and `>` across interactive inputs, stored payloads, and externalized configuration.
   - `assertNoSensitiveStorageKeys()` blocks keys such as `ssn`, `diagnosis`, `prescription`, `mrn`, `insuranceNumber`, `dob`, `password`, and `token` from ever being persisted in Web Storage.
3. **Least-Privilege Runtime & Headers**:
   - `index.html` and `server.ts` enforce Content Security Policy (`default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`, and restrictive `Permissions-Policy`.
   - `server.ts` disables `x-powered-by` and binds to `127.0.0.1` by default.
   - `Dockerfile` runs as non-root `appuser` with pruned production dependencies; `docker-compose.yml` mounts the root filesystem read-only with `ALL` Linux capabilities dropped.
   - `.github/workflows/ci.yml` restricts GitHub token permissions to `contents: read`.

---

## 5. Externalized Configuration (`.env.example`)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `VITE_APP_NAME` | `Meridian Health` | Display wordmark (validated, no `<` `>` or control chars) |
| `VITE_HOSPITAL_SUPPORT_PHONE` | `+1 (800) 555-0194` | Footer patient scheduling desk phone |
| `VITE_MAX_BOOKMARKS` | `24` | Maximum combined doctor + clinic bookmarks (`1–100`) |
| `VITE_MAX_STORAGE_BYTES` | `32768` | Maximum UTF-8 byte size per storage key (`1024–524288`) |
| `VITE_DEFAULT_CLINIC_ID` | `all` | Default campus filter (`all` or valid clinic ID) |
| `VITE_ENABLE_DIAGNOSTICS` | `true` | Enables the in-app Storage & Timing Diagnostics modal |
| `HOST` | `127.0.0.1` | Express server bind address |
| `PORT` | `3000` | Express server port |

Invalid configuration values fail fast with a structured `ConfigurationError`.

---

## 6. Measured Execution Times

All benchmarks and pipeline timings below were measured directly on the repository codebase (`Node v22`, `Vite v8.4.3`, `Vitest v5.1.2`):

### Pipeline & Verification Steps
| Step | Command | Measured Duration | Result |
| :--- | :--- | :---: | :--- |
| TypeScript check | `npm run lint` | `1590.8 ms` | 0 errors |
| Unit & edge-case tests | `npm test` | `4289.2 ms` (`27 ms` test execution) | 10 / 10 passed |
| Production client build | `npm run build` | `1749.7 ms` (`643 ms` Vite bundle) | `527.25 kB` JS (`151.52 kB` gzip) |
| Production server bundle | `npm run build:server` | `454.6 ms` (`7 ms` esbuild) | `1.9 kB` ESM |
| Security & bundle scan | `npm run security-check` | `727.2 ms` (`14.73 ms` file scan) | 19 files scanned, 0 findings |

### Storage Read, Write & Validation Micro-Benchmark (`npm run benchmark`)
Executed 1,000 full round-trip iterations across filters, bookmarks, and booking drafts (**12,000 total measured operations** in **`99.04 ms`** wall clock):

| Operation | Calls | Avg (ms) | Min (ms) | Max (ms) |
| :--- | :---: | :---: | :---: | :---: |
| `read` (`getItem`) | 3,000 | `0.0004 ms` | `0.0002 ms` | `0.0655 ms` |
| `write` (`setItem`) | 3,000 | `0.0005 ms` | `0.0003 ms` | `0.0599 ms` |
| `validate` (JSON parse + schema + security checks) | 6,000 | `0.0130 ms` | `0.0028 ms` | `2.2356 ms` |

Live session timings are also viewable inside the running app via **Privacy & Storage → Storage Diagnostics**.

---

## 7. Automated Tests & CI

- **Test Suite (`tests/persistence.test.ts`, `tests/securityAndConfig.test.ts`)**:
  - Valid `localStorage` filter and doctor/clinic bookmark persistence across simulated reloads
  - Tab-scoped `sessionStorage` booking draft persistence and cross-tab isolation
  - Corrupted JSON, unsupported `schemaVersion`, unexpected keys, and unknown entity IDs recovery
  - `QuotaExceededError` and `SecurityError` fallback to in-memory storage
  - Oversized payload rejection (`STORAGE_PAYLOAD_TOO_LARGE`)
  - Strict submission validation checks
  - CRLF and ASCII control-character stripping
  - HTML angle-bracket (`<` / `>`) injection rejection
  - Sensitive medical/auth key exclusion (`ssn`, `diagnosis`, `token`, `password`, `mrn`)
  - Invalid `VITE_*` configuration and secret-like env variable rejection
- **CI Workflow (`.github/workflows/ci.yml`)**: Runs `npm run lint`, `npm test`, `npm run build`, `npm run security-check`, and `npm run benchmark` automatically on every `push` and `pull_request`.
