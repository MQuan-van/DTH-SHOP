import { randomUUID } from 'node:crypto';
import { InputError } from '../../../shared/domain.mjs';
import { nvxVehicleQuery, publishedNVXVehicles } from '../../../shared/nvx.mjs';
import { isSavedBuildId236, isSavedBuildRequestKey236, reviewSavedBuild236, validateSavedBuildConfiguration236,
  SAVED_BUILD_DESCRIPTION_MAX236, SAVED_BUILD_NAME_MAX236 } from '../../../shared/saved-builds236.mjs';
import { digest } from '../security.mjs';
import { MAX_SAVED_BUILDS } from './model.mjs';

const PENDING_MS = 5 * 60 * 1000;
const published = { $exists: false };
const stale = () => new InputError('This build changed on another device. Refresh it and try again.', 409);
const missing = () => new InputError('Saved build not found.', 404);

function fields(body, required, optional = []) {
  if (!body || Object.getPrototypeOf(body) !== Object.prototype ||
    required.some(key => !Object.hasOwn(body, key)) || Object.keys(body).some(key => !required.includes(key) && !optional.includes(key))) {
    throw new InputError('Invalid saved build request.');
  }
}

function normalizedText(value, limit, label, allowEmpty = false) {
  if (typeof value !== 'string' || value.length > limit || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(value) ||
    !allowEmpty && (!value.trim() || /[\r\n\t]/u.test(value))) {
    throw new InputError(`Enter a valid ${label} of at most ${limit} characters.`);
  }
  return value.trim();
}

function normalizeConfiguration(value) {
  try {
    const configuration = validateSavedBuildConfiguration236(value);
    // The draft revision is local. The record revision controls concurrent server edits.
    return { ...configuration, revision: 0 };
  } catch (error) {
    if (error instanceof TypeError) throw new InputError(error.message);
    throw error;
  }
}

function revisionOf(body) {
  if (!Number.isSafeInteger(body.revision) || body.revision < 0) throw new InputError('Invalid saved build revision.');
  return body.revision;
}

function publicBuild({ id, name, description, configuration, revision, createdAt, updatedAt }) {
  return { id, name, description, configuration, revision, createdAt, updatedAt };
}

function replayUpdate(record, intent) {
  if (!intent || record?.lastUpdate?.key !== intent.key) return null;
  const receipt = record.lastUpdate;
  if (receipt.requestHash !== intent.requestHash || receipt.fromRevision !== intent.fromRevision) {
    throw new InputError('This save request was already used for another update.', 409);
  }
  // A later edit must not be acknowledged as if it were this request. No
  // current-field comparison can prove a lost acknowledgement belongs to us.
  if (receipt.toRevision !== intent.fromRevision + 1 || record.revision !== receipt.toRevision) throw stale();
  return publicBuild(record);
}

