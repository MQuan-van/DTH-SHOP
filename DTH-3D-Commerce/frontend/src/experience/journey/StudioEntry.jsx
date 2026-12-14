import { useStore } from '../../shop/useStore';
import { MODE } from '../../shop/api';
import AccountPage from '../../shop/account/AccountPage';
import HomePage from '../../shop/home/HomePage';
import { entranceDecision } from './journey.logic.mjs';

/** Only the / entrance changes. Product, checkout, account and admin URLs remain intact. */
export default function StudioEntry() {
  const store = useStore();
  const decision = entranceDecision({
    loading: store.authLoading,
    error: store.authError,
    user: store.user,
    mode: MODE,
    visited: true, // Story remains an explicit route; the entrance now owns its statement intro.
  });
  if (decision === 'account') return <AccountPage />;
  if (decision === 'home') return <HomePage />;
  if (decision === 'pending') return <div className="dth-empty" role="status">Preparing your studio…</div>;
  return null;
}
