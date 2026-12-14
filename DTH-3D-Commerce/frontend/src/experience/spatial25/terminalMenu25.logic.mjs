/** Match the actual HomePage fallback without changing the retained Studio variants. */
export function isTerminalStudio25(pathname, search = '') {
  return pathname === '/' && !['classic', 'precision', 'gallery24'].includes(new URLSearchParams(search).get('studio'));
}

/** Native modal lifetime only. Store and router remain the owners of their actions. */
export function createTerminalMenuSession25(dialog, { trigger, createMotion, onClosed = () => {} } = {}) {
  const doc = dialog.ownerDocument, win = doc.defaultView;
  const media = win.matchMedia('(prefers-reduced-motion: reduce)');
  const saved = [doc.documentElement, doc.body].map(element => ({
    element,
    properties: ['overflow', 'overflow-x', 'overflow-y'].map(name => [name, element.style.getPropertyValue(name), element.style.getPropertyPriority(name)]),
  }));
  let disposed = false, closing = false, motion = null, timer = 0;

  function dispose(restoreFocus = false) {
    if (disposed) return;
    disposed = true; win.clearTimeout(timer); motion?.dispose();
    dialog.removeEventListener('cancel', escape); dialog.removeEventListener('close', nativeClose);
    dialog.removeEventListener('keydown', keyboard); media.removeEventListener('change', reduced);
    doc.removeEventListener('visibilitychange', visibility);
    if (dialog.open) dialog.close();
    for (const { element, properties } of saved) for (const [name, value, priority] of properties) {
      if (value) element.style.setProperty(name, value, priority); else element.style.removeProperty(name);
    }
    if (restoreFocus && trigger?.isConnected && !doc.querySelector('dialog[open]')) trigger.focus({ preventScroll: true });
  }
  function finish(restoreFocus = true) {
    if (disposed) return;
    dispose(restoreFocus); onClosed();
  }
  function close({ immediate = false, restoreFocus = true } = {}) {
    if (disposed) return;
    if (closing && !immediate) return;
    closing = true;
    if (immediate || media.matches || doc.hidden || !motion) { finish(restoreFocus); return; }
    motion.close(() => finish(restoreFocus));
    timer = win.setTimeout(() => finish(restoreFocus), 300);
  }
  function escape(event) { event.preventDefault(); close(); }
  function nativeClose() { if (!dialog.open) finish(); }
  function reduced() {
    if (!media.matches) return;
    motion?.dispose(); motion = null;
    if (closing) finish();
  }
  function visibility() { if (doc.hidden) { motion?.dispose(); motion = null; if (closing) finish(); } }
  function keyboard(event) {
    if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey) return;
    const items = [...dialog.querySelectorAll('button:not(:disabled), a[href]')]
      .filter(element => element.getClientRects().length && !element.closest('[hidden],[inert]'));
    if (!items.length) { event.preventDefault(); dialog.focus({ preventScroll: true }); return; }
    const first = items[0], last = items.at(-1), current = doc.activeElement;
    if (event.shiftKey && (current === first || !dialog.contains(current))) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (current === last || !dialog.contains(current))) { event.preventDefault(); first.focus(); }
  }

  dialog.showModal();
  for (const { element } of saved) element.style.setProperty('overflow', 'hidden');
  dialog.addEventListener('cancel', escape); dialog.addEventListener('close', nativeClose);
  dialog.addEventListener('keydown', keyboard); media.addEventListener('change', reduced);
  doc.addEventListener('visibilitychange', visibility);
  dialog.querySelector('[data-terminal-menu-close]')?.focus({ preventScroll: true });
  try { if (!media.matches && !doc.hidden) motion = createMotion?.(); }
  catch (error) { dispose(true); throw error; }
  return { close, dispose, get closing() { return closing; } };
}
