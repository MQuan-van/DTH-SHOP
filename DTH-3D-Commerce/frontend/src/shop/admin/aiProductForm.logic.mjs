import { CATEGORIES } from '../../../../shared/domain.mjs';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const sha256 = /^[a-f0-9]{64}$/;
const matches = (pattern, value) => typeof value === 'string' && pattern.test(value);

/** Bind the displayed model and poster to a single export receipt. Save revalidates on the API. */
export function productAiAssetSource(product) {
  const source = product?.aiAssetSource;
  if (!source || !matches(uuid, source.jobId) || !matches(sha256, source.sourceSha256) ||
      !matches(sha256, source.modelSha256) ||
      (source.candidateRevision !== null && !matches(uuid, source.candidateRevision)) ||
      (product.sourceTaskId != null && product.sourceTaskId !== source.jobId)) return null;

  const { jobId, sourceSha256, modelSha256, candidateRevision } = source;
  if (candidateRevision === null && sourceSha256 !== modelSha256) return null;
  const name = candidateRevision === null ? jobId : jobId + '-' + candidateRevision;
  if (product.modelUrl !== '/models/ai-products/' + name + '.glb' ||
      product.imageUrl !== '/previews/ai-products/' + name + '.webp') return null;

  return { jobId, sourceSha256, modelSha256, candidateRevision };
}

export function aiDraftSaveReason(product, reviewed) {
  if (!product.id.trim() || !product.name.trim() || !product.finish.trim() || !product.description.trim()) {
    return 'Enter a product ID, name, finish and description.';
  }
  if (!CATEGORIES.includes(product.category)) return 'Choose a Shop category.';
  const price = Number(product.price);
  if (!Number.isSafeInteger(price) || price < 1 || price > 1_000_000_000) {
    return 'Enter a whole VND price from 1 to 1,000,000,000.';
  }
  if (product.vehicleIds.length === 0) return 'Select at least one vehicle under Vehicle compatibility.';
  if (!reviewed) return 'Confirm your review before saving this product.';
  return '';
}
