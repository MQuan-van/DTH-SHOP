import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { authenticate, MODE } from '../../shop/api';
import { validateRegistration } from '../../../../shared/domain.mjs';
import { useStore } from '../../shop/useStore';
import { useStartupCovered } from '../loader/StartupRenderContext.jsx';
import { capsLock243 } from '../access243/access243.logic.mjs';
import { accessSessionNotice, isWelcomeEntry } from './access.logic.mjs';
import WorkshopShell from '../workshop/WorkshopShell';
import AuthSubmitButton from '../workshop/AuthSubmitButton';
import './access181.css';

const ICON_PATHS = {
  eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" /></>,
  hidden: <><path d="M4.2 9.2C3 10.5 2 12 2 12s3.5 6 10 6c1 0 2-.1 2.9-.4M8.5 6.5A11 11 0 0 1 12 6c6.5 0 10 6 10 6s-.9 1.5-2.4 2.9M3 3l18 18" /></>,
};

function AccessIcon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round"
    strokeLinejoin="round" aria-hidden="true">{ICON_PATHS[name]}</svg>;
}

function PasswordInput({ id, label, value, onChange, disabled, confirm = false, register = false, error, describedBy, inputRef }) {
  const [visible,setVisible]=useState(false),[caps,setCaps]=useState(false);
  useEffect(()=>{setVisible(false);setCaps(false);},[register]);
  const updateCaps = event => setCaps(capsLock243(event));
  const descriptions = [describedBy, error ? `${id}-error` : null, caps ? `${id}-caps` : null].filter(Boolean).join(' ');

  return (
    <div className="workshop-field">
      <label htmlFor={id}>{label}</label>
      <div className="workshop-input-wrap">
        <input
          ref={inputRef} id={id} name={confirm ? 'confirmPassword' : 'password'} type={visible ? 'text' : 'password'}
          value={value} onChange={onChange} disabled={disabled} minLength={12} maxLength={128} required
          autoComplete={register ? 'new-password' : 'current-password'} spellCheck={false}
          onKeyDown={updateCaps} onKeyUp={updateCaps} onBlur={() => setCaps(false)}
          aria-invalid={Boolean(error) || undefined} aria-describedby={descriptions || undefined}
        />
        <button type="button" className="workshop-password-toggle" disabled={disabled} aria-controls={id}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          onClick={() => setVisible(value => !value)}><AccessIcon name={visible ? 'hidden' : 'eye'} /></button>
      </div>
      <div className="workshop-field-status">
        {error && <p id={`${id}-error`} className="workshop-field-error" role="alert">{error}</p>}
        {caps && <p id={`${id}-caps`} className="workshop-field-note" role="status">Caps Lock is on.</p>}
      </div>
    </div>
  );
}

const PASSWORD_MISMATCH = 'Your passwords do not match.';

/** The default route still supplies the real store and WorkshopShell. An isolated
 * design entry can reuse these exact form/submit handlers without mounting cart,
 * vehicle or support state. No authentication behavior is replaced. */
