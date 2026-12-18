function mapPassenger(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    bookingReference: row.booking_reference,
    surname: row.surname,
    fullName: row.full_name,
    flightNumber: row.flight_number,
    route: row.route,
    email: row.email,
    checkedIn: row.checked_in === 1,
    checkedInAt: row.checked_in_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * SQLite-backed passenger repository.
 *
 * Controllers and services depend on this small interface only, so storage
 * details (SQL, row mapping, prepared statements) stay in one place.
 */
export function createPassengerRepository(db) {
  const statements = {
    listAll: db.prepare('SELECT * FROM passengers ORDER BY booking_reference COLLATE NOCASE'),
    findById: db.prepare('SELECT * FROM passengers WHERE id = ?'),
    findByBookingReference: db.prepare(
      'SELECT * FROM passengers WHERE booking_reference = ? COLLATE NOCASE',
    ),
    findByBookingReferenceAndSurname: db.prepare(
      'SELECT * FROM passengers WHERE booking_reference = ? COLLATE NOCASE AND surname = ? COLLATE NOCASE',
    ),
    insert: db.prepare(`
      INSERT INTO passengers (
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
    `),
    markCheckedIn: db.prepare(`
      UPDATE passengers
      SET checked_in = 1, checked_in_at = @checkedInAt, updated_at = @updatedAt
      WHERE id = @id AND checked_in = 0
    `),
    deleteById: db.prepare('DELETE FROM passengers WHERE id = ?'),
  };

  function findById(id) {
    if (typeof id !== 'string' || !id.trim()) {
      return null;
    }

    return mapPassenger(statements.findById.get(id.trim()));
  }

  return {
    listAll() {
      return statements.listAll.all().map(mapPassenger);
    },

    findById,

    findByBookingReference(bookingReference) {
      if (typeof bookingReference !== 'string' || !bookingReference.trim()) {
        return null;
      }

      return mapPassenger(statements.findByBookingReference.get(bookingReference.trim()));
    },

    findByBookingReferenceAndSurname(bookingReference, surname) {
      if (
        typeof bookingReference !== 'string' ||
        !bookingReference.trim() ||
        typeof surname !== 'string' ||
        !surname.trim()
      ) {
        return null;
      }

      return mapPassenger(
        statements.findByBookingReferenceAndSurname.get(bookingReference.trim(), surname.trim()),
      );
    },

    create(passenger) {
      statements.insert.run({
        id: passenger.id,
        bookingReference: passenger.bookingReference,
        surname: passenger.surname,
        fullName: passenger.fullName,
        flightNumber: passenger.flightNumber,
        route: passenger.route,
        email: passenger.email,
        checkedIn: passenger.checkedIn ? 1 : 0,
        checkedInAt: passenger.checkedIn ? passenger.checkedInAt : null,
        createdAt: passenger.createdAt,
        updatedAt: passenger.updatedAt,
      });

      return findById(passenger.id);
    },

    /** Atomically checks in a passenger. Returns null if not found or already checked in. */
    markCheckedIn(id, checkedInAt) {
      const result = statements.markCheckedIn.run({
        id,
        checkedInAt,
        updatedAt: checkedInAt,
      });

      if (result.changes === 0) {
        return null;
      }

      return findById(id);
    },

    deleteById(id) {
      return statements.deleteById.run(id).changes > 0;
    },
  };
}
