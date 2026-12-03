import { useEffect } from 'react';
import { useLocation } from 'wouter';
import { applyUpdate, dismissUpdatedNote, inSession, useUpdate } from '@/lib/pwa';
import { fmt, useT } from '@/i18n';

/** "New version ready · Update" (never during a lesson or test) and, after updating, a short confirmation. */
export function UpdateToast() {
  const t = useT();
  const [location] = useLocation();
  const { ready, justUpdatedTo } = useUpdate();

  useEffect(() => {
    if (!justUpdatedTo) return;
    const id = setTimeout(dismissUpdatedNote, 4000);
    return () => clearTimeout(id);
  }, [justUpdatedTo]);

  if (location && inSession()) return null;
  if (ready) {
    return (
      <div className="update-toast" role="status">
        <span>🔄 {t.updateReady}</span>
        <button className="btn btn-primary btn-sm" onClick={applyUpdate}>
          {t.updateNow}
        </button>
      </div>
    );
  }
  if (justUpdatedTo) {
    return (
      <div className="update-toast" role="status" onClick={dismissUpdatedNote}>
        <span>✨ {fmt(t.updatedTo, { v: justUpdatedTo })}</span>
      </div>
    );
  }
  return null;
}