export function AccessScreen181View({ state, onAuthenticated, routeKey, store, ShellComponent = WorkshopShell, showModeHeading = false }) {
  const covered = useStartupCovered();
  const errorBox = useRef(null), emailField = useRef(null), passwordField = useRef(null), confirmationField = useRef(null), modeNav = useRef(null), help = useRef(null), helpButton = useRef(null);
  const id=useId(),live=useRef(false),serial=useRef(0),lock=useRef(false),validationTarget=useRef(null);
  const [register,setRegister]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [fieldErrors,setFieldErrors]=useState({});
  const disabled=busy||state!=='login';
  const sessionNotice = accessSessionNotice({ state, notice: store.notice });
  const welcomeEntry = isWelcomeEntry({ routeKey, state, notice: store.notice });
  const mode = register ? 'register' : 'signIn';
  const pendingLabel = register ? 'Creating account…' : 'Signing in…';

  useEffect(()=>{live.current=true;return()=>{live.current=false;serial.current++;};},[]);
  useEffect(()=>{serial.current++;lock.current=false;setBusy(false);setError('');setFieldErrors({});},[routeKey]);
  useEffect(()=>{const old=document.title;document.title=register?'Create account — DTH Workshop':'DTH Workshop — Account access';return()=>{document.title=old;};},[register]);
  useEffect(() => {
    if (covered) return;
    const invalid = { email: emailField, password: passwordField, confirm: confirmationField }[validationTarget.current]?.current;
    validationTarget.current = null;
    (invalid || (error ? errorBox.current : null))?.focus();
  }, [error, fieldErrors, covered]);

  async function submit(event) {
    event.preventDefault();if(lock.current||state!=='login')return;
    setError('');setFieldErrors({});
    let clean;
    try { clean=validateRegistration({email,password}); }
    catch(failure){
      const field = failure.message === 'Enter a valid email.' ? 'email' : 'password';
      validationTarget.current = field;
      setFieldErrors({ [field]: failure.message });
      return;
    }
    if (register && password !== confirm) { validationTarget.current = 'confirm';setFieldErrors({ confirm: PASSWORD_MISMATCH });return; }
    lock.current=true;setBusy(true);const requestId=++serial.current,epoch=store.getIdentityEpoch?.();
    try {
      const user=await authenticate(register?'register':'login',clean);
      if(!live.current||requestId!==serial.current)return;
      if(epoch!==undefined&&epoch!==store.getIdentityEpoch?.())throw new Error('Your session changed. Please sign in again.');
      setPassword('');setConfirm('');
      onAuthenticated(user, register); // No timer owns navigation; only a verified API/flow response can publish a user.
    } catch (failure) {
      if (live.current && requestId === serial.current) {
        const fallback = register ? 'Unable to create your account. Try again.' : 'Unable to sign in. Try again.';
        const networkFailure = failure?.name === 'TypeError' && /fetch|network|load failed/i.test(failure.message || '');
        setError(networkFailure ? 'Unable to reach DTH. Check your connection and try again.' : failure?.message || fallback);
      }
    }
    finally{if(live.current&&requestId===serial.current){lock.current=false;setBusy(false);}}
  }
  function switchMode(next) {
    if (disabled || register === next) return;
    // Keep the in-memory draft while the scroll director chooses the active form.
    // Move focus out before its keyed form is removed, without moving page scroll.
    if (document.activeElement?.closest('.workshop-form')) {
      modeNav.current?.querySelector(`[data-workshop-mode="${next ? 'register' : 'signIn'}"]`)?.focus({ preventScroll: true });
    }
    validationTarget.current = null;
    setRegister(next);setError('');setFieldErrors({});
  }

  function updateField(field, setValue, value) {
    setValue(value);
    setFieldErrors(current => ({ ...current, [field]: undefined, ...(field === 'password' ? { confirm: undefined } : {}) }));
    setError('');
  }

  return (
    <ShellComponent key={routeKey === '/' ? 'home' : 'direct'} welcomeEntry={welcomeEntry} covered={covered}
      busy={busy} mode={mode}
      onModeChange={state === 'login' ? next => switchMode(next === 'register') : undefined}>
      {({ returnToWelcome, selectMode }) => <>
      <header className="workshop-auth-header">
        <div className="workshop-brand"><strong>DTH</strong><span>Workshop</span></div>
        <div className="workshop-auth-actions">
          <button type="button" className="workshop-help workshop-return" disabled={busy} onClick={returnToWelcome}>Back to Welcome</button>
          <button ref={helpButton} type="button" className="workshop-help" aria-haspopup="dialog"
            aria-controls={`${id}-help`} onClick={() => help.current?.showModal()}>Access help</button>
        </div>
      </header>
      <div className="workshop-auth-grid">
        <nav ref={modeNav} className="workshop-modes" aria-label="Account access mode">
          <button type="button" className="workshop-mode" data-workshop-mode="signIn" aria-label="Sign in mode"
            aria-pressed={!register} aria-controls={`${id}-form-stage`} disabled={disabled}
            onClick={() => selectMode('signIn')}><span>Sign in</span></button>
          <button type="button" className="workshop-mode" data-workshop-mode="register"
            aria-pressed={register} aria-controls={`${id}-form-stage`} disabled={disabled}
            onClick={() => selectMode('register')}><span>Create a new account</span></button>
        </nav>
        <section className="workshop-auth-content" aria-labelledby={`${id}-title`}>
          <h1 id={`${id}-title`} className="workshop-auth-kicker">{showModeHeading ? (register ? 'Create account' : 'Sign in') : 'Account access'}</h1>

          {state === 'configure' && <div className="workshop-feedback">
            <h2>Connect the store first</h2>
            <p>Real sign-in requires API mode. Update <code>frontend/.env.local</code> and restart Vite.</p>
            <pre>VITE_STORE_MODE=api{'\n'}VITE_SHOP_API_URL=/api/shop</pre>
            <Link className="workshop-help" to="/shop">Browse read-only preview</Link>
          </div>}
          {state === 'checking' && <p className="workshop-feedback" role="status">Checking your session…</p>}
          {state === 'connection-error' && <div className="workshop-feedback">
            <h2>Connection unavailable</h2>
            <p role="alert">{store.authError}</p>
            <button type="button" className="workshop-submit" onClick={store.retrySession}>Retry connection</button>
          </div>}
          {state === 'login' && <>
            {sessionNotice && <p className="workshop-feedback" role="status">{sessionNotice}</p>}
            {MODE === 'flow' && <p className="workshop-feedback" role="note">UI rehearsal, not real authentication. Use a fictitious @dth.test address and the published fixture password DthFlow2026!. Do not enter real credentials.</p>}
            <div id={`${id}-form-stage`} className="workshop-form-stage" data-mode={mode}>
            <form key={mode} onSubmit={submit} noValidate className="workshop-form" aria-label={register ? 'Create a new account' : 'Sign in'} aria-busy={busy}>
              <div className="workshop-field">
                <label htmlFor={`${id}-email`}>Email</label>
                <div className="workshop-input-wrap">
                  <input ref={emailField} id={`${id}-email`} name="email" type="email" autoComplete="email" inputMode="email" spellCheck={false}
                    placeholder="you@example.com" required maxLength={254} value={email} disabled={disabled}
                    aria-invalid={Boolean(fieldErrors.email) || undefined} aria-describedby={fieldErrors.email ? `${id}-email-error` : undefined}
                    onChange={event => updateField('email', setEmail, event.target.value)} />
                </div>
                <div className="workshop-field-status">
                  {fieldErrors.email && <p id={`${id}-email-error`} className="workshop-field-error" role="alert">{fieldErrors.email}</p>}
                </div>
              </div>
              <PasswordInput id={`${id}-password`} label="Password" value={password} disabled={disabled} register={register}
                inputRef={passwordField} error={fieldErrors.password} describedBy={register ? `${id}-hint` : undefined}
                onChange={event => updateField('password', setPassword, event.target.value)} />
              {register && <>
                <p id={`${id}-hint`} className="workshop-hint">12–128 characters.</p>
                <PasswordInput id={`${id}-confirm`} label="Confirm password" value={confirm} disabled={disabled} register confirm inputRef={confirmationField}
                  error={fieldErrors.confirm} onChange={event => updateField('confirm', setConfirm, event.target.value)} />
              </>}
              <div className="workshop-form-feedback">
                {error && <p id={`${id}-error`} ref={errorBox} tabIndex={-1} className="workshop-feedback" role="alert">{error}</p>}
              </div>
              <AuthSubmitButton disabled={disabled} busy={busy}>
                {busy ? pendingLabel : (register ? 'Create account' : 'Sign in')}
              </AuthSubmitButton>
            </form>
            </div>
            <span className="dth-access181-sr" role="status">{busy ? pendingLabel : ''}</span>
          </>}
        </section>
      </div>
      <dialog id={`${id}-help`} ref={help} className="workshop-help-dialog" aria-labelledby={`${id}-help-title`}
        onClose={() => helpButton.current?.focus()}>
        <h2 id={`${id}-help-title`}>Access help</h2>
        <p>Use your registered email and password. Your account works across devices connected to the same store.</p>
        <p>Password recovery is not available in this demo.</p>
        <form method="dialog"><button type="submit" className="workshop-submit">Close help</button></form>
      </dialog>
      </>}
    </ShellComponent>
  );
}

export default function AccessScreen181(props) {
  const store = useStore();
  return <AccessScreen181View {...props} store={store} />;
}
