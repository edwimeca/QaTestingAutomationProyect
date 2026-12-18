# Architecture

## Goals

EEMC Airline Web Check-in is a training application structured like a small production system:

- a versioned API protected by HTTP Basic Auth;
- a SQLite persistence layer behind repositories, with automatic migrations and an idempotent seed;
- clear layers with dependency injection from a single composition root;
- an API client with a single error model;
- feature-oriented frontend modules and a view registry;
- accessible, stable selectors;
- deterministic backend tests and DB-resetting Playwright runs.

The app runs as a single Node.js process with no bundler and no database server.

## Runtime shape

```text
Browser
  index.html
  css/*.css
  js/app.js
     ├─ ViewRouter
     │    ├─ search view
     │    └─ check-in view
     └─ apiClient ───────────────┐
                                 │ fetch /api/v1 (Basic Auth via Playwright headers)
Express                          ▼
  requestContext → security headers → API cache headers
  → Basic Auth (/api/v1) → simulated latency (/api/v1) → JSON parser
  → v1 routes → controllers → services → repositories → SQLite file
  → success/error envelope
  → static frontend (public)
```

`backend/src/server.js` creates the app, starts listening, and closes the SQLite connection on shutdown. `backend/src/app.js` is the composition root: it validates credentials, opens/migrates/seeds SQLite, builds repositories/services, and accepts constructor overrides for tests (`latency`, `auth`, `databasePath`, `seed`, `frontendDir`).

## Backend layers

| Layer | Responsibility | Examples |
| --- | --- | --- |
| Config | Load `.env`, resolve paths, expose env values | `backend/src/config.js` |
| DB infrastructure | Open SQLite, pragmas, migrations, seed | `backend/src/db/database.js`, `migrate.js`, `seed.js`, `seeds/passengers.json`, `migrations/*.sql` |
| Routes | HTTP verb and path only; factories receive services | `backend/src/routes/v1/*.routes.js` |
| Controllers | Read request, call service, send envelope | `backend/src/controllers/*.controller.js` |
| Services | Validation, business rules, transactions orchestration | `booking.service.js`, `checkin.service.js`, `passenger.service.js` |
| Repositories | Persistence boundary; prepared SQL + row mapping | `passenger.repository.js`, `checkin.repository.js` |
| Middleware | Cross-cutting HTTP concerns | `basic-auth.js`, `latency.js`, `request-context.js`, `error-handler.js` |
| Errors / utils | Domain errors, views, response helpers, seat parsing | `errors/`, `utils/` |

Controllers are wrapped with `asyncHandler` so the HTTP layer remains ready if a future repository becomes asynchronous. Services are currently synchronous because `better-sqlite3` is synchronous.

The shared response helpers in `utils/http-response.js` keep success (`{ data, meta }`) and error (`{ error, meta }`) shapes consistent.

### Dependency injection

`createApp()` wires everything once:

```js
const db = openDatabase({ filename: databasePath, seed });
const passengerRepository = createPassengerRepository(db);
const checkinRepository = createCheckinRepository(db);
const services = {
  bookingService: createBookingService({ passengerRepository }),
  checkinService: createCheckinService({ passengerRepository, checkinRepository, runInTransaction }),
  passengerService: createPassengerService({ passengerRepository }),
};
```

Tests call `createApp({ latency: { minMs: 0, maxMs: 0 }, auth: TEST_AUTH, databasePath: ':memory:', seed: true })`, so API tests are isolated per test and never touch the local database file.

### Error model

`ApiError` carries an HTTP status, stable code, exact message, and optional field details. `domain-errors.js` centralizes passenger errors (`PASSENGER_NOT_FOUND`, `PASSENGER_ALREADY_CHECKED_IN`, `PASSENGER_ALREADY_EXISTS`). The error middleware converts both known `ApiError` instances and unexpected failures into the same JSON envelope. Unknown failures are logged server-side and exposed only as `Unexpected server error.`.

### Repository seam

Services never write SQL or read files directly. They call repository methods such as:

```js
passengerRepository.findByBookingReferenceAndSurname(reference, surname)
passengerRepository.findById(id)
passengerRepository.create(record)
passengerRepository.markCheckedIn(id, checkedInAt)
passengerRepository.deleteById(id)
checkinRepository.save(record)
```

