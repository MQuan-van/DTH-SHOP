import { useEffect, useId, useRef, useState } from 'react';
import './WorkspacePanels.css';

const moneyFormat = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const money = value => Number.isFinite(value) ? moneyFormat.format(value) : 'Not supplied';
const date = value => value && Number.isFinite(new Date(value).getTime()) ? dateFormat.format(new Date(value)) : 'Date not supplied';
const time = value => value && Number.isFinite(new Date(value).getTime()) ? timeFormat.format(new Date(value)) : '';
const label = vehicle => vehicle?.label || vehicle?.spec?.label || vehicle?.id || 'No vehicle selected';
const orderStatus = status => ({ 'demo-confirmed': 'Demo confirmed', confirmed: 'Confirmed', pending: 'Pending', cancelled: 'Cancelled' }[status] || status || 'Status not supplied');
const paymentMethod = method => ({ 'demo-cod': 'Demo cash on delivery', 'demo-card': 'Simulated card', 'demo-bank': 'Simulated bank transfer' }[method] || method || 'Not supplied');
const shortId = id => `#${String(id || '').slice(-8).toUpperCase()}`;

function BikeMark() {
  return <svg viewBox="0 0 48 34" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="24" r="7"/><circle cx="38" cy="24" r="7"/><path d="M11 24 20 12l8 12H11m9-12h11l7 12M28 24l-1-8M29 7h5l4 17M17 9h7M4 14h12"/></g></svg>;
}

function Button({ children, primary = false, quiet = false, danger = false, className = '', ...props }) {
  return <button type="button" className={`gd2-panel-button${primary ? ' gd2-panel-button--primary' : ''}${quiet ? ' gd2-panel-button--quiet' : ''}${danger ? ' gd2-panel-button--danger' : ''} ${className}`} {...props}>{children}</button>;
}

function Empty({ title, children, action, actionLabel }) {
  return <div className="gd2-empty"><span className="gd2-empty-mark" aria-hidden="true">—</span><h3>{title}</h3><p>{children}</p>{action && <Button primary onClick={action}>{actionLabel}</Button>}</div>;
}

function LoadBoundary({ status, section, actions, children }) {
  if (status === 'loading') return <div className="gd2-load-state" role="status"><span className="gd2-panel-spinner" aria-hidden="true"/><h3>Loading {section}…</h3><p>Your garage stays right here.</p></div>;
  if (status === 'error') return <div className="gd2-load-state" role="alert"><h3>Could not load {section}.</h3><p>This preview simulates a connection error. Try again to load the example data.</p><Button onClick={() => actions.retrySection(section)}>Try again</Button></div>;
  return children;
}

