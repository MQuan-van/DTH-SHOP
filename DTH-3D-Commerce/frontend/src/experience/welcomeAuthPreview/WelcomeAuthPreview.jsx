import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AccessScreen181View } from '../access181/AccessScreen181';
import { accessDestination } from '../access181/access.logic.mjs';
import { currentUser, MODE } from '../../shop/api';
import WelcomeAuthPreviewShell from './WelcomeAuthPreviewShell';

export function WelcomeAuthPreviewContent({ onVerified, startAt = 'welcome' }) {
  const Shell = useMemo(() => function PreviewShell(props) {
    return <WelcomeAuthPreviewShell {...props} initialSection={startAt} />;
  }, [startAt]);
  const epoch = useRef(0), serial = useRef(0), mounted = useRef(false);
  const [checking, setChecking] = useState(true), [connection, setConnection] = useState('Checking authentication connection…');
  const [apiAvailable, setApiAvailable] = useState(null);
  const refresh = useCallback(async () => {
    const request = ++serial.current; setChecking(true); setApiAvailable(null);
    try {
      await currentUser(); // Real CSRF/session bootstrap, independent of Welcome motion.
      if (mounted.current && request === serial.current) { epoch.current++; setApiAvailable(MODE === 'api'); setConnection(MODE === 'api' ? 'Connected to the configured authentication API.' : 'Authentication requires API mode.'); }
    } catch {
      if (mounted.current && request === serial.current) { setApiAvailable(false); setConnection('Authentication API unavailable. Form submissions will report the connection error.'); }
    } finally { if (mounted.current && request === serial.current) setChecking(false); }
  }, []);
  useEffect(() => { mounted.current = true; void refresh(); return () => { mounted.current = false; serial.current++; epoch.current++; }; }, [refresh]);
  const store = useMemo(() => ({ notice: '', authError: connection, retrySession: refresh, getIdentityEpoch: () => epoch.current }), [connection, refresh]);
  function authenticated(user) {
    if (onVerified) { onVerified(user); return; }
    const target = accessDestination({ pathname: '/login', search: location.search, user });
    // A standalone preview must load the normal app, where auth/me rechecks the
    // actual session cookie. Never publish a fixture user into StoreProvider.
    location.assign(target);
  }
  return <>
    <AccessScreen181View state={checking ? 'checking' : 'login'} routeKey="/" store={store}
      ShellComponent={Shell} showModeHeading onAuthenticated={authenticated} />
    <aside className="wa-api-note" aria-label="Design preview environment"><span role="status">{connection}</span><span>Use a test account.</span>
      {apiAvailable === false && <button type="button" onClick={refresh} disabled={checking}>Retry connection</button>}
    </aside>
  </>;
}
export default function WelcomeAuthPreview() { return <BrowserRouter><WelcomeAuthPreviewContent /></BrowserRouter>; }