export function createSavedBuildService({ SavedBuild, User, Product, Vehicle }) {
  let indexes;

  function indexed() {
    indexes ??= SavedBuild.createIndexes().catch(error => { indexes = undefined; throw error; });
    return indexes;
  }

  function scoped(userId, id) {
    if (!isSavedBuildId236(id)) throw missing();
    return { userId, id, pendingUntil: published };
  }

  async function catalog(configurations) {
    const vehicleIds = [...new Set(configurations.map(value => value.vehicleId))];
    const productIds = [...new Set(configurations.flatMap(value => value.selections.map(row => row.productId)))];
    const [products, vehicles] = await Promise.all([
      productIds.length ? Product.find({ id: { $in: productIds } }).select('id name category price currency active vehicleIds -_id').lean() : [],
      Vehicle.find(nvxVehicleQuery(vehicleIds)).select('id make model -_id').lean(),
    ]);
    // The storefront publishes explicitly active products. Read inactive rows too
    // so saved configurations can distinguish an inactive part from a missing one.
    return {
      products: products.map(product => ({
        ...product,
        active: product.active === true,
        price: product.currency === undefined || product.currency === 'VND' ? product.price : null,
      })),
      vehicles: publishedNVXVehicles(vehicles),
    };
  }

  async function review(records) {
    if (!records.length) return [];
    const currentCatalog = await catalog(records.map(record => record.configuration));
    return records.map(record => {
      const { vehicleAvailable, rows, total } = reviewSavedBuild236(record.configuration, currentCatalog);
      return { ...publicBuild(record), catalogReview: { vehicleAvailable, rows, total } };
    });
  }

  async function validateCatalog(configuration) {
    const currentCatalog = await catalog([configuration]);
    const { vehicleAvailable, rows } = reviewSavedBuild236(configuration, currentCatalog);
    if (!vehicleAvailable) throw new InputError('This NVX version is unavailable in the current catalog.');
    if (rows.some(row => row.status !== 'available')) {
      throw new InputError('Review the unavailable or incompatible parts before saving this build.');
    }
  }

  async function ownerExists(userId) {
    return Boolean(await User.exists({ _id: userId, disabled: false }).read('primary'));
  }

  async function complete(userId, record, requestHash) {
    if (record.requestHash !== requestHash) throw new InputError('This save request was already used for another configuration.', 409);
    if (!record.pendingUntil) return { record: publicBuild(record), created: false };
    // Account deletion disables the owner before its purge. A row inserted after
    // the purge therefore cannot publish, even if the request was authenticated earlier.
    if (!(await ownerExists(userId))) {
      await SavedBuild.deleteOne({ userId, id: record.id, pendingUntil: { $exists: true } });
      throw new InputError('Please sign in again.', 401);
    }
    const committed = await SavedBuild.findOneAndUpdate(
      { userId, id: record.id, pendingUntil: { $gt: new Date() } },
      { $unset: { pendingUntil: 1 } }, { new: true },
    ).lean();
    if (committed) return { record: publicBuild(committed), created: true };
    const previous = await SavedBuild.findOne(scoped(userId, record.id)).lean();
    if (previous) return { record: publicBuild(previous), created: false };
    throw new InputError('This save was interrupted. Retry the request.', 409);
  }

  return {
    async list(userId) {
      return review(await SavedBuild.find({ userId, pendingUntil: published }).sort({ updatedAt: -1, _id: -1 }).limit(MAX_SAVED_BUILDS).lean());
    },

    async get(userId, id) {
      const record = await SavedBuild.findOne(scoped(userId, id)).lean();
      if (!record) throw missing();
      return (await review([record]))[0];
    },

    async create(userId, body) {
      fields(body, ['idempotencyKey', 'name', 'configuration'], ['description']);
      const { idempotencyKey } = body;
      if (!isSavedBuildRequestKey236(idempotencyKey)) throw new InputError('Invalid save request key.');
      const name = normalizedText(body.name, SAVED_BUILD_NAME_MAX236, 'build name');
      const description = Object.hasOwn(body, 'description')
        ? normalizedText(body.description, SAVED_BUILD_DESCRIPTION_MAX236, 'description', true) : '';
      const configuration = normalizeConfiguration(body.configuration);
      const requestHash = digest(JSON.stringify({ name, description, configuration }));
      const request = { userId, idempotencyKey };
      if (!(await ownerExists(userId))) throw new InputError('Please sign in again.', 401);
      await indexed();
      await SavedBuild.deleteMany({ userId, pendingUntil: { $lte: new Date() } });
      const previous = await SavedBuild.findOne(request).lean();
      if (previous) return complete(userId, previous, requestHash);
      await validateCatalog(configuration);
      const slots = new Set((await SavedBuild.find({ userId }).select('slot -_id').lean()).map(record => record.slot));
      for (let slot = 0; slot < MAX_SAVED_BUILDS; slot += 1) {
        if (slots.has(slot)) continue;
        let reserved;
        try {
          reserved = await SavedBuild.create({ ...request, requestHash, id: randomUUID(), slot, name, description,
            configuration, pendingUntil: new Date(Date.now() + PENDING_MS) });
        } catch (error) {
          if (error.code !== 11000) throw error;
          const concurrent = await SavedBuild.findOne(request).lean();
          if (concurrent) return complete(userId, concurrent, requestHash);
          continue;
        }
        return complete(userId, reserved, requestHash);
      }
      // Another copy can reserve the last slot after the initial idempotency check.
      const concurrent = await SavedBuild.findOne(request).lean();
      if (concurrent) return complete(userId, concurrent, requestHash);
      throw new InputError(`You can save up to ${MAX_SAVED_BUILDS} builds. Delete one before saving another.`, 409);
    },

    async update(userId, id, body) {
      fields(body, ['revision'], ['name', 'description', 'configuration', 'idempotencyKey']);
      const revision = revisionOf(body);
      if (revision === Number.MAX_SAFE_INTEGER) throw stale();
      const hasKey = Object.hasOwn(body, 'idempotencyKey');
      if (hasKey && !isSavedBuildRequestKey236(body.idempotencyKey)) throw new InputError('Invalid save request key.');
      const changes = {};
      if (Object.hasOwn(body, 'name')) changes.name = normalizedText(body.name, SAVED_BUILD_NAME_MAX236, 'build name');
      if (Object.hasOwn(body, 'description')) changes.description = normalizedText(body.description, SAVED_BUILD_DESCRIPTION_MAX236, 'description', true);
      if (Object.hasOwn(body, 'configuration')) changes.configuration = normalizeConfiguration(body.configuration);
      if (!Object.keys(changes).length) throw new InputError('Specify the build changes to save.');
      const filter = scoped(userId, id);
      const intent = hasKey ? {
        key: body.idempotencyKey, fromRevision: revision, toRevision: revision + 1,
        requestHash: digest(JSON.stringify({ userId: String(userId), id, revision, changes })),
      } : null;
      const before = await SavedBuild.findOne(filter).lean();
      if (!before) throw missing();
      const replay = replayUpdate(before, intent);
      if (replay) return replay;
      if (before.revision !== revision) throw stale();
      if (changes.configuration) await validateCatalog(changes.configuration);
      const write = { $set: { ...changes, ...(intent && { lastUpdate: intent }) }, $inc: { revision: 1 },
        ...(!intent && { $unset: { lastUpdate: 1 } }) };
      const updated = await SavedBuild.findOneAndUpdate({ ...filter, revision }, write,
        { new: true, runValidators: true }).lean();
      if (!updated) {
        // Two identical in-flight requests can race the revision CAS. Only the
        // winner's exact owner/record/intent receipt may acknowledge the loser.
        const concurrent = intent && await SavedBuild.findOne(filter).lean();
        const acknowledgement = replayUpdate(concurrent, intent);
        if (acknowledgement) return acknowledgement;
        throw stale();
      }
      return publicBuild(updated);
    },

    async remove(userId, id, body) {
      fields(body, ['revision']);
      const revision = revisionOf(body);
      const filter = scoped(userId, id);
      const result = await SavedBuild.deleteOne({ ...filter, revision });
      if (result.deletedCount) return { id };
      if (await SavedBuild.exists(filter)) throw stale();
      throw missing();
    },
  };
}
