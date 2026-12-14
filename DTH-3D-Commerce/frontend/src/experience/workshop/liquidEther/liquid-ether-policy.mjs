/** Activity, rather than hover containment, decides when autonomous flow resumes. */
export function liquidAutoActive({ now, lastMotion = -Infinity, delay = 900, enabled = true, paused = false }) {
  if (!enabled || paused || !Number.isFinite(now)) return false;
  const threshold = Number.isFinite(delay) ? Math.max(0, Math.min(10000, delay)) : 900;
  const last = Number.isFinite(lastMotion) ? lastMotion : -Infinity;
  return now - last >= threshold;
}

/** One continuous field remains visible through Welcome, sign-in and registration. */
export function liquidWelcomeOpacity() {
  return 1;
}
