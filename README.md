# EEMC Airline · Web Check-in

A local, production-shaped **QA automation training playground** for the fictional **EEMC Airline**. It includes a two-screen web check-in flow, an accessible UI, simulated network latency, a deterministic set of test bookings, and a versioned REST API.

Everything in the application, API payloads, comments, and documentation is in English.

## Quick start

**Requirements:** Node.js 18.18 or newer (Node 20/22/24 recommended).

```bash
npm install
npm start
```

Then open **http://localhost:3000**.

After the one-time install, `npm start` is the only command needed. The server serves both the frontend and the API on the same port.

```bash
npm run dev     # same server with Node watch mode
npm test        # API contract tests with simulated latency disabled
```

Change the port if needed:

```powershell
$env:PORT=4000; npm start
```

## Stopping the server

### Normal shutdown

Return to the terminal where `npm start` or `npm run dev` is running and press:

```text
Ctrl + C
```

If Windows asks `Terminate batch job (Y/N)?`, enter `Y` or press `Ctrl + C` again. Closing the terminal window can leave the child Node.js process running on some Windows setups, so verify the port when in doubt.

### Verify the server is stopped (Windows PowerShell)

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
```

No output means nothing is listening on port 3000.

### Stop a server whose terminal was lost (Windows PowerShell)

```powershell
$connections = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
$connections | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force }
```

Alternative using `netstat`:

```powershell
netstat -ano | findstr :3000
```

The last number on the matching line is the process ID. Stop only that process:

```powershell
Stop-Process -Id <PID> -Force
```

> Avoid `Stop-Process -Name node` without checking the PID first. It terminates **every** Node.js process on the machine, not just EEMC Airline.

### macOS / Linux

The normal shutdown is still `Ctrl + C`. If the terminal was lost:

```bash
lsof -nP -iTCP:3000 -sTCP:LISTEN
kill <PID>
```

If you changed `PORT`, replace `3000` in the commands above with your port. Stopping the process also clears the in-memory check-in audit; no application history is written to disk.

## What is inside

- **Search view** – case-insensitive, trimmed lookup by booking reference + surname.
- **Seat selection & check-in view** – passenger summary, random seat, synchronized row/seat dropdowns, optional baggage, frequent flyer validation, travel-policy accordion, mandatory policy acceptance, and a 60-second inactivity timer.
- **Confirmation modal** – confirmed seat, boarding-pass delivery message, `Accept` action, and a live 5-second auto-return countdown.
- **Versioned API** – `/api/v1` with a repository layer that can be swapped for a database later.
- **Simulated latency** – every `/api/v1` response is delayed by 500–800 ms by default, with visible loading states in the UI.
- **Infinite repeatability** – REF100 and REF300 can complete check-in over and over without restarting the server.

![Check-in flow](docs/screenshots/checkin.png)

See also the [mobile check-in layout](docs/screenshots/checkin-mobile.png).

## Seeded bookings

| Booking reference | Surname     | Passenger      | Flight   | Route     | Email                       | Status                    |
| ----------------- | ----------- | -------------- | -------- | --------- | --------------------------- | ------------------------- |
| `REF100`          | `Passenger` | Alex Passenger | `EM-402` | BOG - MDE | alex.passenger@eemc.com     | Eligible, repeatable      |
| `REF200`          | `Gomez`     | Laura Gomez    | `EM-105` | PEI - BOG | laura.gomez@eemc.com        | Permanently checked in    |
| `REF300`          | `Smith`     | John Smith     | `EM-880` | CLO - CTG | john.smith@eemc.com         | Eligible, repeatable      |

Matching ignores leading/trailing whitespace and letter case. Both the booking reference **and** surname must match the same record.

## Business rules and exact messages

| Scenario | UI / API message | API status |
| --- | --- | --- |
| No matching booking | `Passenger Not found` | `404` |
| Passenger is already checked in | `Passenger already check-in` | `409` |
| Inactivity timeout | `Session expired due to inactivity` | n/a |
| Successful check-in | Confirmation modal with confirmed seat and boarding-pass email | `201` |

The warning modals use the API message as their accessible heading and expose a **Close** button.

### Infinite repeatability

Check-in does **not** mutate the seeded passenger record. The API writes an audit record to a separate in-memory repository (`backend/src/repositories/checkin.repository.js`), while eligibility continues to be based on the immutable seed. This is deliberate:

- REF100 and REF300 remain eligible after every run.
- REF200 is always blocked because its seed has `checkedIn: true`.
- Automated suites never need a reset endpoint or a server restart.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#infinite-repeatability-by-design) for the rationale.

## The 60-second session

The check-in view starts a 60-second inactivity countdown.

- Every meaningful interaction resets it: pointer/click, key press, text input, seat change, baggage change, or policy toggle.
- The indicator is visible as `Session status · 60s remaining`, backed by an ARIA progressbar that exposes `aria-valuenow`.
- Submitting check-in stops the timer immediately.
- When the timer expires, the UI returns to search and shows `Session expired due to inactivity`.
- The timer is implemented with a deadline and a 250 ms check interval, so timeout accuracy is not tied to a single 1-second tick.

The confirmation modal automatically returns to search after **5 seconds** and displays `Returning to start in 5...`, `4...`, `3...`, and so on. Clicking **Accept** returns immediately.

## Testability contract

The UI favours accessible roles and labels over brittle CSS paths.

- Brand heading: `EEMC Airline`
- Footer version: `v1.0.0-qa`
- Search button: accessible name `Search`
- Inputs: labels `Booking reference (PNR)` and `Surname`
- Seat controls: labels `Row` and `Seat` (use an exact label match in automation)
- Policy checkbox: label starting with `I accept the travel policies`
- Check-in button: accessible name `Check-in`
- Confirmation action: accessible name `Accept`
- Dialogs: `role="dialog"` and `aria-modal="true"`

Stable `data-testid` hooks are included for dynamic regions where useful:

| Test id | Purpose |
| --- | --- |
| `app-version` | Footer application version |
| `search-spinner` | Search loading spinner |
| `app-modal` | Warning or confirmation dialog |
| `return-countdown` | Confirmation auto-return countdown |
| `checkin-submit` | Check-in submit button |
| `session-countdown` | Inactivity countdown text |
| `session-panel` | Inactivity status panel |
| `assigned-seat` | Current selected seat |
| `confirmed-seat` | Confirmed seat in the modal |
| `boarding-pass-note` | Boarding-pass delivery message |

See [`docs/QA-GUIDE.md`](docs/QA-GUIDE.md) for complete scenario checklists, selector examples, and timeout-testing recipes.

## API at a glance

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Service status and version |
| `GET` | `/api/v1/bookings/search?bookingReference=REF100&surname=Passenger` | Look up an eligible booking and receive a random seat |
| `POST` | `/api/v1/checkin` | Confirm a seat/check-in and create a boarding-pass record |

Example:

```bash
curl "http://localhost:3000/api/v1/bookings/search?bookingReference=REF100&surname=Passenger"
```

Every API response includes `meta.requestId` and `meta.timestamp`. A simulated delay is reported in the `X-Simulated-Latency-Ms` response header. Full request/response examples and error codes are in [`docs/API.md`](docs/API.md).

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `HOST` | `127.0.0.1` | Bind address; use `0.0.0.0` for LAN access |
| `API_LATENCY_MIN_MS` | `500` | Minimum simulated API delay |
| `API_LATENCY_MAX_MS` | `800` | Maximum simulated API delay |

The latency override exists for fast automated runs. Product defaults are 500–800 ms; the bundled test suite uses `0` via dependency injection rather than environment variables.

## Project structure

```text
.
├─ backend/
│  ├─ src/
│  │  ├─ app.js                 # Express composition root
│  │  ├─ server.js              # Single-command entry point
│  │  ├─ config.js
│  │  ├─ routes/v1/             # Versioned HTTP routes
│  │  ├─ controllers/           # Request → service mapping
│  │  ├─ services/              # Business rules
│  │  ├─ repositories/          # In-memory persistence boundary
│  │  ├─ middleware/            # Latency, errors, request context
│  │  ├─ data/passengers.js     # Frozen seed records
│  │  └─ utils/
│  └─ tests/api.test.js         # Node test runner API tests
├─ frontend/
│  ├─ index.html                # Shared header, workflow, footer
│  ├─ css/                      # Tokens, layout, components, views
│  ├─ assets/favicon.svg
│  └─ js/
│     ├─ app.js                 # Composition root + view registry
│     ├─ core/                  # Router, API client, modal, constants
│     └─ features/
│        ├─ search/search-view.js
│        └─ checkin/
│           ├─ checkin-view.js
│           └─ inactivity-timer.js
└─ docs/
   ├─ API.md
   ├─ ARCHITECTURE.md
   └─ QA-GUIDE.md
```

## Documentation

- [`docs/API.md`](docs/API.md) – endpoints, payloads, validation, latency, error contract.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) – layering, extension recipes, future database migration.
- [`docs/QA-GUIDE.md`](docs/QA-GUIDE.md) – E2E/API exercises, selectors, timeout and loading-state tests.

## Scope and future phases

The app intentionally stops at the check-in confirmation. The architecture is ready for:

- seat maps and seat inventory;
- baggage add-ons and ancillary services;
- payment flows;
- authentication and real booking retrieval;
- persistent storage;
- an admin/audit view and email delivery integration.

No build step is required. All frontend code is native ES modules; CSS is modular vanilla CSS.
