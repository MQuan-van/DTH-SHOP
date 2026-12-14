import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../../../shop/useStore';
import { studioRequest, studioUrl, MODE } from '../../../shop/api';
import { MAX_PRODUCT_GLB_BYTES } from '../../../../../shared/ai-asset-preview.mjs';
import './ai-asset-studio.css';
import './ai-product-export.css';

const Preview3D = lazy(() => import('./AIModelPreview.jsx'));
const prefix = '/admin/ai-assets';
const downloadTimeoutMs = 240_000;
const prepareTimeoutMs = 140_000;
const terminal = new Set(['FAILED', 'CANCELED', 'SUCCEEDED', 'UNCERTAIN']);
const fmtSize = n => `${(n / 1024 / 1024).toFixed(2)} MB`;
const fmtModelSize = n => `${(n / 1024 / 1024).toFixed(2)} MiB`;
const downloadLabels = {
  ready: 'Preview available',
  'source-only': 'Source GLB saved. Preview unavailable.',
  blocked: 'Download blocked. Preview unavailable.',
  pending: 'Download pending',
};
const assetKindLabels = { unclassified: 'Unclassified', part: 'Part asset', vehicle: 'Complete vehicle' };
const nvxVersions = ['v1', 'v2', 'v3'];
const isActive = s => ['SUBMITTING', 'PENDING', 'IN_PROGRESS', 'QUEUED'].includes(s);
const fmtDate = date => date ? new Date(date).toLocaleString('en-GB') : 'Date unavailable';
const shopLimit = MAX_PRODUCT_GLB_BYTES / (1024 * 1024);
const shopBudgetCodes = new Set(['size', 'complexity', 'memory', 'texture-size', 'texture-memory']);
const previewKey = (id, revision) => id + ':' + (revision ?? 'original');

function AssetTypeForm({ busy, onConfirm }) {
  const [kind, setKind] = useState('');
  return <form className="dth-ai-publish" onSubmit={event => { event.preventDefault(); onConfirm(kind); }}>
    <label>Asset type
      <select value={kind} onChange={event => setKind(event.target.value)} required disabled={busy}>
        <option value="" disabled>Choose a type</option>
        <option value="part">Part asset</option>
        <option value="vehicle">Complete vehicle</option>
      </select>
    </label>
    <button type="submit" disabled={!kind || busy}>Confirm asset type</button>
  </form>;
}

function VehicleActionForm({ label, action, versions = nvxVersions, busy, onConfirm }) {
  const [target, setTarget] = useState('');
  const selected = versions.includes(target) ? target : '';
  return <form className="dth-ai-publish" onSubmit={event => { event.preventDefault(); onConfirm(selected); }}>
    <label>{label}
      <select value={selected} onChange={event => setTarget(event.target.value)} required disabled={busy}>
        <option value="" disabled>Choose a version</option>
        {versions.map(version => <option key={version} value={version}>NVX {version.toUpperCase()}</option>)}
      </select>
    </label>
    <button type="submit" disabled={!selected || busy}>{action}</button>
  </form>;
}

