import assert from 'node:assert/strict';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { Product, Vehicle } from '../../backend/commerce/models.mjs';

function nested(row, key) {
  return key.split('.').reduce((parent, child) => parent?.[child], row);
}

function matches(row, query = {}) {
  return Object.entries(query).every(([key, expected]) => {
    if (key === '$or') return expected.some(part => matches(row, part));
    if (key === '$and') return expected.every(part => matches(row, part));
    const actual = nested(row, key);
    if (expected instanceof Date) return actual?.getTime() === expected.getTime();
    if (expected && typeof expected === 'object') {
      if ('$in' in expected) return expected.$in.includes(actual);
      if ('$exists' in expected) return (actual !== undefined) === expected.$exists;
      if ('$regex' in expected) return new RegExp(expected.$regex, expected.$options).test(actual ?? '');
      assert.fail('Unexpected isolated catalog query operator: ' + Object.keys(expected).join(', '));
    }
    return expected === null ? actual == null : actual === expected;
  });
}

function query(read, filter, one = false) {
  let order, skip = 0, limit = Infinity;
  const chain = {
    select() { return chain; },
    sort(next) { order = next; return chain; },
    skip(next) { skip = next; return chain; },
    limit(next) { limit = next; return chain; },
    async lean() {
      const rows = (await read()).filter(row => matches(row, filter));
      if (order) rows.sort((left, right) => {
        for (const [key, direction] of Object.entries(order)) {
          const compare = String(nested(left, key) ?? '').localeCompare(String(nested(right, key) ?? ''));
          if (compare) return direction * compare;
        }
        return 0;
      });
      const result = rows.slice(skip, skip + limit);
      return one ? result[0] ?? null : result;
    },
    then(resolve, reject) { return chain.lean().then(resolve, reject); },
  };
  return chain;
}

/** Keep actual Admin routes, domain validation and Mongoose schema casting, without a Mongo connection. */
export async function isolatedAiShopCatalog(file, products, vehicles) {
  await writeFile(file, JSON.stringify(products), { flag: 'wx' });
  const replacements = [];
  const set = (model, property, value) => {
    const original = model[property];
    model[property] = value;
    replacements.push(() => { model[property] = original; });
  };
  const read = async () => JSON.parse(await readFile(file, 'utf8')).map(row => ({
    ...row, ...(row.updatedAt && { updatedAt: new Date(row.updatedAt) }),
  }));
  let queue = Promise.resolve();
  function mutate(change) {
    const result = queue.then(async () => {
      const rows = await read();
      const value = change(rows);
      if (value === null) return null;
      const temp = file + '.' + randomUUID() + '.tmp';
      await writeFile(temp, JSON.stringify(rows), { flag: 'wx', flush: true });
      await rename(temp, file);
      return value;
    });
    queue = result.catch(() => {});
    return result;
  }
  const cast = value => {
    const document = new Product(value);
    const error = document.validateSync();
    if (error) throw error;
    const result = document.toObject();
    result._id = String(result._id);
    delete result.__v;
    return result;
  };
  set(Product, 'find', filter => query(read, filter));
  set(Product, 'findOne', filter => query(read, filter, true));
  set(Product, 'exists', async filter => (await read()).some(row => matches(row, filter)) ? { _id: 'fixture' } : null);
  set(Product, 'countDocuments', async filter => (await read()).filter(row => matches(row, filter)).length);
  set(Product, 'create', value => mutate(rows => {
    if (rows.some(row => row.id === value.id || row.slug === value.slug || value._id && row._id === String(value._id))) {
      throw Object.assign(new Error('Duplicate isolated product'), { code: 11000 });
    }
    const record = cast({ ...value, createdAt: new Date(), updatedAt: new Date() });
    rows.push(record);
    return { toObject: () => structuredClone(record) };
  }));
  set(Product, 'findOneAndUpdate', (filter, update) => {
    const updated = async () => mutate(rows => {
      const index = rows.findIndex(row => matches(row, filter));
      if (index < 0) return null;
      assert.ok(update?.$set, 'Expected a guarded $set for isolated catalog edit');
      const record = cast({ ...rows[index], ...update.$set, updatedAt: new Date() });
      rows[index] = record;
      return record;
    });
    return query(async () => [await updated()].filter(Boolean), {}, true);
  });
  set(Vehicle, 'find', filter => query(async () => vehicles, filter));
  return {
    file, read, Product,
    restore() { while (replacements.length) replacements.pop()(); },
  };
}
