import { reviewSavedBuild236 } from '../../../../shared/saved-builds236.mjs';

export function reviewBuildLoad236(record, catalog) {
  const local = reviewSavedBuild236(record.configuration, catalog);
  const remote = record.catalogReview;
  const vehicleAvailable = local.vehicleAvailable && remote?.vehicleAvailable !== false;
  // The API can distinguish inactive parts from missing ones. Only adopt
  // selections available in both snapshots and prefer the fresh API estimate.
  const remoteRows = new Map(remote?.rows?.map(row => [row.productId, row]));
  const rows = local.rows.map(row => {
    const current = remoteRows.get(row.productId);
    if (!current) return row;
    if (current.status !== 'available') return { ...row, name: current.name, status: current.status, price: null };
    return { ...row, name: current.name, price: row.status === 'available' ? current.price : null };
  });
  const available = rows.filter(row => row.status === 'available');
  const productIds = new Set(available.map(row => row.productId));
  return {
    vehicleAvailable,
    configuration: {
      ...local.configuration,
      selections: vehicleAvailable ? local.configuration.selections.filter(ref => productIds.has(ref.productId)) : [],
    },
    rows,
    total: !vehicleAvailable || (rows.length > 0 && available.length === 0) || available.some(row => row.price === null)
      ? null : available.reduce((total, row) => total + row.price, 0),
  };
}
