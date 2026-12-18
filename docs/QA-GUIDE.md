# QA Automation Guide

This guide turns the app into a set of deliberate automation exercises. Every rule below is implemented in the current build.

## Stable test data

| Reference | Surname | Expected result |
| --- | --- | --- |
| `REF100` | `Passenger` | Eligible initially; `409` after a successful check-in |
| `REF200` | `Gomez` | `Passenger already check-in` (seeded checked in) |
| `REF300` | `Smith` | Eligible initially; `409` after a successful check-in |

Matching is case-insensitive and trims leading/trailing whitespace. Both fields must match the same record.

The fixtures now live in SQLite (`backend/src/db/seeds/passengers.json`). Run `npm run db:reset` to restore them after stateful tests, or run `npm run test:e2e`, which resets the database and starts the server through `npm run start:test`.

Every `/api/v1` request requires HTTP Basic Auth. `playwright.config.ts` loads `.env` and adds the `Authorization` header to browser requests, so UI tests work without changing their page code. API tests create explicit contexts with `httpCredentials` or an explicit header.

## Locator strategy

Prefer accessible role/name selectors. They survive visual refactors and validate accessibility at the same time.

```js
// Playwright examples
page.getByRole('heading', { name: 'Web check-in' });
page.getByLabel('Booking reference (PNR)');
page.getByLabel('Surname');
page.getByRole('button', { name: 'Search', exact: true });
page.getByRole('button', { name: 'Check-in', exact: true });
page.getByLabel(/I accept the travel policies/i);
page.getByLabel('Row', { exact: true });
page.getByLabel('Seat', { exact: true });
page.getByRole('dialog');
page.getByRole('button', { name: 'Accept', exact: true });
page.getByRole('button', { name: 'Close', exact: true });
```

`Seat` needs an exact match because the accessible labels "Assigned seat", "Seat selection", and "Seat" all contain the word. This is itself a useful locator-discipline exercise.

Stable test hooks are available for dynamic state that has no natural role:

```js
page.getByTestId('search-spinner');
page.getByTestId('checkin-submit');
page.getByTestId('session-countdown');
page.getByTestId('assigned-seat');
page.getByTestId('return-countdown');
page.getByTestId('confirmed-seat');
page.getByTestId('boarding-pass-note');
page.getByTestId('app-version');
```

## Core E2E scenarios

### 1. Happy path – search, seat change, policy, confirmation

1. Open `/`.
2. Assert the brand `EEMC Airline` and footer version `v1.0.0-qa` are visible.
3. Enter `REF100` / `Passenger`.
4. Select **Search**.
5. Wait for the loading state before the response:
   - button is disabled;
   - spinner is visible;
   - button is busy.
6. Assert the check-in heading is visible.
7. Assert summary values:
   - `Alex Passenger`
   - `REF100`
   - `EM-402`
   - `BOG - MDE`
   - `alex.passenger@eemc.com`
8. Capture the randomly assigned seat and assert it matches `/^[1-9][A-C]$/`.
9. Assert both dropdowns match the displayed seat.
10. Change row to `7` and seat to `C`.
11. Assert the displayed seat is now `7C`.
12. Assert **Check-in** is disabled.
13. Accept the travel policies; assert the button is enabled.
14. Optionally choose a baggage radio and enter a numeric frequent flyer number.
15. Select **Check-in**; assert the button is immediately disabled.
16. Wait for the confirmation dialog.
17. Assert the confirmed seat is `7C`, the boarding-pass email is present, and the countdown starts at 5.
18. Select **Accept**.
19. Assert the search view returns, both inputs are empty, and a success notice is visible.

### 2. Unknown booking

- Search `REF999` / `Nobody`.
- Assert a dialog whose heading is exactly `Passenger Not found`.
- Assert a **Close** button exists and dismisses it.
- Assert the search form remains usable.

### 3. Already checked in

- Search `REF200` / `Gomez`.
- Assert a dialog whose heading is exactly `Passenger already check-in`.
- Assert the flow does not advance to seat selection.

### 4. Empty search inputs

- Select **Search** without values.
- Assert inline messages:
  - `Enter your booking reference.`
  - `Enter the passenger surname.`
- Assert no network request is required and no modal opens.

### 5. Case-insensitive/trimmed lookup

- Search `  ref100  ` / `  PASSENGER  `.
- The check-in view should open.

### 6. Policy gating

- Enter the check-in view.
- Assert **Check-in** is disabled.
- Check the policy checkbox; button becomes enabled.
- Uncheck it; button becomes disabled again.
- This must hold after changing baggage, seat, or frequent flyer input.

### 7. Seat synchronization

- Capture the random initial seat.
- Change only the row; assert the output changes.
- Change only the seat letter; assert the output changes.
- Assert the row/select values still reflect the output.
- Assert no full page reload occurs.

### 8. Frequent flyer validation

