const pool = require('../db/pool');

// Works out the total price of one cart line: the main item, its
// extras, and its drink (if any), all multiplied out correctly.
function lineTotal(item) {
  let total = Number(item.unit_price) * item.quantity;
  for (const extra of item.extras || []) {
    total += Number(extra.price);
  }
  if (item.drink) {
    total += Number(item.drink.price) * item.drink.quantity;
  }
  return total;
}

function cartTotal(cart) {
  return cart.reduce((sum, item) => sum + lineTotal(item), 0);
}

// Safely hands out the next "Order #4" style number for a branch,
// resetting each day. Uses an atomic upsert so two orders arriving
// at the exact same instant can never get the same number.
async function getNextDailyNumber(client, branchId) {
  const today = new Date().toISOString().slice(0, 10);
  const { rows } = await client.query(
    `INSERT INTO daily_order_counters (branch_id, order_date, last_number)
     VALUES ($1, $2, 1)
     ON CONFLICT (branch_id, order_date)
     DO UPDATE SET last_number = daily_order_counters.last_number + 1
     RETURNING last_number`,
    [branchId, today]
  );
  return rows[0].last_number;
}

// Creates the order and every line item inside it, all in one
// transaction so we never end up with a half-saved order.
async function createOrder({ branchId, customerId, cart, fulfillmentType, deliveryAddress, paymentStatus }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const dailySequence = await getNextDailyNumber(client, branchId);
    const total = cartTotal(cart);

    const orderResult = await client.query(
      `INSERT INTO orders (daily_sequence, branch_id, customer_id, fulfillment_type, delivery_address, total_amount, payment_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, daily_sequence`,
      [dailySequence, branchId, customerId, fulfillmentType, deliveryAddress || null, total, paymentStatus]
    );
    const orderId = orderResult.rows[0].id;

    for (const item of cart) {
      await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, quantity, notes, unit_price, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [orderId, item.menu_item_id, item.quantity, item.notes || null, item.unit_price, Number(item.unit_price) * item.quantity]
      );

      for (const extra of item.extras || []) {
        await client.query(
          `INSERT INTO order_items (order_id, menu_item_id, quantity, notes, unit_price, subtotal)
           VALUES ($1, $2, 1, $3, $4, $4)`,
          [orderId, extra.menu_item_id, `Extra for ${item.name}`, extra.price]
        );
      }

      if (item.drink) {
        await client.query(
          `INSERT INTO order_items (order_id, menu_item_id, quantity, notes, unit_price, subtotal)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [orderId, item.drink.menu_item_id, item.drink.quantity, null, item.drink.price, Number(item.drink.price) * item.drink.quantity]
        );
      }
    }

    await client.query('COMMIT');
    return { id: orderId, dailySequence, total };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function getLatestOrderForCustomer(customerId) {
  const { rows } = await pool.query(
    `SELECT o.daily_sequence, o.status, b.name AS branch_name
     FROM orders o JOIN branches b ON b.id = o.branch_id
     WHERE o.customer_id = $1
     ORDER BY o.created_at DESC LIMIT 1`,
    [customerId]
  );
  return rows[0];
}

// An order is "live" if it's still being worked on and was placed in
// the last 4 hours. Used to tell apart "hi, I want to order again"
// from "hi, about the order I already placed".
async function getLiveOrderForCustomer(customerId) {
  const { rows } = await pool.query(
    `SELECT o.daily_sequence, o.status, b.name AS branch_name
     FROM orders o JOIN branches b ON b.id = o.branch_id
     WHERE o.customer_id = $1
       AND o.status IN ('received', 'preparing', 'ready')
       AND o.created_at > now() - interval '4 hours'
     ORDER BY o.created_at DESC LIMIT 1`,
    [customerId]
  );
  return rows[0];
}

module.exports = { cartTotal, lineTotal, createOrder, getLatestOrderForCustomer, getLiveOrderForCustomer };
