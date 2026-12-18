# EEMC Airline · Web Check-in

A local, production-shaped **QA automation training playground** for the fictional **EEMC Airline**. It includes a two-screen web check-in flow, an accessible UI, simulated network latency, a versioned REST API protected with **HTTP Basic Auth**, and a **local SQLite database** with migrations and an idempotent passenger seed.

Everything in the application, API payloads, comments, and documentation is in English.

## Quick start

**Requirements:** Node.js 22 or newer (tested on Node 24) and npm.

```bash
npm install
# PowerShell: Copy-Item .env.example .env
cp .env.example .env
npm start
```

Then open **http://localhost:3000**.

- `npm start` automatically creates the SQLite file, applies pending migrations and inserts missing seed passengers. No database server is required.
- All `/api/v1` endpoints require HTTP Basic Auth. Credentials are read from `.env` (`API_BASIC_AUTH_USER` / `API_BASIC_AUTH_PASSWORD`); see [`.env.example`](.env.example) for the local-test-only values.
- Missing `.env` credentials make the server fail fast with an actionable error instead of using a hardcoded fallback.

```powershell
$env:PORT=4000; npm start   # optional port override
```

## Commands

| Command | Purpose |
| --- | --- |
| `npm start` | Migrate/seed SQLite when needed and start the web app + API |
| `npm run dev` | Same server with Node watch mode |
| `npm run db:migrate` | Apply pending SQL migrations |
| `npm run db:seed` | Insert missing seed passengers idempotently |
| `npm run db:reset` | Delete the local SQLite file, recreate the schema and reseed |
| `npm run db:status` | Show database path, migration count, passenger/check-in counts |
| `npm test` | Backend API + database tests with Node's built-in test runner |
| `npm run test:api` | Alias of `npm test` |
| `npm run test:e2e` | Playwright UI + API tests (resets SQLite and starts `npm run start:test`) |
| `npm run start:test` | `db:reset` followed by `npm start` (used by Playwright) |

> Playwright starts its own server with `reuseExistingServer: false`. Stop any manually started `npm start` process before running `npm run test:e2e`.

## Configuration

Configuration is loaded from the environment and the git-ignored `.env` file at the project root. Never commit `.env` or real credentials.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `HOST` | `127.0.0.1` | Bind address; use `0.0.0.0` for LAN access |
| `API_BASIC_AUTH_USER` | none (required) | HTTP Basic Auth username for `/api/v1` |
| `API_BASIC_AUTH_PASSWORD` | none (required) | HTTP Basic Auth password for `/api/v1` |
| `DATABASE_PATH` | `backend/data/eemc-airline.sqlite` | SQLite file path, relative to project root or absolute; `:memory:` supported |
| `SEED_DATABASE` | `true` | Insert missing seed passengers on startup (idempotent) |
| `API_LATENCY_MIN_MS` | `500` | Minimum simulated API delay |
| `API_LATENCY_MAX_MS` | `800` | Maximum simulated API delay |

The values in `.env.example` (`eemc_qa` / `eemc_qa_password`) and in the bundled Postman environment are **local test values only**.

## Authentication

Every `/api/v1` endpoint, including `/api/v1/health`, is protected by HTTP Basic Auth:

- Missing or malformed `Authorization` header → `401 Unauthorized` with error code `AUTHENTICATION_REQUIRED`.
- Invalid username/password → `401 Unauthorized` with error code `INVALID_CREDENTIALS`.
- `401` responses include `WWW-Authenticate: Basic realm="EEMC Airline API", charset="UTF-8"` and the standard error envelope.
- Credentials are compared using SHA-256 digests and `crypto.timingSafeEqual`.
- The static frontend (`/`) stays public; the browser's API calls need credentials.

Where credentials are provided:

