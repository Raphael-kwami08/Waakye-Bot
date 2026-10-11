import { useEffect, useRef, useState } from 'react';
import { apiFetch } from './api.js';
import { beep } from './sound.js';

const FLOW = ['received', 'preparing', 'ready', 'completed'];
function nextStatus(current) {
  const i = FLOW.indexOf(current);
  return i >= 0 && i < FLOW.length - 1 ? FLOW[i + 1] : null;
}
function money(n) {
  return `₵${Number(n).toFixed(0)}`;
}

export default function OrdersFeed() {
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState('active');
  const [notice, setNotice] = useState(null);
  const seenIds = useRef(null);

  async function load() {
    const data = await apiFetch('/orders');
    // Ding when a brand-new order arrives (not on the first load).
    if (seenIds.current && data.some((o) => !seenIds.current.includes(o.id) && o.status === 'received')) {
      beep(2);
    }
    seenIds.current = data.map((o) => o.id);
    setOrders(data);
  }

  useEffect(() => {
    load();
    const id = setInterval(load, 8000); // a simple "live" feed — checks for new orders every 8 seconds
    return () => clearInterval(id);
  }, []);

  // After a status change, tell staff whether the customer got their
  // automatic WhatsApp message — and if not, how to reach them.
  function showResult(order, result) {
    if (result.notified === true) {
      setNotice({ ok: true, text: `Order #${order.daily_sequence}: customer messaged on WhatsApp ✅` });
      setTimeout(() => setNotice(null), 4000);
    } else if (result.notified === false) {
      setNotice({
        ok: false,
        text: `Order #${order.daily_sequence}: the customer wasn't messaged automatically — please let them know.`,
        number: result.whatsappNumber,
      });
    }
  }

  async function changeStatus(order, status) {
    const result = await apiFetch(`/orders/${order.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    showResult(order, result);
    load();
  }

  const visible = orders.filter((o) => (filter === 'all' ? true : !['completed', 'cancelled'].includes(o.status)));

  return (
    <div className="orders-feed">
      <div className="feed-toolbar">
        <button className={filter === 'active' ? 'chip active' : 'chip'} onClick={() => setFilter('active')}>
          Active
        </button>
        <button className={filter === 'all' ? 'chip active' : 'chip'} onClick={() => setFilter('all')}>
          All
        </button>
      </div>

      {notice && (
        <div className={`notice ${notice.ok ? 'ok' : 'warn'}`}>
          <span>
            {notice.text}{' '}
            {notice.number && (
              <a href={`https://wa.me/${String(notice.number).replace(/\D/g, '')}`} target="_blank" rel="noreferrer">
                Open WhatsApp
              </a>
            )}
          </span>
          <button onClick={() => setNotice(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      {visible.length === 0 && <p className="empty">No orders right now — new ones will appear here automatically.</p>}

      {visible.map((o) => (
        <div key={o.id} className={`ticket status-${o.status}`}>
          <div className="ticket-head">
            <span className="ticket-number">#{o.daily_sequence}</span>
            <span className="ticket-branch">{o.branch_name}</span>
            <span className={`stamp stamp-${o.status}`}>{o.status}</span>
          </div>

          <ul className="ticket-items">
            {o.items.map((it, i) => (
              <li key={i}>
                {it.quantity}× {it.name}
                {it.notes ? <em> — {it.notes}</em> : null}
              </li>
            ))}
          </ul>

          <div className="ticket-meta">
            <span>{o.fulfillment_type === 'delivery' ? `🛵 ${o.delivery_address || 'Delivery'}` : '🏠 Pickup'}</span>
            <span>{o.customer_name || o.whatsapp_number}</span>
          </div>

          <div className="ticket-footer">
            <span className="ticket-total">{money(o.total_amount)}</span>
            <span className={`pay pay-${o.payment_status}`}>{o.payment_status}</span>
          </div>

          <div className="ticket-actions">
            {nextStatus(o.status) && (
              <button className="btn-advance" onClick={() => changeStatus(o, nextStatus(o.status))}>
                Mark {nextStatus(o.status)}
              </button>
            )}
            {!['completed', 'cancelled'].includes(o.status) && (
              <button className="btn-cancel" onClick={() => changeStatus(o, 'cancelled')}>
                Cancel
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