export default function AIAssetStudio() {
  const { user } = useStore();
  const navigate = useNavigate();
  const [status, setStatus] = useState(null), [images, setImages] = useState([]), [jobs, setJobs] = useState([]);
  const [selected, setSelected] = useState([]);
  const [preview, setPreview] = useState(null);
  const [shopReviews, setShopReviews] = useState({});
  const [shopErrors, setShopErrors] = useState({});
  const [posterChoices, setPosterChoices] = useState({});
  const [simplification, setSimplification] = useState({});
  const [exportingId, setExportingId] = useState('');
  const [preparingId, setPreparingId] = useState('');
  const [checkingId, setCheckingId] = useState('');
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const actionPending = useRef(false);

  const recordShopReview = useCallback((id, revision, result) => {
    const key = previewKey(id, revision);
    setShopReviews(previous => {
      if (!result && !previous[key]) return previous;
      const next = { ...previous };
      if (result) next[key] = result;
      else delete next[key];
      return next;
    });
  }, []);

  const load = useCallback(async (quiet = false) => {
    try {
      const info = await studioRequest(`${prefix}/status`);
      setStatus(info.data);
      if (info.data.stateRecoveryRequired) {
        setPreview(null); setNotice(''); setError('');
        return;
      }
      const [gallery, queue] = await Promise.all([studioRequest(`${prefix}/images`), studioRequest(`${prefix}/jobs`)]);
      setImages(gallery.data); setJobs(queue.data);
      setSelected(previous => previous.filter(id => gallery.data.some(image => image.id === id)));
      if (!quiet) setError('');
    } catch (e) { if (!quiet) setError(e.message); }
    finally { if (!quiet) setLoading(false); }
  }, []);
  useEffect(() => {
    if (MODE !== 'api' || user?.role !== 'admin') return undefined;
    let mounted = true;
    void load();
    const timer = setInterval(() => { if (mounted && !document.hidden) void load(true); }, 7000);
    return () => { mounted = false; clearInterval(timer); };
  }, [user?.role, load]);

  async function action(url, body, timeoutMs, shopJobId) {
    if (actionPending.current || status?.stateRecoveryRequired) return;
    actionPending.current = true;
    setBusy(true); setError(''); setNotice('');
    if (shopJobId) setShopErrors(previous => ({ ...previous, [shopJobId]: '' }));
    try {
      const reply = await studioRequest(url, { method: 'POST', body: JSON.stringify(body) }, timeoutMs);
      await load(true);
      return reply.data;
    } catch (e) {
      if (shopJobId) setShopErrors(previous => ({ ...previous, [shopJobId]: e.message }));
      else setError(e.message);
      return null;
    } finally { actionPending.current = false; setBusy(false); }
  }
  function toggleImage(id) {
    setError('');
    setSelected(prev => prev.includes(id) ? prev.filter(item => item !== id) : prev.length < 4 ? [...prev, id] : prev);
  }
  async function generate() {
    if (!selected.length || busy) return;
    const named = selected.map(id => images.find(item => item.id === id)?.name).filter(Boolean);
    const message = `Send ${named.length} reference image(s) to Meshy to generate a GLB model?\n\n${named.join('\n')}\n\nThis may consume Meshy credits. All images must show the SAME object. Do not resubmit automatically after a connection error.`;
    if (!window.confirm(message)) return;
    const job = await action(`${prefix}/jobs`, { imageIds: selected, confirmed: true });
    if (job) { setSelected([]); setNotice(`Task queued (${job.id.slice(0, 8)}). Sending reference images to Meshy…`); }
  }
  async function classify(job, kind) {
    if (busy || (kind !== 'part' && kind !== 'vehicle')) return;
    const updated = await action(`${prefix}/jobs/${job.id}/classification`, { kind, confirmed: true });
    if (updated?.assetKind === kind) setNotice(`Asset type confirmed for job ${job.id.slice(0, 8)}. ${assetKindLabels[kind]}.`);
  }
  async function publish(job, target, restorePrevious = false) {
    if (busy || !nvxVersions.includes(target)) return;
    const allowed = restorePrevious ? job.restorableNvxVersions?.includes(target) : job.assetKind === 'vehicle';
    if (!allowed) return;
    const operation = restorePrevious ? 'Restore the previous model' : 'Publish the complete vehicle';
    if (!window.confirm(`${operation} from job ${job.id.slice(0, 8)} for Yamaha NVX ${target.toUpperCase()}?\n\nThis replaces the published Build model for this NVX version.`)) return;
    const payload = { version: target, confirmed: true, ...(restorePrevious && { restorePrevious: true }) };
    const updated = await action(`${prefix}/jobs/${job.id}/publish`, payload);
    if (updated) setNotice(restorePrevious
      ? `Previous NVX ${target.toUpperCase()} model restored. Refresh Build to view it.`
      : `NVX ${target.toUpperCase()} published. Refresh Build to view the selected model.`);
  }
  async function prepareProduct(job) {
    if (busy || job.assetKind !== 'part') return;
    setPreparingId(job.id);
    try {
      const candidate = await action(prefix + '/jobs/' + job.id + '/shop-candidate', {
        confirmed: true, allowSimplification: simplification[job.id] === true,
      }, prepareTimeoutMs, job.id);
      if (candidate) {
        setSimplification(previous => ({ ...previous, [job.id]: false }));
        setNotice('Shop copy is ready to preview.');
      }
    } finally {
      setPreparingId('');
    }
  }
  function togglePreview(jobId, revision = null) {
    setPreview(value => value?.jobId === jobId && value.revision === revision ? null : { jobId, revision });
  }
  async function exportProduct(job, posterImageId, reviewedModelSha256) {
    if (busy || job.assetKind !== 'part' || !posterImageId || !reviewedModelSha256) return;
    const candidateRevision = job.shopCandidate?.revision;
    setExportingId(job.id);
    try {
      const result = await action(prefix + '/jobs/' + job.id + '/export-product', {
        confirmed: true, posterImageId, reviewedModelSha256, ...(candidateRevision && { candidateRevision }),
      }, undefined, job.id);
      if (result?.existingProductId) navigate('/admin/products/' + encodeURIComponent(result.existingProductId));
      else if (result) navigate('/admin/products/new', { state: { aiProductDraft: result } });
    } finally { setExportingId(''); }
  }
  async function restoreOriginal(target) {
    if (busy || !nvxVersions.includes(target)) return;
    if (!window.confirm(`Restore the original GLB for NVX ${target.toUpperCase()}? This removes the published Build link. The generated GLB stays in the asset library.`)) return;
    const result = await action(`${prefix}/unpublish`, { version: target, confirmed: true });
    if (result) setNotice(`Original NVX ${target.toUpperCase()} model link restored. Refresh Shop → Build to see it.`);
  }
  async function check(job) {
    if (busy) return;
    setCheckingId(job.id);
    try {
      const updated = await action(`${prefix}/jobs/${job.id}/check`, {}, downloadTimeoutMs);
      if (updated && updated.status !== 'SUCCEEDED') setNotice(`Task ${job.id.slice(0, 8)} status updated.`);
    } finally {
      setCheckingId('');
    }
  }
  if (MODE !== 'api' || user?.role !== 'admin') return <section className="dth-ai-assets"><h1>Administrator access required.</h1><p>Sign in with an administrator account and use API mode to access Meshy.</p><Link to="/account">Back to account ↗</Link></section>;

  const running = jobs.some(job => isActive(job.status));
  const publishedVersions = nvxVersions.filter(version => jobs.some(job =>
    job.publishedTo?.includes(version) || job.restorableNvxVersions?.includes(version)));
  return <section className="dth-ai-assets">
    <header className="dth-ai-header"><div><p>ADMIN / AI ASSET PIPELINE</p><h1>AI Asset Studio<span>.</span></h1><p>Drop photos into your local folder. Review and select up to four angles before generating a 3D model.</p></div><div className="dth-ai-header-actions"><Link to="/admin">← Admin</Link><button type="button" onClick={() => void load()} disabled={busy}>↻ Scan now</button></div></header>
    {(status?.stateRecoveryRequired || error) && <p className="dth-ai-feedback dth-ai-error" role="alert">{status?.stateRecoveryRequired ? status.lastError : error}</p>}
    {notice && <p className="dth-ai-feedback" role="status">{notice}</p>}
    {status?.stateRecoveryRequired ? null : loading ? <p role="status">Connecting to the asset service…</p> : <>
      <div className="dth-ai-stats">
        <div><small>MESHY CONNECTION</small><strong>{status?.keyConfigured ? 'Key configured ✓' : 'API key missing'}</strong><span>Key is stored server-side.</span></div>
        <div><small>LOCAL IMAGE LIBRARY</small><strong>{images.length} photos</strong><span>Updates about every 7 seconds</span></div>
        <div><small>GENERATION TASKS</small><strong>{jobs.length} tasks</strong><span>{running ? 'Task running · wait before new charge' : 'Ready for review'}</span></div>
      </div>
      <div className="dth-ai-main">
        <section className="dth-ai-panel dth-ai-library">
          <div className="dth-ai-panel-head"><div><p>01 / INPUTS</p><h2>Reference image library</h2></div><span>{selected.length} / 4 selected</span></div>
          <p className="dth-ai-help">Copy JPG, PNG or WEBP (up to 20 MB each) into the inbox directory. Choose several views of the <strong>same vehicle or part</strong>, with the front/primary image selected first.</p>
          <div className="dth-ai-directory" title={status?.inbox}>Inbox: <code>{status?.inbox || 'Unavailable'}</code></div>
          {images.length ? <div className="dth-ai-gallery">{images.map(image => {
            const index = selected.indexOf(image.id);
            return <button type="button" className="dth-ai-tile" data-selected={index !== -1} key={image.id}
              aria-pressed={index !== -1} onClick={() => toggleImage(image.id)} disabled={busy || (selected.length >= 4 && index === -1)}>
              <img src={studioUrl(`${prefix}/images/${image.id}/thumb`)} loading="lazy" alt={image.name} />
              <span className="dth-ai-selected-index">{index !== -1 ? String(index + 1).padStart(2, '0') : '+'}</span>
              <b title={image.name}>{image.name}</b><small>{fmtSize(image.size)}</small>
            </button>;
          })}</div> : <div className="dth-ai-blank"><strong>Waiting for your first photo.</strong><p>Copy images into the inbox folder shown above. The server will scan them automatically.</p></div>}
          <div className="dth-ai-actionbar"><div><b>{selected.length === 1 ? 'Single Image to 3D' : selected.length > 1 ? 'Multi-Image to 3D' : 'Select images to begin'}</b><small>Meshy 7.1 · standard geometry · 2K PBR texture · GLB</small></div><button type="button" className="dth-ai-primary" disabled={!status?.keyConfigured || !selected.length || busy || running} onClick={generate}>{busy ? 'Working…' : 'Generate 3D ↗'}</button></div>
          <p className="dth-ai-credit">Generation consumes Meshy API credits only after explicit confirmation. Auto-scan and preview do not generate paid tasks.</p>
        </section>
        <section className="dth-ai-panel dth-ai-queue">
          <div className="dth-ai-panel-head"><div><p>02 / RESULTS</p><h2>3D generation queue</h2></div><span>Saved across restarts</span></div>
          {jobs.length === 0 ? <div className="dth-ai-blank"><strong>No generation tasks yet.</strong><p>Select one or more reference images and click Generate 3D.</p></div> : <div className="dth-ai-jobs">{jobs.map(job => {
            const succeeded = job.status === 'SUCCEEDED';
            const previewAvailable = job.previewAvailable ?? job.modelAvailable;
            const download = job.downloadStatus ?? (previewAvailable ? 'ready' : 'pending');
            const canPreview = succeeded && previewAvailable && download === 'ready';
            const assetKind = job.assetKind === 'part' || job.assetKind === 'vehicle' ? job.assetKind : 'unclassified';
            const canClassify = canPreview && assetKind === 'unclassified';
            const canPublish = canPreview && job.modelAvailable && assetKind === 'vehicle';
            const candidate = assetKind === 'part' ? job.shopCandidate : null;
            const originalReview = shopReviews[previewKey(job.id, null)];
            const exportReview = shopReviews[previewKey(job.id, candidate?.revision)];
            const oversized = job.modelBytes > MAX_PRODUCT_GLB_BYTES;
            const requiresPreparation = oversized || shopBudgetCodes.has(originalReview?.code);
            const linkedProductId = job.shopProduct?.id;
            const canPrepare = canPreview && assetKind === 'part' && (requiresPreparation || Boolean(candidate));
            const preparing = preparingId === job.id || job.shopPreparing;
            const canExport = assetKind === 'part' && (candidate || canPreview && !requiresPreparation);
            const referencePhoto = job.images?.find(reference => images.some(image => image.id === reference.id));
            const pickedPoster = posterChoices[job.id] ?? referencePhoto?.id ?? '';
            const posterImageId = images.some(image => image.id === pickedPoster) ? pickedPoster : '';
            const exportBlocked = exportReview?.issue
              || (!exportReview?.sha256 ? 'Render the ' + (candidate ? 'Shop copy' : 'original GLB') + ' preview to verify the model.'
                : !posterImageId ? 'Choose an inbox photo for the product preview.' : '');
            const shopHintId = `shop-hint-${job.id}`;
            const originalOpen = preview?.jobId === job.id && preview.revision === null && canPreview;
            const candidateOpen = Boolean(candidate && preview?.jobId === job.id && preview.revision === candidate.revision);
            const restoreVersions = canPreview && job.modelAvailable && assetKind === 'unclassified'
              ? nvxVersions.filter(version => job.restorableNvxVersions?.includes(version)) : [];
            const canRetry = succeeded && (download === 'pending' || download === 'blocked');
            const canCheck = job.providerTaskId && (!terminal.has(job.status) || canRetry);
            const isChecking = checkingId === job.id;
            const checkLabel = canRetry ? 'Retry download' : 'Check now';
            const checkingLabel = canRetry ? 'Retrying download…' : 'Checking…';
            const generationLabel = job.providerType === 'multi-image-to-3d' ? 'Multi-view 3D'
              : job.providerType === 'image-to-3d' ? 'Image to 3D' : '3D generation';
            const progress = Number.isFinite(job.progress) ? job.progress : null;
            return <article key={job.id} className="dth-ai-job" data-asset-kind={assetKind}>
              <div className="dth-ai-job-top"><strong>{generationLabel} <small>#{job.id.slice(0, 8)}</small></strong><span className="dth-ai-state" data-state={job.status}>{succeeded ? 'Generation succeeded' : job.status.replaceAll('_', ' ')}</span></div>
              {job.images?.length > 0 && <p>{job.images.map(i => i.name).join(' · ')}</p>}
              {progress !== null && <div className="dth-ai-progress"><i style={{ width: `${progress}%` }} /></div>}
              <div className="dth-ai-job-meta"><span>{progress === null ? 'Progress unavailable' : `${Math.round(progress)}%`}</span><span>{job.consumedCredits != null ? `${job.consumedCredits} credits` : `Credits: ${terminal.has(job.status) ? 'unavailable' : 'pending'}`}</span><span>{fmtDate(job.createdAt)}</span></div>
              {succeeded && <p className="dth-ai-job-download" role="status">
                <strong>{isChecking ? 'Downloading existing result…' : downloadLabels[download] || downloadLabels.pending}</strong>
                {job.sourceAvailable && Number.isSafeInteger(job.modelBytes) && <span> · {fmtModelSize(job.modelBytes)}</span>}
              </p>}
              {job.error && <p className="dth-ai-job-error" role="status">{job.error}</p>}
              {canPreview && !job.modelAvailable && <p>Admin preview only. This GLB exceeds the Build and Shop size limits.</p>}
              {(canCheck || canPreview) && <div className="dth-ai-job-actions">
                {canCheck && <button type="button" disabled={busy} onClick={() => check(job)}>
                  {isChecking ? checkingLabel : checkLabel}
                </button>}
                {canPreview && <button type="button" aria-expanded={originalOpen} onClick={() => togglePreview(job.id)}>{originalOpen ? 'Hide preview' : 'Preview GLB 360°'}</button>}
              </div>}
              {succeeded && <p className="dth-ai-asset-kind"><strong>{assetKindLabels[assetKind]}</strong></p>}
              {(succeeded || linkedProductId || job.shopProductConflict) && <section className="dth-ai-shop-prepare" aria-label="Shop workflow">
                <h3>Shop product</h3>
                {job.shopProductConflict ? <p role="status">{job.shopProductConflict}</p>
                  : linkedProductId ? <Link to={'/admin/products/' + encodeURIComponent(linkedProductId)}>Open linked product</Link>
                  : !canPreview ? <p>Finish saving a previewable GLB before preparing a Shop product.</p>
                  : assetKind !== 'part' ? <p>{assetKind === 'vehicle' ? 'The Shop workflow accepts confirmed part assets.' : 'Confirm this GLB as a part to continue.'}</p>
                  : <>
                    {candidate && <dl className="dth-ai-shop-sizes">
                      <div><dt>Original GLB</dt><dd>{fmtModelSize(candidate.sourceBytes)}</dd></div>
                      <div><dt>Prepared Shop GLB</dt><dd>{fmtModelSize(candidate.bytes)}</dd></div>
                    </dl>}
                    {canPrepare && <>
                      {!candidate && <p>{oversized ? `Original GLB exceeds the ${shopLimit} MiB Shop limit.` : originalReview?.issue}</p>}
                      <label className="dth-ai-shop-choice">
                        <input type="checkbox" checked={simplification[job.id] === true} disabled={busy}
                          onChange={event => setSimplification(previous => ({ ...previous, [job.id]: event.target.checked }))} />
                        Allow mesh simplification if lossless preparation cannot fit
                      </label>
                      <div className="dth-ai-job-actions">
                        <button type="button" disabled={busy || preparing} onClick={() => prepareProduct(job)}>
                          {preparing ? 'Preparing locally…' : candidate ? 'Check or reprepare Shop copy' : 'Prepare for Shop'}
                        </button>
                        {candidate && <button type="button" aria-expanded={candidateOpen} onClick={() => togglePreview(job.id, candidate.revision)}>
                          {candidateOpen ? 'Hide Shop preview' : 'Preview Shop GLB'}
                        </button>}
                      </div>
                    </>}
                    {canExport && <>
                      <label className="dth-ai-shop-poster">Product preview image
                        <select value={posterImageId} disabled={busy}
                          onChange={event => setPosterChoices(previous => ({ ...previous, [job.id]: event.target.value }))}>
                          <option value="">Choose an inbox photo</option>
                          {images.map(image => <option value={image.id} key={image.id}>{image.name}</option>)}
                        </select>
                      </label>
                      <p id={shopHintId} role="status">{exportBlocked || 'Preview verified. Set product details and visibility in the draft before saving.'}</p>
                      <div className="dth-ai-job-actions">
                        <button type="button" disabled={busy || preparing || Boolean(exportBlocked)} aria-describedby={shopHintId}
                          onClick={() => exportProduct(job, posterImageId, exportReview?.sha256)}>
                          {exportingId === job.id ? 'Opening draft…' : 'Open product draft'}
                        </button>
                      </div>
                    </>}
                  </>}
                {shopErrors[job.id] && <p className="dth-ai-job-error" role="alert">{shopErrors[job.id]}</p>}
              </section>}
              {(originalOpen || candidateOpen) && <div className="dth-ai-preview" aria-label={candidateOpen ? 'Prepared Shop model' : 'Original model'}>
                <Suspense fallback={<p role="status">Loading 3D preview…</p>}>
                  <Preview3D key={previewKey(job.id, candidateOpen ? candidate.revision : null)} jobId={job.id}
                    candidateRevision={candidateOpen ? candidate.revision : null} reviewForShop={assetKind === 'part'} onShopReview={recordShopReview} />
                </Suspense>
              </div>}
              {canClassify && <AssetTypeForm busy={busy} onConfirm={kind => classify(job, kind)} />}
              {canPublish && <VehicleActionForm label="NVX version" action="Publish to Build" busy={busy} onConfirm={version => publish(job, version)} />}
              {restoreVersions.length > 0 && <VehicleActionForm label="Previous NVX version" action="Restore previous NVX model" versions={restoreVersions} busy={busy} onConfirm={version => publish(job, version, true)} />}
              {(job.publishedTo || []).length > 0 && <p className="dth-ai-published">Previously published for {job.publishedTo.map(v => v.toUpperCase()).join(', ')}.</p>}
            </article>;
          })}</div>}
          {publishedVersions.length > 0 && <VehicleActionForm label="Restore NVX version" action="Restore original NVX" versions={publishedVersions} busy={busy} onConfirm={restoreOriginal} />}
        </section>
      </div>
      <footer className="dth-ai-footer">03 / REVIEW BEFORE PUBLISH · AI-generated geometry may not reproduce mechanical dimensions or unseen surfaces faithfully. Do not use it for real vehicle fitment.</footer>
    </>}
  </section>;
}
