import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { openDatabase, removeDatabaseFiles } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seed.js';

let tempDir;
let filename;

beforeEach(() => {
  tempDir = mkdtempSync(path.join(os.tmpdir(), 'eemc-db-'));
  filename = path.join(tempDir, 'test.sqlite');
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

function count(db, table) {
  return db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count;
}

describe('SQLite schema, migrations and seed', () => {
  it('creates the schema once and seeds the three initial passengers', () => {
    const db = openDatabase({ filename, seed: true });

    assert.deepEqual(db.migrations.newlyApplied, ['001_create_core_tables.sql']);
    assert.equal(db.seedResult.inserted, 3);
    assert.equal(count(db, 'schema_migrations'), 1);
    assert.equal(count(db, 'passengers'), 3);
    assert.equal(count(db, 'checkins'), 0);

    const seeded = db
      .prepare('SELECT id, booking_reference, checked_in, checked_in_at FROM passengers ORDER BY id')
      .all();
    assert.deepEqual(seeded, [
      { id: 'pax-001', booking_reference: 'REF100', checked_in: 0, checked_in_at: null },
      { id: 'pax-002', booking_reference: 'REF200', checked_in: 1, checked_in_at: '2026-01-10T08:00:00.000Z' },
      { id: 'pax-003', booking_reference: 'REF300', checked_in: 0, checked_in_at: null },
    ]);

    db.close();
  });

  it('is idempotent across seed calls and database reopens', () => {
    let db = openDatabase({ filename, seed: true });
    assert.equal(seedDatabase(db).inserted, 0);
    assert.equal(seedDatabase(db).inserted, 0);
    db.close();

    db = openDatabase({ filename, seed: true });
    assert.deepEqual(db.migrations.newlyApplied, []);
    assert.equal(db.seedResult.inserted, 0);
    assert.equal(count(db, 'schema_migrations'), 1);
    assert.equal(count(db, 'passengers'), 3);
    db.close();
  });

  it('does not overwrite passenger state changed through the application', () => {
    let db = openDatabase({ filename, seed: true });
    db.prepare(
      "UPDATE passengers SET checked_in = 1, checked_in_at = '2026-12-18T12:00:00.000Z' WHERE id = 'pax-001'",
    ).run();
    db.close();

    db = openDatabase({ filename, seed: true });
    const passenger = db.prepare("SELECT checked_in, checked_in_at FROM passengers WHERE id = 'pax-001'").get();
    assert.equal(passenger.checked_in, 1);
    assert.equal(passenger.checked_in_at, '2026-12-18T12:00:00.000Z');
    assert.equal(count(db, 'passengers'), 3);
    db.close();
  });

  it('removes database sidecar files on reset and recreates fresh seed data', () => {
    let db = openDatabase({ filename, seed: true });
    db.prepare("UPDATE passengers SET checked_in = 1, checked_in_at = '2026-12-18T12:00:00.000Z' WHERE id = 'pax-001'").run();
    db.close();

    removeDatabaseFiles(filename);

    db = openDatabase({ filename, seed: true });
    assert.equal(count(db, 'passengers'), 3);
    const passenger = db.prepare("SELECT checked_in FROM passengers WHERE id = 'pax-001'").get();
    assert.equal(passenger.checked_in, 0);
    db.close();
  });

  it('enforces foreign keys and cascades check-in audit rows on passenger delete', () => {
    const db = openDatabase({ filename, seed: true });
    db.prepare(
      `INSERT INTO checkins (
        id, passenger_id, booking_reference, seat_row, seat_letter, seat_label,
        baggage_code, frequent_flyer_number, confirmation_code, checked_in_at, created_at
      ) VALUES (
        'chk-1', 'pax-001', 'REF100', 4, 'B', '4B',
        'cabin-bag-10kg', NULL, 'EEMC-ABC123', '2026-12-18T12:00:00.000Z', '2026-12-18T12:00:00.000Z'
      )`,
    ).run();
    assert.equal(count(db, 'checkins'), 1);

    db.prepare("DELETE FROM passengers WHERE id = 'pax-001'").run();
    assert.equal(count(db, 'checkins'), 0);
    assert.equal(count(db, 'passengers'), 2);
    db.close();
  });
});
