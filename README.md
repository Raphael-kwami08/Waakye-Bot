# Laura's Waakye — Bot Backend (B1: Skeleton)

This is the foundation of the ordering bot. Right now it does one job:
receive WhatsApp messages and save them safely to a database. The
actual conversation (greeting, menu, cart, payment) gets built next
in B2 — this stage just proves the pipeline works end-to-end.

## What's in here

```
waakye-bot/
├── src/
│   ├── db/
│   │   ├── schema.sql       ← creates every table
│   │   ├── seed_menu.sql    ← loads the real menu
│   │   └── pool.js          ← database connection
│   ├── controllers/
│   │   └── webhookController.js   ← handles incoming WhatsApp events
│   ├── routes/
│   │   └── webhook.js       ← the two webhook URLs
│   └── server.js            ← starts everything
├── package.json
├── .env.example             ← copy this to .env and fill in your real values
└── .gitignore
```

## Setup, step by step

### 1. Install Node.js dependencies

In Terminal, inside this folder:

```bash
npm install
```

### 2. Get a database

You need a PostgreSQL database somewhere it can run continuously.
Two easy free/cheap options to get a connection string quickly:

- **Render** (render.com) → New → PostgreSQL → copy the "External
  Database URL" it gives you
- **Railway** (railway.app) → New Project → PostgreSQL → copy the
  connection string from the Variables tab

Either way, you'll end up with something like:
`postgres://user:password@host:5432/dbname`

### 3. Set up your environment file

```bash
cp .env.example .env
```

Then open `.env` in a text editor and fill in:
- `DATABASE_URL` — from step 2
- `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_BUSINESS_ACCOUNT_ID` — from your Meta App's WhatsApp > API Setup page (the ones you already saved from Track A)
- `WHATSAPP_VERIFY_TOKEN` — make up any secret phrase yourself, you'll reuse it in step 5
- The `MOMO_*` values — from your MTN sandbox setup

### 4. Create the database tables

```bash
psql "your-database-url-here" -f src/db/schema.sql
psql "your-database-url-here" -f src/db/seed_menu.sql
```

(If `psql` isn't installed, run `brew install postgresql` first on
a Mac.) This creates every table and loads the real menu in.

### 5. Run the server

```bash
npm start
```

You should see `Server listening on port 3000`. Visit
`http://localhost:3000` in a browser — you should see a plain text
message confirming it's running.

### 6. Let Meta reach your server (for testing)

Your laptop isn't reachable from the internet by default, so Meta
can't send it messages yet. For testing, use a free tool called
**ngrok** to create a temporary public URL:

```bash
ngrok http 3000
```

It'll print something like `https://abc123.ngrok-free.app` — copy
that.

### 7. Connect the webhook in Meta's dashboard

1. Go to your app's WhatsApp > Configuration page
2. Under Webhook, click Edit
3. Callback URL: your ngrok URL + `/webhook` (e.g. `https://abc123.ngrok-free.app/webhook`)
4. Verify token: the exact phrase you put in `WHATSAPP_VERIFY_TOKEN`
5. Click Verify and Save — if it succeeds, your terminal running
   the server should print "Webhook verified successfully by Meta."
6. Subscribe to the `messages` field

### 8. Test it

Send a WhatsApp message to your test number from your own phone
(the one you added as a test recipient). Check your terminal — you
should see `Saved message from ...` printed. That message is now
safely sitting in your `raw_messages` table.

## B2: The conversation logic

This update adds the actual bot brain — everything we designed
together: greeting → branch → food → extras → drink → notes → cart
→ confirm → pickup/delivery → payment → order confirmation. It also
handles the "status" command from anywhere, and re-asks politely
instead of going silent if it doesn't understand something.

### One-time extra setup step

The B1 database is missing two small pieces this new logic needs.
Run this once against your existing database:

```bash
psql postgres://localhost/user -f src/db/migrations/001_add_steps.sql
```

Then restart your server (`Ctrl+C`, then `npm start` again) so it
picks up the new code.

### Honest limitation for now

The "Pay now (MoMo)" button currently completes the order the same
way as "Pay on pickup" — it doesn't actually charge anyone yet. Real
MoMo charging (the `requestToPay` call) gets wired into the payment
step next, in `src/services/conversationService.js`, without needing
to change anything else in the flow.

### Testing without real WhatsApp delivery

Since real messages from your phone aren't reaching the webhook yet
(the sandbox limitation we ran into), use the included simulator
instead — it talks to your real server and database directly:

```bash
node simulate-chat.js
```

Type a plain message to simulate free text, or `TAP:branch_1` to
simulate tapping a button — the available ids for each step are
printed right in your `npm start` terminal window every time the bot
sends something (look for lines starting with 🤖). Walk through a
full order this way: branch → food → extras → drink → notes → cart
→ checkout → pickup/delivery → payment.

Optional bonus: if you set `TEST_CUSTOMER_NUMBER` in your `.env` to
your own real WhatsApp number (one of your 5 verified test
recipients), the bot's replies will also genuinely arrive on your
phone, since sending still uses the real WhatsApp API — just replying
by typing back into WhatsApp itself won't work yet, only the
simulator can "send" on the customer's behalf for now.

