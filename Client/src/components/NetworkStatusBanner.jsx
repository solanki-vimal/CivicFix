import { useEffect, useState } from 'react';

export default function NetworkStatusBanner() {
  const [connectionState, setConnectionState] = useState(() => (
    navigator.onLine ? 'online' : 'offline'
  ));

  useEffect(() => {
    let restoredTimer;
    const markOnline = () => {
      window.clearTimeout(restoredTimer);
      setConnectionState('restored');
      restoredTimer = window.setTimeout(() => setConnectionState('online'), 4000);
    };
    const markOffline = () => {
      window.clearTimeout(restoredTimer);
      setConnectionState('offline');
    };

    window.addEventListener('online', markOnline);
    window.addEventListener('offline', markOffline);
    return () => {
      window.clearTimeout(restoredTimer);
      window.removeEventListener('online', markOnline);
      window.removeEventListener('offline', markOffline);
    };
  }, []);

  if (connectionState === 'online') return null;
  const restored = connectionState === 'restored';

  return (
    <div
      className={`network-status-banner${restored ? ' is-restored' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="network-status-content">
        <span className="network-status-icon" aria-hidden="true">
          {restored ? (
            <svg viewBox="0 0 24 24">
              <path d="m5 12 4 4L19 6" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24">
              <path d="M1 9a16 16 0 0 1 17.2-3.4M5 13a10 10 0 0 1 5.7-2.9M9 17a4 4 0 0 1 3.2-.7M1 1l22 22" />
              <path d="M16.5 12.5a10 10 0 0 1 2.5 2.1M20 9a16 16 0 0 1 3 2.2" />
            </svg>
          )}
        </span>
        <span className="network-status-copy">
          <strong>{restored ? 'Connection restored' : 'You’re offline'}</strong>
          <span>
            {restored
              ? 'You’re back online. You can try reporting and updating issues again.'
              : 'Cached pages may still be available. Reporting and updates need an internet connection.'}
          </span>
        </span>
        {!restored && <span className="network-status-label">Offline mode</span>}
      </div>
    </div>
  );
}