`passenger.repository.js` maps snake_case rows to camelCase domain objects and uses `COLLATE NOCASE` for case-insensitive booking-reference/surname lookups. Swapping SQLite for another store later means providing another implementation of these interfaces in the composition root; controllers and services stay unchanged.

## Security: HTTP Basic Auth

- Implemented in `backend/src/middleware/basic-auth.js`, mounted on `/api/v1` before latency and JSON parsing.
- Credentials come only from `API_BASIC_AUTH_USER` / `API_BASIC_AUTH_PASSWORD` loaded from the environment/Dotenv; `assertBasicAuthConfig()` fails startup if either is missing. No hardcoded fallback exists.
- Expected and supplied username/password are SHA-256 hashed and compared with `crypto.timingSafeEqual`.
- Missing/malformed header → `401 AUTHENTICATION_REQUIRED`; wrong credentials → `401 INVALID_CREDENTIALS`; both include a `WWW-Authenticate` Basic challenge.
- `/api/v1/health` is protected too. The public frontend (`/`) is static and served without auth.
- `.env` is git-ignored; `.env.example` contains local-test-only values. The Postman environment stores local test values and marks the password as a secret variable.

## Persistence: SQLite, migrations and seed

- Engine: `better-sqlite3` with a local file at `DATABASE_PATH` (default `backend/data/eemc-airline.sqlite`, git-ignored). `:memory:` is supported for tests.
- Pragmas: `foreign_keys = ON`; `journal_mode = WAL` for file databases.
- Migrations: SQL files under `backend/src/db/migrations/`, applied in filename order by `migrate.js`, each inside a transaction, tracked in `schema_migrations`.
- Seed: `backend/src/db/seeds/passengers.json` + `seed.js` using `INSERT OR IGNORE` keyed by primary key and unique booking reference. Running seed on every startup or via `npm run db:seed` inserts only missing rows and never overwrites state changed by the API.
- CLI: `backend/scripts/db.js` supports `migrate`, `seed`, `reset`, `status`; `reset` removes the DB + WAL sidecars and recreates/seeds it.

### Schema

`passengers`:

- `id TEXT PRIMARY KEY`
- `booking_reference TEXT NOT NULL COLLATE NOCASE UNIQUE`
- `surname`, `full_name`, `flight_number`, `route`, `email`
- `checked_in INTEGER NOT NULL DEFAULT 0 CHECK (checked_in IN (0, 1))`
- `checked_in_at TEXT` with a table check requiring timestamp presence exactly when `checked_in = 1`
- `created_at`, `updated_at`

`checkins` audit table:

- `id TEXT PRIMARY KEY`
- `passenger_id TEXT NOT NULL REFERENCES passengers(id) ON DELETE CASCADE`
- `booking_reference`, `seat_row`, `seat_letter`, `seat_label`, `baggage_code`, `frequent_flyer_number`, `confirmation_code` (unique), `checked_in_at`, `created_at`

Deleting a passenger is allowed regardless of check-in state and cascade-deletes related audit rows.

### Stateful check-in transaction

`POST /api/v1/checkin` runs a `better-sqlite3` transaction:

1. Validate reference/surname/seat/baggage/policies/flyer.
2. Find passenger; `404` when missing, `409` when already checked in.
3. `UPDATE passengers SET checked_in = 1, checked_in_at = ... WHERE id = ? AND checked_in = 0` (atomic guard against double check-in).
4. Insert the audit row in `checkins`.
5. Commit and return passenger (now `checkedIn: true` with `checkedInAt`) + check-in confirmation.

`POST /api/v1/passengers/:id/check-in` uses the same atomic `markCheckedIn` update and returns the passenger with `checkedInAt`.

Seeded `REF200` starts checked in; `REF100` and `REF300` start eligible and become `409` after a successful check-in until deleted or reset with `npm run db:reset`.

## Frontend architecture

### Shared shell

`frontend/index.html` owns persistent pieces: airline brand + inline plane SVG, QA training badge, three-step workflow indicator, main view host (`#view-root`), footer version, modal root. Views replace only `#view-root`.

### View router