- Check the policy checkbox.
- Enter `12AB`.
- Submit.
- Assert inline error `Frequent flyer number must contain digits only.`
- Assert no network request is sent and no confirmation modal appears.
- Correct to digits only (or leave blank); submission proceeds.

The same rule exists server-side and returns a `VALIDATION_ERROR` with field `frequentFlyerNumber`.

### 9. Baggage options

- Assert the three accessible radio labels:
  - `Personal item only`
  - `Cabin bag 10kg`
  - `Checked bag 23kg`
- Submit with the default option; assert success.
- Repeat with another option and assert the confirmation shows its label.

### 10. Travel policies accordion

- Assert the accordion starts collapsed.
- Expand `Travel policies & dangerous goods`.
- Assert the safety text mentions sharp objects, flammable liquids, and lithium batteries.

### 11. Inactivity timeout

The countdown is visible and assertable:

- `#session-countdown` (`data-testid="session-countdown"`) contains `60s remaining`.
- Its `data-remaining-seconds` attribute starts at `60`.
- The progressbar exposes `aria-valuenow`.

Fast approach with Playwright's clock:

```js
const page = await context.newPage();
await page.clock.install();
await page.goto('/');

await page.getByLabel('Booking reference (PNR)').fill('REF300');
await page.getByLabel('Surname').fill('Smith');
await page.getByRole('button', { name: 'Search', exact: true }).click();
await page.getByRole('heading', { name: 'Seat selection & check-in' }).waitFor();

await page.clock.fastForward(61_000);
await page.getByRole('heading', { name: 'Web check-in' }).waitFor();
await expect(page.getByTestId('search-notice')).toContainText('Session expired due to inactivity');
```

Real-time fallback: wait just over 60 seconds and assert the same outcome. Do not use a fixed 60.0 s wait; assert the notice instead.

Reset behaviour:

```js
await page.clock.fastForward(30_000);
await expect(page.locator('#session-countdown')).toHaveText('30s remaining');

await page.getByLabel(/I accept the travel policies/i).check();
await expect(page.locator('#session-countdown')).toHaveText('60s remaining');
```

Assert the timer stops after submission: open the success modal, fast-forward just past 5 seconds, and assert the search notice says `Check-in complete` rather than `Session expired due to inactivity`. The latter would mean the 60-second timer fired after submission.

### 12. Confirmation auto-return

1. Complete check-in.
2. Assert the dialog countdown contains `Returning to start in 5...`.
3. Without clicking anything, advance 5 seconds (or wait).
4. Assert the search view is shown and the dialog is gone.
5. Assert the success notice and empty inputs.

Use the clock to avoid five-second real-time waits:

```js
await page.clock.fastForward(5_100);
await expect(page.getByRole('dialog')).toHaveCount(0);
```

### 13. Stateful check-in and reset

1. Start from a freshly seeded database (`npm run db:reset` or `npm run start:test`).
2. Complete the check-in flow once for `REF100`.
3. Search `REF100` / `Passenger` again in the same server session: the API returns `409 PASSENGER_ALREADY_CHECKED_IN` and the UI shows `Passenger already check-in`.
4. `REF200` always returns `409` because it is seeded checked in.
5. Run `npm run db:reset` (or restart Playwright) to restore `REF100` and `REF300` to eligible.
6. Deleting a passenger via `DELETE /api/v1/passengers/:id` works whether the passenger is checked in or not; its audit rows cascade-delete.

## Loading and latency assertions

Every `/api/v1` response has a 500–800 ms delay by default. Do not rely on this for correctness; use web-first assertions.

- Assert the search spinner becomes visible immediately after clicking **Search**.
- Assert **Search** is disabled while loading.
- Assert the loading label appears (`Searching...`).
- Wait for the next heading via a role-based wait, not a hard sleep.
- For API tests, assert the `X-Simulated-Latency-Ms` response header exists and is a number.

```js
const responsePromise = page.waitForResponse(
  (response) => response.url().includes('/api/v1/bookings/search') && response.status() === 200,
);
await page.getByRole('button', { name: 'Search', exact: true }).click();
const response = await responsePromise;
expect(Number(response.headers()['x-simulated-latency-ms'])).toBeGreaterThanOrEqual(500);
```

To reduce latency in a suite, run the server with `API_LATENCY_MIN_MS=0` and `API_LATENCY_MAX_MS=0` **only when your goal is speed**, not when testing loading states.

## API test scenarios

Base URL: `http://localhost:3000/api/v1`

Every request needs Basic Auth (`Authorization: Basic <base64(user:password)>`). With Playwright you can use `httpCredentials`:

```js
// Successful search (trimmed, case-insensitive) with Basic Auth
const context = await request.newContext({
  baseURL: 'http://127.0.0.1:3000',
  httpCredentials: { username: process.env.API_BASIC_AUTH_USER, password: process.env.API_BASIC_AUTH_PASSWORD },
});
const res = await context.get(
  '/api/v1/bookings/search?bookingReference=%20ref100%20&surname=%20PASSENGER%20',
);
expect(res.status()).toBe(200);
const body = await res.json();
expect(body.data.passenger.bookingReference).toBe('REF100');
expect(body.data.seatAssignment.label).toMatch(/^[1-9][A-C]$/);
expect(body.meta.requestId).toBeTruthy();
```

