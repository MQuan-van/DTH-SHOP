import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeVerificationServer, listenVerificationServer, runVerification } from '../../data/ai-asset-recovery-step252/verify-applied-readonly.mjs';

const scenario = process.argv[2] || 'success';
const scratchParent = await realpath(tmpdir());
const scratch = await mkdtemp(path.join(scratchParent, 'dth-verifier-lifecycle-'));
const statePath = path.join(scratch, 'state.json');
const stateBytes = JSON.stringify({ version: 1, jobs: [], published: {} });
await writeFile(statePath, stateBytes);
const emit = value => console.log(JSON.stringify(value));
let instance;
let closeCount = 0;
async function cleanupScratch() {
  const target = await realpath(scratch);
  assert.equal(target, scratch);
  assert.equal(path.dirname(target), scratchParent);
  assert.ok(path.basename(target).startsWith('dth-verifier-lifecycle-'));
  await rm(target, { recursive: true, force: true });
}

async function openBackend(options) {
  emit({ type: 'opening', options });
  if (scenario === 'slow-disconnect' && process.connected) {
    process.send({ type: 'initializing' });
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  const app = { listen(port, host) {
    return createServer((req, res) => {
      emit({ type: 'request', method: req.method, path: req.url });
      res.setHeader('Content-Type', 'application/json');
      if (scenario === 'http-failure') {
        res.writeHead(503).end(JSON.stringify({ error: 'isolated fixture' }));
      } else if (scenario === 'json-failure') {
        res.end('invalid fixture JSON');
      } else {
        res.end(JSON.stringify({ data: [{ id: req.url.endsWith('/vehicles') ? 'fixture-vehicle' : 'fixture-product' }] }));
      }
    }).listen(port, host);
  } };
  const server = await listenVerificationServer(app, options.port);
  const port = server.address().port;
  emit({ type: 'listening', port });
  let closing;
  instance = {
    origin: `http://127.0.0.1:${port}`, statePath, token: 'isolated-fixture',
    expected: { jobs: [] }, catalog: { mode: 'isolated-fixture', mongoCommands: {} },
    providerAttempts: () => 0,
    close() {
      closing ??= (async () => {
        closeCount++;
        await closeVerificationServer(server);
        const preserved = (await readFile(statePath, 'utf8')) === stateBytes;
        await cleanupScratch();
        emit({ type: 'closed', closeCount, preserved });
        if (scenario === 'cleanup-failure') throw new Error('Isolated cleanup failure after HTTP closure.');
      })();
      return closing;
    },
  };
  return instance;
}

const childMode = ['ipc-stop', 'ipc-disconnect', 'slow-disconnect', 'ipc-cleanup-failure'].includes(scenario);
const effectiveScenario = scenario === 'ipc-cleanup-failure' ? 'cleanup-failure' : scenario;
try {
  await runVerification(childMode ? ['--fixture-child', '0'] : scenario === 'catalog-alias' ? ['--check-catalog'] : [], {
    openBackend: effectiveScenario === 'cleanup-failure' && childMode
      ? async options => {
        const opened = await openBackend(options);
        const close = opened.close;
        opened.close = async () => { await close(); throw new Error('Isolated cleanup failure.'); };
        return opened;
      } : openBackend,
    fetchImpl: scenario === 'fetch-failure' ? async () => { throw new Error('Isolated fetch failure.'); } : fetch,
    report: value => {
      if (scenario === 'report-failure') throw new Error('Isolated report failure.');
      emit({ type: 'report', value });
    },
  });
} catch (error) {
  emit({ type: 'failed', name: error.name });
  process.exitCode = 1;
  if (process.connected) process.disconnect();
  if (!instance) await cleanupScratch();
}