### What's next (B3)

Right now, if the bot gets confused, it just re-asks the question —
there's no dashboard yet to actually notify your sister. B3 adds
that: the live order feed, status updates, and menu management.

---

## B3: The Admin Dashboard

A mobile-first web dashboard for the shop: a live order feed that
looks like kitchen tickets, one-tap status updates (received →
preparing → ready → completed), menu management (mark items sold
out, change prices, add items — changes show up in the bot straight
away), and a daily summary (orders, revenue, top seller).

### One-time setup

1. **Install the new backend libraries** (login security):
   ```bash
   npm install
   ```
2. **Add a login secret to your `.env`** — one new line, make up any
   long random phrase:
   ```
   JWT_SECRET=some_long_random_phrase_nobody_could_guess
   ```
3. **Create the owner's login** (your sister's account):
   ```bash
   node scripts/create-staff-user.js
   ```
   It asks for a name, a phone/email (this is her username), a
   password, and a role. Run it again later for any staff.
4. **Install and build the dashboard:**
   ```bash
   cd dashboard
   npm install
   npm run build
   cd ..
   ```
5. **Restart the server** (`Ctrl+C`, then `npm start`) and open:
   ```
   http://localhost:3000/dashboard/
   ```
   Log in with the account from step 3.

### Any screen size

The dashboard scales to whatever screen it's on, rather than having
a "phone version" and a "desktop version". Text and buttons grow
smoothly with the screen (small phone → laptop → big TV), ticket
columns appear automatically as there's room (one on a phone, two on
a tablet, three or more on a monitor), the Orders/Menu tabs sit at
the bottom on phones and move to the top on tablets and larger, and
phones held sideways get a compact layout. For a wall display, open
the page on the monitor and go full screen — it keeps refreshing on
its own, so it can stay up all day.

### Seeing it on your phone

Your ngrok URL works too: `https://your-ngrok-url/dashboard/`. Place
a test order with `node simulate-chat.js` and watch it appear on the
feed within a few seconds.

### Honest limitations for now

- The feed "refreshes itself" every 8 seconds rather than updating
  instantly. Plenty for a shop; instant updates can come later.
- Customers don't get an automatic "your order is ready" WhatsApp
  yet — that needs an approved message template (Phase 2).
- There's no delete button for menu items on purpose: items that
  have been ordered before can't be safely erased without breaking
  order history. Use "Sold Out" instead.
- The dashboard has no staff-alert for "bot got confused" messages
  yet — we'll add that next.


---

## Staff alerts and automatic "order ready" messages

### What it does

**Alerts.** The bot raises an alert for a human when:
- it doesn't understand a customer twice in a row,
- a customer wants to change an order that's already confirmed
  (the bot never changes a placed order itself — that's a human call),
- a customer sends a voice note, photo or file (it can't read those),
- something breaks, or an automatic message couldn't be delivered.

Alerts show on the dashboard's **Alerts** tab, with a red banner on
every screen and a badge on the tab, a "ding" (tap the 🔔 button to
mute), and an **Open WhatsApp** button that jumps straight into a chat
with that customer. Tap **Mark handled** when done.

**A customer with an order in progress** who messages "hi" is asked
"New order / Change my order / Order status" instead of being greeted
as a stranger.

**Automatic messages.** Marking an order **Ready** on the dashboard
messages the customer ("your order #4 is ready for pickup!" or "…on its
way" for delivery). **Cancelling** tells them too. Press the button
twice and they still only get one message. If the message can't be
sent, the dashboard says so and raises an alert so someone calls them.

### One-time setup (do these BEFORE restarting the server)

1. Update the database (adds the alerts table):
   ```bash
   psql postgres://localhost/user -f src/db/migrations/002_alerts.sql
   ```
2. Rebuild the dashboard:
   ```bash
   cd dashboard
   npm run build
   cd ..
   ```
3. Restart the server (`Ctrl+C`, then `npm start`).

### Optional: Telegram pings on her phone

1. In Telegram, search for **@BotFather**, send `/newbot`, follow the
   prompts. It gives you a token — put it in `.env` as `TELEGRAM_BOT_TOKEN=`.
2. Open a chat with your new bot and send it any message.
3. In a browser open
   `https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates` and find the
   number after `"chat":{"id":` — put it in `.env` as `TELEGRAM_CHAT_ID=`.
4. Restart the server. New orders and alerts now ping that chat.

### Good to know

- The ready/cancelled message is plain text, which WhatsApp allows
  within 24 hours of the customer's last message — nearly always
  true for a food order. For the rare exception, create an approved
  template named e.g. `order_ready` (body: `Hi! Your order #{{1}} from
  Laura's Waakye ({{2}}) is ready. Thank you! 🍚`) and set
  `WHATSAPP_READY_TEMPLATE=order_ready` in `.env`.
- While your WhatsApp token is expired, the automatic message will
  fail — and you'll see exactly that warning on the dashboard.
- A customer who finished a test order stays "in progress" until the
  order is marked Completed or Cancelled (or 4 hours pass), so their
  next "hi" shows the 3-option menu. Tap **New order** or complete it.
