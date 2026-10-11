import { apiFetch } from './api.js';

const LABELS = {
  confused: 'Bot needs help',
  order_change: 'Order change request',
  customer_message: 'Customer message',
  media: 'Customer sent a file or voice note',
  notify_failed: 'Customer was not messaged',
  error: 'System error',
};

function timeAgo(iso) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  return `${hrs} hr${hrs === 1 ? '' : 's'} ago`;
}

export default function AlertsPanel({ alerts, onResolved }) {
  async function markHandled(id) {
    await apiFetch(`/alerts/${id}/resolve`, { method: 'PATCH' });
    onResolved();
  }

  if (alerts.length === 0) {
    return <p className="empty">Nothing needs attention right now ✅</p>;
  }

  return (
    <div className="alerts-list">
      {alerts.map((a) => (
        <div key={a.id} className={`alert-card reason-${a.reason}`}>
          <div className="alert-head">
            <span className="alert-label">{LABELS[a.reason] || a.reason}</span>
            <span className="alert-time">{timeAgo(a.updated_at)}</span>
          </div>
          <div className="alert-customer">
            {a.customer_name ? `${a.customer_name} · ` : ''}
            {a.whatsapp_number}
          </div>
          <pre className="alert-detail">{a.detail}</pre>
          <div className="alert-actions">
            <a className="btn-whatsapp" href={`https://wa.me/${a.whatsapp_number.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">
              Open WhatsApp
            </a>
            <button className="btn-handled" onClick={() => markHandled(a.id)}>
              Mark handled
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
