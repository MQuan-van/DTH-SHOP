import useNVXSelection from './garage/useNVXSelection';
import { shoppingVehicleForSession } from './garage/shoppingVehicleSession.mjs';
import { clearStudioReturn25 } from '../experience/spatial25/studioReturn25.logic.mjs';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { FLOW, MODE, PREVIEW, currentUser, getSavedBuild, loadCatalog, logout as apiLogout, requestCartQuote } from './api';
import { SupportProvider } from './support/SupportProvider';
import { useAppReadiness } from '../experience/loader/useAppReadiness';
import SupportWidget from './support/SupportWidget';
import { useCartState } from './cart/useCartState';
import { rememberSessionBag, takeSessionBag } from './cart/cartState.mjs';
import { confirmBuildTransfer237 } from './cart/buildTransfer237.mjs';
import { BuildDraftProvider244A } from './discovery174/BuildDraft244A';
import { armCheckoutDraftResume, captureCheckoutDraft, readCheckoutDraft, transitionCheckoutDraft } from './checkout/checkoutDraft.mjs';
import { mergeProfileUser } from '../../../shared/profile.mjs';
const StoreContext = createContext(null);
const CART_KEY = FLOW ? 'dth.flow.bag.v1' : 'dth.commerce.bag.v1';
const VEHICLE_KEY = FLOW ? 'dth.flow.vehicle.v1' : 'dth.commerce.vehicle.v1';
const VEHICLE_OWNER_KEY = `${VEHICLE_KEY}.owner`;
function safeRead(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; }
}
function sessionStorageForCart() {
  try { return window.sessionStorage; } catch { return null; }
}
function readCart() {
  const value = safeRead(CART_KEY, []);
  if (!Array.isArray(value)) return [];
  return value.filter(i => i && typeof i.productId === 'string' && typeof i.vehicleId === 'string' && Number.isInteger(i.quantity) && i.quantity > 0 && i.quantity <= 10).slice(0, 20);
}
export function StoreProvider({ children }) {
  const catalogEpoch = useRef(0);
  const getCatalogEpoch = useCallback(() => catalogEpoch.current, []);
  const [data, setData] = useState({ products: [], vehicles: [] });
  const [loading, setLoading] = useState(true), [error, setError] = useState('');
  useAppReadiness(loading, error);
  const { bag, setBag, getBagSnapshot, consumeCheckoutBag, replaceBagIfRevision, cartRequest, openCart, closeCart, addToBag, changeBagQuantity, adjustBagQuantity, removeBagLine } = useCartState(readCart);
  const [vehicleId, setVehicle] = useState(() => { const id = safeRead(VEHICLE_KEY, ''); return typeof id === 'string' ? id : ''; });
  const [user, setUserState] = useState(null), [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [authRetry, setAuthRetry] = useState(0);
  const retrySession = useCallback(() => setAuthRetry(value => value + 1), []);
  const [notice, setNotice] = useState(''), [lastOrder, setLastOrder] = useState(null);
  const userRef = useRef(null), authEpoch = useRef(0), checkoutBag = useRef(null);
  const checkoutDraft = useRef(null);
  const shoppingOwner = useRef(safeRead(VEHICLE_OWNER_KEY, null));
  const logoutIntent = useRef(null);
  const getIdentityEpoch = useCallback(() => authEpoch.current, []);
  const setUser = useCallback(next => {
    authEpoch.current += 1;
    const previous = userRef.current;
    checkoutDraft.current = transitionCheckoutDraft(checkoutDraft.current, previous, next, authEpoch.current);
    userRef.current = next;
    setUserState(next);
    setAuthLoading(false);
    setAuthError('');
    const storedOwnerId = typeof shoppingOwner.current === 'string' ? shoppingOwner.current : null;
    shoppingOwner.current = next?.id || null;
    if (previous?.id !== next?.id || !next && storedOwnerId) {
      clearStudioReturn25();
      setLastOrder(null);
      closeCart();
      setVehicle(currentId => shoppingVehicleForSession({currentId, previousOwnerId: previous?.id,
        nextOwnerId: next?.id, storedOwnerId, savedDefaultId: next?.savedVehicleId}));
      if (previous) setBag([]);
    }
    if (next?.id) {
      const retained = takeSessionBag(sessionStorageForCart(), MODE, next.id, checkoutBag.current);
      checkoutBag.current = null;
      if (retained) {
        setBag(retained.bag);
        if (retained.vehicleId !== undefined) setVehicle(retained.vehicleId || next.savedVehicleId || '');
      }
    }
  }, [closeCart, setBag]);
  const getCheckoutDraft = useCallback(() => readCheckoutDraft(checkoutDraft.current, userRef.current, authEpoch.current), []);
  const rememberCheckoutDraft = useCallback((expectedEpoch, draft) => {
    if (authEpoch.current !== expectedEpoch) return false;
    const captured = captureCheckoutDraft(userRef.current, expectedEpoch, draft);
    if (!captured) return false;
    checkoutDraft.current = captured;
    return true;
  }, []);
  const clearCheckoutDraft = useCallback(expectedEpoch => {
    if (authEpoch.current === expectedEpoch) checkoutDraft.current = null;
  }, []);
  const updateGarageProfile = useCallback((next, expectedEpoch) => {
    const current = userRef.current;
    if (!current || authEpoch.current !== expectedEpoch || next?.id !== current.id || next.role !== current.role) return false;
    const updated = { ...current, savedVehicleId: next.savedVehicleId,
      garageVehicleIds: next.garageVehicleIds, garageRevision: next.garageRevision };
    userRef.current = updated;
    setUserState(updated);
    return true;
  }, []);
  const updateAccountProfile = useCallback((next, expectedEpoch) => {
    const updated = mergeProfileUser(userRef.current, next, expectedEpoch, authEpoch.current);
    if (!updated) return false;
    userRef.current = updated;
    setUserState(updated);
    return true;
  }, []);
  const retainBag = useCallback((owner, chosenVehicleId) => {
    checkoutBag.current = rememberSessionBag(sessionStorageForCart(), MODE, owner, getBagSnapshot().bag, chosenVehicleId);
  }, [getBagSnapshot]);
  const endSupportSession = useCallback((userId, role) => {
    const user = userRef.current;
    if (!user || user.id !== userId || user.role !== role) return;
    const signingOut = logoutIntent.current?.userId === userId;
    if (!signingOut) {
      retainBag(userId);
      checkoutDraft.current = armCheckoutDraftResume(checkoutDraft.current, user, authEpoch.current);
    }
    setUser(null);
    // The server closes the chat stream before acknowledging an explicit logout.
    if (signingOut) logoutIntent.current.sessionEnded = true;
    else setNotice('Your chat session ended. Please sign in again.');
  }, [retainBag, setUser]);
  const logout = useCallback(async () => {
    const intent = { userId: userRef.current?.id, sessionEnded: false };
    logoutIntent.current = intent;
    try {
      await apiLogout();
      checkoutBag.current = null;
      takeSessionBag(sessionStorageForCart(), MODE, null);
      setUser(null);
      setLastOrder(null);
      setBag([]);
      setVehicle('');
      setNotice('');
    } catch (error) {
      if (intent.sessionEnded && !userRef.current && logoutIntent.current === intent) {
        setNotice('Your chat session ended. Please sign in again.');
      }
      throw error;
    } finally {
      if (logoutIntent.current === intent) logoutIntent.current = null;
    }
  }, [setBag, setUser]);
  const expireCheckoutSession = useCallback((expectedEpoch, { vehicleId } = {}) => {
    if (authEpoch.current !== expectedEpoch || !userRef.current?.id) return false;
    retainBag(userRef.current.id, vehicleId);
    checkoutDraft.current = armCheckoutDraftResume(checkoutDraft.current, userRef.current, expectedEpoch);
    setUser(null);
    return true;
  }, [retainBag, setUser]);
  const confirmBuildTransfer = useCallback(({ configuration, review, saved, isCurrent }) => {
    const owner = userRef.current?.id;
    const epoch = authEpoch.current;
    return confirmBuildTransfer237({ configuration, review, isCurrent: () =>
      authEpoch.current === epoch && userRef.current?.id === owner && isCurrent(),
    }, {
      source: MODE,
      requestQuote: requestCartQuote,
      getSnapshot: getBagSnapshot,
      compareAndReplace: replaceBagIfRevision,
      verifySession: async () => PREVIEW || Boolean(owner && (await currentUser())?.id === owner),
      verifySaved: async () => {
        if (!saved) return true;
        try {
          const latest = await getSavedBuild(saved.id);
          return latest.revision === saved.revision && latest.configuration.vehicleId === configuration.vehicleId;
        } catch (error) {
          if (error?.status === 404) return false;
          throw error;
        }
      },
    });
  }, [getBagSnapshot, replaceBagIfRevision]);
  async function refresh() {
    const epoch = ++catalogEpoch.current;
    setLoading(true); setError('');
    try { const next = await loadCatalog(); if (epoch === catalogEpoch.current) setData(next); }
    catch (e) { if (epoch === catalogEpoch.current) setError(e.message); }
    finally { if (epoch === catalogEpoch.current) setLoading(false); }
  }
  useEffect(() => {
    let live = true;
    const epoch = ++catalogEpoch.current;
    const current = () => live && epoch === catalogEpoch.current;
    loadCatalog().then(d => current() && setData(d)).catch(e => current() && setError(e.message)).finally(() => current() && setLoading(false));
    return () => { live = false; catalogEpoch.current += 1; };
  }, []);
  useEffect(() => {
    let live = true;
    const epoch = authEpoch.current;
    setAuthLoading(true); setAuthError('');
    currentUser().then(u => {
      if (live && epoch === authEpoch.current) setUser(u);
    }).catch(e => { if (live && epoch === authEpoch.current) setAuthError(e.message); }).finally(() => { if (live) setAuthLoading(false); });
    return () => { live = false; };
  }, [setUser, authRetry]);
  useEffect(() => { try { localStorage.setItem(CART_KEY, JSON.stringify(bag)); } catch { } }, [bag]);
  useEffect(() => { try { localStorage.setItem(VEHICLE_KEY, JSON.stringify(vehicleId)); } catch { } }, [vehicleId]);
  useEffect(() => {
    if (authLoading || authError) return;
    try { localStorage.setItem(VEHICLE_OWNER_KEY, JSON.stringify(user?.id || null)); } catch { }
  }, [user?.id, authLoading, authError, vehicleId]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(''), 4500); return () => clearTimeout(t); }, [notice]);
  function add(product, chosenVehicle = vehicleId, quantity = 1) {
    if (loading || error) { setNotice('Wait for the catalog before adding a part.'); return false; }
    const result = addToBag(product, chosenVehicle, quantity, data);
    if (!result.ok) { setNotice(result.message); return false; }
    setNotice(`${result.name} added to your bag.`);
    return true;
  }
  useNVXSelection({ loading, error, data, vehicleId, setVehicle, setNotice, storageKey: VEHICLE_KEY });
  const value = useMemo(() => ({ data, loading, error, refresh, getCatalogEpoch, bag, setBag, getBagSnapshot, consumeCheckoutBag, getCheckoutDraft, rememberCheckoutDraft, clearCheckoutDraft, confirmBuildTransfer, cartRequest, openCart, closeCart, changeBagQuantity, adjustBagQuantity, removeBagLine, vehicleId, setVehicle, user, setUser, updateGarageProfile, updateAccountProfile, getIdentityEpoch, expireCheckoutSession, endSupportSession, authLoading, authError, retrySession, add, notice, setNotice, lastOrder, setLastOrder, logout }), [data, loading, error, bag, cartRequest, vehicleId, user, updateGarageProfile, updateAccountProfile, authLoading, authError, notice, lastOrder, confirmBuildTransfer, expireCheckoutSession, endSupportSession, logout, consumeCheckoutBag, getCheckoutDraft, rememberCheckoutDraft, clearCheckoutDraft]);
  return <StoreContext.Provider value={value}><SupportProvider><BuildDraftProvider244A store={value}>{children}</BuildDraftProvider244A><SupportWidget/></SupportProvider></StoreContext.Provider>;
}
export function useStore() { const context = useContext(StoreContext); if (!context) throw new Error('Missing StoreProvider'); return context; }
