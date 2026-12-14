export const AUTH_DEPTH_MOTION = Object.freeze({
  frameSeconds: 0.42,
  exitSeconds: 0.18,
  enterDelaySeconds: 0.06,
  enterSeconds: 0.36,
  travelPx: 8,
  ease: 'power3.out',
});

/** Never read a password value, including when its eye toggle uses type=text.
 * The outgoing image is presentation only and is never serialized or stored. */
export function authSnapshotFieldText(control) {
  const sensitive = /password/i.test(`${control.type || ''} ${control.name || ''} ${control.autocomplete || control.autoComplete || ''}`);
  if (sensitive) return { text: control.required && control.validity?.valueMissing ? '' : '••••••••', placeholder: false, masked: true };
  const value = typeof control.value === 'string' ? control.value : '';
  return { text: value || control.placeholder || '', placeholder: !value, masked: false };
}
