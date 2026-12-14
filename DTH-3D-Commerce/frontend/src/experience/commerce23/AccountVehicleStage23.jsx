import { useEffect, useRef, useState } from 'react';
import { useStartupAllowed } from '../loader/StartupRenderContext.jsx';
import OneIcon from '../../shop/design22a/OneIcon22A';
import { modelKey22A } from '../../shop/account22a/account22a.logic.mjs';

export default function AccountVehicleStage23({ spec, view, active, blocked, reduced }) {
  const allowed = useStartupAllowed();
  const host = useRef(null);
  const inspectButton = useRef(null);
  const api = useRef(null);
  const latest = useRef(null);
  const selected = useRef('');
  const [attempt, retry] = useState(0);
  const [armed, setArmed] = useState(false);
  const [status, setStatus] = useState({ phase: 'idle' });
  const [inspect, setInspect] = useState(false);
  const [inView, setInView] = useState(true);
  const key = modelKey22A(spec);
  const hasFile = !!spec?.file;
  const composition = view === 'vehicle' ? 'vehicle' : 'overview';
  const visible = active && inView && !blocked;
  const interactive = inspect && active && !blocked;
  latest.current = { spec, key, composition, visible, reduced, interactive };

  useEffect(() => {
    if (visible && allowed && hasFile) setArmed(true);
  }, [visible, allowed, hasFile]);

  useEffect(() => {
    if (!host.current || typeof IntersectionObserver !== 'function') return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry?.isIntersecting === true), { threshold: .01 });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);

  // Keep the renderer mounted when navigating to a data view or selecting a vehicle without a model.
  useEffect(() => {
    if (!armed || !allowed || !host.current) return;
    const node = host.current;
    let live = true;
    let stage = null;
    setStatus({ phase: 'loading', key: latest.current.key });

    import('./createAccountStage23.mjs').then(({ createAccountStage23 }) => {
      if (!live) return;
      const current = latest.current;
      stage = createAccountStage23(node, {
        compact: matchMedia('(max-width: 700px)').matches || !!navigator.connection?.saveData,
        onStatus: value => { if (live) setStatus({ ...value, key: selected.current }); },
      });
      api.current = stage;
      stage.setOptions({ motion: !current.reduced, interactive: current.interactive });
      stage.setComposition(current.composition);
      stage.setVisible(current.visible);
      selected.current = current.key;
      void stage.select(current.spec);
    }).catch(() => {
      if (!live) return;
      setStatus({
        phase: 'error', fatal: true, key: latest.current.key,
        message: 'The browser could not start the 3D preview.',
      });
    });

    return () => {
      live = false;
      stage?.dispose();
      if (api.current === stage) api.current = null;
      selected.current = '';
    };
  }, [armed, allowed, attempt]);

  useEffect(() => {
    if (!api.current || selected.current === key) return;
    selected.current = key;
    setInspect(false);
    if (!status.fatal) void api.current.select(spec);
  }, [key, spec, status.fatal]);

  useEffect(() => {
    const stage = api.current;
    if (!stage) return;
    stage.setVisible(visible);
    stage.setOptions({ motion: !reduced, interactive });
    if (active) stage.setComposition(composition);
  }, [active, visible, composition, interactive, reduced]);

  useEffect(() => {
    if (!inspect) return;
    if (!active) {
      api.current?.command('reset');
      setInspect(false);
    } else {
      function escape(event) {
        if (event.key !== 'Escape' || blocked) return;
        api.current?.command('reset');
        setInspect(false);
        inspectButton.current?.focus({ preventScroll: true });
      }
      window.addEventListener('keydown', escape);
      return () => window.removeEventListener('keydown', escape);
    }
  }, [inspect, active, blocked]);

  const ready = status.phase === 'ready' && status.key === key;
  const failed = status.phase === 'error' && (status.fatal || status.key === key);
  const phase = ready ? 'ready' : !hasFile ? 'missing' : failed ? 'error' : 'loading';
  const controlsDisabled = !ready || blocked;

  function reset() {
    api.current?.command('reset');
    setInspect(false);
  }

  function retryPreview() {
    if (api.current && !status.fatal) void api.current.select(spec);
    else retry(n => n + 1);
  }

  return (
    <div className="aa22-vehicle" data-account-vehicle data-inspecting={inspect} data-model-key={key} data-state={phase}>
      <div className="aa22-vehicle-host" ref={host} role="img"
        aria-label={spec ? `${spec.label}: interactive vehicle preview` : undefined}
        aria-hidden={!ready || undefined} />
      {!ready && (
        <div className="aa22-stage-message">
          <div role="status">
            {!spec && <><strong>No NVX available</strong><p>The catalog has not supplied a vehicle yet.</p></>}
            {spec && !hasFile && <><strong>3D model not supplied</strong><p>You can still save this version and browse its parts.</p></>}
            {hasFile && failed && <><strong>Vehicle preview unavailable</strong><p>{status.message}</p></>}
            {hasFile && !failed && <>
              <span className="aa22-loader" aria-hidden="true" />
              <strong>{allowed ? `Preparing ${spec.label}` : 'Preparing the studio'}</strong>
            </>}
          </div>
          {hasFile && failed && (
            <button type="button" className="aa22-action aa22-secondary" data-aa-light onClick={retryPreview}>Retry 3D</button>
          )}
        </div>
      )}
      <div className="aa22-view-controls" role="group" aria-label="Vehicle inspection">
        <button ref={inspectButton} type="button" data-inspect-toggle className="aa22-control aa22-inspect"
          disabled={controlsDisabled} aria-pressed={inspect} data-aa-light onClick={() => inspect ? reset() : setInspect(true)}>
          <OneIcon name="orbit" />{inspect ? 'Finish inspection' : 'Explore 3D'}
        </button>
        {inspect && <>
          <button type="button" className="aa22-control" disabled={controlsDisabled} onClick={() => api.current?.command('left')} aria-label="Rotate vehicle left">↶</button>
          <button type="button" className="aa22-control" disabled={controlsDisabled} onClick={() => api.current?.command('right')} aria-label="Rotate vehicle right">↷</button>
          <button type="button" className="aa22-control" disabled={controlsDisabled} onClick={() => api.current?.command('in')} aria-label="Zoom vehicle in">+</button>
          <button type="button" className="aa22-control" disabled={controlsDisabled} onClick={() => api.current?.command('out')} aria-label="Zoom vehicle out">−</button>
        </>}
        <button type="button" className="aa22-control" disabled={controlsDisabled} data-aa-light onClick={reset} aria-label="Reset vehicle view">
          <OneIcon name="reset" /><span>Reset</span>
        </button>
      </div>
      {inspect && <p className="aa22-inspection-help">Drag to rotate. Use the buttons to zoom. Esc returns to the full view.</p>}
    </div>
  );
}
