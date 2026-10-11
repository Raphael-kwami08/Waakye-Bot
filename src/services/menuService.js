const pool = require('../db/pool');

async function getBranches() {
  const { rows } = await pool.query('SELECT id, name FROM branches ORDER BY id');
  return rows;
}

async function getBranchById(id) {
  const { rows } = await pool.query('SELECT id, name FROM branches WHERE id = $1', [id]);
  return rows[0];
}

async function getMenuItems(branchId, category) {
  const { rows } = await pool.query(
    `SELECT id, name, description, price FROM menu_items
     WHERE branch_id = $1 AND category = $2 AND is_available = true
     ORDER BY id`,
    [branchId, category]
  );
  return rows;
}

async function getMenuItemById(id) {
  const { rows } = await pool.query('SELECT id, name, description, price, category FROM menu_items WHERE id = $1', [id]);
  return rows[0];
}

module.exports = { getBranches, getBranchById, getMenuItems, getMenuItemById };
