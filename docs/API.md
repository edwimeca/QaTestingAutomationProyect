# EEMC Airline API Reference

Base URL: `http://localhost:3000/api/v1`

All `/api/v1` endpoints require **HTTP Basic Auth** and return JSON using the standard envelopes. Authenticated responses are deliberately delayed by **500–800 ms** by default so automated tests must handle asynchronous UI states.

## Authentication

Every `/api/v1` request must send an `Authorization: Basic <base64(user:password)>` header built from `API_BASIC_AUTH_USER` and `API_BASIC_AUTH_PASSWORD` in `.env` (see `.env.example` for local-test-only values).

```http
GET /api/v1/health HTTP/1.1
Authorization: Basic ZWVtY19xYTplZW1jX3FhX3Bhc3N3b3Jk
```

Failure cases:

| Condition | Status | Code | Exact message |
| --- | --- | --- | --- |
| Missing or malformed `Authorization` header | `401` | `AUTHENTICATION_REQUIRED` | `Authentication required.` |
| Wrong username or password | `401` | `INVALID_CREDENTIALS` | `Invalid credentials.` |

`401` responses include `WWW-Authenticate: Basic realm="EEMC Airline API", charset="UTF-8"` and the standard error envelope. Authentication runs before simulated latency and JSON parsing. The static frontend at `/` is public; only the API is protected.

## Response envelope

Successful response:

```json
{
  "data": {},
  "meta": {
    "requestId": "b05c4d7e-7b95-4b4c-9b19-4b8b09ddb501",
    "timestamp": "2026-12-18T10:00:00.000Z"
  }
}
```

Error response:

```json
{
  "error": {
    "code": "PASSENGER_NOT_FOUND",
    "message": "Passenger Not found",
    "details": [],
    "requestId": "b05c4d7e-7b95-4b4c-9b19-4b8b09ddb501"
  },
  "meta": {
    "timestamp": "2026-12-18T10:00:00.000Z"
  }
}
```

### Headers

| Header | Direction | Meaning |
| --- | --- | --- |
| `Authorization` | request | `Basic <base64(username:password)>` (required) |
| `X-Request-Id` | response | Correlation ID; defaults to a generated UUID |
| `X-Request-Id` | request (optional) | Client-supplied correlation ID, up to 128 characters |
| `X-Simulated-Latency-Ms` | response | Delay applied to this authenticated API response |
| `Cache-Control: no-store` | response | API responses are never cached |
| `WWW-Authenticate` | response (`401` only) | Basic Auth challenge |

## Health

```http
GET /api/v1/health
Authorization: Basic ...
```

```json
{
  "data": {
    "status": "ok",
    "service": "eemc-airline-checkin-api",
    "version": "v1.0.0-qa",
    "database": {
      "status": "ok",
      "engine": "sqlite"
    },
    "simulatedLatency": {
      "minMs": 500,
      "maxMs": 800
    },
    "uptimeSeconds": 12
  },
  "meta": { "requestId": "…", "timestamp": "…" }
}
```

Without credentials this endpoint returns `401`.

## Search booking (eligible check-in lookup)

```http
GET /api/v1/bookings/search?bookingReference=REF100&surname=Passenger
Authorization: Basic ...
```

Matching rules:

- Both `bookingReference` and `surname` are required.
- Both values are trimmed.
- Matching is case-insensitive.
- Both values must match the same passenger record.

Successful response, `200 OK`:

```json
{
  "data": {
    "passenger": {
      "id": "pax-001",
      "bookingReference": "REF100",
      "surname": "Passenger",
      "fullName": "Alex Passenger",
      "flightNumber": "EM-402",
      "route": "BOG - MDE",
      "email": "alex.passenger@eemc.com",
      "checkedIn": false,
      "checkedInAt": null
    },
    "seatAssignment": {
      "row": 9,
      "letter": "A",
      "label": "9A"
    }
  },
  "meta": { "requestId": "…", "timestamp": "…" }
}
```

`seatAssignment` is randomly generated in row `1–9` and column `A–C` on each successful search. The check-in endpoint re-validates the final selected seat.

