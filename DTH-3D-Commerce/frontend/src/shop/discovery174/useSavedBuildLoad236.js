import { useEffect, useMemo, useState } from 'react';
import { isSavedBuildId236 } from '../../../../shared/saved-builds236.mjs';
import { MODE, getSavedBuild } from '../api';

export function useSavedBuildLoad236(target, userId, identityEpoch, getIdentityEpoch) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const request = useMemo(() => ({ target, userId, identityEpoch, attempt }), [target, userId, identityEpoch, attempt]);
  const enabled = MODE === 'api' && Boolean(userId) && isSavedBuildId236(target);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const isCurrent = () => !cancelled && getIdentityEpoch() === request.identityEpoch;
    getSavedBuild(request.target).then(record => {
      if (isCurrent()) setResult({ request, record });
    }).catch(error => {
      if (isCurrent()) setResult({ request, error });
    });
    return () => { cancelled = true; };
  }, [enabled, request, getIdentityEpoch]);

  const retry = () => setAttempt(previous => previous + 1);
  if (target === null) return { phase: 'idle', retry };
  if (!isSavedBuildId236(target)) return { phase: 'invalid', retry };
  if (!enabled) return { phase: 'unavailable', retry };
  if (result?.request !== request) return { phase: 'loading', retry };
  return result.error ? { phase: 'error', error: result.error, retry } : { phase: 'ready', record: result.record, retry };
}
