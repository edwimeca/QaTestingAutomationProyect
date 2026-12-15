# EEMC Airline API Reference

Base URL: `http://localhost:3000/api/v1`

All responses are JSON. All `/api/v1` responses are deliberately delayed by **500–800 ms** by default so automated tests must handle asynchronous UI states.

## Response envelope

Successful response:

```json
{
  "data": {},
  "meta": {
    "requestId": "b05c4d7e-7b95-4b4c-9b19-4b8b09ddb501",
    "timestamp": "2026-12-14T10:00:00.000Z"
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
    "timestamp": "2026-12-14T10:00:00.000Z"
  }
}
```

### Headers

| Header | Direction | Meaning |
| --- | --- | --- |
| `X-Request-Id` | response | Correlation ID; defaults to a generated UUID |
| `X-Request-Id` | request (optional) | Client-supplied correlation ID, up to 128 characters |
| `X-Simulated-Latency-Ms` | response | Delay applied to this API response |
| `Cache-Control: no-store` | response | API responses are never cached |

## Health

```http
GET /api/v1/health
```

```json
{
  "data": {
    "status": "ok",
    "service": "eemc-airline-checkin-api",
    "version": "v1.0.0-qa",
    "simulatedLatency": {
      "minMs": 500,
      "maxMs": 800
    },
    "uptimeSeconds": 12
  },
  "meta": {
    "requestId": "…",
    "timestamp": "…"
  }
}
```

## Search booking

```http
GET /api/v1/bookings/search?bookingReference=REF100&surname=Passenger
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
      "bookingReference": "REF100",
      "surname": "Passenger",
      "fullName": "Alex Passenger",
      "flightNumber": "EM-402",
      "route": "BOG - MDE",
      "email": "alex.passenger@eemc.com",
      "checkedIn": false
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

`seatAssignment` is randomly generated in row `1–9` and column `A–C` on each successful search. It is a suggestion used to initialise the seat controls; the check-in endpoint re-validates the final selected seat.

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

## Check in

```http
POST /api/v1/checkin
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
      "bookingReference": "REF100",
      "surname": "Passenger",
      "fullName": "Alex Passenger",
      "flightNumber": "EM-402",
      "route": "BOG - MDE",
      "email": "alex.passenger@eemc.com",
      "checkedIn": false
    },
    "checkIn": {
      "confirmationCode": "EEMC-A1B2C3",
      "checkedInAt": "2026-12-14T10:02:30.000Z",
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
- `passenger.checkedIn` intentionally remains `false` after check-in. See the repeatability section below.
- The endpoint is not idempotent from a record-keeping perspective; each successful call creates a new audit record and confirmation code. The UI prevents duplicate submissions while a request is in flight.

Check-in errors:

| Status | Code | Exact message |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `The request contains invalid data.` |
| `404` | `PASSENGER_NOT_FOUND` | `Passenger Not found` |
| `409` | `PASSENGER_ALREADY_CHECKED_IN` | `Passenger already check-in` |
| `400` | `INVALID_JSON` | `The request body contains invalid JSON.` |
| `413` | `PAYLOAD_TOO_LARGE` | The request body is too large. |

Validation details can include:

| Field | Message |
| --- | --- |
| `bookingReference` | `Booking reference is required.` |
| `surname` | `Surname is required.` |
| `seat` | `Choose a seat from row 1-9 and letter A-C.` |
| `acceptedPolicies` | `Accept the travel policies before checking in.` |
| `baggage` | `Select a valid baggage option.` |
| `frequentFlyerNumber` | `Frequent flyer number must contain digits only.` |

## Infinite repeatability by design

The API never mutates the seeded passenger record during check-in. Completed check-ins are stored in a bounded, separate in-memory audit repository.

Consequences:

- Repeated `GET /bookings/search` + `POST /checkin` for `REF100` and `REF300` always succeeds.
- `REF200` always returns `409` because its seed has `checkedIn: true`.
- No cleanup endpoint is required, and tests remain independent across runs.
- The audit repository keeps the last 200 check-ins only; it is not exposed through the public API.

## Latency configuration

| Environment variable | Default |
| --- | --- |
| `API_LATENCY_MIN_MS` | `500` |
| `API_LATENCY_MAX_MS` | `800` |

The latency middleware is mounted on `/api/v1` only. Static frontend assets are served without artificial delay. Automated API tests construct the app with `{ latency: { minMs: 0, maxMs: 0 } }`.

## Unknown routes

Any unknown path under `/api` returns a structured `404`:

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
# Health
curl -i "http://localhost:3000/api/v1/health"

# Search
curl -i "http://localhost:3000/api/v1/bookings/search?bookingReference=REF100&surname=Passenger"

# Already checked in
curl -i "http://localhost:3000/api/v1/bookings/search?bookingReference=REF200&surname=Gomez"

# Check in
curl -i -X POST "http://localhost:3000/api/v1/checkin" \
  -H "Content-Type: application/json" \
  -d '{"bookingReference":"REF100","surname":"Passenger","seat":{"row":4,"letter":"B"},"baggage":"cabin-bag-10kg","acceptedPolicies":true}'
```
