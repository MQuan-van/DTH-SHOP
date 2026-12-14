import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney } from '../../../../shared/domain.mjs';
import { compareBuildEdits235 } from '../../../../shared/build-configuration235.mjs';
import { SAVED_BUILD_DESCRIPTION_MAX236, SAVED_BUILD_NAME_MAX236 } from '../../../../shared/saved-builds236.mjs';
import { MODE, createSavedBuild, updateSavedBuild } from '../../shop/api';
import { savedBuildSaveIntent236 } from '../../shop/discovery174/savedBuildSave236.logic.mjs';
import Modal232 from '../refinement232/Modal232';
import './build-persistence236.css';

const labels = { create: 'Save build', update: 'Save changes', copy: 'Save as new' };
const reasons = {
  missing: 'Unavailable in the current catalog',
  inactive: 'No longer active',
  incompatible: 'No current catalog match for this NVX',
  'category-changed': 'Moved to another category',
};

function UnavailableSelections({ rows, onRemove }) {
  const unavailable = rows?.filter(row => row.status !== 'available');
  if (!unavailable?.length) return null;
  return <div className="b236-unavailable">
    <p>{onRemove ? 'Replace or remove these unavailable references before saving. Your saved build is unchanged.' : 'These saved parts need review in Build.'}</p>
    <ul>{unavailable.map(row => <li key={row.productId}><strong>{row.name}</strong><span>{reasons[row.status]}</span>{onRemove && <button type="button" onClick={() => onRemove(row.productId)} aria-label={`Remove ${row.name} unavailable reference from this draft`}>Remove from this draft</button>}</li>)}</ul>
  </div>;
}

function savedBuildError(error, fallback) {
  if (error?.status === 401) return 'Sign in again to access cloud builds.';
  if (error?.status === 404) return 'This build is unavailable. Refresh My Builds in Garage.';
  return error?.message || fallback;
}

export function SavedBuildLoad236({ persistence, vehicles, catalogError, refreshCatalog }) {
  const headingId = useId();
  const headingRef = useRef(null);
  const { load, loadReview, onDismissLoad, onOpen, onResumeSession } = persistence;
  const visible = load.phase !== 'idle';
  useEffect(() => {
    if (visible) headingRef.current?.focus();
  }, [visible]);
  if (!visible) return null;
  const vehicle = vehicles.find(item => item.id === load.record?.configuration.vehicleId);
  const heading = load.record?.name || 'Saved build';
  return <section className="b236-panel b236-load" data-build-load aria-labelledby={headingId}>
    <h2 ref={headingRef} id={headingId} tabIndex={-1}>{heading}</h2>
    {load.phase === 'invalid' && <p role="alert">This saved build link is invalid.</p>}
    {load.phase === 'unavailable' && <p>Sign in to the API-backed store to open cloud builds.</p>}
    {load.phase === 'loading' && <p role="status">Retrieving saved build…</p>}
    {load.phase === 'error' && <p role="alert">{savedBuildError(load.error, 'Could not open the saved build.')}</p>}
    {load.phase === 'ready' && !loadReview && <p role={catalogError ? 'alert' : 'status'}>{catalogError ? 'Refresh the catalog before opening this build.' : 'Checking the current catalog…'}</p>}
    {loadReview && <>
      <p>{vehicle?.model || load.record.configuration.vehicleId} · Revision {load.record.revision}</p>
      {!loadReview.vehicleAvailable && <p role="alert">This saved NVX version is unavailable in the current catalog.</p>}
      {loadReview.vehicleAvailable && <p>Available parts estimate <strong>{loadReview.total === null ? 'Unavailable' : formatMoney(loadReview.total)}</strong></p>}
      <UnavailableSelections rows={loadReview.rows} />
    </>}
    <div className="b236-actions">
      {loadReview?.vehicleAvailable && <button type="button" className="b236-primary" onClick={onOpen}>Open saved build</button>}
      {load.phase === 'error' && (load.error?.status === 401
        ? <button type="button" onClick={onResumeSession}>Sign in again</button>
        : <button type="button" onClick={load.retry}>Retry</button>)}
      {load.phase === 'ready' && catalogError && <button type="button" onClick={refreshCatalog}>Refresh catalog</button>}
      <button type="button" onClick={onDismissLoad}>Dismiss</button>
    </div>
  </section>;
}

