export const SEAT_ROWS = Object.freeze(Array.from({ length: 9 }, (_, index) => index + 1));
export const SEAT_LETTERS = Object.freeze(['A', 'B', 'C']);

function randomInteger(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function formatSeat(row, letter) {
  return `${row}${letter}`;
}

/**
 * Returns a random seat in rows 1-9 and columns A-C, e.g. { row: 9, letter: 'A', label: '9A' }.
 */
export function assignRandomSeat() {
  const row = randomInteger(SEAT_ROWS[0], SEAT_ROWS[SEAT_ROWS.length - 1]);
  const letter = SEAT_LETTERS[randomInteger(0, SEAT_LETTERS.length - 1)];
  return { row, letter, label: formatSeat(row, letter) };
}

/**
 * Validates and normalizes a seat payload from the API.
 * Accepts numeric strings for the row so URL/form clients remain compatible.
 * Returns null when the seat is invalid.
 */
export function parseSeat(seat) {
  if (!seat || typeof seat !== 'object') {
    return null;
  }

  const row = Number(seat.row);
  const letter = typeof seat.letter === 'string' ? seat.letter.trim().toUpperCase() : '';

  if (!Number.isInteger(row) || !SEAT_ROWS.includes(row) || !SEAT_LETTERS.includes(letter)) {
    return null;
  }

  return { row, letter, label: formatSeat(row, letter) };
}
