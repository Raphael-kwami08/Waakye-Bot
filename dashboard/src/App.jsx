import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, getToken, clearToken } from './api.js';
import { beep, isMuted, setMuted, unlockAudio } from './sound.js';
import Login from './Login.jsx';
import OrdersFeed from './OrdersFeed.jsx';
import MenuManager from './MenuManager.jsx';
import AlertsPanel from './AlertsPanel.jsx';
import SummaryBar from './SummaryBar.jsx';

export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [tab, setTab] = useState('orders');
  const [alerts, setAlerts] = useState([]);
  const [soundOff, setSoundOff] = useState(isMuted());
  const seenAlerts = useRef(null);

  useEffect(() => {
    if (getToken()) setLoggedIn(true);
  }, []);

  // The first tap anywhere lets the browser play sounds.
  useEffect(() => {
    document.addEventListener('click', unlockAudio);
    document.addEventListener('touchstart', unlockAudio);
    return () => {
      document.removeEventListener('click', unlockAudio);
      document.removeEventListener('touchstart', unlockAudio);
    };
  }, []);

  const loadAlerts = useCallback(async () => {
    try {
      const data = await apiFetch('/alerts');
      const keys = data.map((a) => `${a.id}:${a.updated_at}`);
      // Ding when there's an alert we haven't seen before (or a
      // customer added a new message to an existing one).
      if (seenAlerts.current && keys.some((k) => !seenAlerts.current.includes(k))) beep(3);
      seenAlerts.current = keys;
      setAlerts(data);
    } catch (e) {
      /* a failed refresh just tries again in a few seconds */
    }
  }, []);

  useEffect(() => {
    if (!loggedIn) return;
    loadAlerts();
    const id = setInterval(loadAlerts, 8000);
    return () => clearInterval(id);
  }, [loggedIn, loadAlerts]);

  function handleLogout() {
    clearToken();
    setLoggedIn(false);
  }

  function toggleSound() {
    setMuted(!soundOff);
    setSoundOff(!soundOff);
  }

  if (!loggedIn) return <Login onLogin={() => setLoggedIn(true)} />;

  return (
    <div className="app">
      <header className="app-header">
        <h1>Laura's Waakye</h1>
        <div className="header-actions">
          <button className="logout" onClick={toggleSound} aria-label="Turn sound on or off">
            {soundOff ? '🔕 Sound off' : '🔔 Sound on'}
          </button>
          <button className="logout" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </header>

      {alerts.length > 0 && tab !== 'alerts' && (
        <button className="alert-banner" onClick={() => setTab('alerts')}>
          ⚠️ {alerts.length} {alerts.length === 1 ? 'thing needs' : 'things need'} attention — tap to view
        </button>
      )}

      <SummaryBar />

      <main>
        {tab === 'orders' && <OrdersFeed />}
        {tab === 'alerts' && <AlertsPanel alerts={alerts} onResolved={loadAlerts} />}
        {tab === 'menu' && <MenuManager />}
      </main>

      <nav className="bottom-nav">
        <button className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}>
          Orders
        </button>
        <button className={tab === 'alerts' ? 'active' : ''} onClick={() => setTab('alerts')}>
          Alerts
          {alerts.length > 0 && <span className="badge">{alerts.length}</span>}
        </button>
        <button className={tab === 'menu' ? 'active' : ''} onClick={() => setTab('menu')}>
          Menu
        </button>
      </nav>
    </div>
  );
}
