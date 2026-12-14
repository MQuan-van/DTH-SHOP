import { InputError } from './domain.mjs';

export const INBOX_BUCKETS = Object.freeze(['all', 'waiting', 'active', 'resolved']);
export const INBOX_PAGE_SIZE = 30;

export function inboxBucket(value) {
  if (value == null || value === '') return 'all';
  if (typeof value !== 'string' || !INBOX_BUCKETS.includes(value)) throw new InputError('Invalid inbox filter.');
  return value;
}

/** Read receipts, typing and system events are deliberately absent from reply evidence. */
export function conversationReplyState(status, lastCustomerSeq = 0, lastAdminSeq = 0) {
  if (status === 'resolved') return 'resolved';
  if (lastCustomerSeq > lastAdminSeq) return 'waiting';
  if (lastAdminSeq > 0) return 'active';
  return 'empty';
}
