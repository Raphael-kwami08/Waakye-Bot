// Run this once per person who needs dashboard access (the owner,
// and later any staff). There's no public sign-up page on purpose —
// only someone who already has access to this server can create a
// login, which keeps random people from registering themselves.
//
// Usage: node scripts/create-staff-user.js

require('dotenv').config();
const readline = require('readline');
const bcrypt = require('bcrypt');
const pool = require('../src/db/pool');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((resolve) => rl.question(q, resolve));

async function main() {
  const name = await ask('Full name: ');
  const phoneOrEmail = await ask('Phone number or email (this is the login username): ');
  const password = await ask('Password: ');
  const roleInput = (await ask('Role — owner or staff? [owner]: ')) || 'owner';
  const role = roleInput.trim().toLowerCase() === 'staff' ? 'staff' : 'owner';

  const passwordHash = await bcrypt.hash(password, 10);

  await pool.query(
    `INSERT INTO staff_users (name, phone_or_email, role, password_hash) VALUES ($1, $2, $3, $4)`,
    [name.trim(), phoneOrEmail.trim(), role, passwordHash]
  );

  console.log(`\n✅ Created ${role} account for ${name}. They can now log into the dashboard with "${phoneOrEmail}".`);
  rl.close();
  await pool.end();
}

main().catch((err) => {
  console.error('Could not create the account:', err.message);
  process.exit(1);
});
