import { useEffect, useState } from 'react';

export default function InstallAppButton() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [installed, setInstalled] = useState(false);
  const isIos = typeof navigator !== 'undefined' &&
    (/iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const isStandalone = typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);

  useEffect(() => {
    const handleInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) {
      setShowIosHelp(true);
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice?.outcome === 'accepted') setInstalled(true);
    } finally {
      setInstallPrompt(null);
    }
  };

  if (installed || isStandalone || (!installPrompt && !isIos)) return null;

  return (
    <div className="install-app-menu">
      <button type="button" className="install-app-button" onClick={install}>
        Install app
      </button>
      {showIosHelp && (
        <div className="install-help" role="dialog" aria-label="Install CivicFix on iPhone or iPad">
          <strong>Add CivicFix to your Home Screen</strong>
          <p>Tap Share in Safari, then choose “Add to Home Screen”.</p>
          <button type="button" className="install-help-close" onClick={() => setShowIosHelp(false)}>
            Got it
          </button>
        </div>
      )}
    </div>
  );
}