function GaragePanel({ state, actions }) {
  const vehicles = state.vehicles || [];
  const garage = state.garage || { vehicleIds: [] };
  const find = id => vehicles.find(vehicle => vehicle.id === id);
  return <div className="gd2-panel-content gd2-garage-content">
    <p className="gd2-panel-intro">A place for every ride. Previewing a vehicle keeps your saved default and shopping choice unchanged.</p>
    <dl className="gd2-context-summary">
      <div><dt>Shopping & build</dt><dd>{label(find(state.shoppingId))}</dd></div>
      <div><dt>Saved default</dt><dd>{garage.defaultVehicleId ? label(find(garage.defaultVehicleId)) : 'Not set'}</dd></div>
    </dl>
    {!garage.vehicleIds?.length && <p className="gd2-inline-note">Your garage is empty. Choose a vehicle below to save your first ride.</p>}
    <div className="gd2-subheading"><h3>Vehicle collection</h3><span>{garage.vehicleIds?.length || 0} saved</span></div>
    <ul className="gd2-vehicle-list">
      {vehicles.map(vehicle => {
        const saved = garage.vehicleIds?.includes(vehicle.id);
        const preview = state.previewId === vehicle.id;
        const current = state.shoppingId === vehicle.id;
        const isDefault = garage.defaultVehicleId === vehicle.id;
        const available = Boolean(vehicle.spec?.file || vehicle.modelUrl || vehicle.url);
        return <li key={vehicle.id} className={`gd2-vehicle-row${preview ? ' gd2-vehicle-row--preview' : ''}`}>
          <div className="gd2-vehicle-title"><span className="gd2-vehicle-symbol"><BikeMark/></span><div><h4>{label(vehicle)}</h4><p>{vehicle.make || 'Yamaha'}{!available ? ' · 3D model not supplied' : ' · 3D available'}</p></div><span className="gd2-vehicle-viewing">{preview ? 'Viewing' : saved ? 'Saved' : 'Not saved'}</span></div>
          {(current || isDefault) && <div className="gd2-vehicle-tags">{current && <span>Shopping & build</span>}{isDefault && <span>Default</span>}</div>}
          <div className="gd2-row-actions">
            <Button onClick={() => actions.previewVehicle(vehicle.id)} disabled={preview} aria-label={`${preview ? 'Previewing' : 'Preview'} ${label(vehicle)}`}>{preview ? 'Previewing' : 'Preview'}</Button>
            <Button primary={!current} onClick={() => actions.garage('use', vehicle.id)} disabled={current}>{current ? 'In use' : 'Use for build'}</Button>
            {!saved ? <Button quiet onClick={() => actions.garage('add', vehicle.id)}>Save vehicle</Button> : <>
              <Button quiet onClick={() => actions.garage(isDefault ? 'clear-default' : 'set-default', vehicle.id)}>{isDefault ? 'Clear default' : 'Set default'}</Button>
              <Button quiet danger onClick={() => actions.confirmRemoveVehicle(vehicle.id)} aria-label={`Remove ${label(vehicle)} from garage`}>Remove</Button>
            </>}
          </div>
        </li>;
      })}
    </ul>
    <div className="gd2-panel-end"><div><h3>Your next setup</h3><p>Open a saved build or start with the vehicle on display.</p></div><Button onClick={() => actions.setSection('builds')}>Saved builds <span className="gd2-inline-count">{state.builds?.length || 0}</span></Button></div>
  </div>;
}

function ProfilePanel({ state, actions }) {
  const baseId = useId();
  const formRef = useRef(null);
  const focusFailureRef = useRef(false);
  const profile = state.profile || {};
  const draft = state.profileDraft || profile;
  const errors = state.profileErrors || {};
  const busy = state.profileStatus === 'saving';
  useEffect(() => {
    if (state.profileStatus === 'error' && focusFailureRef.current) {
      formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
      focusFailureRef.current = false;
    }
  }, [state.profileStatus, errors]);
  return <div className="gd2-panel-content">
    <div className="gd2-profile-identity"><span aria-hidden="true">{(profile.displayName || profile.email || 'R').slice(0, 1).toUpperCase()}</span><div><h3>{profile.displayName || 'Your profile'}</h3><p>{profile.email}</p></div></div>
    <p className="gd2-inline-note">Preview only. Name and phone are proposed profile fields; changes stay in this demo.</p>
    {state.profileEditing ? <form ref={formRef} className="gd2-profile-form" noValidate aria-busy={busy} onSubmit={event => { event.preventDefault(); if (!busy) { focusFailureRef.current = true; actions.saveProfile(); } }}>
      <div className="gd2-form-field"><label htmlFor={`${baseId}-name`}>Display name</label><input id={`${baseId}-name`} name="displayName" autoComplete="name" required maxLength={64} value={draft.displayName || ''} onChange={event => actions.changeProfile('displayName', event.target.value)} disabled={busy} aria-invalid={Boolean(errors.displayName)} aria-describedby={errors.displayName ? `${baseId}-name-error` : undefined}/>{errors.displayName && <p className="gd2-field-error" id={`${baseId}-name-error`}>{errors.displayName}</p>}</div>
      <div className="gd2-form-field"><label htmlFor={`${baseId}-phone`}>Phone <span>Optional</span></label><input id={`${baseId}-phone`} name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} value={draft.phone || ''} onChange={event => actions.changeProfile('phone', event.target.value)} disabled={busy} aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? `${baseId}-phone-error` : undefined}/>{errors.phone && <p className="gd2-field-error" id={`${baseId}-phone-error`}>{errors.phone}</p>}</div>
      <p className="gd2-draft-note">Your draft is kept when you switch panels. Cancel discards it.</p>
      <div className="gd2-form-actions"><Button type="submit" primary disabled={busy}>{busy && <span className="gd2-panel-spinner" aria-hidden="true"/>}{busy ? 'Saving…' : 'Save changes'}</Button><Button onClick={actions.cancelProfile} disabled={busy}>Cancel</Button></div>
    </form> : <><dl className="gd2-detail-list"><div><dt>Display name <span>Preview field</span></dt><dd>{profile.displayName || 'Not set'}</dd></div><div><dt>Phone <span>Preview field</span></dt><dd>{profile.phone || 'Not set'}</dd></div></dl><Button onClick={actions.editProfile}>Edit profile</Button></>}
    {state.profileStatus === 'saved' && <p className="gd2-success-note" role="status">Profile changes saved in this preview.</p>}
    {state.profileStatus === 'error' && (errors.form || errors.save) && <p className="gd2-field-error" role="alert">{errors.form || errors.save}</p>}
    <div className="gd2-account-record"><h3>Account record</h3><dl className="gd2-detail-list"><div><dt>Email <span>Read only</span></dt><dd>{profile.email || 'Not supplied'}</dd></div><div><dt>Role <span>Read only</span></dt><dd className="gd2-capitalize">{profile.role || 'customer'}</dd></div></dl></div>
  </div>;
}

