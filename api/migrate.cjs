const path = require('node:path');
const { runner } = require('node-pg-migrate');

async function migrate() {
  if (!process.env.DATABASE_URL) {
    throw new Error('Укажите DATABASE_URL в .env');
  }

  await runner({
    databaseUrl: process.env.DATABASE_URL,
    dir: path.join(__dirname, 'migrations'),
    migrationsTable: 'schema_migrations',
    direction: 'up',
  });
}

migrate().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
