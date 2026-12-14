import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import gsap from 'gsap';
import { vehicleLabel } from '../../../../shared/nvx.mjs';
import { shouldOpenCart26 } from '../header26/header26.logic.mjs';
import { memberLabel232 } from '../refinement232/refinement232.logic.mjs';
import { safeBagCount25 } from '../studio25Preview/header25.logic.mjs';
import { createTerminalMenuSession25 } from './terminalMenu25.logic.mjs';
import './terminal-navigation25.css';

const destinations = [
  { label: 'Studio', to: '/' }, { label: 'Build', to: '/shop?mode=build' },
  { label: 'Shop', to: '/shop' }, { label: 'Story', to: '/story' },
];

export default function StudioTerminalNavigation25({ vehicle, count, user, authLoading, authError, disabled, onChooseVehicle, openCart }) {
  const dialog = useRef(null), trigger = useRef(null), session = useRef(null);
  const [open, setOpen] = useState(false), location = useLocation(), menuId = useId(), titleId = useId();
  const bagCount = safeBagCount25(count), member = memberLabel232(user);
  const accountState = authLoading ? 'Checking session…' : authError ? 'Session unavailable' : member.signedIn ? 'Signed in' : 'Sign in';

  useLayoutEffect(() => {
    session.current?.dispose(false); session.current = null; setOpen(false);
    return () => { session.current?.dispose(false); session.current = null; };
  }, [location.key, user?.id]);

  function show() {
    if (session.current) return;
    session.current = createTerminalMenuSession25(dialog.current, {
      trigger: trigger.current,
      onClosed: () => { session.current = null; setOpen(false); },
      createMotion: () => {
        let timeline;
        const context = gsap.context(() => {
          timeline = gsap.timeline({ defaults: { ease: 'power2.out' } })
            .fromTo(dialog.current, { opacity: 0 }, { opacity: 1, duration: .18 }, 0)
            .fromTo('[data-terminal-menu-content]', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .22 }, 0);
        }, dialog.current);
        return {
          close: done => { timeline.eventCallback('onReverseComplete', done); timeline.timeScale(1.4).reverse(); },
          dispose: () => context.revert(),
        };
      },
    });
    setOpen(true);
  }
  function dismiss() { session.current?.close(); }
  function follow() { session.current?.close({ immediate: true, restoreFocus: false }); }
  function chooseVehicle() {
    session.current?.close({ immediate: true, restoreFocus: false }); onChooseVehicle();
  }
  function bag(event) {
    if (!shouldOpenCart26(event, location.pathname)) { follow(); return; }
    event.preventDefault(); session.current?.close({ immediate: true, restoreFocus: false }); openCart(trigger.current);
  }

  return <>
    <header className="dth-terminal-header25" data-studio-shellheader>
      <Link to="/" className="dth-terminal-brand25" aria-label="DTH home">
        <span className="dth-terminal-mark25" aria-hidden="true"><i/><i/><i/></span><strong translate="no">DTH</strong>
      </Link>
      <button ref={trigger} type="button" className="dth-terminal-menu-trigger25" aria-haspopup="dialog" aria-expanded={open} aria-controls={menuId} onClick={show}>Menu</button>
    </header>
    <dialog ref={dialog} id={menuId} className="dth-terminal-menu25" data-terminal-menu aria-labelledby={titleId}>
      <div className="dth-terminal-menu-top25"><h2 id={titleId}>Menu</h2><button type="button" data-terminal-menu-close onClick={dismiss}>Close</button></div>
      <div className="dth-terminal-menu-content25" data-terminal-menu-content>
        <nav className="dth-terminal-primary25" aria-label="Main navigation">
          {destinations.map(destination => <Link key={destination.label} to={destination.to} aria-current={destination.to === '/' ? 'page' : undefined} onClick={follow}>{destination.label}</Link>)}
        </nav>
        <nav className="dth-terminal-utilities25" aria-label="Your DTH">
          <button type="button" disabled={disabled} onClick={chooseVehicle}><span>Choose vehicle</span><small>{vehicle ? vehicleLabel(vehicle) : 'Select your ride'}</small></button>
          <Link to="/account" onClick={follow} aria-label={member.signedIn ? 'Open your DTH account' : 'Sign in to DTH'}><span>My DTH</span><small>{accountState}</small></Link>
          <Link to="/bag" onClick={bag} aria-haspopup="dialog" aria-controls="dth-cart-drawer" aria-label={`Cart, ${bagCount} ${bagCount === 1 ? 'item' : 'items'}`}><span>Cart <b>{bagCount}</b></span><small>{bagCount === 1 ? '1 item' : `${bagCount} items`}</small></Link>
        </nav>
      </div>
    </dialog>
  </>;
}
