# Architecture

## Goals

EEMC Airline Web Check-in is a training application, but it is structured like a small production system:

- a versioned API with clear layers;
- a repository seam around persistence;
- an API client with a single error model;
- feature-oriented frontend modules;
- a view registry for adding screens without rewriting existing ones;
- accessible, stable selectors;
- deterministic test data plus deliberately realistic latency.

The app runs as a single Node.js process with no bundler and no database.

## Runtime shape

```text
Browser
  index.html
  css/*.css
  js/app.js
     └─ ViewRouter
          ├─ search view
          └─ check-in view
     └─ apiClient ────────────────┐
                                   │ fetch /api/v1
Express                            │
  requestContext → security headers → API cache headers
  → simulated latency → JSON parser → v1 routes
  → controllers → services → repositories → in-memory data
  → success/error envelope
  static frontend
```

`backend/src/server.js` starts the app. `backend/src/app.js` is the composition root and accepts latency/frontend-directory overrides for tests.

## Backend layers

| Layer | Responsibility | Examples |
| --- | --- | --- |
| Routes | HTTP verb and path only | `backend/src/routes/v1/*.routes.js` |
| Controllers | Read request, call service, send envelope | `bookings.controller.js` |
| Services | Business rules and validation | `booking.service.js`, `checkin.service.js` |
| Repositories | Persistence boundary | `passenger.repository.js`, `checkin.repository.js` |
| Data | Frozen demo seed | `data/passengers.js` |
| Middleware | Cross-cutting HTTP concerns | latency, request ids, JSON errors |

Controllers are wrapped with `asyncHandler`, even though current services are synchronous. When a repository becomes asynchronous, the HTTP and error handling layers do not need to change.

The shared response helpers in `utils/http-response.js` keep success and error shapes consistent.

### Error model

`ApiError` carries an HTTP status, a stable code, an exact message, and optional field details. The error middleware converts both known `ApiError` instances and unexpected failures into the same JSON envelope. Unknown failures are logged server-side and exposed only as `Unexpected server error.`.

### Repository seam

Services never read the seed arrays directly. They call:

```js
passengerRepository.findByBookingReferenceAndSurname(reference, surname)
checkinRepository.save(record)
```

A future database implementation only needs to preserve this interface. For example, rename the current file to `passenger.repository.memory.js`, add `passenger.repository.sql.js`, and select the implementation in a small factory. Controllers and services remain unchanged.

## Infinite repeatability by design

The seed represents the airline's system of record:

```js
{
  bookingReference: 'REF100',
  checkedIn: false,
  // ...
}
```

Completing check-in intentionally **does not write `checkedIn: true` back to that record**. Instead:

1. The service verifies the passenger is eligible.
2. It writes a completed check-in record to `checkin.repository.js`.
3. It returns a confirmation with seat, code, and boarding-pass delivery metadata.
4. The passenger seed stays frozen.

This meets two competing needs:

- **Realistic behavior:** REF200 is a permanently checked-in fixture and always returns `409`.
- **Test repeatability:** REF100 and REF300 can run the full E2E/API flow forever.

The audit repository is capped at 200 entries to avoid unbounded memory growth. It is private and not exposed through the API.

### Trade-off

A real airline must mark a booking as checked in. To move toward that behavior later, use isolated test fixtures or a reset transaction instead of reintroducing global mutation. Keep the QA app's deterministic contract unless the training scope explicitly requires stateful persistence.

## Frontend architecture

### Shared shell

`frontend/index.html` owns the persistent pieces:

- airline brand + inline plane SVG;
- QA training badge;
- three-step workflow indicator;
- main view host (`#view-root`);
- footer with version;
- modal root.

Views replace only `#view-root`, so the header, footer, and navigation remain stable for test locators across screens.

### View router

`frontend/js/core/view-router.js` provides a tiny view registry. A view factory receives props and context and returns:

```js
{
  element,        // required HTMLElement
  title,          // optional document title
  mount(),        // optional side effects after insertion
  destroy()       // optional cleanup before removal
}
```

Example registration:

```js
router.register(
  'checkin',
  (props, context) => createCheckinView({ ...context, ...props, api: apiClient }),
  { step: 2 },
);
```

The router:

1. creates the next view;
2. destroys the current view (timers and event listeners);
3. swaps the DOM;
4. updates the workflow step (`aria-current`, completed state);
5. calls `mount()`;
6. moves focus to the new `h1` for screen-reader context.

To add a screen, create a feature folder, register its factory, and add a matching `<li data-step="…">` to the workflow. Existing screen classes and IDs do not change.

### Feature modules

