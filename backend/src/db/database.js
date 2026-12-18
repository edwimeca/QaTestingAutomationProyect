import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { runMigrations } from './migrate.js';
import { seedDatabase } from './seed.js';

/**
 * Opens (and creates when needed) the local SQLite database file, applies
 * pending migrations and optionally inserts the idempotent passenger seed.
 */
export function openDatabase({ filename, seed = true } = {}) {
  if (!filename) {
    throw new Error('A SQLite database filename is required.');
  }

  if (filename !== ':memory:') {
    mkdirSync(path.dirname(filename), { recursive: true });
  }

  const db = new Database(filename);
  db.pragma('foreign_keys = ON');

  if (filename !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }

  const migrations = runMigrations(db);
  const seedResult = seed ? seedDatabase(db) : { inserted: 0 };

  return Object.assign(db, {
    migrations,
    seedResult,
  });
}

/** Removes a SQLite database file and its WAL sidecar files. */
export function removeDatabaseFiles(filename) {
  if (!filename || filename === ':memory:') {
    return;
  }

  for (const suffix of ['', '-wal', '-shm']) {
    rmSync(`${filename}${suffix}`, { force: true });
  }
}
