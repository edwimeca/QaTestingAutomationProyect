# Refactor Summary

This document summarizes the upgrade from the in-memory, unauthenticated training build to a persistent SQLite-backed API protected with HTTP Basic Auth.

## 1. Architecture applied

### Before

- Frozen in-memory passenger array in `backend/src/data/passengers.js`.
- In-memory check-in audit array; check-in never changed `checkedIn` (infinite repeatability).
- No API authentication.
- API only exposed health, booking search and legacy check-in.

### After

```text
backend/src/
├─ config.js                 # dotenv/.env loading, auth + DB path + latency config
├─ app.js                    # composition root: auth → latency → JSON → v1 routes
├─ server.js                 # starts server, closes SQLite on shutdown/error
├─ db/
│  ├─ database.js            # open SQLite, foreign_keys/WAL pragmas, migrate + seed
│  ├─ migrate.js             # schema_migrations runner, transactional migrations
│  ├─ seed.js                # INSERT OR IGNORE idempotent passenger seed
│  ├─ migrations/001_create_core_tables.sql
│  └─ seeds/passengers.json
├─ middleware/basic-auth.js  # HTTP Basic Auth, timing-safe hash comparison
├─ repositories/
│  ├─ passenger.repository.js  # prepared statements + camelCase mapping
│  └─ checkin.repository.js    # check-in audit rows + cascade behavior
├─ services/
│  ├─ booking.service.js     # search + eligibility rules
│  ├─ checkin.service.js     # legacy UI check-in transaction
│  └─ passenger.service.js   # create/list/get/check-in/delete + validation
├─ controllers/              # thin request → service handlers (factories)
├─ routes/v1/                # route factories wired with services
├─ errors/domain-errors.js   # shared domain error definitions
└─ utils/passenger-view.js   # API-safe passenger response shape

backend/scripts/db.js        # migrate | seed | reset | status
postman/                     # collection + local environment (Basic Auth + status tests)
tests/test_03_api.spec.ts    # Playwright API verification
```

Key decisions:

- **Basic Auth** middleware is mounted on `/api/v1` before latency and JSON parsing. Credentials are read only from `API_BASIC_AUTH_USER` / `API_BASIC_AUTH_PASSWORD` (`.env`, git-ignored); startup fails if missing. Username and password are hashed with SHA-256 and compared using `crypto.timingSafeEqual`.
- **SQLite** via `better-sqlite3` (local file, no DB server). `openDatabase()` ensures the directory, applies pending migrations once (tracked in `schema_migrations`) and runs the idempotent seed.
- **Repositories** encapsulate SQL with prepared statements. Services receive repositories via factories; `createApp()` wires everything and tests inject `databasePath: ':memory:'`, test credentials and zero latency.
- **Transactions**: `POST /api/v1/checkin` atomically marks the passenger checked in (`WHERE checked_in = 0`) and inserts the `checkins` audit row through a `better-sqlite3` transaction. `POST /api/v1/passengers/:id/check-in` uses the same atomic update.
- **Seed**: `backend/src/db/seeds/passengers.json` holds the three original passengers; `INSERT OR IGNORE` makes repeated `db:seed`/startup runs safe and prevents overwriting state changed through the API.
- **Statefulness**: check-in persists `checked_in = 1` and `checked_in_at`; repeated search/check-in returns `409`. Deletion works for both checked-in and not-checked-in passengers and cascades to `checkins`. `npm run db:reset` restores the initial fixtures.
- **Frontend** only changed copy that claimed infinite repeatability; API client, views, selectors and timers are unchanged.
- **Secrets**: `.env` is git-ignored; only `.env.example` with clearly labeled local test values is committed. Postman environment stores the same local test values (password as a Postman secret variable).

## 2. Database schema

Migration file: `backend/src/db/migrations/001_create_core_tables.sql`