- `features/search/search-view.js` – rendering, input validation, loading state, sample-data fills, error dialogs.
- `features/checkin/checkin-view.js` – passenger summary, seat dropdown synchronization, policy gating, API submission, confirmation modal.
- `features/checkin/inactivity-timer.js` – deadline-based timer with countdown/progress rendering.

The search response's `seatAssignment` initialises both selects. Changing either select updates the `<output>` in real time, and the final selected seat is sent to the API. The backend re-validates the seat rather than trusting the client.

### API client

`frontend/js/core/api-client.js`:

- prefixes every call with `/api/v1`;
- serialises JSON;
- unwraps the `{ data }` envelope;
- converts API and network failures into one `ApiError` shape (`status`, `code`, `details`, `requestId`);
- never uses `alert()`; all user-facing warnings use the shared modal.

### Modal

`frontend/js/core/modal.js` creates a synchronous accessible dialog:

- `role="dialog"`, `aria-modal="true"`, labelled heading/description;
- focus moved into the dialog and trapped on Tab;
- Escape/backdrop dismissal where enabled;
- focus restoration;
- body scroll lock;
- optional countdown-driven auto-close.

Warning dialogs use the exact API messages. The success dialog shows the confirmed seat and boarding-pass destination, then either closes on **Accept** or after five seconds.

### Inactivity timer

The timer stores an absolute deadline instead of decrementing a counter. A 250 ms interval handles expiry precisely, while text and progress rendering is stable and testable. Any delegated activity event on the check-in view resets the deadline. Submitting check-in calls `stop()`. Destroying the view also calls `stop()`, preventing navigation after unmount.

On failed check-in, controls are re-enabled and the timer restarts only after the error dialog is dismissed, so an inactive dialog cannot trigger a hidden timeout.

## Accessibility decisions

- Semantic landmarks: `header`, `nav`, `main`, `footer`, `section`, `form`, `fieldset`.
- Every input/select has a visible `<label>`.
- Wizard progress exposes `aria-current="step"`.
- Validation errors are referenced through `aria-describedby`.
- Async states use `role="status"`/`aria-live="polite"` and `aria-busy`.
- The timer countdown uses `role="timer"`; the visual bar is a progressbar with `aria-valuenow`.
- The seat value is an `<output>` labelled "Assigned seat".
- Forced-colors/high-contrast needs are partially covered; review focus visibility in future phases.
- Animations respect `prefers-reduced-motion`.
- Focus is visible and high-contrast.

These choices also give automation stable role/name selectors.

## Security and scope

This is a local training app, not a production booking system. Intentional non-goals:

- no authentication or authorization;
- no real PII, payments, or email delivery;
- no CSRF/CORS configuration because the app is same-origin;
- no persistent database;
- no rate limiting beyond simulated latency.

Basic hardening is present: `x-powered-by` disabled, JSON body size limit, security headers, no-store API caching, and escaping user-visible values through `textContent` rather than HTML interpolation.

## HTTP status choices

- `200` search/health
- `201` check-in record created
- `400` request validation / malformed JSON
- `404` passenger or API route not found
- `409` already checked in
- `413` oversized body
- `500` unexpected server failure

## Extension recipes

### Add a business field (for example, extra legroom)

1. Add the option to `BAGGAGE_OPTIONS`-style constants in backend and frontend.
2. Validate it in the check-in service and include it in the audit record.
3. Add the control to the check-in view and include it in the POST payload.
4. Update API/QA docs and contract tests.
5. Confirm the button gating rules and loading state still hold.

### Replace in-memory passengers with a database

1. Create a new module implementing `findByBookingReferenceAndSurname` and `findByBookingReference`.
2. Make it asynchronous if needed.
3. Return the selected repository from a factory.
4. Keep `toPassengerView()` as the API boundary.
5. Run the existing contract tests; no route/controller changes should be required.

### Add a new API version

1. Create `routes/v2/` and mount it at `/api/v2`.
2. Mount the latency middleware for `/api/v2` too.
3. Keep v1 unchanged so existing consumers/tests remain valid.
4. Document the deprecation window and response differences.

### Add a fourth workflow screen

1. Add a `<li data-step="4">` to `#workflow-steps`.
2. Add a feature folder and factory.
3. Register it in `frontend/js/app.js` with `{ step: 4 }`.
4. Navigate to it with `navigate('new-view', props)`.
5. Add accessible heading and stable labels; reuse cards/buttons.

### Add seat inventory

Replace the pure `assignRandomSeat()` helper with a seat-inventory service that:

- checks availability by flight;
- holds a selected seat;
- releases it on timeout;
- hands off to check-in atomically.

The current UI and API already isolate seat assignment in one service function, so the HTTP contract can remain mostly stable.
