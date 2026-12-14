/** One immutable save intent survives a failed/lost acknowledgement. A new
 * owner, record, base revision or editable payload must get a different key. */
export function savedBuildSaveIntent236(previous, scope, body, record = null, makeKey = () => globalThis.crypto.randomUUID()) {
  const configuration = { ...body.configuration, revision: 0,
    selections: body.configuration.selections.map(ref => ({ ...ref })).sort((a, b) => a.category.localeCompare(b.category)) };
  const payload = { name: body.name, description: body.description, configuration,
    ...(record ? { revision: record.revision } : {}) };
  const recordId = record?.id || null;
  const signature = JSON.stringify({ recordId, payload });
  return previous?.scope === scope && previous.signature === signature ? previous
    : { scope, signature, key: makeKey(), recordId, body: payload };
}
