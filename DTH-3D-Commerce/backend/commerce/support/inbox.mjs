import { literalPattern } from '../../../shared/support.mjs';
import { INBOX_PAGE_SIZE } from '../../../shared/support-inbox.mjs';

const lastSequence = field => ({ $ifNull: [{ $arrayElemAt: [`$${field}.seq`, 0] }, 0] });

/**
 * Classify from persisted Message evidence, including conversations created before
 * inbox filters existed. This read does not backfill or mutate conversation state.
 * Counts and rows share one authorized/search-matched aggregation before paging.
 */
export function inboxPipeline({ role, customerId, q = '', status, bucket = 'all', page = 1 }, { users, messages }) {
  const authorized = { ...(role === 'admin' ? {} : { customerId }), ...(status ? { status } : {}) };
  const customer = { '_customer.disabled': false, ...(q ? { '_customer.email': { $regex: literalPattern(q), $options: 'i' } } : {}) };
  const latest = (senderRole, as) => ({ $lookup: {
    from: messages, let: { conversationId: '$id' },
    pipeline: [
      { $match: { $expr: { $eq: ['$conversationId', '$$conversationId'] }, senderRole } },
      { $sort: { seq: -1 } }, { $limit: 1 }, { $project: { seq: 1, _id: 0 } },
    ], as,
  } });
  const selected = bucket === 'all' ? [] : [{ $match: { replyState: bucket } }];
  const countState = state => ({ $sum: { $cond: [{ $eq: ['$replyState', state] }, 1, 0] } });
  return [
    { $match: authorized },
    { $lookup: { from: users, localField: 'customerId', foreignField: '_id', as: '_customer' } },
    { $match: customer },
    latest('customer', '_lastCustomer'), latest('admin', '_lastAdmin'),
    { $addFields: { replyState: { $switch: { branches: [
      { case: { $eq: ['$status', 'resolved'] }, then: 'resolved' },
      { case: { $gt: [lastSequence('_lastCustomer'), lastSequence('_lastAdmin')] }, then: 'waiting' },
      { case: { $gt: [lastSequence('_lastAdmin'), 0] }, then: 'active' },
    ], default: 'empty' } } } },
    // Never carry customer credentials or message internals through the facet.
    { $project: { _customer: 0, _lastCustomer: 0, _lastAdmin: 0 } },
    { $facet: {
      counts: [{ $group: { _id: null, all: { $sum: 1 }, waiting: countState('waiting'), active: countState('active'), resolved: countState('resolved') } }],
      total: [...selected, { $count: 'value' }],
      data: [...selected, { $sort: { lastMessageAt: -1, updatedAt: -1, _id: -1 } }, { $skip: (page - 1) * INBOX_PAGE_SIZE }, { $limit: INBOX_PAGE_SIZE }],
    } },
  ];
}

export function inboxPage(result, page) {
  const value = result[0] || {}, counts = value.counts?.[0] || {};
  return { data: value.data || [], total: value.total?.[0]?.value || 0, page, pageSize: INBOX_PAGE_SIZE,
    counts: Object.fromEntries(['all', 'waiting', 'active', 'resolved'].map(key => [key, counts[key] || 0])) };
}