```sql
CREATE TABLE passengers (
  id TEXT PRIMARY KEY,
  booking_reference TEXT NOT NULL COLLATE NOCASE UNIQUE,
  surname TEXT NOT NULL COLLATE NOCASE,
  full_name TEXT NOT NULL,
  flight_number TEXT NOT NULL,
  route TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE,
  checked_in INTEGER NOT NULL DEFAULT 0 CHECK (checked_in IN (0, 1)),
  checked_in_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    (checked_in = 1 AND checked_in_at IS NOT NULL)
    OR (checked_in = 0 AND checked_in_at IS NULL)
  )
);

CREATE TABLE checkins (
  id TEXT PRIMARY KEY,
  passenger_id TEXT NOT NULL REFERENCES passengers(id) ON DELETE CASCADE,
  booking_reference TEXT NOT NULL COLLATE NOCASE,
  seat_row INTEGER NOT NULL CHECK (seat_row BETWEEN 1 AND 9),
  seat_letter TEXT NOT NULL CHECK (seat_letter IN ('A', 'B', 'C')),
  seat_label TEXT NOT NULL,
  baggage_code TEXT NOT NULL,
  frequent_flyer_number TEXT,
  confirmation_code TEXT NOT NULL UNIQUE,
  checked_in_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_checkins_passenger_id ON checkins(passenger_id);
CREATE INDEX idx_checkins_booking_reference ON checkins(booking_reference);
CREATE INDEX idx_passengers_booking_reference ON passengers(booking_reference);
```

Plus `schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)`.

Seed rows: `pax-001` / `REF100` (not checked in), `pax-002` / `REF200` (checked in, timestamp `2026-01-10T08:00:00.000Z`), `pax-003` / `REF300` (not checked in).

## 3. Endpoints after refactor

| Method | Endpoint | Status | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | `200` / `401` | Includes `database: { status, engine }`; protected |
| `GET` | `/api/v1/bookings/search?bookingReference=&surname=` | `200`/`400`/`404`/`409` | Stateful eligibility; returns `seatAssignment` |
| `POST` | `/api/v1/checkin` | `201`/`400`/`404`/`409` | Legacy UI flow; persists check-in + audit + timestamp |
| `GET` | `/api/v1/passengers` | `200` | List passengers |
| `POST` | `/api/v1/passengers` | `201`/`400`/`409` | `checkedIn` optional (default `false`); `true` records timestamp; duplicate PNR → `409` |
| `GET` | `/api/v1/passengers/:id` | `200`/`404` | Get by id |
| `POST` | `/api/v1/passengers/:id/check-in` | `200`/`404`/`409` | Marks checked in, stores `checkedInAt` |
| `DELETE` | `/api/v1/passengers/:id` | `200`/`404` | Deletes regardless of check-in state; cascades audit rows |

All `/api/v1` endpoints require Basic Auth and return `401` (`AUTHENTICATION_REQUIRED` for missing/malformed header, `INVALID_CREDENTIALS` for wrong credentials) with `WWW-Authenticate`.

## 4. Install and run commands

```bash
npm install
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
npm start                     # http://localhost:3000 (auto-migrates + seeds SQLite)

npm run db:migrate            # apply pending migrations
npm run db:seed               # idempotent seed
npm run db:reset              # delete local DB + recreate schema + reseed
npm run db:status             # show path, migrations, passenger/check-in counts
npm test                      # backend API + DB tests (27 tests, in-memory SQLite)
npm run test:e2e              # Playwright: resets DB, starts server, 15 tests
```

`npm run test:e2e` runs `npm run start:test` (`db:reset && node backend/src/server.js`) and expects no manually running server on the configured port (`reuseExistingServer: false`).

## 5. curl examples

The local test credentials from `.env.example` are used below; replace them if your `.env` differs.

```bash
BASE="http://localhost:3000/api/v1"
AUTH="eemc_qa:eemc_qa_password"

# 401 without credentials
curl -i "$BASE/health"

# 200 with Basic Auth
curl -i -u "$AUTH" "$BASE/health"

# 409 seeded already-checked-in passenger
curl -i -u "$AUTH" "$BASE/bookings/search?bookingReference=REF200&surname=Gomez"

# 201 create passenger (not checked in by default)
curl -i -u "$AUTH" -X POST "$BASE/passengers" \
  -H "Content-Type: application/json" \
  -d '{"bookingReference":"NEW100","surname":"Doe","fullName":"Jane Doe","flightNumber":"EM-777","route":"BOG - MDE","email":"jane.doe@eemc.com"}'

# 201 create passenger already checked in
curl -i -u "$AUTH" -X POST "$BASE/passengers" \
  -H "Content-Type: application/json" \
  -d '{"bookingReference":"NEW200","surname":"Roe","fullName":"Jane Roe","flightNumber":"EM-778","route":"BOG - MDE","email":"jane.roe@eemc.com","checkedIn":true}'

# 200 check in by id (use the id returned above or a seeded id like pax-001)
curl -i -u "$AUTH" -X POST "$BASE/passengers/pax-001/check-in"

# 200 delete checked-in or not-checked-in passenger
curl -i -u "$AUTH" -X DELETE "$BASE/passengers/pax-001"

# 201 legacy UI flow on a fresh/reset database
curl -i -u "$AUTH" -X POST "$BASE/checkin" \
  -H "Content-Type: application/json" \
  -d '{"bookingReference":"REF100","surname":"Passenger","seat":{"row":4,"letter":"B"},"baggage":"cabin-bag-10kg","acceptedPolicies":true}'
```

