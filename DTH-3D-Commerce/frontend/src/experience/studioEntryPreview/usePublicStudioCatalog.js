import { useEffect, useState } from 'react';
import { MODE, studioRequest } from '../../shop/api';
import { industrialCatalog } from '../studioIndustrialPreview/industrial.logic.mjs';

/** Reads the existing public product/published-experience endpoints only.
 * A dated capture is explicit, never a fallback after an API failure. */
export default function usePublicStudioCatalog(snapshot, retry) {
  const [result, setResult] = useState({ phase: 'loading', products: [], source: '', error: '' });
  useEffect(() => {
    let alive = true; const controller = new AbortController();
    setResult({ phase: 'loading', products: [], source: '', error: '' });
    (async () => {
      if (snapshot) {
        const response = await fetch(new URL('../../../../artifacts/demo-order-loop-20261206/catalog.json', import.meta.url), { signal: controller.signal });
        if (!response.ok) throw new Error('The dated catalog snapshot could not load.');
        const data = await response.json();
        if (!Array.isArray(data.products)) throw new Error('The dated snapshot is not a product catalog.');
        return { products: industrialCatalog(data.products), source: 'Public catalog snapshot · 06 Dec 2026', error: '' };
      }
      if (MODE !== 'api') throw new Error('The public catalog preview requires API mode, or select the explicit dated snapshot.');
      // Vehicle availability is not a dependency of the product introduction.
      // Read optional published revision metadata alongside products, rather
      // than starting another request after the product response. Apply one
      // complete mapping so a late SHA binding cannot reload the visible GLB.
      const [response, published] = await Promise.all([
        studioRequest('/products'),
        studioRequest('/experience/home', {}, 5000).catch(() => null),
      ]);
      if (!Array.isArray(response.data)) throw new Error('The public product response could not be read.');
      const binding = published?.data?.binding;
      return { products: industrialCatalog(response.data, binding), source: 'Live public catalog API', error: '' };
    })().then(data => { if (alive) setResult({ ...data, phase: 'ready' }); })
      .catch(error => { if (alive) setResult({ phase: 'error', products: [], source: snapshot ? 'Dated catalog snapshot' : 'Public catalog API', error: error.message || 'The public catalog could not load. Retry when the backend is available.' }); });
    return () => { alive = false; controller.abort(); };
  }, [snapshot, retry]);
  return result;
}