`frontend/js/core/view-router.js` provides a tiny view registry. A view factory returns `{ element, title, mount, destroy }`. The router destroys the current view (timers/listeners), swaps DOM, updates workflow step, calls `mount()`, and moves focus to the new `h1`.

### Feature modules

- `features/search/search-view.js` — rendering, input validation, loading state, sample-booking buttons, error dialogs.
- `features/checkin/checkin-view.js` — passenger summary, seat dropdown synchronization, policy gating, API submission, confirmation modal.
- `features/checkin/inactivity-timer.js` — deadline-based timer with countdown/progress rendering.

Search response `seatAssignment` initializes both selects; changing either updates the `<output>`; the backend re-validates the seat.

### API client

`frontend/js/core/api-client.js` prefixes `/api/v1`, serializes JSON, unwraps `{ data }`, and converts API/network failures into one `ApiError` shape. With Basic Auth the browser needs credentials for API calls:

- Playwright's `playwright.config.ts` reads `.env` and sends Basic Auth on browser requests (`extraHTTPHeaders` + `httpCredentials`).
- In a normal desktop browser, the API's `WWW-Authenticate` challenge prompts for credentials from `.env` once per session.
- API tests use Playwright `APIRequestContext` with `httpCredentials` or an explicit `Authorization` header.

### Modal and inactivity timer

`frontend/js/core/modal.js` creates an accessible synchronous dialog (`role="dialog"`, `aria-modal`, focus trap, Escape/backdrop, focus restoration, optional countdown auto-close). Warning dialogs use exact API messages; success closes on **Accept** or after 5 seconds.

The timer stores an absolute deadline, checks every 250 ms, resets on activity events, stops on submit, and stops on view destroy.

## Accessibility decisions

- Semantic landmarks and labelled inputs/selects.
- Wizard progress `aria-current="step"`; inline validation errors linked by `aria-describedby`.
- Async states use `role="status"`/`aria-live="polite"` and `aria-busy`.
- Timer text uses `role="timer"`; visual bar is a progressbar with `aria-valuenow`.
- Forced-colors/high-contrast partially covered; animations respect `prefers-reduced-motion`.

## Security and scope

Intentional local-training non-goals:

- no user accounts/roles beyond one shared Basic Auth credential pair;
- no HTTPS/TLS termination in the Node process;
- no real PII, payments, or email delivery;
- no CORS because frontend and API are same-origin;
- no rate limiting beyond simulated latency.

Implemented hardening: `x-powered-by` disabled, JSON body size limit, security headers, `no-store` API caching, Basic Auth with timing-safe comparisons, parameterized SQL/prepared statements, and escaping user-visible values through `textContent`.

## HTTP status choices

- `200` health, search, list/get passengers, check-in by id, delete passenger
- `201` legacy check-in record created, passenger created
- `400` validation / malformed JSON
- `401` missing/invalid Basic Auth
- `404` passenger or API route not found
- `409` duplicate booking reference, already checked in
- `413` oversized body
- `500` unexpected server failure

## Extension recipes

### Add a database column

1. Add a new numbered file under `backend/src/db/migrations/` (never edit an applied migration).
2. Update the repository SQL/mapping and service/view.
3. Add API tests; update docs/schema notes.

### Add a passenger business field

1. Add the field to the migration, repository insert/map, service validation/view.
2. Update `docs/API.md`, Postman collection body/tests, and backend/Playwright API tests.
3. If the frontend needs it, add the control/summary and update E2E tests.

### Add a new API version

1. Create `routes/v2/` and mount it at `/api/v2`.
2. Apply Basic Auth and latency middleware to `/api/v2` as well.
3. Keep v1 unchanged so existing consumers/tests remain valid.

### Add a fourth workflow screen

1. Add `<li data-step="4">` to `#workflow-steps`.
2. Create a feature folder + factory and register with `{ step: 4 }`.
3. Navigate with `navigate('new-view', props)`.
4. Add accessible labels and stable testids; reuse cards/buttons.

### Replace SQLite with another database

Implement the same repository interfaces (`findByBookingReferenceAndSurname`, `findById`, `create`, `markCheckedIn`, `deleteById`, `save`, `listRecent`) in a new data-access module and select it in `createApp()`. Controllers/routes stay untouched; services only need async wrappers if the new driver is asynchronous (`asyncHandler` is already in place).
