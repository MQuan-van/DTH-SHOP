/** Coalesce server notifications; event contents never replace authoritative order data. */
export function createOrderRefreshCoordinator({ isCurrent, isBusy, refresh, schedule = setTimeout, cancel = clearTimeout }) {
  let queued = false, timer = null, disposed = false;
  function request() {
    if (disposed || !isCurrent()) return;
    queued = true;
    if (timer !== null) return;
    timer = schedule(() => {
      timer = null;
      if (disposed || !isCurrent()) { queued = false; return; }
      // A matching mutation ACK is applied first. Its finally block resumes
      // this one queued refresh, without a polling timer while it is pending.
      if (!queued || isBusy()) return;
      queued = false;
      refresh();
    }, 140);
  }
  return {
    request,
    settled() { if (queued) request(); },
    dispose() { disposed = true; queued = false; if (timer !== null) cancel(timer); timer = null; },
  };
}
