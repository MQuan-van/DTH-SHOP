import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { categoryLabel } from '../../../../shared/categories.mjs';
import { CATEGORIES, formatMoney } from '../../../../shared/domain.mjs';
import { useStore } from '../useStore';
import { studioRequest } from '../api';
import SavedProductNotice21 from './premium21/SavedProductNotice21.jsx';
import { makeSaveReceipt21 } from './premium21/saveReceipt21.mjs';
import { aiDraftSaveReason } from './aiProductForm.logic.mjs';

const Viewer = lazy(() => import('../presentation21/ProductPresentationPreview21.jsx'));

export function AdminProductPhoto({ src, name }) {
  const [bad, setBad] = useState(false);
  return !bad && /^\/previews\//.test(src || '')
    ? <img src={src} alt={name} loading="lazy" onError={() => setBad(true)} />
    : <span className="dth-admin-photo-missing">No preview</span>;
}

export default function ProductEditor({ initial, isNew, assetSource = null }) {
  const saveLocation = useLocation();
  const store = useStore();
  const navigate = useNavigate();
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [show3D, setShow3D] = useState(false);
  const [specKey, setSpecKey] = useState('');
  const [specValue, setSpecValue] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const saving = useRef(false);
  const helpId = useId();
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  const aiDraft = isNew && Boolean(assetSource);
  const saveReason = aiDraft ? aiDraftSaveReason(value, reviewed) : '';

  function set(key, next) {
    setValue(previous => ({ ...previous, [key]: next }));
    if (aiDraft) setReviewed(false);
    setNotice('');
  }

  useEffect(() => {
    if (!dirty) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function cancel() {
    if (!dirty || window.confirm('Discard unsaved product changes?')) navigate('/admin/products');
  }

  async function save(event) {
    event.preventDefault();
    if (saving.current || saveReason || (!dirty && !isNew)) return;
    saving.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        ...value,
        price: Number(value.price),
        stockQty: Number(value.stockQty || 0),
        leadTimeDays: Number(value.leadTimeDays || 0),
        ...(isNew ? {} : { expectedUpdatedAt: saved.updatedAt }),
      };
      const endpoint = '/admin/studio/products' + (isNew ? '' : '/' + encodeURIComponent(initial.id));
      const result = await studioRequest(endpoint, { method: isNew ? 'POST' : 'PUT', body: JSON.stringify(payload) });
      setSaved(result.data);
      setValue(result.data);
      setNotice('Product saved.');
      void store.refresh();
      navigate('/admin/products/' + encodeURIComponent(result.data.id),
        { replace: true, state: { savedProduct21: makeSaveReceipt21(result.data) } });
    } catch (failure) {
      setError(failure.message);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function field(key, label, props = {}) {
    return <label className="dth-admin-field">{label}
      <input name={key} value={value[key] ?? ''} onChange={event => set(key, event.target.value)}
        disabled={busy || (key === 'id' && !isNew)} required {...props} />
    </label>;
  }

  function addSpecification() {
    if (['__proto__', 'prototype', 'constructor'].includes(specKey.trim())) return;
    set('specs', { ...value.specs, [specKey.trim()]: specValue.trim() });
    setSpecKey('');
    setSpecValue('');
  }

  return <div className="dth-admin-enter">
    <header className="dth-admin-heading">
      <div>
        <button type="button" className="dth-admin-back" onClick={cancel}>Back to products</button>
        <h1>{isNew ? 'New product' : value.name || 'Edit product'}</h1>
      </div>
      <span className="dth-admin-pill" data-active={!dirty}>{isNew ? 'Draft — not saved' : dirty ? 'Unsaved changes' : 'Saved'}</span>
    </header>
    <SavedProductNotice21 receipt={saveLocation.state?.savedProduct21} product={saved} dirty={dirty} />
    {!isNew && <div className="editor21-launch">
      <Link className="dth-admin-secondary" to={'/admin/products/' + encodeURIComponent(initial.id) + '/3d'}
        onClick={event => {
          if (dirty && !window.confirm('Discard unsaved product information before opening 3D setup?')) event.preventDefault();
        }}>Set up 3D model</Link>
    </div>}
    <form className="dth-admin-editor" onSubmit={save} aria-busy={busy}>
      <section className="dth-admin-edit-fields">
        <fieldset disabled={busy}>
          <legend>Product information</legend>
          <div className="dth-admin-fields-two">
            {field('id', 'Product ID', { maxLength: 80, pattern: '[a-z0-9]+(-[a-z0-9]+)*', spellCheck: false })}
            {field('name', 'Name', { maxLength: 100 })}
            <label className="dth-admin-field">Category
              <select name="category" required={aiDraft} value={value.category} onChange={event => set('category', event.target.value)}>
                {aiDraft && <option value="" disabled>Choose a category</option>}
                {value.category === 'wheels' && <option value="wheels">Rims · legacy record</option>}
                {CATEGORIES.map(category => <option key={category} value={category}>{categoryLabel(category)}</option>)}
              </select>
            </label>
            {field('price', 'Price (VND)', { type: 'number', min: 1, max: 1_000_000_000, step: 1 })}
            {field('finish', 'Finish / Colour name', { maxLength: 80 })}
            {field('accent', 'Colour swatch', { type: 'color' })}
            {field('variantGroup', 'Colour group (same for each SKU)', {
              maxLength: 80, pattern: '[a-z0-9]+(-[a-z0-9]+)*', required: false, placeholder: 'nvx-suspension-premium',
            })}
            <label className="dth-admin-field">Selling status
              <select name="availabilityStatus" value={value.availabilityStatus || 'demo'}
                onChange={event => set('availabilityStatus', event.target.value)}>
                <option value="demo">Legacy demo / unspecified</option>
                <option value="in_stock">In stock (demo)</option>
                <option value="preorder">Pre-order (demo)</option>
                <option value="out_of_stock">Out of stock</option>
              </select>
            </label>
            {field('stockQty', 'Available quantity (demo)', { type: 'number', min: 0, max: 1_000_000, step: 1, required: false })}
            {field('leadTimeDays', 'Estimated wait (days)', { type: 'number', min: 0, max: 365, step: 1, required: false })}
            <p className="dth-admin-help">Each colour has its own SKU / Product ID and shares a colour group. Stock is indicative; this website does not reserve stock or accept real payments.</p>
          </div>
          <label className="dth-admin-field">Description
            <textarea name="description" rows={4} maxLength={2000} required value={value.description}
              onChange={event => set('description', event.target.value)} />
          </label>
          <div className="dth-admin-checks">
            <label><input name="active" type="checkbox" checked={value.active} onChange={event => set('active', event.target.checked)} />Visible in shop</label>
            <label><input name="featured" type="checkbox" checked={value.featured} onChange={event => set('featured', event.target.checked)} />Featured</label>
          </div>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Assets</legend>
          {assetSource && <p className="dth-admin-help">
            <strong>AI Asset Studio</strong> · Job <code translate="no" title={assetSource.jobId}>{assetSource.jobId.slice(0, 8)}</code>
            {assetSource.candidateRevision
              ? <> · Shop revision <code translate="no" title={assetSource.candidateRevision}>{assetSource.candidateRevision.slice(0, 8)}</code></>
              : ' · Original GLB'}
          </p>}
          {field('imageUrl', 'Preview image URL', { placeholder: '/previews/your-image.png', maxLength: 200, readOnly: Boolean(assetSource), spellCheck: false })}
          {field('modelUrl', '3D model URL', { placeholder: '/models/your-model.glb', maxLength: 200, readOnly: Boolean(assetSource), spellCheck: false })}
          <label className="dth-admin-field">Source / licence
            <input name="assetLicense" value={value.assetLicense || ''} maxLength={500}
              onChange={event => set('assetLicense', event.target.value)} />
          </label>
          <p className="dth-admin-help">{assetSource ? 'This model and image are linked to the verified AI Asset Studio export.'
            : 'Use assets already in the project’s public folders. This editor does not upload GLB files.'}</p>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Vehicle compatibility</legend>
          <p className="dth-admin-help">Synthetic mappings for the demonstrator, not manufacturer fitment certification.</p>
          <div className="dth-admin-vehicle-options">
            {store.data.vehicles.map(vehicle => <label key={vehicle.id}>
              <input name="vehicleIds" type="checkbox" checked={value.vehicleIds.includes(vehicle.id)}
                onChange={event => set('vehicleIds', event.target.checked
                  ? [...value.vehicleIds, vehicle.id] : value.vehicleIds.filter(id => id !== vehicle.id))} />
              <span>{vehicle.make} {vehicle.model}<small>{vehicle.year}</small></span>
            </label>)}
          </div>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Specifications</legend>
          {Object.entries(value.specs || {}).map(([key, spec]) => <div className="dth-admin-spec" key={key}>
            <strong>{key}</strong><span>{spec}</span>
            <button type="button" aria-label={'Remove specification ' + key}
              onClick={() => {
                const next = { ...value.specs };
                delete next[key];
                set('specs', next);
              }}>×</button>
          </div>)}
          <div className="dth-admin-fields-two">
            <label className="dth-admin-field">Specification name
              <input name="specificationName" value={specKey} maxLength={80} onChange={event => setSpecKey(event.target.value)} />
            </label>
            <label className="dth-admin-field">Value
              <input name="specificationValue" value={specValue} maxLength={500} onChange={event => setSpecValue(event.target.value)} />
            </label>
          </div>
          <button type="button" className="dth-admin-secondary" onClick={addSpecification}
            disabled={!specKey.trim() || !specValue.trim() || Object.keys(value.specs || {}).length >= 30}>Add specification</button>
        </fieldset>
        {error && <p className="dth-admin-error" role="alert">{error}</p>}
        {notice && <p className="dth-admin-success" role="status">{notice}</p>}
        {aiDraft && <div className="dth-admin-checks">
          <label>
            <input name="reviewed" type="checkbox" checked={reviewed} disabled={busy} required onChange={event => setReviewed(event.target.checked)} />
            I reviewed the product details, category, price, fitment and Shop visibility.
          </label>
        </div>}
        {saveReason && <p id={helpId} className="dth-admin-help" role="status">{saveReason}</p>}
        <div className="dth-admin-savebar">
          <button type="button" className="dth-admin-secondary" onClick={cancel} disabled={busy}>Cancel</button>
          <button className="dth-admin-primary" type="submit" aria-describedby={saveReason ? helpId : undefined}
            disabled={busy || (!dirty && !isNew) || Boolean(saveReason)}>{busy ? 'Saving…' : 'Save product ↗'}</button>
        </div>
      </section>
      <aside className="dth-admin-preview">
        <div className="dth-admin-preview-title">
          <span>LIVE PREVIEW</span>
          <button type="button" className="dth-admin-secondary" disabled={!/^\/models\/[A-Za-z0-9_/-]+\.glb$/.test(value.modelUrl)}
            onClick={() => setShow3D(previous => !previous)}>{show3D ? 'Image' : 'Inspect 3D'}</button>
        </div>
        {show3D ? <Suspense fallback={<p role="status">Preparing 3D…</p>}>
          <Viewer product={{ ...value, id: value.id || 'draft' }} />
        </Suspense> : <div className="dth-admin-preview-image">
          <AdminProductPhoto key={value.imageUrl} src={value.imageUrl} name={value.name || 'Draft product'} />
        </div>}
        <h2>{value.name || 'Your product name'}</h2><p>{value.finish}</p>
        <strong>{formatMoney(Number(value.price) || 0)}</strong>
        <span className="dth-admin-pill" data-active={value.active}>{value.active ? 'Visible after saving' : 'Hidden'}</span>
        <p className="dth-admin-help">{value.vehicleIds.length} selected vehicle mappings</p>
      </aside>
    </form>
  </div>;
}
