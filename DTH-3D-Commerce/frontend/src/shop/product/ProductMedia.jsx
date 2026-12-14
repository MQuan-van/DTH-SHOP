import { getPresentation21, initialSpin21 } from '../../../../shared/productPresentation21.mjs';
import { useStartupWebGL } from '../../experience/loader/StartupRenderContext.jsx';
import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import ProductImage from '../catalog/components/ProductImage';
import { hasWebGL } from '../../experience/interaction/useExperiencePolicy';
import { PRODUCT_VIEW, validModelUrl } from './productDecision.logic.mjs';
import { useProductActivity } from './useProductMotion';
import styles from './ProductDecision.module.css';
import studyStyles from './advanced/StudyControls.module.css';
import { permittedMode } from './advanced/study.logic.mjs';
import { useProduct3DProfile } from './3d/useProduct3DProfile';
import AssetProfileDetails from './3d/AssetProfileDetails';
import Disclosure from '../ux17/Disclosure';
const Scene = lazy(() => import('./ProductDecisionScene'));
const ORIGINAL_STUDIO21 = Object.freeze({
  preset: 'original',
  exposure: 1,
  quality: 'balanced',
});
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}
export default function ProductMedia(props) {
  const { product } = props;
  const sceneKey = JSON.stringify([product.id, product.modelUrl, getPresentation21(product)]);
  return <ProductMediaSession key={sceneKey} {...props} />;
}