Search errors:

| Status | Code | Exact message |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `Booking reference and surname are required.` |
| `404` | `PASSENGER_NOT_FOUND` | `Passenger Not found` |
| `409` | `PASSENGER_ALREADY_CHECKED_IN` | `Passenger already check-in` |

Example `400` details:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Booking reference and surname are required.",
    "details": [
      { "field": "bookingReference", "message": "Booking reference is required." }
    ]
  }
}
```

## Check in (legacy UI booking flow)

```http
POST /api/v1/checkin
Authorization: Basic ...
Content-Type: application/json
```

Request body:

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

Fields:

| Field | Required | Rules |
| --- | --- | --- |
| `bookingReference` | yes | Matches an eligible passenger when combined with surname |
| `surname` | yes | Case-insensitive; trimmed; must match the reference |
| `seat.row` | yes | Integer or numeric string from `1` to `9` |
| `seat.letter` | yes | `A`, `B`, or `C`; case-insensitive |
| `baggage` | no | `personal-item`, `cabin-bag-10kg`, or `checked-bag-23kg`; defaults to `personal-item` |
| `frequentFlyerNumber` | no | Digits only; omit or send an empty string when not enrolled |
| `acceptedPolicies` | yes | Must be boolean `true` |

Successful response, `201 Created`:

```json
{
  "data": {
    "passenger": {
      "id": "pax-001",
      "bookingReference": "REF100",
      "surname": "Passenger",
      "fullName": "Alex Passenger",
      "flightNumber": "EM-402",
      "route": "BOG - MDE",
      "email": "alex.passenger@eemc.com",
      "checkedIn": true,
      "checkedInAt": "2026-12-18T10:02:30.000Z"
    },
    "checkIn": {
      "confirmationCode": "EEMC-A1B2C3",
      "checkedInAt": "2026-12-18T10:02:30.000Z",
      "seat": { "row": 4, "letter": "B", "label": "4B" },
      "baggage": { "code": "cabin-bag-10kg", "label": "Cabin bag 10kg" },
      "frequentFlyerNumber": "123456",
      "boardingPass": {
        "deliveryEmail": "alex.passenger@eemc.com",
        "deliveryStatus": "queued",
        "subject": "Your EEMC Airline boarding pass"
      }
    }
  },
  "meta": { "requestId": "…", "timestamp": "…" }
}
```

Notes:

- The boarding pass email is **simulated**. No message is actually sent.
- The transaction updates `passengers.checked_in = 1`, stores `checked_in_at`, and inserts one audit row in `checkins`.
- After success, the same passenger returns `409 PASSENGER_ALREADY_CHECKED_IN` from both this endpoint and `/bookings/search` until the passenger is deleted or the database is reset.

Check-in errors:

| Status | Code | Exact message |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `The request contains invalid data.` |
| `400` | `INVALID_JSON` | `The request body contains invalid JSON.` |
| `404` | `PASSENGER_NOT_FOUND` | `Passenger Not found` |
| `409` | `PASSENGER_ALREADY_CHECKED_IN` | `Passenger already check-in` |
| `413` | `PAYLOAD_TOO_LARGE` | `The request body is too large.` |

Validation details can include:

| Field | Message |
| --- | --- |
| `bookingReference` | `Booking reference is required.` |
| `surname` | `Surname is required.` |
| `seat` | `Choose a seat from row 1-9 and letter A-C.` |
| `acceptedPolicies` | `Accept the travel policies before checking in.` |
| `baggage` | `Select a valid baggage option.` |
| `frequentFlyerNumber` | `Frequent flyer number must contain digits only.` |

## Passengers (REST CRUD + check-in)

The passenger view returned by all passenger endpoints:

```json
{
  "id": "pax-001",
  "bookingReference": "REF100",
  "surname": "Passenger",
  "fullName": "Alex Passenger",
  "flightNumber": "EM-402",
  "route": "BOG - MDE",
  "email": "alex.passenger@eemc.com",
  "checkedIn": false,
  "checkedInAt": null
}
```

### List passengers

```http
GET /api/v1/passengers
Authorization: Basic ...
```

`200 OK`:

```json
{
  "data": {
    "passengers": [
      {
        "id": "pax-001",
        "bookingReference": "REF100",
        "surname": "Passenger",
        "fullName": "Alex Passenger",
        "flightNumber": "EM-402",
        "route": "BOG - MDE",
        "email": "alex.passenger@eemc.com",
        "checkedIn": false,
        "checkedInAt": null
      }
    ]
  },
  "meta": { "requestId": "…", "timestamp": "…" }
}
```

### Create passenger

```http
POST /api/v1/passengers
Authorization: Basic ...
Content-Type: application/json
```

Request body:

```json
{
  "bookingReference": "NEW100",
  "surname": "Doe",
  "fullName": "Jane Doe",
  "flightNumber": "EM-777",
  "route": "BOG - MDE",
  "email": "jane.doe@eemc.com",
  "checkedIn": false
}
```

Fields:

| Field | Required | Rules |
| --- | --- | --- |
| `bookingReference` | yes | Non-empty string; unique across passengers (case-insensitive) |
| `surname` | yes | Non-empty string |
| `fullName` | yes | Non-empty string |
| `flightNumber` | yes | Non-empty string |
| `route` | yes | Non-empty string |
| `email` | yes | Valid email format (simple validation) |
| `checkedIn` | no | Boolean; defaults to `false`. When `true`, the server stores `checkedInAt` with the current timestamp. |

Successful response, `201 Created`:

```json
{
  "data": {
    "passenger": {
      "id": "pax-3f7c1f0e-6a5e-4ec3-9d6f-9c6f8b6b0a11",
      "bookingReference": "NEW100",
      "surname": "Doe",
      "fullName": "Jane Doe",
      "flightNumber": "EM-777",
      "route": "BOG - MDE",
      "email": "jane.doe@eemc.com",
      "checkedIn": false,
      "checkedInAt": null
    }
  },
  "meta": { "requestId": "…", "timestamp": "…" }
}
```

Create errors:

| Status | Code | Exact message / details |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `The request contains invalid data.` Details include each missing required field, `Enter a valid email address.` for bad email, or `checkedIn must be a boolean value.` |
| `409` | `PASSENGER_ALREADY_EXISTS` | `A passenger with this booking reference already exists.` |

### Get passenger by id

```http
GET /api/v1/passengers/:id
Authorization: Basic ...
```

`200 OK` returns `{ "data": { "passenger": { ... } }, "meta": ... }`. Unknown id → `404 PASSENGER_NOT_FOUND` (`Passenger Not found`).

### Check in passenger by id

```http
POST /api/v1/passengers/:id/check-in
Authorization: Basic ...
```

No request body is required. Marks the passenger checked in and stores the timestamp.

`200 OK`:

```json
{
  "data": {
    "passenger": {
      "id": "pax-3f7c1f0e-6a5e-4ec3-9d6f-9c6f8b6b0a11",
      "bookingReference": "NEW100",
      "surname": "Doe",
      "fullName": "Jane Doe",
      "flightNumber": "EM-777",
      "route": "BOG - MDE",
      "email": "jane.doe@eemc.com",
      "checkedIn": true,
      "checkedInAt": "2026-12-18T10:05:00.000Z"
    }
  },
  "meta": { "requestId": "…", "timestamp": "…" }
}
```

Errors:

| Status | Code | Exact message |
| --- | --- | --- |
| `404` | `PASSENGER_NOT_FOUND` | `Passenger Not found` |
| `409` | `PASSENGER_ALREADY_CHECKED_IN` | `Passenger already check-in` |

### Delete passenger

```http
DELETE /api/v1/passengers/:id
Authorization: Basic ...
```

Deletes the passenger regardless of `checkedIn` state. Related `checkins` audit rows are removed by `ON DELETE CASCADE`.

`200 OK`:

```json
{
  "data": {
    "deleted": true,
    "passenger": {
      "id": "pax-3f7c1f0e-6a5e-4ec3-9d6f-9c6f8b6b0a11",
      "bookingReference": "NEW100",
      "surname": "Doe",
      "fullName": "Jane Doe",
      "flightNumber": "EM-777",
      "route": "BOG - MDE",
      "email": "jane.doe@eemc.com",
      "checkedIn": true,
      "checkedInAt": "2026-12-18T10:05:00.000Z"
    }
  },
  "meta": { "requestId": "…", "timestamp": "…" }
}
```

Unknown id → `404 PASSENGER_NOT_FOUND` (`Passenger Not found`).

## Stateful data and reset

- Seeded passengers live in SQLite; see [`README.md`](../README.md#seeded-passengers).
- `REF200` is seeded already checked in and always returns `409 PASSENGER_ALREADY_CHECKED_IN`.
- `REF100` and `REF300` start eligible. Once checked in, they return `409` from search/check-in until deleted or reset.
- `npm run db:reset` deletes the local SQLite file and recreates the three seed rows.
- `npm run db:seed` inserts only missing seed rows (`INSERT OR IGNORE`); it never overwrites state changed through the API.

## Latency configuration

| Environment variable | Default |
| --- | --- |
| `API_LATENCY_MIN_MS` | `500` |
| `API_LATENCY_MAX_MS` | `800` |

The latency middleware is mounted on `/api/v1` after Basic Auth, so only authenticated responses get `X-Simulated-Latency-Ms`. Automated API tests construct the app with `{ latency: { minMs: 0, maxMs: 0 } }`.

## Unknown routes

Any unknown path under `/api/v1` requires valid credentials first (`401` without them) and then returns a structured `404`:

```json
{
  "error": {
    "code": "API_ROUTE_NOT_FOUND",
    "message": "The requested API route was not found.",
    "details": [],
    "requestId": "b05c4d7e-7b95-4b4c-9b19-4b8b09ddb501"
  },
  "meta": { "timestamp": "…" }
}
```

## curl examples

```bash
BASE="http://localhost:3000/api/v1"
AUTH="eemc_qa:eemc_qa_password"

