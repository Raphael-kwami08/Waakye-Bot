// Sends the customer a WhatsApp message when their order changes
// status on the dashboard ("ready", or "cancelled").
//
// WhatsApp only lets a business send free-form messages within 24
// hours of the customer's last message. An order is normally done
// within the hour, so plain text almost always works. If it ever
// doesn't (error 131047), we fall back to an approved message
// template — IF you've set one up in .env — and otherwise report
// back that the customer couldn't be reached, so staff can call.
const wa = require('./whatsappService');

const SHOP_PHONE = process.env.SHOP_PHONE || '0556962168';

function buildMessage(order) {
  const n = order.daily_sequence;
  if (order.status === 'ready') {
    return order.fulfillment_type === 'delivery'
      ? `✅ Your order #${n} (${order.branch_name}) is ready and will be on its way to you shortly 🛵\nThank you for ordering from Laura's Waakye!`
      : `✅ Your order #${n} (${order.branch_name}) is ready for pickup! 🍚\nThank you for ordering from Laura's Waakye!`;
  }
  if (order.status === 'cancelled') {
    return `Sorry, your order #${n} (${order.branch_name}) has been cancelled. Please call us on ${SHOP_PHONE} if you have any questions. 🙏`;
  }
  return null;
}

// Returns true if the customer was messaged, false if not.
async function notifyOrderStatus(order) {
  const text = buildMessage(order);
  if (!text) return null;

  try {
    const res = await wa.sendText(order.whatsapp_number, text);
    if (res && res.messages) return true;

    const outsideWindow = res && res.error && res.error.code === 131047;
    const template = process.env.WHATSAPP_READY_TEMPLATE;
    if (outsideWindow && template && order.status === 'ready') {
      const lang = process.env.WHATSAPP_READY_TEMPLATE_LANG || 'en';
      const tres = await wa.sendTemplate(order.whatsapp_number, template, lang, [String(order.daily_sequence), order.branch_name]);
      return Boolean(tres && tres.messages);
    }
    return false;
  } catch (err) {
    console.error('Could not notify customer:', err.message);
    return false;
  }
}

module.exports = { notifyOrderStatus };
