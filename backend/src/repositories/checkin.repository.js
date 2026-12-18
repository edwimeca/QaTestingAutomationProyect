function mapCheckin(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    passengerId: row.passenger_id,
    bookingReference: row.booking_reference,
    seat: {
      row: row.seat_row,
      letter: row.seat_letter,
      label: row.seat_label,
    },
    baggageCode: row.baggage_code,
    frequentFlyerNumber: row.frequent_flyer_number ?? null,
    confirmationCode: row.confirmation_code,
    checkedInAt: row.checked_in_at,
    createdAt: row.created_at,
  };
}

/**
 * SQLite-backed audit repository for completed check-ins. Rows are removed
 * automatically by the foreign key cascade when their passenger is deleted.
 */
export function createCheckinRepository(db) {
  const statements = {
    insert: db.prepare(`
      INSERT INTO checkins (
        id,
        passenger_id,
        booking_reference,
        seat_row,
        seat_letter,
        seat_label,
        baggage_code,
        frequent_flyer_number,
        confirmation_code,
        checked_in_at,
        created_at
      ) VALUES (
        @id,
        @passengerId,
        @bookingReference,
        @seatRow,
        @seatLetter,
        @seatLabel,
        @baggageCode,
        @frequentFlyerNumber,
        @confirmationCode,
        @checkedInAt,
        @createdAt
      )
    `),
    findById: db.prepare('SELECT * FROM checkins WHERE id = ?'),
    listRecent: db.prepare('SELECT * FROM checkins ORDER BY checked_in_at DESC, id DESC LIMIT ?'),
  };

  function findById(id) {
    if (typeof id !== 'string' || !id.trim()) {
      return null;
    }

    return mapCheckin(statements.findById.get(id.trim()));
  }

  return {
    save(record) {
      statements.insert.run({
        id: record.id,
        passengerId: record.passengerId,
        bookingReference: record.bookingReference,
        seatRow: record.seat.row,
        seatLetter: record.seat.letter,
        seatLabel: record.seat.label,
        baggageCode: record.baggage.code,
        frequentFlyerNumber: record.frequentFlyerNumber ?? null,
        confirmationCode: record.confirmationCode,
        checkedInAt: record.checkedInAt,
        createdAt: record.createdAt,
      });

      return findById(record.id);
    },

    findById,

    listRecent(limit = 200) {
      const safeLimit = Math.max(1, Math.min(Number(limit) || 200, 200));
      return statements.listRecent.all(safeLimit).map(mapCheckin);
    },
  };
}
