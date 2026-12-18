import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SEED_FILE = fileURLToPath(new URL('./seeds/passengers.json', import.meta.url));

function readSeedPassengers() {
  const records = JSON.parse(readFileSync(SEED_FILE, 'utf8'));

  if (!Array.isArray(records)) {
    throw new Error('Passenger seed file must contain a JSON array.');
  }

  return records;
}

/**
 * Inserts the initial passenger fixtures idempotently.
 *
 * `INSERT OR IGNORE` keyed by the primary key and the unique booking reference
 * means running this on every startup (or via `npm run db:seed`) is safe:
 * existing rows, including state changed by the API, are never overwritten.
 */
export function seedDatabase(db) {
  const insert = db.prepare(`
    INSERT OR IGNORE INTO passengers (
      id,
      booking_reference,
      surname,
      full_name,
      flight_number,
      route,
      email,
      checked_in,
      checked_in_at,
      created_at,
      updated_at
    ) VALUES (
      @id,
      @bookingReference,
      @surname,
      @fullName,
      @flightNumber,
      @route,
      @email,
      @checkedIn,
      @checkedInAt,
      @createdAt,
      @updatedAt
    )
  `);

  const createdAt = new Date().toISOString();
  let inserted = 0;

  const seed = db.transaction((records) => {
    for (const record of records) {
      const result = insert.run({
        id: record.id,
        bookingReference: record.bookingReference,
        surname: record.surname,
        fullName: record.fullName,
        flightNumber: record.flightNumber,
        route: record.route,
        email: record.email,
        checkedIn: record.checkedIn ? 1 : 0,
        checkedInAt: record.checkedIn ? record.checkedInAt : null,
        createdAt,
        updatedAt: createdAt,
      });

      inserted += result.changes;
    }
  });

  seed(readSeedPassengers());

  return { inserted };
}
