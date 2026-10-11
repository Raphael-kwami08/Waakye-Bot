// This file is the only place in the app that actually talks to
// WhatsApp's servers to SEND messages. Every other file just calls
// these simple functions instead of dealing with the API directly.
const GRAPH_URL = `https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;

async function callWhatsApp(payload) {
  const res = await fetch(GRAPH_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    console.error('WhatsApp API error:', JSON.stringify(data));
  }
  return data;
}

// A plain text message, no buttons.
function sendText(to, body) {
  console.log(`\n🤖 [text] -> ${to}:\n${body}\n`);
  return callWhatsApp({
    messaging_product: 'whatsapp',
    to,
    type: 'text',
    text: { body },
  });
}

// Up to 3 tappable buttons. WhatsApp limits button titles to 20 characters.
function sendButtons(to, bodyText, buttons) {
  console.log(`\n🤖 [buttons] -> ${to}:\n${bodyText}`);
  buttons.forEach((b) => console.log(`   [${b.id}] ${b.title}`));
  console.log('');
  return callWhatsApp({
    messaging_product: 'whatsapp',
    to,
    type: 'interactive',
    interactive: {
      type: 'button',
      body: { text: bodyText },
      action: {
        buttons: buttons.map((b) => ({
          type: 'reply',
          reply: { id: b.id, title: b.title.slice(0, 20) },
        })),
      },
    },
  });
}

// A scrollable list, up to 10 rows total across all sections.
function sendList(to, bodyText, buttonLabel, sections) {
  console.log(`\n🤖 [list] -> ${to}:\n${bodyText}`);
  sections.forEach((s) => {
    console.log(`   -- ${s.title} --`);
    s.rows.forEach((r) => console.log(`   [${r.id}] ${r.title}${r.description ? ' (' + r.description + ')' : ''}`));
  });
  console.log('');
  return callWhatsApp({
    messaging_product: 'whatsapp',
    to,
    type: 'interactive',
    interactive: {
      type: 'list',
      body: { text: bodyText },
      action: {
        button: buttonLabel,
        sections: sections.map((s) => ({
          title: s.title,
          rows: s.rows.map((r) => ({
            id: r.id,
            title: r.title.slice(0, 24),
            description: r.description ? r.description.slice(0, 72) : undefined,
          })),
        })),
      },
    },
  });
}

// A pre-approved message template — the only kind of message
// WhatsApp allows outside the 24-hour window after a customer's
// last message. `params` fill in the {{1}}, {{2}}... placeholders.
function sendTemplate(to, name, languageCode, params = []) {
  console.log(`\n🤖 [template ${name}] -> ${to}: ${params.join(', ')}\n`);
  return callWhatsApp({
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name,
      language: { code: languageCode },
      components: params.length
        ? [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: p })) }]
        : [],
    },
  });
}

module.exports = { sendText, sendButtons, sendList, sendTemplate };
