// A stand-in for a real customer's phone, for testing locally.
// Since real WhatsApp messages aren't reaching the webhook yet (a
// known sandbox limitation), this script sends the exact same shape
// of data Meta would — straight to your own running server — so you
// can click through the whole ordering flow yourself.
//
// Usage: node simulate-chat.js
// Then either:
//   - type a plain message (simulates the customer typing free text)
//   - type TAP:<id> to simulate tapping a button/list option — the
//     available ids are printed in your `npm start` terminal every
//     time the bot "sends" something
//   - type LOC:<some address text> to simulate sharing a location
//
// If you set TEST_CUSTOMER_NUMBER in your .env to your own real,
// verified WhatsApp number, the bot's replies will ALSO genuinely
// arrive on your phone via WhatsApp (since sending still uses the
// real API) — a nice way to see both sides at once.

require("dotenv").config();
const readline = require("readline");

const SERVER_URL = `http://localhost:${process.env.PORT || 3000}/webhook`;
const FROM = process.env.TEST_CUSTOMER_NUMBER || "233500000000";

function buildPayload(message) {
  return {
    entry: [{ changes: [{ value: { messages: [message] } }] }],
  };
}

async function send(message) {
  const res = await fetch(SERVER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildPayload(message)),
  });
  if (!res.ok) console.error("Server responded with", res.status);
}

function makeId() {
  return `sim-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

console.log(`Simulating a customer at ${FROM}. Talking to ${SERVER_URL}`);
console.log(
  'Type a message, "TAP:<id>" to tap a button/list option, or "LOC:<address>" to share a location.\n',
);

function prompt() {
  rl.question("> ", async (line) => {
    const input = line.trim();
    let message;

    if (input.startsWith("TAP:")) {
      const id = input.slice(4).trim();
      message = {
        from: FROM,
        id: makeId(),
        type: "interactive",
        interactive: { type: "button_reply", button_reply: { id, title: id } },
      };
    } else if (input.startsWith("LOC:")) {
      const address = input.slice(4).trim();
      message = {
        from: FROM,
        id: makeId(),
        type: "location",
        location: { latitude: 5.6, longitude: -0.2, address },
      };
    } else {
      message = {
        from: FROM,
        id: makeId(),
        type: "text",
        text: { body: input },
      };
    }

    await send(message);
    prompt();
  });
}

prompt();
