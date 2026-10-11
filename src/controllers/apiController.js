const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');
const alertService = require('../services/alertService');
const customerNotify = require('../services/customerNotify');

const VALID_STATUSES = ['received', 'preparing', 'ready', 'completed', 'cancelled'];
const VALID_CATEGORIES = ['food', 'extra', 'drink'];

// ============================================================
// Login
// ============================================================
async function login(req, res) {
  const { phoneOrEmail, password } = req.body;
  const { rows } = await pool.query('SELECT * FROM staff_users WHERE phone_or_email = $1', [phoneOrEmail]);
  const user = rows[0];

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Incorrect phone/email or password' });
  }

  const token = jwt.sign({ id: user.id, name: user.name, role: user.role }, process.env.JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, name: user.name, role: user.role });
}

// ============================================================
// Orders — the live feed
// ============================================================
async function listOrders(req, res) {
  const { status } = req.query;
  const params = [];
  let where = '';
  if (status) {
    params.push(status);
    where = `WHERE o.status = $${params.length}`;
  }

  const { rows } = await pool.query(
    `SELECT o.id, o.daily_sequence, o.status, o.fulfillment_type, o.delivery_address,
            o.total_amount, o.payment_status, o.created_at,
            b.name AS branch_name, c.whatsapp_number, c.name AS customer_name,
            COALESCE(
              json_agg(
                json_build_object('name', mi.name, 'quantity', oi.quantity, 'notes', oi.notes, 'subtotal', oi.subtotal)
                ORDER BY oi.id
              ) FILTER (WHERE oi.id IS NOT NULL), '[]'
            ) AS items
     FROM orders o
     JOIN branches b ON b.id = o.branch_id
     JOIN customers c ON c.id = o.customer_id
     LEFT JOIN order_items oi ON oi.order_id = o.id
     LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
     ${where}
     GROUP BY o.id, b.name, c.whatsapp_number, c.name
     ORDER BY o.created_at DESC
     LIMIT 100`,
    params
  );
  res.json(rows);
}

async function updateOrderStatus(req, res) {
  const id = Number(req.params.id);
  const { status } = req.body;
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'Invalid order id' });
  }
  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Status must be one of: ${VALID_STATUSES.join(', ')}` });
  }

  const { rows } = await pool.query(
    `SELECT o.id, o.status, o.daily_sequence, o.fulfillment_type, b.name AS branch_name,
            c.id AS customer_id, c.whatsapp_number
     FROM orders o JOIN branches b ON b.id = o.branch_id JOIN customers c ON c.id = o.customer_id
     WHERE o.id = $1`,
    [id]
  );
  const order = rows[0];
  if (!order) return res.status(404).json({ error: 'Order not found' });

  await pool.query('UPDATE orders SET status = $1, updated_at = now() WHERE id = $2', [status, id]);

  // Tell the customer when their order is ready or cancelled — but
  // only when the status genuinely changed, so a double-tap on the
  // button can't message them twice.
  let notified = null;
  if (order.status !== status && (status === 'ready' || status === 'cancelled')) {
    notified = await customerNotify.notifyOrderStatus({ ...order, status });
    if (!notified) {
      await alertService.createAlert({
        customerId: order.customer_id,
        whatsappNumber: order.whatsapp_number,
        reason: 'notify_failed',
        detail: `Order #${order.daily_sequence} (${order.branch_name}) is now ${status}, but the customer could not be messaged automatically. Please let them know.`,
      });
    }
  }

  res.json({ success: true, notified, whatsappNumber: order.whatsapp_number });
}

// ============================================================
// Staff alerts
// ============================================================
async function listAlerts(req, res) {
  res.json(await alertService.listOpenAlerts());
}

async function resolveAlert(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid alert id' });
  await alertService.resolveAlert(id);
  res.json({ success: true });
}

// ============================================================
// Menu management
// ============================================================
async function listMenu(req, res) {
  const { rows } = await pool.query(
    `SELECT mi.id, mi.name, mi.description, mi.price, mi.category, mi.is_available, b.id AS branch_id, b.name AS branch_name
     FROM menu_items mi JOIN branches b ON b.id = mi.branch_id
     ORDER BY b.id, mi.category, mi.name`
  );
  res.json(rows);
}

async function createMenuItem(req, res) {
  const { branchId, name, description, price, category } = req.body;
  if (!branchId || !name || !price || !VALID_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'branchId, name, price and a valid category are required' });
  }
  const { rows } = await pool.query(
    `INSERT INTO menu_items (branch_id, name, description, price, category) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [branchId, name, description || null, price, category]
  );
  res.json({ id: rows[0].id });
}

async function updateMenuItem(req, res) {
  const { id } = req.params;
  const { name, description, price, isAvailable } = req.body;
  await pool.query(
    `UPDATE menu_items SET
       name = COALESCE($1, name),
       description = COALESCE($2, description),
       price = COALESCE($3, price),
       is_available = COALESCE($4, is_available)
     WHERE id = $5`,
    [name ?? null, description ?? null, price ?? null, isAvailable ?? null, id]
  );
  res.json({ success: true });
}

// ============================================================
// Daily summary
// ============================================================
async function dailySummary(req, res) {
  const totals = await pool.query(
    `SELECT COUNT(*)::int AS order_count, COALESCE(SUM(total_amount), 0) AS revenue
     FROM orders WHERE order_date = CURRENT_DATE AND status != 'cancelled'`
  );

  const popular = await pool.query(
    `SELECT mi.name, SUM(oi.quantity)::int AS total_quantity
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN menu_items mi ON mi.id = oi.menu_item_id
     WHERE o.order_date = CURRENT_DATE AND o.status != 'cancelled'
     GROUP BY mi.name
     ORDER BY total_quantity DESC
     LIMIT 5`
  );

  res.json({
    orderCount: totals.rows[0].order_count,
    revenue: Number(totals.rows[0].revenue),
    popularItems: popular.rows,
  });
}

module.exports = { login, listOrders, updateOrderStatus, listAlerts, resolveAlert, listMenu, createMenuItem, updateMenuItem, dailySummary };
