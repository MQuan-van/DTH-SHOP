import { isSavedBuildId236 } from '../../../../shared/saved-builds236.mjs';

/** A saved identity remains in the address after adoption so reload can retrieve
 * that exact cloud record. An already-open record is not re-adopted over edits.
 * Explicit Refresh still requests the normal, catalog-reviewed load panel.
 */
export function savedBuildReviewTarget236(params, mode, activeRecordId, requestedReviewId = null) {
  if (mode !== 'build') return null;
  const ids = params.getAll('savedBuild');
  if (!ids.length) return null;
  const target = ids.length === 1 ? ids[0] : '';
  return isSavedBuildId236(target) && target === activeRecordId && requestedReviewId !== target ? null : target;
}

/** Preserve other filters; never create a link from an invalid or guessed ID. */
export function withSavedBuildIdentity236(params, id) {
  const next = new URLSearchParams(params);
  next.delete('savedBuild');
  if (isSavedBuildId236(id)) next.set('savedBuild', id);
  return next;
}