function ProductMediaSession({ product: catalogProduct, motion, policy }) {
  // This session is already keyed by the actual asset and presentation. Catalog edits
  // to names, prices and photos should not give the owned loader a new presentation object.
  const [product] = useState(() => ({ id: catalogProduct.id, modelUrl: catalogProduct.modelUrl, presentation3d: catalogProduct.presentation3d }));
  const studio21 = ORIGINAL_STUDIO21;
  const ref = useRef(null), api = useRef(null), alive = useRef(true), markerRoot = useRef(null);
  const [mode, setMode] = useState('explore'), [selected, setSelected] = useState('');
  const [capabilities, setCapabilities] = useState({effects:false, hotspots:[], reason:''});
  const [progress,setProgress] = useState(1), [lightAngle,setLightAngle] = useState(0), [effectCommand,setEffectCommand] = useState(null);
  const sequence=useRef(0);
  const profileSelection = useProduct3DProfile(product);
  const [assetReport,setAssetReport] = useState(null), [assetError,setAssetError] = useState('');
  const reportAsset = useCallback(value => setAssetReport(value), []);
  const learned=useCallback(value=>{setCapabilities(value);setMode(current=>permittedMode(current,value)?current:'explore');},[]);
  const progressChanged=useCallback(value=>setProgress(value),[]);
  const { active, blocked } = useProductActivity(ref);
  const { capable, allow3D } = useStartupWebGL(hasWebGL);
  const [preference, setPreference] = useState('auto');
  const request = preference === 'auto' ? !policy.saveData : preference === '3d';
  const [sceneState, setSceneState] = useState('loading');
  const ready = sceneState === 'ready', failed = sceneState === 'failed';
  const [inspect, setInspect] = useState(false), [spin, setSpin] = useState(() => initialSpin21(product, policy));
  const [attempt, setAttempt] = useState(0), [retrying, setRetrying] = useState(false), [view, setView] = useState('custom');
  const manual = useCallback(() => { setSpin(false); setView('custom'); setSelected(''); }, []);
  const loaded = useCallback(() => { setSceneState(current => current === 'loading' ? 'ready' : current); }, []);
  const failure = useCallback(reason => { setAssetError(typeof reason === 'string' ? reason : ''); setAssetReport(null); setSceneState('failed'); setSpin(false); setInspect(false); setMode('explore');setSelected(''); }, []);
  const hasModel = validModelUrl(product.modelUrl);
  const supported = hasModel && capable !== false;
  const show = allow3D && request && supported && !failed;
  const live = show && ready;
  const mediaState = live ? 'ready' : !supported || failed ? 'fallback' : request ? 'loading' : 'image';
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!show) {
      setSceneState(current => current === 'ready' ? 'loading' : current);
      return;
    }
    if (ready) return;
    const timeoutMs = product.modelUrl.startsWith('/models/ai-products/')
      ? 60000
      : PRODUCT_VIEW.timeoutMs;
    const timer = setTimeout(() => failure('3D took too long to load.'), timeoutMs);
    return () => clearTimeout(timer);
  }, [show, ready, attempt, failure, product.modelUrl]);
  useEffect(() => { if (!motion || policy.reduced || policy.compact || policy.saveData) setSpin(false); }, [motion, policy.reduced, policy.compact, policy.saveData]);
  async function retry() {
    if (!supported || retrying) return;
    setRetrying(true);
    try {
      const module = await import('./ProductDecisionScene');
      if (!alive.current) return;
      module.clearProductModel(product.modelUrl);
      setAssetError(''); setAssetReport(null); setSceneState('loading'); setPreference('3d'); setInspect(false); setAttempt(n => n + 1);
    } catch { if (alive.current) failure(); }
    finally { if (alive.current) setRetrying(false); }
  }
  function imageMode() {
    if (mediaState === 'fallback' || mediaState === 'image') return;
    setSpin(false); setInspect(false); setSceneState('loading'); setPreference('image'); setMode('explore'); setSelected('');
    setView('custom'); setEffectCommand(null); setProgress(1); setLightAngle(0); setAssetReport(null);
  }
  function threeMode() {
    if (failed) { void retry(); return; }
    if (request) return;
    setSceneState('loading'); setPreference('3d'); setInspect(false);
  }
  function command(name) {
    if (!live || !active || blocked) return;
    setSpin(false); setInspect(true);setSelected('');
    if(name==='reset'){setMode('explore');setLightAngle(0);setEffectCommand(null);}
    if (api.current?.(name)) setView(['front','side','rear','detail','reset'].includes(name) ? (name === 'reset' ? 'front' : name) : 'custom');
  }
  function chooseMode(next) {
    if(!live || blocked || !active || !permittedMode(next,capabilities))return;
    setMode(next);setSpin(false);setSelected('');setEffectCommand(null);
    // Camera pose is kept. Effects never steal the orbit from the customer.
  }
  function focusHotspot(id) {
    if(!live || blocked || !active || mode!=='hotspots')return;
    if(api.current?.({type:'hotspot',id})){setSelected(id);setSpin(false);setInspect(true);}
  }
  function effect(type,value) {
    if(!live || blocked || !active)return;
    setEffectCommand({type,value,serial:++sequence.current});
    if(type==='scrub')setProgress(value);
  }
  const selectedNote=capabilities.hotspots.find(h=>h.id===selected);
  function keyboard(event) {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || !live) return;
    const keys = { ArrowLeft:'left', ArrowRight:'right', '+':'in', '=':'in', '-':'out', Home:'reset' };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault(); command(keys[event.key]);
  }
  const message = failed ? assetError || '3D model unavailable.'
    : !hasModel ? '3D is unavailable for this product.'
    : !supported ? '3D is unavailable on this device.'
    : mediaState === 'loading' ? 'Loading 3D model…'
    : mediaState === 'image' && policy.saveData ? 'Data saver is on. Choose 3D view to load the model.'
    : '';
  const in3DMode = mediaState === 'loading' || mediaState === 'ready';
  return <section ref={ref} className={styles.media} aria-label={`${catalogProduct.name}: product viewer`} data-product-media
    data-media-state={mediaState}
    data-motion={motion ? 'on' : 'off'} data-study-mode={mode} data-study-progress={progress.toFixed(3)}>
    <header className={styles.mediaHeader} data-ux17-mediaheader>
      <span>{live ? 'Interactive 3D / 360° view' : 'Product media'}</span>
      <div role="group" aria-label="Product media view">
        <button type="button" disabled={!supported || retrying} aria-pressed={in3DMode} onClick={threeMode}>3D view</button>
        <button type="button" aria-pressed={!in3DMode} onClick={imageMode}>Image</button>
      </div>
    </header>
    <div className={styles.stage} data-ux17-stage tabIndex={live ? 0 : -1} onKeyDown={keyboard} role="group"
      aria-label={live ? 'Product view. Arrow keys rotate. Plus and minus zoom. Home resets.' : 'Product image'}>
      <div className={styles.stageGrid} data-ux17-decoration aria-hidden="true"/><div className={styles.stageRing} aria-hidden="true"/><div className={styles.stageShadow} aria-hidden="true"/>
      <div className={styles.poster} aria-hidden={live} data-hidden={live}>
        <ProductImage product={catalogProduct} eager className={styles.posterImage}/>
      </div>

      {show && <div className={styles.canvas} data-ready={ready} data-inspect={inspect} aria-hidden="true">
        <Boundary key={attempt} onFailure={failure}><Suspense fallback={null}>
          <Scene studio21={studio21} product={product} api={api} active={active} ready={ready} motion={motion} inspect={inspect}
            spin={spin && mode==='explore'} eco={policy.compact || policy.saveData} onManual={manual} onReady={loaded} onFailure={failure}
            mode={mode} capabilities={capabilities} onCapabilities={learned} onProgress={progressChanged}
            effectCommand={effectCommand} lightAngle={lightAngle} markerRoot={markerRoot}
            profileSelection={profileSelection} onAssetReport={reportAsset}/>
        </Suspense></Boundary>
      </div>}
      {live && mode==='hotspots' && <div ref={markerRoot} className={`${styles.canvas} ${studyStyles.hotspotLayer}`} data-ready="true">
        {capabilities.hotspots.map((h,i)=><button key={h.id} data-hotspot={h.id} type="button" hidden
          className={studyStyles.pin} disabled={blocked} aria-label={`Focus ${h.label}`} aria-pressed={selected===h.id}
          onClick={()=>focusHotspot(h.id)}>{String(i+1).padStart(2,'0')}</button>)}
      </div>}
      {live && <div className={styles.stageAction}><button type="button" aria-pressed={inspect} onClick={() => { setSpin(false); setInspect(value => !value); }}>
        {inspect ? 'Done inspecting' : 'Drag to inspect'}</button></div>}
    </div>
    <div className={styles.viewStatus} data-ready={live} data-empty={!message && !live}>
      <span role="status">{live ? 'Interactive 3D ready' : message}</span>
      {supported && failed && <button type="button" disabled={retrying} onClick={retry}>{retrying ? 'Preparing…' : 'Retry 3D'}</button>}
    </div>

    <div className={styles.controlRow} data-ux17-controls role="group" aria-label="3D view controls">
      {[['left','↶','Rotate left'],['right','↷','Rotate right'],['in','+','Zoom in'],['out','−','Zoom out'],['reset','Reset','Reset view']].map(([id,label,title]) =>
        <button type="button" key={id} aria-label={title} title={title} disabled={!live || blocked} onClick={() => command(id)}>{label}</button>)}
      <button type="button" className={styles.rotationButton} disabled={!live || !motion || policy.saveData || blocked || mode!=='explore'} aria-pressed={live && spin && !inspect && motion && mode==='explore'}
        onClick={() => { setInspect(false); setSpin(value => !value); setView('custom'); }}>{live && spin && !inspect && motion ? 'Pause rotation' : 'Auto rotate'}</button>
    </div>
    {live && inspect && <p className={styles.mediaHelp}>Drag to rotate. Use + and − to zoom.</p>}
    <Disclosure id="dth-product-tools" title="3D tools" motion={motion}
      onOpenChange={open => { if (!open) { setMode('explore'); setSelected(''); setEffectCommand(null); setLightAngle(0); } }}>
    <div className={studyStyles.modes} role="group" aria-label="3D study mode">
      {['explore','surface','technical','hotspots'].map(id=><button key={id} type="button"
        disabled={!live || blocked || !permittedMode(id,capabilities)} aria-pressed={mode===id} onClick={()=>chooseMode(id)}>
        {id[0].toUpperCase()+id.slice(1)}
      </button>)}
    </div>
    <AssetProfileDetails report={assetReport} request={profileSelection} failed={failed} image={!request || !supported}/>
    {live && <div className={studyStyles.workspace}>
      {mode==='surface' && <div className={studyStyles.settings}>
        <label>Light angle <input type="range" min="-60" max="60" step="1" value={lightAngle} disabled={blocked}
          onChange={e=>setLightAngle(Number(e.target.value))}/></label>
        <button type="button" disabled={!motion || blocked} onClick={()=>effect('replay')}>Replay surface sweep ↻</button>
        <p className={studyStyles.hint}>Neutral relighting; the original texture maps and colour values are preserved.</p>
      </div>}
      {mode==='technical' && <div className={studyStyles.settings}>
        <label>Scan position <input type="range" min="0" max="1" step=".01" value={progress} disabled={blocked}
          onChange={e=>effect('scrub',Number(e.target.value))}/></label>
        <button type="button" disabled={!motion || blocked} onClick={()=>effect('replay')}>Replay scan ↻</button>
        <p className={studyStyles.hint}>A 3.6-second geometry reveal. Slider = display position, not a loading percentage or measurement.</p>
      </div>}
      {mode==='hotspots' && <div>
        <div className={studyStyles.pointList} role="group" aria-label="Model annotations">
          {capabilities.hotspots.map((h,i)=><button key={h.id} type="button" disabled={blocked} aria-pressed={selected===h.id}
            onClick={()=>focusHotspot(h.id)}><small>{String(i+1).padStart(2,'0')}</small>{h.label}</button>)}
        </div>
        <div className={studyStyles.note} role="status" aria-live="polite">
          <strong>{selectedNote?.label || 'Select a point to inspect'}</strong>
          <p>{selectedNote?.text || 'Points behind the model are hidden on the stage. All authored points remain available in the list.'}</p>
        </div>
      </div>}
      {(!capabilities.effects || !capabilities.hotspots.length) && <p className={studyStyles.availability}>
        {!capabilities.effects ? capabilities.reason || 'This model uses ordinary 3D viewing.' : ''}
        {!capabilities.hotspots.length ? ' No verified annotation profile for this model; hotspots are disabled.' : ''}
      </p>}
    </div>}
    <div className={styles.presetRow} role="group" aria-label="Camera views">
      {['front','side','rear','detail'].map(name => <button key={name} type="button" disabled={!live || blocked} aria-pressed={view === name}
        onClick={() => command(name)}>{name[0].toUpperCase() + name.slice(1)}</button>)}
    </div>
    </Disclosure>
  </section>;
}
