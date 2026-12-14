import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { studioRequest } from '../api';
import { useStore } from '../useStore';
import { useSupport } from './SupportProvider';
import { createChatDraftController, inboxRequestPath, readInboxQuery, selectedConversation } from './inbox.logic.mjs';

export function useInboxResource(path, revision, owner, active = true) {
  const [state, setState] = useState({ path: '', owner: '', data: null, error: '', busy: true }), [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!active || !path) return;
    let valid = true;
    setState(previous => ({ path, owner, data: previous.path === path && previous.owner === owner ? previous.data : null, error: '', busy: true }));
    const timer = setTimeout(() => studioRequest(path).then(data => {
      if (valid) setState({ path, owner, data, error: '', busy: false });
    }).catch(error => { if (valid) setState(previous => ({ ...previous, error: error.message || 'Could not load conversations. Try again.', busy: false })); }), 120);
    return () => { valid = false; clearTimeout(timer); };
  }, [path, revision, owner, active, retry]);
  const same = state.path === path && state.owner === owner;
  return { data: same ? state.data : null, error: same ? state.error : '', busy: active && (!same || state.busy), reload: () => setRetry(value => value + 1) };
}

export default function useInbox(active = true) {
  const store = useStore(), support = useSupport(), [params, setParams] = useSearchParams();
  const owner = `${store.user?.id || ''}:${store.user?.role || ''}:${store.getIdentityEpoch?.() ?? ''}`;
  const allowed = active && store.user?.role === 'admin' && support.active;
  const query = readInboxQuery(params), [snapshot, setSnapshot] = useState(null), [contextOpen, setContextOpen] = useState(false);
  const [status, setStatus] = useState({ busy: false, error: '', notice: '' });
  const operation = useRef(0), current = useRef({ owner, id: query.id }); current.current = { owner, id: query.id };
  const drafts = useMemo(() => createChatDraftController(owner), [owner]);
  useEffect(() => { drafts.activate(); return () => drafts.dispose(); }, [drafts]);
  useEffect(() => { operation.current++; setSnapshot(null); setContextOpen(false); setStatus({ busy: false, error: '', notice: '' }); }, [owner, query.id]);
  useEffect(() => () => { operation.current++; }, []);
  useEffect(() => { if (!active) setContextOpen(false); }, [active]);
  const result = useInboxResource(inboxRequestPath(query), support.revision, owner, allowed);
  const rows = result.data?.data || [], selected = selectedConversation(query.id, rows, snapshot);
  function change(values) {
    const next = new URLSearchParams(params);
    Object.entries(values).forEach(([key, value]) => value ? next.set(key, String(value)) : next.delete(key));
    if ('bucket' in values) next.delete('status');
    setParams(next, { replace: true });
  }
  function receiveMeta(meta) { if (meta?.id === current.current.id) setSnapshot(meta); }
  async function toggleResolved() {
    if (!allowed || status.busy || !selected || !query.id) return;
    const token = ++operation.current, target = query.id, identity = owner, epoch = store.getIdentityEpoch?.();
    const next = selected.status === 'resolved' ? 'open' : 'resolved';
    const valid = () => token === operation.current && current.current.id === target && current.current.owner === identity && epoch === store.getIdentityEpoch?.();
    setStatus({ busy: true, error: '', notice: '' });
    try {
      const response = await studioRequest(`/chat/conversations/${encodeURIComponent(target)}/status`, { method: 'PUT', body: JSON.stringify({ status: next }) });
      if (!valid()) return;
      if (response?.data?.id === target) setSnapshot(response.data);
      setStatus({ busy: false, error: '', notice: next === 'resolved' ? 'Conversation resolved.' : 'Conversation reopened.' });
      support.refresh(); result.reload();
    } catch (error) { if (valid()) setStatus({ busy: false, error: error.message || 'Could not update this conversation. Try again.', notice: '' }); }
  }
  return { store, support, owner, allowed, query, result, rows, selected, drafts, change, receiveMeta, toggleResolved,
    status, contextOpen, setContextOpen };
}
