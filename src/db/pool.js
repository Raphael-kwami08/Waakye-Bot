// This file creates one shared connection to the database that the
// rest of the app reuses, instead of opening a new connection every
// time we need to read or write something (which would be slow).
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle database client', err);
});

module.exports = pool;
