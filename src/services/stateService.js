const pool = require('../db/pool');

const STALE_MS = 2 * 60 * 60 * 1000; // 2 hours, matching our stale-cart rule

async function getOrCreateCustomer(whatsappNumber) {
  const { rows } = await pool.query(
    `INSERT INTO customers (whatsapp_number)
     VALUES ($1)
     ON CONFLICT (whatsapp_number) DO UPDATE SET whatsapp_number = EXCLUDED.whatsapp_number
     RETURNING id, whatsapp_number`,
    [whatsappNumber]
  );
  return rows[0];
}

// Loads the customer's current spot in the ordering flow. If their
// last activity was over 2 hours ago, we treat it as stale and wipe
// it — same rule we designed earlier — so they start fresh instead
// of resuming a possibly outdated cart.
async function getState(customerId) {
  const { rows } = await pool.query(
    `SELECT * FROM conversation_state WHERE customer_id = $1`,
    [customerId]
  );
  const state = rows[0];
  if (!state) return null;

  const ageMs = Date.now() - new Date(state.last_interaction_at).getTime();
  if (ageMs > STALE_MS) {
    await clearState(customerId);
    return null;
  }
  return state;
}

async function saveState(customerId, { currentStep, selectedBranchId, cartData, pendingItem }) {
  await pool.query(
    `INSERT INTO conversation_state (customer_id, current_step, selected_branch_id, cart_data, pending_item, last_interaction_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (customer_id) DO UPDATE SET
       current_step = EXCLUDED.current_step,
       selected_branch_id = EXCLUDED.selected_branch_id,
       cart_data = EXCLUDED.cart_data,
       pending_item = EXCLUDED.pending_item,
       miss_count = 0,
       last_interaction_at = now()`,
    [customerId, currentStep, selectedBranchId, JSON.stringify(cartData || []), pendingItem ? JSON.stringify(pendingItem) : null]
  );
}

// Counts one more "I didn't understand that" in a row for this
// customer, and returns the new total. (Any successful step resets it.)
async function bumpMisses(customerId) {
  const { rows } = await pool.query(
    'UPDATE conversation_state SET miss_count = miss_count + 1 WHERE customer_id = $1 RETURNING miss_count',
    [customerId]
  );
  return rows[0] ? rows[0].miss_count : 1;
}

// Wipes the conversation clean — used once an order is completed,
// or when a stale (2h+) cart gets discarded.
async function clearState(customerId) {
  await pool.query('DELETE FROM conversation_state WHERE customer_id = $1', [customerId]);
}

async function markCustomerOrdered(customerId) {
  await pool.query('UPDATE customers SET last_order_at = now() WHERE id = $1', [customerId]);
}

module.exports = { getOrCreateCustomer, getState, saveState, bumpMisses, clearState, markCustomerOrdered };