Negative matrix:

| Request | Status | Code | Message |
| --- | --- | --- | --- |
| Any `/api/v1` request without `Authorization` | 401 | `AUTHENTICATION_REQUIRED` | `Authentication required.` |
| Any `/api/v1` request with wrong credentials | 401 | `INVALID_CREDENTIALS` | `Invalid credentials.` |
| `REF999` / `Nobody` search | 404 | `PASSENGER_NOT_FOUND` | `Passenger Not found` |
| `REF200` / `Gomez` search | 409 | `PASSENGER_ALREADY_CHECKED_IN` | `Passenger already check-in` |
| Search with missing surname | 400 | `VALIDATION_ERROR` | `Booking reference and surname are required.` |
| Check-in without policies | 400 | `VALIDATION_ERROR` | details include `acceptedPolicies` |
| Check-in with row 10 / letter D | 400 | `VALIDATION_ERROR` | details include `seat` |
| Check-in with `12AB` flyer | 400 | `VALIDATION_ERROR` | details include `frequentFlyerNumber` |
| Create passenger missing required fields | 400 | `VALIDATION_ERROR` | details include missing fields |
| Create passenger with duplicate PNR | 409 | `PASSENGER_ALREADY_EXISTS` | `A passenger with this booking reference already exists.` |
| Check-in unknown passenger id | 404 | `PASSENGER_NOT_FOUND` | `Passenger Not found` |
| Check-in already checked-in passenger id | 409 | `PASSENGER_ALREADY_CHECKED_IN` | `Passenger already check-in` |
| Unknown `/api/v1` route (authenticated) | 404 | `API_ROUTE_NOT_FOUND` | The requested API route was not found. |

Valid check-in payload:

```json
{
  "bookingReference": "REF100",
  "surname": "Passenger",
  "seat": { "row": 4, "letter": "B" },
  "baggage": "cabin-bag-10kg",
  "frequentFlyerNumber": "123456",
  "acceptedPolicies": true
}
```

Successful response assertions (fresh/reset database):

- status `201`;
- `data.checkIn.seat.label === '4B'`;
- confirmation code matches `/^EEMC-[A-F0-9]{6}$/`;
- `boardingPass.deliveryEmail` equals the passenger email;
- `boardingPass.deliveryStatus === 'queued'`;
- `data.passenger.checkedIn === true`;
- `data.passenger.checkedInAt` is an ISO timestamp equal to `data.checkIn.checkedInAt`;
- a second identical request returns `409 PASSENGER_ALREADY_CHECKED_IN`;
- a subsequent search for `REF100` / `Passenger` returns `409`.

Passenger endpoint assertions:

- `POST /api/v1/passengers` → `201`, `checkedIn: false` and `checkedInAt: null` by default;
- sending `"checkedIn": true` → `201` with a timestamp;
- `POST /api/v1/passengers/:id/check-in` → `200`, sets `checkedIn: true` + `checkedInAt`;
- repeating the id check-in → `409`;
- `DELETE /api/v1/passengers/:id` → `200` for both checked-in and not-checked-in passengers; subsequent `GET` → `404`.

The bundled `backend/tests/api.test.js` and `backend/tests/database.test.js` demonstrate this end to end with Node's built-in test runner and an isolated in-memory SQLite database per API test.

## Accessibility checks

- Keyboard-only pass: tab through search, submit, seat controls, accordion, checkbox, check-in, and modal buttons.
- The modal traps Tab/Shift+Tab and Escape dismisses warnings.
- Focus returns after closing a warning.
- The dialog has an accessible title (`aria-labelledby`) and modal semantics.
- Inputs have labels; inline errors are linked by `aria-describedby`.
- The button starts disabled and exposes the reason through visible helper text.
- Run axe/Pa11y as a separate static audit; report violations that are inherent to the design (for example color contrast) as product bugs.

## Suggested suite shape

```text
tests/
├─ api/
│  ├─ bookings.search.spec.js
│  ├─ checkin.spec.js
│  └─ latency-and-envelope.spec.js
├─ e2e/
│  ├─ search-validation.spec.js
│  ├─ happy-path.spec.js
│  ├─ seat-and-policies.spec.js
│  ├─ inactivity.spec.js
│  └─ confirmation.spec.js
└─ support/
   ├─ api-client.js
   ├─ fixtures.js
   └─ page-objects.js
```

Keep test data references in one fixture file. After that, phase the suite:

1. API contract and negative tests.
2. Happy-path E2E.
3. Modal/validation E2E.
4. Timer and auto-return with a controlled clock.
5. Accessibility and responsive smoke checks.
6. CI with zero simulated latency for speed plus a short latency-enabled suite.
