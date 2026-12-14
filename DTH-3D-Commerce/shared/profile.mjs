import { InputError } from './domain.mjs';

export const PROFILE_NAME_LIMIT = 80;
export const PROFILE_PHONE_INPUT_LIMIT = 40;
const control = /[\u0000-\u001f\u007f]/u;
const phonePattern = /^\+?\d{7,15}$/;

/** Optional personal details only; account identity and credentials are separate. */
export function profileFieldErrors(value) {
  const errors = {};
  if (typeof value?.displayName !== 'string' || value.displayName.length > PROFILE_NAME_LIMIT || control.test(value.displayName)) errors.displayName = `Use a display name of up to ${PROFILE_NAME_LIMIT} characters.`;
  if (typeof value?.phone !== 'string' || value.phone.length > PROFILE_PHONE_INPUT_LIMIT || control.test(value.phone) || !/^[+\d ().-]*$/u.test(value.phone)) errors.phone = 'Use a phone number with 7–15 digits, or leave it blank.';
  else {
    const phone = value.phone.replace(/[ ().-]/gu, '');
    if (phone && !phonePattern.test(phone)) errors.phone = 'Use a phone number with 7–15 digits, or leave it blank.';
  }
  return errors;
}

export function normalizeProfileFields(value) {
  const errors = profileFieldErrors(value);
  if (Object.keys(errors).length) throw new InputError(Object.values(errors)[0]);
  return { displayName: value.displayName.normalize('NFC').trim().replace(/\s+/gu, ' '), phone: value.phone.replace(/[ ().-]/gu, '') };
}

export function normalizeProfileCommand(value) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype || Object.keys(value).length !== 3 ||
    Object.keys(value).some(key => !['displayName', 'phone', 'revision'].includes(key))) throw new InputError('Only your display name and phone number can be updated here.');
  if (!Number.isSafeInteger(value.revision) || value.revision < 0 || value.revision >= Number.MAX_SAFE_INTEGER - 1) throw new InputError('Reload your saved profile before making changes.', 409);
  return { ...normalizeProfileFields(value), revision: value.revision };
}

export function profileSnapshot(user) {
  return { displayName: typeof user?.displayName === 'string' ? user.displayName : '', phone: typeof user?.phone === 'string' ? user.phone : '',
    profileRevision: Number.isSafeInteger(user?.profileRevision) && user.profileRevision >= 0 ? user.profileRevision : 0 };
}

export function verifyProfileUser(user, owner, expected) {
  if (!user || user.id !== owner?.id || user.email !== owner.email || user.role !== owner.role ||
    !Number.isSafeInteger(user.profileRevision) || user.profileRevision < 0) throw new InputError('The profile response does not match this account. Reload and try again.', 502);
  const fields = normalizeProfileFields(user);
  if (fields.displayName !== user.displayName || fields.phone !== user.phone || expected && (fields.displayName !== expected.displayName || fields.phone !== expected.phone)) throw new InputError('The saved profile response could not be verified. Reload and try again.', 502);
  return user;
}

/** A late profile response may update only personal fields of the same session. */
export function mergeProfileUser(current, next, expectedEpoch, actualEpoch) {
  if (!current || expectedEpoch !== actualEpoch) return null;
  try { verifyProfileUser(next, current); } catch { return null; }
  if (next.profileRevision < profileSnapshot(current).profileRevision) return null;
  return { ...current, ...profileSnapshot(next) };
}
