export const INBOX_BUCKETS = Object.freeze(['all', 'waiting', 'active', 'resolved']);
export function readInboxQuery(params) {
  const query = new URLSearchParams(params), rawId = query.get('thread') || '';
  const rawPage = query.get('page') || '', requested = query.get('bucket');
  return { q: (query.get('q') || '').slice(0, 100),
    bucket: INBOX_BUCKETS.includes(requested) ? requested : query.get('status') === 'resolved' ? 'resolved' : 'all',
    legacyOpen: !requested && query.get('status') === 'open',
    page: /^[1-9]\d{0,4}$/.test(rawPage) ? Number(rawPage) : 1,
    id: /^[a-f0-9-]{36}$/i.test(rawId) ? rawId : '', invalidThread: !!rawId && !/^[a-f0-9-]{36}$/i.test(rawId) };
}
export function inboxRequestPath({ q, bucket, page, legacyOpen }) {
  const query = new URLSearchParams({ page: String(page), ...(legacyOpen ? { status: 'open' } : { bucket }) });
  if (q.trim()) query.set('q', q.trim());
  return `/chat/conversations?${query}`;
}
export function inboxCustomerName(conversation) {
  const customer = conversation?.customer;
  return customer?.name?.trim() || customer?.email?.trim() || 'Customer';
}
export function inboxReplyLabel(conversation) {
  if (conversation?.status === 'resolved' || conversation?.replyState === 'resolved') return 'Resolved';
  return conversation?.replyState === 'waiting' ? 'Waiting' : conversation?.replyState === 'active' ? 'Active' : 'No messages';
}
export function selectedConversation(id, rows, snapshot) {
  const listed = rows.find(row => row.id === id), saved = snapshot?.id === id ? snapshot : null;
  if (!saved) return listed || null;
  if (!listed) return saved;
  return new Date(saved.updatedAt || 0).getTime() >= new Date(listed.updatedAt || 0).getTime() ? saved : listed;
}

const emptyDraft = Object.freeze({ text: '', file: null, pending: null, lastDraft: null, error: '' });
/** Private, in-memory drafts. A controller belongs to one account/role/session, never browser storage. */
export function createChatDraftController(owner) {
  const records = new Map(), listeners = new Map(); let active = true;
  return {
    owner, isActive: () => active, activate() { active = true; },
    read(id) { return active ? records.get(id) || emptyDraft : emptyDraft; },
    update(id, update) {
      if (!active || !id) return false;
      const previous = records.get(id) || emptyDraft;
      records.set(id, { ...previous, ...(typeof update === 'function' ? update(previous) : update) });
      listeners.get(id)?.forEach(fn => fn()); return true;
    },
    subscribe(id, listener) {
      const set = listeners.get(id) || new Set(); set.add(listener); listeners.set(id, set);
      return () => { set.delete(listener); if (!set.size) listeners.delete(id); };
    },
    dispose() { active = false; records.clear(); listeners.forEach(set => set.forEach(fn => fn())); listeners.clear(); },
  };
}
