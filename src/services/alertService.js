// Everything about "a human needs to look at this" lives here.
// An alert is a row in staff_alerts that shows up on the dashboard's
// Alerts tab (and, optionally, as a Telegram message).
const pool = require('../db/pool');
const { notifyStaff } = require('./notifyService');

const LABELS = {
  confused: 'Bot needs help',
  order_change: 'Order change request',
  customer_message: 'Customer message',
  media: 'Customer sent a file or voice note',
  notify_failed: 'Customer was not messaged',
  error: 'System error',
};

const OPEN_CONVERSATION_REASONS = ['confused', 'order_change', 'customer_message'];

function waLink(number) {
  return `https://wa.me/${String(number).replace(/\D/g, '')}`;
}

// Raises an alert. If this customer already has an open alert for
// the same reason, the new detail is added to it instead of creating
// a pile of duplicates.
async function createAlert({ customerId = null, whatsappNumber, reason, detail }) {
  const existing = await pool.query(
    `SELECT id FROM staff_alerts
     WHERE whatsapp_number = $1 AND reason = $2 AND resolved_at IS NULL
     ORDER BY id DESC LIMIT 1`,
    [whatsappNumber, reason]
  );

  if (existing.rows[0]) {
    await pool.query(
      `UPDATE staff_alerts
       SET detail = right(coalesce(detail, '') || E'\n' || $1, 1500), updated_at = now()
       WHERE id = $2`,
      [detail, existing.rows[0].id]
    );
    return { created: false };
  }

  await pool.query(
    `INSERT INTO staff_alerts (customer_id, whatsapp_number, reason, detail) VALUES ($1, $2, $3, $4)`,
    [customerId, whatsappNumber, reason, detail]
  );
  await notifyStaff(`⚠️ ${LABELS[reason] || reason}\nCustomer: ${whatsappNumber}\n${detail}\nReply on WhatsApp: ${waLink(whatsappNumber)}`);
  return { created: true };
}

// Adds a customer's follow-up message to their open conversation
// alert, or starts a new one if there isn't one.
async function addCustomerMessage({ customerId, whatsappNumber, text }) {
  const open = await pool.query(
    `SELECT id FROM staff_alerts
     WHERE whatsapp_number = $1 AND resolved_at IS NULL AND reason = ANY($2)
     ORDER BY id DESC LIMIT 1`,
    [whatsappNumber, OPEN_CONVERSATION_REASONS]
  );

  if (open.rows[0]) {
    await pool.query(
      `UPDATE staff_alerts
       SET detail = right(coalesce(detail, '') || E'\n' || $1, 1500), updated_at = now()
       WHERE id = $2`,
      [`Customer: ${text}`, open.rows[0].id]
    );
    await notifyStaff(`💬 ${whatsappNumber}: ${text}\n${waLink(whatsappNumber)}`);
    return;
  }
  await createAlert({ customerId, whatsappNumber, reason: 'customer_message', detail: `Customer: ${text}` });
}

async function listOpenAlerts() {
  const { rows } = await pool.query(
    `SELECT a.id, a.whatsapp_number, a.reason, a.detail, a.created_at, a.updated_at, c.name AS customer_name
     FROM staff_alerts a LEFT JOIN customers c ON c.id = a.customer_id
     WHERE a.resolved_at IS NULL
     ORDER BY a.updated_at DESC
     LIMIT 100`
  );
  return rows;
}

async function resolveAlert(id) {
  await pool.query('UPDATE staff_alerts SET resolved_at = now() WHERE id = $1', [id]);
}

module.exports = { createAlert, addCustomerMessage, listOpenAlerts, resolveAlert, waLink };