export default function BuildPersistence236({ persistence, store }) {
  const { configuration, saved, scope, catalogReady, pendingCreate, onSaved, onRequestLoad, onResumeSession, reviewUnavailable = [], onDismissReviewUnavailable } = persistence;
  const localUpdate = useRef(null);
  const pendingUpdate = persistence.pendingUpdate || localUpdate;
  const [dialog, setDialog] = useState(null);
  const [pending, setPending] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const activeDialog = dialog?.scope === scope ? dialog : null;
  const busy = pending?.scope === scope;
  const currentFeedback = feedback?.scope === scope ? feedback : null;
  const activeRequest = useRef(null);
  const currentScope = useRef(scope); currentScope.current = scope;
  const status = useRef(null);
  const headingId = useId();
  const hasUnavailable = reviewUnavailable.length > 0;
  const vehicleAvailable = store.data.vehicles.some(vehicle => vehicle.id === configuration.vehicleId);
  const canSave = MODE === 'api' && Boolean(store.user?.id && configuration.vehicleId) && vehicleAvailable && catalogReady && !hasUnavailable;
  const hasChanges = saved && compareBuildEdits235(saved.configuration, configuration).length > 0;

  useEffect(() => () => { activeRequest.current = null; }, []);

  useEffect(() => {
    if (currentFeedback?.success && document.activeElement === document.body) status.current?.focus();
  }, [currentFeedback]);

  function showForm(kind) {
    const name = kind === 'copy' ? `${saved.name.slice(0, SAVED_BUILD_NAME_MAX236 - 5)} copy` : saved?.name || '';
    setFeedback(null);
    setDialog({ kind, name, description: saved?.description || '', scope });
  }

  function editForm(event) {
    const { name, value } = event.currentTarget;
    setDialog(previous => ({ ...previous, [name]: value, error: '' }));
  }

  async function submit(event) {
    event.preventDefault();
    if (!activeDialog || !canSave || activeRequest.current?.scope === scope || activeDialog.conflict) return;
    const name = activeDialog.name.trim();
    if (!name) return;
    const request = { scope, identityEpoch: store.getIdentityEpoch() };
    const description = activeDialog.description.trim();
    const body = { name, description, configuration };
    const updating = activeDialog.kind === 'update';
    activeRequest.current = request;
    setPending(request);
    setDialog(previous => ({ ...previous, error: '' }));
    const isCurrent = () => activeRequest.current === request && currentScope.current === request.scope && store.getIdentityEpoch() === request.identityEpoch;
    try {
      let record;
      let intent;
      if (updating) {
        intent = savedBuildSaveIntent236(pendingUpdate.current, scope, body, saved);
        pendingUpdate.current = intent;
        record = await updateSavedBuild(intent.recordId, { ...intent.body, idempotencyKey: intent.key });
      } else {
        // Keep the same token if a request succeeded on the server but its
        // response was lost. A changed save intent receives a new token.
        intent = savedBuildSaveIntent236(pendingCreate.current, scope, body);
        pendingCreate.current = intent;
        record = await createSavedBuild({ ...intent.body, idempotencyKey: intent.key });
      }
      if (!isCurrent()) return;
      if (record.configuration.vehicleId !== configuration.vehicleId) throw new Error('This saved build now uses a different NVX version. Open it from My Builds.');
      if (onSaved(record, scope) === false) return;
      const pendingIntent = updating ? pendingUpdate : pendingCreate;
      if (pendingIntent.current === intent) pendingIntent.current = null;
      setDialog(previous => previous?.scope === scope ? null : previous);
      setFeedback({ scope, success: `Saved ${record.name} to My Builds.` });
    } catch (error) {
      if (!isCurrent()) return;
      if (error?.status === 401 && onResumeSession()) return;
      const conflict = updating && error.status === 409 && error.code !== 'session_changed';
      const message = conflict ? 'A newer version is available. Load it before updating, or save this draft as a new build.' : savedBuildError(error, 'Could not save the build. Try again.');
      setDialog(previous => previous?.scope === scope ? { ...previous, error: message, conflict } : previous);
      setFeedback({ scope, error: message });
    } finally {
      if (activeRequest.current === request) {
        activeRequest.current = null;
        setPending(null);
      }
    }
  }

  return <section className="b236-panel b236-save" aria-labelledby={headingId} data-build-save>
    <div className="b236-heading">
      <div><h2 id={headingId}>{saved?.name || 'Save this build'}</h2>
        <p>{saved ? `Revision ${saved.revision}${hasChanges ? ' · Unsaved changes' : ''}` : 'Keep your selected parts in My Builds.'}</p>
      </div>
      {MODE === 'api' && store.user?.id && <Link to="/account?view=vehicle#my-builds">My Builds</Link>}
    </div>
    {MODE !== 'api' ? <p>Sign in to the API-backed store to save builds to the cloud.</p>
      : !store.user?.id ? <p><Link to="/login?return=%2Fshop%3Fmode%3Dbuild">Sign in</Link> to save builds to the cloud.</p>
      : !configuration.vehicleId ? <p>Choose an NVX version to save this build.</p> : null}
    {MODE === 'api' && store.user?.id && configuration.vehicleId && !catalogReady && <p role={store.error ? 'alert' : 'status'}>{store.error ? 'Refresh the catalog before saving changes.' : 'Checking the current catalog…'}</p>}
    <UnavailableSelections rows={reviewUnavailable} onRemove={onDismissReviewUnavailable} />
    {MODE === 'api' && store.user?.id && <div className="b236-actions">
      <button type="button" className="b236-primary" disabled={!canSave || busy} onClick={() => showForm(saved ? 'update' : 'create')}>{saved ? labels.update : labels.create}</button>
      {saved && <button type="button" disabled={!canSave || busy} onClick={() => showForm('copy')}>{labels.copy}</button>}
      {saved && <button type="button" disabled={busy} onClick={() => onRequestLoad(saved.id)}>Refresh saved build</button>}
      {(store.error || hasUnavailable || currentFeedback?.error) && <button type="button" disabled={busy} onClick={store.refresh}>Refresh catalog</button>}
    </div>}
    {busy && !activeDialog && <p role="status">Saving build…</p>}
    {currentFeedback?.success && <p ref={status} tabIndex={-1} role="status">{currentFeedback.success}</p>}
    {!activeDialog && currentFeedback?.error && <p role="alert">{currentFeedback.error}</p>}
    {activeDialog && <Modal232 title={labels[activeDialog.kind]} className="b236-dialog" onDismiss={() => setDialog(null)}>{dismiss => <form autoComplete="off" onSubmit={submit}>
      <fieldset disabled={busy || activeDialog.conflict}>
        <label>Build name<input name="name" autoComplete="off" maxLength={SAVED_BUILD_NAME_MAX236} value={activeDialog.name} onChange={editForm} required /></label>
        <label>Description <span>(optional)</span><textarea name="description" rows={3} maxLength={SAVED_BUILD_DESCRIPTION_MAX236} value={activeDialog.description} onChange={editForm} /></label>
      </fieldset>
      {hasUnavailable && <p>Resolve unavailable references before saving. Your saved build is unchanged.</p>}
      {activeDialog.error && <p role="alert">{activeDialog.error}</p>}
      <span className="b236-announcement" role="status">{busy ? 'Saving build…' : ''}</span>
      <div className="b236-actions">
        <button type="button" onClick={dismiss}>Cancel</button>
        {activeDialog.conflict && <button type="button" className="b236-primary" onClick={() => { setDialog(null); setFeedback(null); onRequestLoad(saved.id); }}>Load latest version</button>}
        {!activeDialog.conflict && <button type="submit" className="b236-primary" disabled={busy || !canSave || !activeDialog.name.trim()}>{busy ? 'Saving…' : labels[activeDialog.kind]}</button>}
      </div>
    </form>}</Modal232>}
  </section>;
}
