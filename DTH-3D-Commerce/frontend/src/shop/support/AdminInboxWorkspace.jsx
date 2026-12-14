import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney } from '../../../../shared/domain.mjs';
import ChatThread from './ChatThread';
import useInbox, { useInboxResource } from './useInbox';
import { inboxCustomerName, inboxReplyLabel } from './inbox.logic.mjs';
import { relativeTime, vehicleName } from '../admin/ops18b/opsPro.logic.mjs';
import ReplyTools from '../admin/ops18b/ReplyTools';
import './admin-inbox.css';

function CustomerContext({ id, owner, revision, onClose }) {
  const dialog = useRef(null), result = useInboxResource(`/chat/conversations/${encodeURIComponent(id)}/context`, revision, owner), data = result.data?.data;
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement; element.showModal();
    return () => { if (element.open) element.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  return <dialog ref={dialog} className="dth-inbox-context" aria-label="Customer context" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <header><h2>Customer context</h2><button type="button" onClick={onClose}>Close</button></header>
    {result.busy && !data && <p role="status">Loading customer…</p>}
    {result.error && <p role="alert">{result.error} <button type="button" onClick={result.reload}>Try again</button></p>}
    {data && <><h3>{inboxCustomerName(data)}</h3><dl><dt>Account default vehicle</dt><dd>{vehicleName(data.vehicle)}</dd></dl>
      <h3>Recent demo orders</h3>{!data.orders?.length ? <p>No recorded orders.</p> : <ul>{data.orders.map(order => <li key={order.id}><Link to={`/admin/orders/${encodeURIComponent(order.id)}`}>{order.id}</Link><strong>{formatMoney(order.total)}</strong><time dateTime={order.createdAt}>{relativeTime(order.createdAt)}</time></li>)}</ul>}
      <p>The saved vehicle is account context, not a fitment guarantee.</p></>}
  </dialog>;
}

/** Both /account and /admin/inbox share this workspace and the existing chat transport. */
export default function AdminInboxWorkspace({ active = true, variant = 'account' }) {
  const inbox = useInbox(active), { query, result, rows, selected, change, support, status } = inbox;
  const [search, setSearch] = useState(query.q), searchId = useId(), queue = useRef(null), positions = useRef(new Map()), rowRefs = useRef(new Map());
  const scrollKey = `${inbox.owner}:${query.q}:${query.bucket}:${query.page}`;
  const [mobile, setMobile] = useState(() => matchMedia('(max-width: 760px)').matches), previousId = useRef(query.id);
  useEffect(() => { setSearch(query.q); }, [query.q]);
  useEffect(() => { const media = matchMedia('(max-width: 760px)'), update = () => setMobile(media.matches); media.addEventListener('change', update); return () => media.removeEventListener('change', update); }, []);
  useEffect(() => { if (queue.current && (!mobile || !query.id)) queue.current.scrollTop = positions.current.get(scrollKey) || 0; }, [scrollKey, result.data, mobile, query.id]);
  useEffect(() => { const previous = previousId.current; previousId.current = query.id; if (mobile && previous && !query.id) rowRefs.current.get(previous)?.focus({ preventScroll: true }); }, [query.id, mobile]);
  const threadActive = inbox.allowed && (!mobile || !!query.id);
  if (inbox.store.user?.role !== 'admin') return <p className="dth-inbox-gate">Administrator access is required.</p>;
  return <div className="dth-inbox" data-variant={variant} data-selected={!!query.id} data-active={active} inert={!active}>
    {variant === 'admin' && <header className="dth-inbox-page-head"><h1>Inbox</h1><Link to="/account?view=messages">Account messages</Link></header>}
    <div className="dth-inbox-workspace">
      <aside className="dth-inbox-queue" aria-label="Conversations" inert={mobile && !!query.id}>
        <div className="dth-inbox-queue-top"><h2>Conversations</h2><span aria-label="Matching conversations">{result.data?.total ?? '—'}</span></div>
        <form className="dth-inbox-search" onSubmit={event => { event.preventDefault(); change({ q: search.trim(), page: '' }); }}>
          <label className="dth-inbox-sr" htmlFor={searchId}>Search customer email</label>
          <input id={searchId} name="inbox-customer" type="search" autoComplete="off" spellCheck={false} maxLength={100} placeholder="Search customer email…" value={search} onChange={event => setSearch(event.target.value)} />
          {(search || query.q) && <button type="button" aria-label="Clear customer search" onClick={() => { setSearch(''); change({ q: '', page: '' }); }}>Clear</button>}<button type="submit">Search</button>
        </form>
        <div className="dth-inbox-filters" role="group" aria-label="Conversation filter">{[['all', 'All'], ['waiting', 'Waiting'], ['active', 'Active'], ['resolved', 'Resolved']].map(([value, label]) => <button type="button" key={value} aria-pressed={query.bucket === value && !query.legacyOpen} onClick={() => change({ bucket: value, page: '' })}>{label}<span>{result.data?.counts?.[value] ?? '—'}</span></button>)}</div>
        {query.legacyOpen && <p className="dth-inbox-open-filter">Showing open conversations <button type="button" onClick={() => change({ bucket: 'all', page: '' })}>Show all</button></p>}
        <div ref={queue} className="dth-inbox-list" aria-busy={result.busy} onScroll={event => { if (!mobile || !query.id) positions.current.set(scrollKey, event.currentTarget.scrollTop); }}>
          {result.busy && !result.data && <p className="dth-inbox-state" role="status">Loading conversations…</p>}
          {result.error && <div className="dth-inbox-state"><p role="alert">{result.error}</p><button type="button" onClick={result.reload}>Try again</button></div>}
          {result.data && !rows.length && <div className="dth-inbox-state"><h3>{query.q ? 'No matching customers' : 'No conversations here'}</h3><p>{query.q ? 'Try another email or clear the search.' : 'Choose another filter to see more conversations.'}</p>{(query.q || query.bucket !== 'all') && <button type="button" onClick={() => { setSearch(''); change({ q: '', bucket: 'all', page: '' }); }}>Clear search and filters</button>}</div>}
          {rows.map(conversation => <button ref={element => { if (element) rowRefs.current.set(conversation.id, element); else rowRefs.current.delete(conversation.id); }} type="button" className="dth-inbox-row" data-conversation-id={conversation.id} key={conversation.id} aria-current={query.id === conversation.id ? 'true' : undefined} data-unread={conversation.unread > 0} onClick={() => change({ thread: conversation.id })}>
            <span className="dth-inbox-row-main"><strong>{inboxCustomerName(conversation)}</strong><span>{conversation.lastPreview || 'Conversation started'}</span><small data-state={conversation.replyState}>{inboxReplyLabel(conversation)}</small></span>
            <span className="dth-inbox-row-meta"><time dateTime={conversation.lastMessageAt || conversation.updatedAt}>{relativeTime(conversation.lastMessageAt || conversation.updatedAt)}</time>{conversation.unread > 0 && <b aria-label={`${conversation.unread} unread messages`}>{conversation.unread > 99 ? '99+' : conversation.unread}</b>}</span>
          </button>)}
        </div>
        <footer className="dth-inbox-pages"><span>Page {query.page}{result.data ? ` of ${Math.max(1, Math.ceil(result.data.total / (result.data.pageSize || 30)))}` : ''}</span><button type="button" disabled={query.page <= 1 || result.busy} onClick={() => change({ page: query.page - 1 })}>Previous</button><button type="button" disabled={result.busy || !result.data || query.page * (result.data.pageSize || 30) >= result.data.total} onClick={() => change({ page: query.page + 1 })}>Next</button></footer>
      </aside>
      <section className="dth-inbox-thread" aria-label="Selected conversation" inert={mobile && !query.id}>
        {!query.id ? <div className="dth-inbox-thread-empty"><h2>Choose a conversation</h2><p>{query.invalidThread ? 'This conversation link is invalid. Choose one from the list.' : 'Read and reply to customers here.'}</p></div> : <>
          <header className="dth-inbox-thread-head"><button type="button" className="dth-inbox-back" aria-label="Back to conversations" onClick={() => change({ thread: '' })}>Back</button><div><h2>{selected ? inboxCustomerName(selected) : 'Conversation'}</h2>{selected?.customer?.name && selected?.customer?.email && <p>{selected.customer.email}</p>}<span data-state={selected?.replyState}>{selected ? inboxReplyLabel(selected) : 'Loading conversation…'}</span></div>
            <button type="button" className="dth-inbox-customer" disabled={!selected} onClick={() => inbox.setContextOpen(true)} aria-haspopup="dialog" aria-label="Customer context"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/></svg><span>Customer</span></button><button type="button" className="dth-inbox-resolve" disabled={status.busy || !selected || !inbox.allowed} onClick={inbox.toggleResolved}>{status.busy ? 'Saving…' : selected?.status === 'resolved' ? 'Reopen' : 'Resolve'}</button></header>
          {status.error && <p className="dth-inbox-error" role="alert">{status.error}</p>}{status.notice && <p className="dth-inbox-notice" role="status">{status.notice}</p>}
          <ChatThread key={`${inbox.owner}:${query.id}`} conversationId={query.id} active={threadActive} draftController={inbox.drafts} onMeta={inbox.receiveMeta} plainActions composerTools={args => <ReplyTools {...args} />} />
        </>}
      </section>
    </div>
    <p className="dth-inbox-connection" role="status">{support.status === 'live' ? 'Support connected' : support.status === 'connecting' ? 'Connecting support…' : 'Reconnecting support…'}</p>
    {active && inbox.contextOpen && query.id && <CustomerContext key={query.id} id={query.id} owner={inbox.owner} revision={support.revision} onClose={() => inbox.setContextOpen(false)} />}
  </div>;
}