# Missing credentials -> 401 AUTHENTICATION_REQUIRED
curl -i "$BASE/health"

# Wrong credentials -> 401 INVALID_CREDENTIALS
curl -i -u "wrong:credentials" "$BASE/health"

# Health -> 200
curl -i -u "$AUTH" "$BASE/health"

# Search eligible passenger
curl -i -u "$AUTH" "$BASE/bookings/search?bookingReference=REF100&surname=Passenger"

# Already checked in -> 409
curl -i -u "$AUTH" "$BASE/bookings/search?bookingReference=REF200&surname=Gomez"

# Create passenger without check-in -> 201
curl -i -u "$AUTH" -X POST "$BASE/passengers" \
  -H "Content-Type: application/json" \
  -d '{"bookingReference":"NEW100","surname":"Doe","fullName":"Jane Doe","flightNumber":"EM-777","route":"BOG - MDE","email":"jane.doe@eemc.com"}'

# Create passenger already checked in -> 201
curl -i -u "$AUTH" -X POST "$BASE/passengers" \
  -H "Content-Type: application/json" \
  -d '{"bookingReference":"NEW200","surname":"Roe","fullName":"Jane Roe","flightNumber":"EM-778","route":"BOG - MDE","email":"jane.roe@eemc.com","checkedIn":true}'

# Check in a passenger by id -> 200 (replace with an existing id)
curl -i -u "$AUTH" -X POST "$BASE/passengers/pax-001/check-in"

# Delete a passenger regardless of check-in state -> 200
curl -i -u "$AUTH" -X DELETE "$BASE/passengers/pax-001"

# Legacy UI check-in flow -> 201 (fresh/reset database required)
curl -i -u "$AUTH" -X POST "$BASE/checkin" \
  -H "Content-Type: application/json" \
  -d '{"bookingReference":"REF100","surname":"Passenger","seat":{"row":4,"letter":"B"},"baggage":"cabin-bag-10kg","acceptedPolicies":true}'
```