- **Postman:** collection-level Basic Auth uses `{{apiUser}}` / `{{apiPassword}}` from the environment.
- **Playwright:** `playwright.config.ts` reads `.env` (`dotenv/config`) and adds Basic Auth to browser requests through `extraHTTPHeaders` / `httpCredentials`.
- **curl:** use `-u "$API_BASIC_AUTH_USER:$API_BASIC_AUTH_PASSWORD"` or `-u eemc_qa:eemc_qa_password` locally.

## SQLite database

- Engine: local SQLite file through [`better-sqlite3`](https://github.com/WiseLibs/better-sqlite3) — no server or service to maintain.
- Default file: `backend/data/eemc-airline.sqlite` (git-ignored).
- Schema migrations: `backend/src/db/migrations/*.sql`, applied once each by `backend/src/db/migrate.js` and tracked in `schema_migrations`.
- Seed: `backend/src/db/seeds/passengers.json` inserted with `INSERT OR IGNORE` by `backend/src/db/seed.js`. Running it repeatedly inserts nothing and never overwrites passenger state changed through the API.
- Access layer: `backend/src/repositories/passenger.repository.js` and `checkin.repository.js` wrap prepared SQL statements; services and controllers never touch SQL directly.

### Tables

| Table | Key columns |
| --- | --- |
| `passengers` | `id` PK, `booking_reference` unique (case-insensitive), `surname`, `full_name`, `flight_number`, `route`, `email`, `checked_in` 0/1, `checked_in_at`, `created_at`, `updated_at` |
| `checkins` | `id` PK, `passenger_id` FK → `passengers(id)` `ON DELETE CASCADE`, `booking_reference`, `seat_row`, `seat_letter`, `seat_label`, `baggage_code`, `frequent_flyer_number`, `confirmation_code` unique, `checked_in_at`, `created_at` |
| `schema_migrations` | `version` PK, `applied_at` |

Migrations also enforce that `checked_in = 1` always has `checked_in_at` and `checked_in = 0` has `NULL`.

### Seeded passengers

| Booking reference | Surname | Passenger | Flight | Route | Email | Initial state |
| --- | --- | --- | --- | --- | --- | --- |
| `REF100` | `Passenger` | Alex Passenger | `EM-402` | BOG - MDE | alex.passenger@eemc.com | Not checked in (`pax-001`) |
| `REF200` | `Gomez` | Laura Gomez | `EM-105` | PEI - BOG | laura.gomez@eemc.com | Checked in (`pax-002`) |
| `REF300` | `Smith` | John Smith | `EM-880` | CLO - CTG | john.smith@eemc.com | Not checked in (`pax-003`) |

Matching stays case-insensitive and trims leading/trailing whitespace; both reference and surname must match the same record.

### Stateful fixtures and reset

Check-in now persists: a successful check-in sets `checked_in = 1`, stores `checked_in_at`, and writes an audit row in `checkins`. After that, searching the same passenger returns `409 PASSENGER_ALREADY_CHECKED_IN` and a repeat check-in is rejected with `409`.

- `REF200` is seeded as already checked in.
- `REF100` and `REF300` start eligible and stay eligible until they are checked in.
- Deleting a passenger is allowed regardless of check-in state and cascades to `checkins`.
- Run `npm run db:reset` to delete the local DB and restore the three seed records to their initial state.
- `npm run db:seed` (also run on startup) only re-inserts missing seed rows; it does not reset existing state. If a seed passenger was deleted, restarting or running `db:seed` inserts it again.

## What is inside

- **Search view** – case-insensitive, trimmed lookup by booking reference + surname.
- **Seat selection & check-in view** – passenger summary, random seat, synchronized row/seat dropdowns, optional baggage, frequent flyer validation, travel-policy accordion, mandatory policy acceptance, and a 60-second inactivity timer.
- **Confirmation modal** – confirmed seat, boarding-pass delivery message, `Accept` action, and a live 5-second auto-return countdown.
- **Versioned API** – `/api/v1` with controllers → services → repositories backed by SQLite, Basic Auth, and consistent success/error envelopes.
- **Simulated latency** – authenticated `/api/v1` responses are delayed by 500–800 ms by default. Unauthorized requests return `401` immediately.
- **Deterministic tests** – Node API/database tests use an isolated in-memory SQLite database; Playwright resets the local DB before each run.

![Check-in flow](docs/screenshots/checkin.png)

See also the [mobile check-in layout](docs/screenshots/checkin-mobile.png).

## API at a glance

All endpoints require Basic Auth and return the standard `{ data, meta }` or `{ error, meta }` envelope.

| Method | Endpoint | Description | Success |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Service, version and SQLite status | `200` |
| `GET` | `/api/v1/bookings/search?bookingReference=REF100&surname=Passenger` | Look up an eligible booking + random seat suggestion | `200` |
| `POST` | `/api/v1/checkin` | Legacy UI check-in: validates seat/baggage/policies, marks passenger checked in and writes an audit row | `201` |
| `GET` | `/api/v1/passengers` | List passengers | `200` |
| `POST` | `/api/v1/passengers` | Create passenger (`checkedIn` optional, default `false`; `checkedIn: true` allowed) | `201` |
| `GET` | `/api/v1/passengers/:id` | Get passenger by id | `200` |
| `POST` | `/api/v1/passengers/:id/check-in` | Mark passenger checked in and set `checkedInAt` | `200` |
| `DELETE` | `/api/v1/passengers/:id` | Delete passenger regardless of check-in state | `200` |

Main error statuses: `400` validation/malformed JSON, `401` missing/invalid Basic Auth, `404` passenger/route not found, `409` duplicate booking reference or already checked in, `413` oversized body, `500` unexpected error.

### Quick API examples

```bash
# Health (401 without credentials)
curl -i "http://localhost:3000/api/v1/health"
curl -i -u eemc_qa:eemc_qa_password "http://localhost:3000/api/v1/health"

# Search eligible booking
curl -i -u eemc_qa:eemc_qa_password \
  "http://localhost:3000/api/v1/bookings/search?bookingReference=REF100&surname=Passenger"

# Create a passenger (not checked in by default)
curl -i -u eemc_qa:eemc_qa_password -X POST "http://localhost:3000/api/v1/passengers" \
  -H "Content-Type: application/json" \
  -d '{"bookingReference":"NEW100","surname":"Doe","fullName":"Jane Doe","flightNumber":"EM-777","route":"BOG - MDE","email":"jane.doe@eemc.com"}'

# Check in by passenger id (use the id returned by POST /passengers)
curl -i -u eemc_qa:eemc_qa_password -X POST "http://localhost:3000/api/v1/passengers/pax-001/check-in"

# Delete a passenger regardless of check-in state
curl -i -u eemc_qa:eemc_qa_password -X DELETE "http://localhost:3000/api/v1/passengers/pax-001"
```

See [`docs/API.md`](docs/API.md) for full payloads/errors and [`docs/REFACTOR-SUMMARY.md`](docs/REFACTOR-SUMMARY.md) for the refactor summary.

## Postman

Import both files from [`postman/`](postman):

- `postman/EEMC-Airline.postman_collection.json` — collection-level Basic Auth (`{{apiUser}}` / `{{apiPassword}}`), folders for Auth, Bookings, Passengers CRUD/check-in and the legacy UI check-in flow, with status/body tests on every request.
- `postman/EEMC-Airline.local.postman_environment.json` — `baseUrl`, `apiUser`, `apiPassword` (local test values, password stored as a Postman secret variable).

Steps:

1. `npm run db:reset && npm start`
2. Import collection + environment in Postman and select **EEMC Airline - Local (QA)**.
3. Run the collection with Collection Runner (requests are ordered and generate unique booking references at runtime).

The environment values must match `.env`. If you change `.env`, update the Postman environment locally too.

## Tests and Playwright verification

```bash
npm test             # Node: backend/tests/api.test.js + backend/tests/database.test.js (in-memory SQLite)
npm run test:e2e     # Playwright: resets DB, starts start:test, runs UI + API tests
```

- `backend/tests/api.test.js` — 22 contract tests: Basic Auth (`401` missing/malformed/invalid, protected health), search rules, stateful check-in and audit persistence, passenger create/get/check-in/delete, duplicate/validation/404/409, cascade delete.
- `backend/tests/database.test.js` — schema/migrations, idempotent seed, seed not overwriting app state, reset and FK cascade.
- `tests/test_01_login_page.spec.ts` / `tests/test_02_check-in_page.spec.ts` — existing UI validations; Playwright supplies Basic Auth headers from `.env`.
- `tests/test_03_api.spec.ts` — Playwright `APIRequestContext` + raw HTTP checks for `401` missing/invalid auth, explicit `Authorization` header, health + SQLite status, create/check-in/delete lifecycle, `400`/`409`, and stateful legacy check-in. See [`docs/REFACTOR-SUMMARY.md`](docs/REFACTOR-SUMMARY.md#verification-with-playwright).

## Project structure

```text
.
├─ backend/
│  ├─ scripts/db.js                # migrate | seed | reset | status CLI
│  ├─ src/
│  │  ├─ app.js                    # Express composition root (DB + auth + services)
│  │  ├─ server.js                 # Single-command entry point
│  │  ├─ config.js                 # Env/.env config, validation paths
│  │  ├─ db/
│  │  │  ├─ database.js            # Open SQLite, pragmas, migrate + seed
│  │  │  ├─ migrate.js             # schema_migrations runner
│  │  │  ├─ seed.js                # Idempotent seed insertion
│  │  │  ├─ migrations/001_create_core_tables.sql
│  │  │  └─ seeds/passengers.json
│  │  ├─ middleware/
│  │  │  ├─ basic-auth.js          # HTTP Basic Auth (timing-safe compare)
│  │  │  ├─ latency.js
│  │  │  ├─ request-context.js
│  │  │  └─ error-handler.js
│  │  ├─ routes/v1/                # Versioned HTTP routes (factories)
│  │  ├─ controllers/              # Request → service mapping (factories)
│  │  ├─ services/                 # Business rules (booking, checkin, passenger)
│  │  ├─ repositories/             # SQLite data access (prepared statements)
│  │  ├─ errors/                   # ApiError + domain errors
│  │  └─ utils/
│  └─ tests/
│     ├─ api.test.js
│     └─ database.test.js
├─ frontend/                       # Native ES modules + modular CSS (no build step)
├─ postman/
│  ├─ EEMC-Airline.postman_collection.json
│  └─ EEMC-Airline.local.postman_environment.json
├─ tests/                          # Playwright UI + API tests
├─ docs/
│  ├─ API.md
│  ├─ ARCHITECTURE.md
│  ├─ QA-GUIDE.md
│  └─ REFACTOR-SUMMARY.md
├─ .env.example
└─ playwright.config.ts
```

## Stopping the server

Press `Ctrl + C` in the terminal running `npm start` or `npm run dev`.

Verify on Windows PowerShell:

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
```

If a terminal was lost, stop only the listening process:

```powershell
$connections = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
$connections | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force }
```

Avoid `Stop-Process -Name node` without checking the PID first; it terminates every Node.js process on the machine.

## Documentation

- [`docs/API.md`](docs/API.md) – endpoints, auth, payloads, validation, error contract.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) – layers, SQLite/migrations, auth, transactions, extension recipes.
- [`docs/QA-GUIDE.md`](docs/QA-GUIDE.md) – E2E/API exercises, selectors, timeout and loading-state tests.
- [`docs/REFACTOR-SUMMARY.md`](docs/REFACTOR-SUMMARY.md) – architecture changes, schema, commands, curl and Playwright verification.