function OrderDetail({ order, actions }) {
  if (!order) return <Empty title="Order not found" action={() => actions.openOrder(null)} actionLabel="Back to orders">Return to your orders and choose an available record.</Empty>;
  const checkout = order.checkout || {};
  return <>
    <Button quiet onClick={() => actions.openOrder(null)}>Back to orders</Button>
    <div className="gd2-record-heading"><div><h3>Order {shortId(order.id)}</h3><p>{date(order.createdAt)}</p></div><span className="gd2-status-tag">{orderStatus(order.status)}</span></div>
    <p className="gd2-full-record-id"><span>Order reference</span>{order.id}</p>
    <p className="gd2-inline-note">Example order. Checkout and payment are simulated.</p>
    <ul className="gd2-order-lines">{(order.lines || []).map((line, index) => <li key={`${line.productId}-${index}`}><div><h4>{line.name}</h4><p>{line.vehicleLabel || 'Vehicle not supplied'}</p><small>{line.quantity} × {money(line.unitPrice)}</small></div><strong>{money(line.lineTotal)}</strong></li>)}</ul>
    <dl className="gd2-totals"><div><dt>Subtotal</dt><dd>{money(order.subtotal)}</dd></div><div><dt>Delivery</dt><dd>{money(order.delivery)}</dd></div><div className="gd2-total-line"><dt>Total</dt><dd>{money(order.total)}</dd></div></dl>
    <section className="gd2-detail-section" aria-label="Delivery details"><h3>Delivery details</h3><p>{checkout.recipientName || 'Recipient not supplied'}</p><p>{[checkout.addressLine, checkout.city].filter(Boolean).join(', ') || 'Address not supplied'}</p>{checkout.phone && <p>{checkout.phone}</p>}{checkout.email && <p>{checkout.email}</p>}</section>
    <section className="gd2-detail-section" aria-label="Payment"><h3>Payment</h3><p>{paymentMethod(checkout.paymentMethod)}</p><Button quiet onClick={() => { actions.setSection('payments'); actions.openPayment(order.id); }}>View demo payment</Button></section>
  </>;
}

