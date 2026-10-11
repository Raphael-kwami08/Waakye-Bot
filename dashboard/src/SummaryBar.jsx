import { useEffect, useState } from 'react';
import { apiFetch } from './api.js';

export default function SummaryBar() {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    const load = () => apiFetch('/summary').then(setSummary);
    load();
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, []);

  if (!summary) return null;

  return (
    <div className="summary-bar">
      <div className="summary-stat">
        <span className="summary-num">{summary.orderCount}</span>
        <span className="summary-label">orders today</span>
      </div>
      <div className="summary-stat">
        <span className="summary-num">₵{summary.revenue.toFixed(0)}</span>
        <span className="summary-label">revenue today</span>
      </div>
      {summary.popularItems[0] && (
        <div className="summary-stat">
          <span className="summary-num">{summary.popularItems[0].name}</span>
          <span className="summary-label">top seller</span>
        </div>
      )}
    </div>
  );
}
