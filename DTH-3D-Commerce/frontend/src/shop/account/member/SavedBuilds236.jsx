import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { categoryLabel } from '../../../../../shared/categories.mjs';
import { formatMoney } from '../../../../../shared/domain.mjs';
import { NVX_VEHICLES, vehicleLabel } from '../../../../../shared/nvx.mjs';
import { SAVED_BUILD_NAME_MAX236, reviewSavedBuild236, savedBuildHref236 } from '../../../../../shared/saved-builds236.mjs';
import { MODE, deleteSavedBuild, getSavedBuild, listSavedBuilds, updateSavedBuild } from '../../api';
import { AccountDialog22A } from '../../account22a/AccountPanels22A';
import { safeDate22A } from '../../account22a/account22a.logic.mjs';
import { useStore } from '../../useStore';
import './saved-builds236.css';

const PART_WARNING = {
  missing: 'Removed from the catalog',
  inactive: 'Inactive in the catalog',
  incompatible: 'No longer matches this NVX',
  'category-changed': 'Moved to another category',
};

function BuildRecord({ record, catalog, disabled, openDialog }) {
  const review = record.catalogReview ?? reviewSavedBuild236(record.configuration, catalog);
  const vehicle = NVX_VEHICLES.find(item => item.id === record.configuration.vehicleId);
  const warnings = !review.vehicleAvailable || review.rows.some(row => row.status !== 'available');
  return (
    <li className="sb236-record" data-saved-build-id={record.id}>
      <div className="sb236-record-main">
        <header className="sb236-record-heading">
          <p className="sb236-meta">{vehicleLabel(vehicle)}</p>
          <h3>{record.name}</h3>
          {record.description && <p className="sb236-description">{record.description}</p>}
          <p className="sb236-meta">Updated <time dateTime={record.updatedAt}>{safeDate22A(record.updatedAt)}</time></p>
        </header>
        {review.rows.length ? (
          <ul className="sb236-parts" role="list" aria-label="Selected parts">
            {review.rows.map(row => (
              <li key={row.productId}>
                <span className="sb236-meta">{categoryLabel(row.category)}</span>
                <strong>{row.name}</strong>
                <span className="sb236-part-status" data-unavailable={row.status !== 'available'}>
                  {PART_WARNING[row.status] || (row.price === null ? 'Price unavailable' : formatMoney(row.price))}
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="sb236-meta">No parts selected.</p>}
        {warnings && <p className="sb236-warning">
          {review.vehicleAvailable ? 'Review unavailable parts in Build Studio.' : 'This NVX version is currently unavailable.'}
        </p>}
      </div>
      <div className="sb236-record-actions">
        <div className="sb236-price">
          <span className="sb236-meta">Current parts estimate</span>
          <strong>{review.total === null ? 'Unavailable' : formatMoney(review.total)}</strong>
        </div>
        <Link className="sb236-action sb236-primary garage-primary" to={savedBuildHref236(record.id)} state={{ savedBuildIntent: record.id }} aria-label={`Continue build: ${record.name}`}>
          <span className="garage-primary-label">Continue build</span>
        </Link>
        <div className="sb236-edit-actions">
          <button type="button" className="sb236-action" disabled={disabled} onClick={() => openDialog('rename', record)} aria-label={`Rename ${record.name}`}>Rename</button>
          <button type="button" className="sb236-action sb236-delete" disabled={disabled} onClick={() => openDialog('delete', record)} aria-label={`Delete ${record.name}`}>Delete</button>
        </div>
      </div>
    </li>
  );
}

function SavedBuildLibrary({ titleId, heading, standalone }) {
  const { data, getIdentityEpoch, setNotice, setUser } = useStore();
  const [records, setRecords] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState(null);
  const [dialogError, setDialogError] = useState('');
  const restoreHeading = useRef(false);
  const cancelButton = useRef(null);
  const live = useRef(false);
  const operation = useRef(null);
  const nameId = useId();
  const Title = standalone ? 'h1' : 'h2';

  // A keyed owner lifetime and the API session generation guard scope private
  // results. Same-owner saved-vehicle refreshes also advance StoreProvider's
  // epoch, so only session invalidation relies on its exact value.
  const run = useCallback(async (kind, request, success, failure) => {
    if (!live.current || operation.current) return;
    const token = {};
    const identity = getIdentityEpoch();
    const current = () => live.current && operation.current === token;
    operation.current = token;
    setBusy(kind);
    try {
      const result = await request();
      if (current()) success(result);
    } catch (e) {
      if (!current()) return;
      if (e.status === 401 && getIdentityEpoch() === identity) {
        setUser(null);
        setNotice('Please sign in again.');
      } else failure(e);
    } finally {
      if (current()) {
        operation.current = null;
        setBusy('');
      }
    }
  }, [getIdentityEpoch, setNotice, setUser]);

  const refresh = useCallback(() => {
    if (operation.current) return;
    setError('');
    setMessage('');
    void run('list', listSavedBuilds, setRecords, () => setError('Saved builds could not be loaded. Try refreshing again.'));
  }, [run]);

  useEffect(() => {
    live.current = true;
    refresh();
    return () => {
      live.current = false;
      operation.current = null;
    };
  }, [refresh]);

  useEffect(() => {
    if (!dialog && restoreHeading.current) {
      restoreHeading.current = false;
      heading.current?.focus({ preventScroll: true });
    }
  }, [dialog, heading]);

  useEffect(() => {
    if (dialog?.refreshed && !dialog.conflict) cancelButton.current?.focus();
  }, [dialog?.conflict, dialog?.refreshed]);

  function openDialog(kind, record) {
    setMessage('');
    setDialogError('');
    setDialog({ kind, record, name: record.name, conflict: false });
  }

  function updateRow(record) {
    setRecords(previous => [record, ...previous.filter(row => row.id !== record.id)]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  }

  function finishDelete(id, notice) {
    restoreHeading.current = true;
    setRecords(previous => previous.filter(row => row.id !== id));
    setDialog(null);
    setMessage(notice);
  }

  function refreshConflict() {
    const { record } = dialog;
    setDialogError('');
    void run('conflict', () => getSavedBuild(record.id), latest => {
      updateRow(latest);
      setDialog(previous => ({ ...previous, record: latest, conflict: false, refreshed: true }));
    }, e => {
      if (e.status === 404) finishDelete(record.id, 'This saved build is no longer available.');
      else setDialogError('The latest revision could not be loaded. Try again.');
    });
  }

  function confirm(event) {
    event.preventDefault();
    if (busy || dialog.conflict) return;
    const { kind, record } = dialog;
    const renaming = kind === 'rename';
    const name = dialog.name.trim();
    if (renaming && (!name || name === record.name)) return;
    setDialogError('');
    void run('write', () => renaming
      ? updateSavedBuild(record.id, { name, revision: record.revision })
      : deleteSavedBuild(record.id, record.revision), saved => {
      if (renaming) {
        updateRow({ ...saved, catalogReview: saved.catalogReview ?? record.catalogReview });
        setDialog(null);
        setMessage('Build renamed.');
      } else finishDelete(record.id, 'Build deleted.');
    }, e => {
      if (e.status === 404) finishDelete(record.id, 'This saved build is no longer available.');
      else if (e.status === 409 && e.code !== 'session_changed') {
        setDialog(previous => ({ ...previous, conflict: true }));
        setDialogError('This build changed on another device. Refresh it to review the latest version.');
      } else setDialogError(e.message || 'The change could not be saved. Try again.');
    });
  }

  return (
    <section id="my-builds" className="sb236-library" data-standalone={standalone} aria-labelledby={titleId}>
      <header className="sb236-header">
        <div>
          <Title id={titleId} ref={heading} tabIndex={-1}>My Builds</Title>
          <p>Pick up a saved NVX configuration.</p>
        </div>
        <div className="sb236-library-actions">
          {records?.length > 0 && <Link className="sb236-action" to="/shop?mode=build">Start a build</Link>}
          <button type="button" className="sb236-action" onClick={refresh} disabled={!!busy}>Refresh saved builds</button>
        </div>
      </header>
      {error && <p className="sb236-warning" role="alert">{error}</p>}
      {message && <p className="sb236-status" role="status">{message}</p>}
      {((!records && !error) || busy === 'list') && <p className="sb236-status" role="status">{records ? 'Refreshing saved builds…' : 'Loading saved builds…'}</p>}
      {records?.length ? (
        <ul className="sb236-records" role="list">
          {records.map(record => <BuildRecord key={record.id} record={record} catalog={data} disabled={!!busy} openDialog={openDialog} />)}
        </ul>
      ) : records && !error && busy !== 'list' ? (
        <div className="sb236-empty">
          <div><h3>No saved builds yet</h3><p>Save an NVX configuration in Build Studio to access it here.</p></div>
          <Link className="sb236-action sb236-primary" to="/shop?mode=build">Start a build</Link>
        </div>
      ) : null}
      {dialog && (
        <AccountDialog22A title={dialog.kind === 'rename' ? 'Rename build' : 'Delete saved build?'} busy={!!busy} onClose={() => setDialog(null)}>
          <form className="sb236-dialog-form" onSubmit={confirm}>
            {dialog.kind === 'rename' ? (
              <>
                <p>Current name <strong>{dialog.record.name}</strong></p>
                <label htmlFor={nameId}>New build name</label>
                <input id={nameId} type="text" data-initial-focus required maxLength={SAVED_BUILD_NAME_MAX236}
                  value={dialog.name} readOnly={!!busy} onChange={event => {
                    const name = event.target.value;
                    setDialog(previous => ({ ...previous, name }));
                  }} />
              </>
            ) : <p><strong>{dialog.record.name}</strong> will be removed from your account.</p>}
            {dialog.refreshed && !dialog.conflict && <p role="status">Latest revision loaded. Review it before confirming again.</p>}
            {dialogError && <p className="sb236-warning" role="alert">{dialogError}</p>}
            <div className="aa22-dialog-actions">
              <button ref={cancelButton} type="button" data-initial-focus={dialog.kind === 'delete' ? '' : undefined} className="aa22-action aa22-secondary" disabled={!!busy} onClick={() => setDialog(null)}>Cancel</button>
              {dialog.conflict ? (
                <button type="button" className="aa22-action aa22-primary" disabled={!!busy} onClick={refreshConflict}>{busy === 'conflict' ? 'Refreshing…' : 'Refresh build'}</button>
              ) : dialog.kind === 'rename' ? (
                <button type="submit" className="aa22-action aa22-primary" disabled={!!busy || !dialog.name.trim() || dialog.name.trim() === dialog.record.name}>{busy === 'write' ? 'Saving…' : 'Save name'}</button>
              ) : (
                <button type="submit" className="aa22-action aa22-danger" disabled={!!busy}>{busy === 'write' ? 'Deleting…' : 'Delete build'}</button>
              )}
            </div>
          </form>
        </AccountDialog22A>
      )}
    </section>
  );
}

export default function SavedBuilds236({ standalone = false }) {
  const { user } = useStore();
  const { hash, key } = useLocation();
  const titleId = useId();
  const heading = useRef(null);
  const Title = standalone ? 'h1' : 'h2';
  useEffect(() => {
    if (!user?.id || hash !== '#my-builds') return undefined;
    const frame = requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      if (standalone) window.scrollTo({ top: 0, behavior: 'instant' });
      else heading.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, key, standalone, user?.id]);
  if (!user?.id) return null;
  if (MODE !== 'api') return (
    <section id="my-builds" className="sb236-library" data-standalone={standalone} aria-labelledby={titleId}>
      <header className="sb236-header"><Title id={titleId} ref={heading} tabIndex={-1}>My Builds</Title></header>
      <p className="sb236-status">Cloud saved builds are available in API mode.</p>
    </section>
  );
  return <SavedBuildLibrary key={user.id} titleId={titleId} heading={heading} standalone={standalone} />;
}