function OrdersPanel({ state, actions }) {
  const rows = [...(state.orders || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return <div className="gd2-panel-content"><LoadBoundary status={state.loadStatus?.orders} section="orders" actions={actions}>
    {state.orderId ? <OrderDetail order={rows.find(order => order.id === state.orderId)} actions={actions}/> : rows.length ? <><p className="gd2-panel-intro">Your parts, from checkout to the next ride.</p><ul className="gd2-record-list">{rows.map(order => <li key={order.id}><button type="button" className="gd2-record-button" aria-label={`View order ${order.id}, ${money(order.total)}, ${date(order.createdAt)}`} onClick={() => actions.openOrder(order.id)}><span><strong>{shortId(order.id)}</strong><small>{date(order.createdAt)}</small><em>{orderStatus(order.status)}</em></span><span className="gd2-record-value"><strong>{money(order.total)}</strong><small>View details</small></span></button></li>)}</ul><p className="gd2-footnote">Isolated example orders. Your live order history is unchanged.</p></> : <Empty title="The next ride starts here." action={() => actions.startBuild(state.previewId)} actionLabel="Start a build">Your orders will appear after a checkout. This preview has no orders yet.</Empty>}
  </LoadBoundary></div>;
}

function PaymentsPanel({ state, actions }) {
  const rows = [...(state.orders || [])].filter(order => order.checkout?.paymentMethod || order.paymentStatus).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const selected = rows.find(order => order.id === state.paymentOrderId);
  return <div className="gd2-panel-content"><LoadBoundary status={state.loadStatus?.payments} section="payments" actions={actions}>
    <p className="gd2-inline-note">Read-only demo payments from example orders. No real money moves and no provider transactions are recorded.</p>
    {state.paymentOrderId ? selected ? <>
      <Button quiet onClick={() => actions.openPayment(null)}>Back to payments</Button>
      <div className="gd2-payment-total"><span>Demo payment detail</span><h3>{money(selected.total)}</h3><p>Order {shortId(selected.id)}</p></div>
      <dl className="gd2-detail-list"><div><dt>Order</dt><dd>{selected.id}</dd></div><div><dt>Order date</dt><dd>{date(selected.createdAt)}</dd></div><div><dt>Method</dt><dd>{paymentMethod(selected.checkout?.paymentMethod)}</dd></div><div><dt>Payment status</dt><dd className="gd2-capitalize">{selected.paymentStatus || 'Not supplied'}</dd></div><div><dt>Currency</dt><dd>{selected.currency || 'VND'}</dd></div></dl>
      <p className="gd2-footnote">This is an order payment record, not a bank receipt or a real transaction confirmation.</p>
      <Button onClick={() => { actions.setSection('orders'); actions.openOrder(selected.id); }}>View related order</Button>
    </> : <Empty title="Payment record not found" action={() => actions.openPayment(null)} actionLabel="Back to payments">Choose an available example order payment.</Empty> : rows.length ? <ul className="gd2-record-list">{rows.map(order => <li key={order.id}><button type="button" className="gd2-record-button" aria-label={`View demo payment for order ${order.id}, ${money(order.total)}, ${date(order.createdAt)}`} onClick={() => actions.openPayment(order.id)}><span><strong>{shortId(order.id)}</strong><small>{date(order.createdAt)}</small><em>{paymentMethod(order.checkout?.paymentMethod)}</em></span><span className="gd2-record-value"><strong>{money(order.total)}</strong><small>{order.paymentStatus || 'Not supplied'}</small></span></button></li>)}</ul> : <Empty title="No payment records yet.">Demo payment information appears with an order. No real payment history is connected to this preview.</Empty>}
  </LoadBoundary></div>;
}

function MessagesPanel({ state, actions }) {
  const id = useId();
  const chat = state.chat || { messages: [], draft: '', status: 'idle' };
  const busy = chat.status === 'sending';
  return <div className="gd2-panel-content gd2-messages-content"><p className="gd2-inline-note">Demo conversation. Messages stay in this preview and are never sent to the live admin inbox.</p><LoadBoundary status={state.loadStatus?.messages} section="messages" actions={actions}>
    {chat.messages?.length ? <ol className="gd2-chat-history" aria-label="Example conversation" aria-live="polite" aria-relevant="additions" role="log">{chat.messages.map(message => <li key={message.clientId || message.id} className={`gd2-chat-message${message.senderRole === 'customer' ? ' gd2-chat-message--own' : ''}`}><div><strong>{message.senderRole === 'customer' ? 'You' : 'DTH support · Example'}</strong><time dateTime={message.createdAt}>{date(message.createdAt)} · {time(message.createdAt)}</time></div><p>{message.body}</p>{message.senderRole === 'customer' && <small className={message.status === 'failed' ? 'gd2-chat-failed' : ''}>{message.status === 'sending' ? 'Sending in preview…' : message.status === 'failed' ? 'Send failed' : 'Confirmed in preview'}</small>}{message.senderRole === 'customer' && message.status === 'failed' && <Button quiet className="gd2-message-retry" aria-label={`Retry failed message ${shortId(message.clientId || message.id)}`} onClick={() => actions.retryMessage(message.clientId)} disabled={busy}>Retry message</Button>}</li>)}</ol> : <Empty title="Start a conversation.">Ask about a part or your next build. Sending is simulated in this preview.</Empty>}
    <form className="gd2-message-form" aria-busy={busy} onSubmit={event => { event.preventDefault(); if (!busy) actions.sendMessage(); }}><label htmlFor={`${id}-message`}>Your message</label><textarea id={`${id}-message`} name="message" rows={3} maxLength={4000} value={chat.draft || ''} onChange={event => actions.changeMessage(event.target.value)} placeholder="Ask about your next setup…" disabled={busy} aria-describedby={`${id}-send-note${chat.error ? ` ${id}-send-error` : ''}`}/><div className="gd2-message-footer"><p id={`${id}-send-note`}>Your draft stays when you switch panels.</p><Button type="submit" primary disabled={busy}>{busy && <span className="gd2-panel-spinner" aria-hidden="true"/>}{busy ? 'Sending…' : 'Send message'}</Button></div>{chat.error && <div className="gd2-send-error" role="alert"><p id={`${id}-send-error`}>{chat.error}</p>{chat.failedClientId && <Button onClick={() => actions.retryMessage(chat.failedClientId)} disabled={busy}>Retry same message</Button>}</div>}</form>
  </LoadBoundary></div>;
}

function BuildsPanel({ state, actions }) {
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const baseId = useId();
  const rows = [...(state.builds || [])].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  return <div className="gd2-panel-content"><Button quiet onClick={() => actions.setSection('garage')}>Back to garage</Button><p className="gd2-panel-intro">Keep a setup for the ride ahead. Saved builds below are isolated examples.</p>{rows.length ? <ul className="gd2-build-list">{rows.map(build => {
    const vehicle = state.vehicles?.find(item => item.id === build.vehicleId);
    const count = Array.isArray(build.parts) ? build.parts.length : Array.isArray(build.items) ? build.items.length : 0;
    return <li key={build.id}><div className="gd2-build-heading"><span className="gd2-build-symbol"><BikeMark/></span><div><h3>{build.name || 'Untitled build'}</h3><p>{label(vehicle)} · {count} {count === 1 ? 'part' : 'parts'}</p></div></div><p className="gd2-build-updated">Updated {date(build.updatedAt)}</p>{editingId === build.id ? <form className="gd2-build-rename" onSubmit={event => { event.preventDefault(); const clean = name.trim(); if (!clean) { setError('Enter a name for this build.'); return; } actions.renameBuild(build.id, clean); setEditingId(null); }}><label htmlFor={`${baseId}-build-name`}>Build name</label><input id={`${baseId}-build-name`} name="buildName" autoComplete="off" maxLength={64} value={name} onChange={event => { setName(event.target.value); setError(''); }} aria-invalid={Boolean(error)} aria-describedby={error ? `${baseId}-name-error` : undefined}/>{error && <p className="gd2-field-error" id={`${baseId}-name-error`}>{error}</p>}<div className="gd2-row-actions"><Button type="submit" primary>Save name</Button><Button onClick={() => setEditingId(null)}>Cancel</Button></div></form> : <div className="gd2-row-actions"><Button primary onClick={() => actions.openBuild(build.id)}>Open build</Button>{actions.renameBuild && <Button quiet onClick={() => { setEditingId(build.id); setName(build.name || ''); setError(''); }}>Rename</Button>}{actions.removeBuild && <Button quiet danger onClick={() => actions.removeBuild(build.id)}>Remove</Button>}</div>}</li>;
  })}</ul> : <Empty title="Make room for your next idea." action={() => actions.startBuild(state.previewId)} actionLabel="Start a build">No saved builds in this preview. Start with the vehicle you are viewing; saving the vehicle first is optional.</Empty>}</div>;
}

/** DOM-only panel contents. The workspace owns the single panel, focus, scene and async demo state. */
export default function WorkspacePanels({ section, state, actions }) {
  switch (section) {
    case 'garage': return <GaragePanel state={state} actions={actions}/>;
    case 'profile': return <ProfilePanel state={state} actions={actions}/>;
    case 'orders': return <OrdersPanel state={state} actions={actions}/>;
    case 'payments': return <PaymentsPanel state={state} actions={actions}/>;
    case 'messages': return <MessagesPanel state={state} actions={actions}/>;
    case 'builds': return <BuildsPanel state={state} actions={actions}/>;
    default: return null;
  }
}
