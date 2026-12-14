import { useEffect, useRef, useState } from 'react';
import { MODE, loadAccountProfile, saveAccountProfile } from '../../api';
import { PROFILE_NAME_LIMIT, PROFILE_PHONE_INPUT_LIMIT, normalizeProfileFields, profileFieldErrors, profileSnapshot } from '../../../../../shared/profile.mjs';
import './profile-editor.css';

/** Personal details only. Saved vehicles, auth identity and checkout stay separate. */
export default function ProfileEditor({ store, active }) {
  const [saved, setSaved] = useState(() => profileSnapshot(store.user));
  const [draft, setDraft] = useState(() => ({ displayName: store.user.displayName || '', phone: store.user.phone || '' }));
  const [loaded, setLoaded] = useState(false), [loading, setLoading] = useState(false), [saving, setSaving] = useState(false);
  const [fields, setFields] = useState({}), [error, setError] = useState(''), [message, setMessage] = useState('');
  const current = useRef(store), mounted = useRef(false), ticket = useRef(0), submitting = useRef(false), inputs = useRef({});
  current.current = store;
  const dirty = draft.displayName !== saved.displayName || draft.phone !== saved.phone;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; ticket.current++; }; }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const sameSession = epoch => mounted.current && current.current.getIdentityEpoch() === epoch;
  async function reload() {
    if (MODE !== 'api') return;
    if (dirty && !window.confirm('Discard your unsaved profile entries and reload the saved details?')) return;
    const epoch = current.current.getIdentityEpoch(), request = ++ticket.current;
    setLoading(true); setError(''); setMessage('');
    try {
      const user = await loadAccountProfile(current.current.user);
      if (!sameSession(epoch) || request !== ticket.current || !current.current.updateAccountProfile(user, epoch)) return;
      const profile = profileSnapshot(user); setSaved(profile); setDraft({ displayName: profile.displayName, phone: profile.phone }); setFields({}); setLoaded(true);
    } catch (e) {
      if (sameSession(epoch) && request === ticket.current) {
        if (e.status === 401) current.current.setUser(null);
        else setError(e.message || 'Your profile could not be loaded. Check the connection and retry.');
      }
    } finally { if (sameSession(epoch) && request === ticket.current) setLoading(false); }
  }
  useEffect(() => { if (active && !loaded && MODE === 'api') void reload(); }, [active]);
  function edit(field, value) { setDraft(previous => ({ ...previous, [field]: value })); setFields(previous => ({ ...previous, [field]: '' })); setMessage(''); }
  async function submit(event) {
    event.preventDefault();
    if (submitting.current || loading || !loaded || MODE !== 'api') return;
    const errors = profileFieldErrors(draft); setFields(errors); setError(''); setMessage('');
    if (Object.keys(errors).length) { inputs.current[Object.keys(errors)[0]]?.focus(); return; }
    const epoch = current.current.getIdentityEpoch(), request = ++ticket.current;
    submitting.current = true; setSaving(true);
    try {
      const user = await saveAccountProfile(current.current.user, { ...normalizeProfileFields(draft), revision: saved.profileRevision });
      if (!sameSession(epoch) || request !== ticket.current || !current.current.updateAccountProfile(user, epoch)) return;
      const profile = profileSnapshot(user); setSaved(profile); setDraft({ displayName: profile.displayName, phone: profile.phone }); setMessage('Profile saved.');
    } catch (e) {
      if (sameSession(epoch) && request === ticket.current) {
        if (e.status === 401) current.current.setUser(null);
        else setError(e.status === 409 ? `${e.message} Your entries have been kept.` : `${e.message || 'The profile could not be saved.'} Your entries have been kept. Check the connection and retry.`);
      }
    } finally { submitting.current = false; if (sameSession(epoch) && request === ticket.current) setSaving(false); }
  }
  return <form className="aa-profile-editor" aria-label="Edit personal profile" aria-busy={loading || saving} noValidate onSubmit={submit}>
    {MODE !== 'api' && <p role="status">Profile changes require the application backend in API mode.</p>}
    <div className="aa-profile-fields">
      <div><label htmlFor="aa-profile-name">Display name</label><input id="aa-profile-name" name="displayName" autoComplete="name" maxLength={PROFILE_NAME_LIMIT} value={draft.displayName} disabled={loading || saving || !loaded || MODE !== 'api'} onChange={e => edit('displayName', e.target.value)} ref={node => { inputs.current.displayName = node; }} aria-invalid={!!fields.displayName} aria-describedby={fields.displayName ? 'aa-profile-name-error' : undefined} />{fields.displayName && <p id="aa-profile-name-error" className="aa-profile-field-error" role="alert">{fields.displayName}</p>}</div>
      <div><label htmlFor="aa-profile-phone">Phone number</label><input id="aa-profile-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={PROFILE_PHONE_INPUT_LIMIT} value={draft.phone} disabled={loading || saving || !loaded || MODE !== 'api'} onChange={e => edit('phone', e.target.value)} ref={node => { inputs.current.phone = node; }} aria-invalid={!!fields.phone} aria-describedby={fields.phone ? 'aa-profile-phone-error' : undefined} />{fields.phone && <p id="aa-profile-phone-error" className="aa-profile-field-error" role="alert">{fields.phone}</p>}</div>
    </div>
    <div className="aa-profile-editor-actions"><button type="submit" disabled={loading || saving || !loaded || MODE !== 'api'}>{saving ? 'Saving…' : 'Save profile'}</button>{MODE === 'api' && <button type="button" className="aa-secondary" disabled={loading || saving} onClick={reload}>{loading ? 'Loading…' : 'Reload saved details'}</button>}</div>
    {error && <p className="aa-profile-field-error" role="alert">{error}</p>}
    <p className="aa-profile-save-status" role="status" aria-live="polite">{loading ? 'Loading saved profile…' : message || (dirty ? 'Unsaved changes' : '')}</p>
  </form>;
}
