// Optional backup channel: sends a message to a Telegram chat so
// your sister gets a ping on her phone even when the dashboard isn't
// open. If the two Telegram settings in .env are empty, this quietly
// does nothing — the dashboard alerts still work on their own.
async function notifyStaff(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    });
    if (!res.ok) console.error('Telegram notify failed:', await res.text());
  } catch (err) {
    console.error('Telegram notify error:', err.message);
  }
}

module.exports = { notifyStaff };
