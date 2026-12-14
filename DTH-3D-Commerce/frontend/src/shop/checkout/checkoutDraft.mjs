import { CHECKOUT_LIMITS } from '../../../../shared/checkout.mjs';

/** Contact details live only in this StoreProvider's memory, never Web Storage. */
export function captureCheckoutDraft(user, epoch, value) {
  if (!user?.id || !user.role || !Number.isSafeInteger(epoch) || !value?.form) return null;
  const form = {};
  for (const [key, limit] of Object.entries(CHECKOUT_LIMITS)) {
    if (typeof value.form[key] !== 'string' || value.form[key].length > limit) return null;
    form[key] = value.form[key];
  }
  const legacy = value.form.fulfillment === 'demo-delivery' && value.form.paymentMethod === 'demo-cod';
  const walkIn = value.form.fulfillment === 'walk-in-installation' && value.form.paymentMethod === 'test-deposit';
  if (!legacy && !walkIn) return null;
  return { owner: user.id, role: user.role, epoch, form: { ...form, fulfillment: value.form.fulfillment, paymentMethod: value.form.paymentMethod }, acknowledged: value.acknowledged === true };
}

export function armCheckoutDraftResume(draft, user, epoch) {
  return draft && user?.id && draft.owner === user.id && draft.role === user.role && draft.epoch === epoch
    ? { ...draft, resumeEpoch: epoch + 2 } : null;
}

export function transitionCheckoutDraft(draft, previous, next, epoch) {
  if (!draft) return null;
  if (!next) return previous?.id === draft.owner && previous.role === draft.role && draft.resumeEpoch === epoch + 1 ? draft : null;
  if (next.id !== draft.owner || next.role !== draft.role) return null;
  const sameSession = previous?.id === next.id && previous.role === next.role && draft.epoch === epoch - 1;
  if (!sameSession && !(previous == null && draft.resumeEpoch === epoch && draft.epoch === epoch - 2)) return null;
  const { resumeEpoch, ...retained } = draft;
  return { ...retained, epoch };
}

export function readCheckoutDraft(draft, user, epoch) {
  return draft && user?.id && draft.owner === user.id && draft.role === user.role && draft.epoch === epoch
    ? { form: { ...draft.form }, acknowledged: draft.acknowledged } : null;
}