## 6. Postman

- `postman/EEMC-Airline.postman_collection.json` — collection-level Basic Auth (`{{apiUser}}` / `{{apiPassword}}`), folders:
  1. Health & Auth (200 authenticated, 401 no credentials, 401 invalid credentials)
  2. Bookings (200 eligible, 404 not found, 409 already checked in, 400 missing params)
  3. Passengers (list, create default, get, check-in by id, repeat 409, delete checked-in, get deleted 404, create/delete not-checked-in, create directly checked-in, duplicate 409, missing fields 400, unknown check-in/delete 404)
  4. Legacy UI check-in flow (create unique passenger, search, POST check-in 201, search again 409, delete checked-in 200)
- `postman/EEMC-Airline.local.postman_environment.json` — `baseUrl`, `apiUser`, `apiPassword` (secret variable) matching `.env.example`.

Run: `npm run db:reset`, `npm start`, then import both files in Postman, select **EEMC Airline - Local (QA)** and use Collection Runner. The collection generates unique booking references at runtime and leaves seed state unchanged (except no seed mutations).

## 7. Verification with Playwright

`playwright.config.ts`:

- Imports `dotenv/config` and reads `API_BASIC_AUTH_USER` / `API_BASIC_AUTH_PASSWORD` from `.env`; throws with instructions if missing.
- Adds `Authorization: Basic ...` to browser context requests via `extraHTTPHeaders` and configures `httpCredentials`.
- Uses `webServer.command = 'npm run start:test'` to reset the SQLite file and start the server before tests; `webServer.url` is the public `/` because `/api/v1/health` is protected.

Run:

```bash
npm run test:e2e
```

Coverage:

- Existing UI tests (`tests/test_01_login_page.spec.ts`, `tests/test_02_check-in_page.spec.ts`) pass with Basic Auth injected by Playwright and a fresh DB each run.
- `tests/test_03_api.spec.ts`:
  - `401 AUTHENTICATION_REQUIRED` with a plain HTTP request without credentials;
  - `401 INVALID_CREDENTIALS` with wrong Basic Auth header in an isolated `APIRequestContext`;
  - explicit `Authorization` header accepted and health reports `{ status: 'ok', engine: 'sqlite' }`;
  - create passenger → get → check-in by id → repeat 409 → delete 200 → get 404;
  - create directly `checkedIn: true` and delete not-checked-in passenger;
  - validation `400` and duplicate PNR `409`;
  - stateful legacy search → POST `/checkin` 201 → search 409, seeded REF200 409, delete 200.

Example standalone API verification with Playwright request context:

```ts
import { request } from 'playwright';

const context = await request.newContext({
  baseURL: 'http://127.0.0.1:3000',
  httpCredentials: {
    username: process.env.API_BASIC_AUTH_USER!,
    password: process.env.API_BASIC_AUTH_PASSWORD!,
  },
});

const created = await context.post('/api/v1/passengers', {
  data: {
    bookingReference: 'DEMO01',
    surname: 'Demo',
    fullName: 'Demo Passenger',
    flightNumber: 'EM-999',
    route: 'BOG - MDE',
    email: 'demo.passenger@eemc.com',
  },
});
console.log('create status:', created.status()); // 201
const { data } = await created.json();
const id = data.passenger.id;

const checkedIn = await context.post(`/api/v1/passengers/${id}/check-in`);
console.log('check-in status:', checkedIn.status()); // 200

const deleted = await context.delete(`/api/v1/passengers/${id}`);
console.log('delete status:', deleted.status()); // 200
await context.dispose();
```

Alternatively use `curl` or the Postman collection described above. Expected verification results on a fresh checkout with `.env` copied from `.env.example`: `npm test` → 27 passing; `npm run test:e2e` → 15 passing.
