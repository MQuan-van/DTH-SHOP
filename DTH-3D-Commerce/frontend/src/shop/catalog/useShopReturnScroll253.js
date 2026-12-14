import { useLayoutEffect, useRef } from 'react';
import { isStoryView214 } from '../story214/story214.logic.mjs';

/** Keep browsing position across Detail, within the current mounted account session. */
export function useShopReturnScroll253(location, identityEpoch) {
  const positions = useRef(new Map());
  const previousRoute = useRef(null);
  useLayoutEffect(() => {
    const params = new URLSearchParams(location.search), mode = params.get('mode');
    const shop = location.pathname === '/shop' && mode !== 'build' && mode !== 'explore';
    const surface = shop ? isStoryView214(params) ? 'showcase' : 'catalog' : 'other';
    const browsing = surface === 'catalog', previous = previousRoute.current;
    previousRoute.current = { pathname: location.pathname, mode, surface, identityEpoch };
    const changedSurface = previous?.pathname !== location.pathname || previous?.mode !== mode ||
      previous?.surface !== surface || previous?.identityEpoch !== identityEpoch;
    // Build query changes keep its viewport. Showcase owns chapter restoration
    // in its existing scroll director, rather than competing with this observer.
    if (!browsing && (!changedSurface || surface === 'showcase' && params.get('chapter'))) return;
    const key = `${identityEpoch}:${location.search}`;
    const target = browsing ? positions.current.get(key) ?? (previous?.surface === 'catalog' ? window.scrollY : 0) : 0;
    let restoring = browsing && target > 0;
    let observer;
    let deadline;
    const remember = () => { if (!restoring) positions.current.set(key, window.scrollY); };
    const restore = () => {
      window.scrollTo({ top: target, behavior: 'instant' });
      if (document.documentElement.scrollHeight - window.innerHeight >= target - 1) {
        restoring = false;
        observer?.disconnect();
        clearTimeout(deadline);
      }
    };
    if (restoring) {
      observer = new ResizeObserver(restore);
      observer.observe(document.documentElement);
      deadline = setTimeout(() => { restore(); restoring = false; observer.disconnect(); }, 1800);
    }
    restore();
    if (browsing) window.addEventListener('scroll', remember, { passive: true });
    return () => {
      window.removeEventListener('scroll', remember);
      observer?.disconnect();
      clearTimeout(deadline);
    };
  }, [location.pathname, location.search, identityEpoch]);
}
