const pool = require('../db/pool');
const stateService = require('../services/stateService');
const conversation = require('../services/conversationService');
const wa = require('../services/whatsappService');
const alerts = require('../services/alertService');

const SHOP_PHONE = process.env.SHOP_PHONE || '0556962168';
const FILE_TYPES = ['image', 'audio', 'video', 'document', 'voice'];

// ============================================================
// GET /webhook — the verification handshake (unchanged from B1)
// ============================================================
function verifyWebhook(req, res) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    console.log('Webhook verified successfully by Meta.');
    return res.status(200).send(challenge);
  }

  console.warn('Webhook verification failed — token mismatch.');
  return res.sendStatus(403);
}

// Turns WhatsApp's raw message shape into the simple format the
// conversation logic actually wants to work with.
function parseIncoming(message) {
  if (message.type === 'text') {
    return { type: 'text', text: message.text.body };
  }
  if (message.type === 'interactive') {
    const inner = message.interactive.button_reply || message.interactive.list_reply;
    return { type: 'interactive', replyId: inner.id, title: inner.title };
  }
  if (message.type === 'location') {
    const loc = message.location;
    return { type: 'location', locationText: loc.address || `${loc.latitude}, ${loc.longitude}` };
  }
  return { type: 'unsupported', msgType: message.type };
}

// ============================================================
// POST /webhook — every real incoming WhatsApp event lands here
// ============================================================
async function receiveMessage(req, res) {
  // Meta expects a fast 200 OK regardless of what we do internally.
  res.sendStatus(200);

  let whatsappNumber = null;
  try {
    const entry = req.body.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;
    const message = value?.messages?.[0];

    if (!message) return; // delivery/read receipts etc — nothing to do yet

    whatsappNumber = message.from;
    const whatsappMessageId = message.id;

    const customer = await stateService.getOrCreateCustomer(whatsappNumber);

    // Save the raw message untouched FIRST — the safety net, same as B1.
    await pool.query(
      `INSERT INTO raw_messages (whatsapp_message_id, customer_id, raw_payload)
       VALUES ($1, $2, $3)
       ON CONFLICT (whatsapp_message_id) DO NOTHING`,
      [whatsappMessageId, customer.id, JSON.stringify(req.body)]
    );

    const incoming = parseIncoming(message);
    if (incoming.type === 'unsupported') {
      // Photos, voice notes etc: the bot can't read them, so hand them
      // to a human rather than ignore the customer.
      if (FILE_TYPES.includes(incoming.msgType)) {
        await alerts.createAlert({
          customerId: customer.id,
          whatsappNumber,
          reason: 'media',
          detail: `Customer sent a ${incoming.msgType} message.`,
        });
        await wa.sendText(whatsappNumber, "Thanks! I can't open files or voice notes here, but I've passed it to our team 🙏");
      } else {
        console.log(`Ignoring a "${incoming.msgType}" message from ${whatsappNumber}`);
      }
      return;
    }

    const currentState = await stateService.getState(customer.id);
    await conversation.handleMessage(whatsappNumber, customer, currentState, incoming);
  } catch (err) {
    console.error('Error handling incoming webhook message:', err);
    // Whatever went wrong, never leave the customer in silence.
    if (whatsappNumber) {
      try {
        await alerts.createAlert({ whatsappNumber, reason: 'error', detail: `Something broke while handling this customer's message: ${err.message}` });
      } catch (alertErr) {
        console.error('Could not raise a staff alert:', alertErr.message);
      }
      try {
        await wa.sendText(whatsappNumber, `Sorry, something went wrong on our side 🙏 Please try again, or call us on ${SHOP_PHONE} and we'll sort your order out.`);
      } catch (sendErr) {
        console.error('Could not send the fallback message:', sendErr);
      }
    }
  }
}

module.exports = { verifyWebhook, receiveMessage };
