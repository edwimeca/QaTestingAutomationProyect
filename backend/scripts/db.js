import { config } from '../src/config.js';
import { openDatabase, removeDatabaseFiles } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seed.js';

const command = (process.argv[2] ?? 'migrate').toLowerCase();
const filename = config.database.path;

function printSummary(db, label) {
  const passengers = db.prepare('SELECT COUNT(*) AS count FROM passengers').get().count;
  const checkins = db.prepare('SELECT COUNT(*) AS count FROM checkins').get().count;
  const migrations = db.prepare('SELECT COUNT(*) AS count FROM schema_migrations').get().count;

  console.log(`${label}: ${filename}`);
  console.log(`  migrations: ${migrations}`);
  console.log(`  passengers: ${passengers}`);
  console.log(`  checkins:   ${checkins}`);
}

function migrate() {
  const db = openDatabase({ filename, seed: false });
  try {
    console.log(
      `Database migrated: ${filename} (${db.migrations.newlyApplied.length} new migration(s))`,
    );
  } finally {
    db.close();
  }
}

function seed() {
  const db = openDatabase({ filename, seed: false });
  try {
    const result = seedDatabase(db);
    console.log(`Seed complete: ${filename} (${result.inserted} passenger(s) inserted)`);
  } finally {
    db.close();
  }
}

function reset() {
  removeDatabaseFiles(filename);
  const db = openDatabase({ filename, seed: true });
  try {
    console.log(`Database reset and seeded: ${filename}`);
    printSummary(db, 'Ready');
  } finally {
    db.close();
  }
}

function status() {
  const db = openDatabase({ filename, seed: config.database.seed });
  try {
    printSummary(db, 'Database status');
  } finally {
    db.close();
  }
}

switch (command) {
  case 'migrate':
    migrate();
    break;
  case 'seed':
    seed();
    break;
  case 'reset':
    reset();
    break;
  case 'status':
    status();
    break;
  default:
    console.error(`Unknown database command "${command}". Use migrate, seed, reset, or status.`);
    process.exitCode = 1;
}
