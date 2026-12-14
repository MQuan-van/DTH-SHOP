import test from 'node:test';
import assert from 'node:assert/strict';
import { fork, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { fileURLToPath } from 'node:url';
import {
  closeVerificationServer, listenVerificationServer, openVerificationBackend,
} from '../data/ai-asset-recovery-step252/verify-applied-readonly.mjs';

const fixture = fileURLToPath(new URL('./lib/recovery-verification-child.mjs', import.meta.url));
const app = handler => ({ listen: (port, host) => createServer(handler).listen(port, host) });
const bounded = { timeout: 12_000 };

function collect(child) {
  let stdout = '', stderr = '';
  child.stdout.setEncoding('utf8').on('data', text => { stdout += text; });
  child.stderr.setEncoding('utf8').on('data', text => { stderr += text; });
  let timedOut = false;
  const deadline = setTimeout(() => { timedOut = true; child.kill(); }, 8000);
  // Windows can finish an explicitly disconnected IPC child without emitting
  // ChildProcess.close. Exit plus drained output proves the child finished.
  const result = Promise.all([once(child, 'exit'), once(child.stdout, 'end'), once(child.stderr, 'end')]).then(([[code, signal]]) => {
    clearTimeout(deadline);
    assert.equal(timedOut, false, `Verifier did not exit naturally. ${stderr}`);
    assert.equal(signal, null, stderr);
    return { code, stderr, records: stdout.trim().split('\n').filter(Boolean).map(line => JSON.parse(line)) };
  });
  return { child, result };
}

async function assertReleased(port) {
  assert.notEqual(port, 5000);
  const probe = await listenVerificationServer(app((_req, res) => res.end()), port);
  await closeVerificationServer(probe);
}

for (const [scenario, code] of [
  ['success', 0], ['catalog-alias', 0], ['http-failure', 1], ['json-failure', 1],
  ['fetch-failure', 1], ['report-failure', 1], ['cleanup-failure', 1],
]) {
  test(`verification subprocess releases its HTTP server and exits after ${scenario}`, bounded, async () => {
    const { result } = collect(spawn(process.execPath, [fixture, scenario], { stdio: ['ignore', 'pipe', 'pipe'] }));
    const outcome = await result;
    assert.equal(outcome.code, code, outcome.stderr);
    assert.deepEqual(outcome.records.find(item => item.type === 'opening').options, { realApp: true, port: 0 });
    assert.deepEqual(outcome.records.find(item => item.type === 'closed'), { type: 'closed', closeCount: 1, preserved: true });
    assert.ok(outcome.records.filter(item => item.type === 'request').every(item => item.method === 'GET'));
    if (code === 0) {
      const report = outcome.records.find(item => item.type === 'report').value;
      assert.equal(report.products.count, 1);
      assert.equal(report.vehicles.count, 1);
      assert.equal(report.providerAttempts, 0);
    }
    await assertReleased(outcome.records.find(item => item.type === 'listening').port);
  });
}

test('verification rejects development port before inspecting recovery state or loading Mongo config', bounded, async () => {
  await assert.rejects(openVerificationBackend({ port: 5000 }), /must not use the DTH development API port/);
  let attempted = false;
  await assert.rejects(listenVerificationServer({ listen() { attempted = true; } }, 5000), /development API port/);
  assert.equal(attempted, false);
});

test('bind failure leaves the occupied listener intact and no additional verification server running', bounded, async () => {
  const existing = await listenVerificationServer(app((_req, res) => res.end('existing')));
  try {
    const port = existing.address().port;
    await assert.rejects(listenVerificationServer(app((_req, res) => res.end('unexpected')), port), { code: 'EADDRINUSE' });
    const response = await fetch(`http://127.0.0.1:${port}`);
    assert.equal(await response.text(), 'existing');
  } finally { await closeVerificationServer(existing); }
});

test('server cleanup terminates a live streaming connection and tolerates repeated calls', bounded, async t => {
  const server = await listenVerificationServer(app((_req, res) => { res.writeHead(200); res.write('still streaming'); }));
  const port = server.address().port;
  const client = request({ host: '127.0.0.1', port });
  t.after(async () => { client.destroy(); await closeVerificationServer(server); });
  client.on('error', () => {});
  const responsePromise = once(client, 'response');
  client.end();
  const [response] = await responsePromise;
  response.on('error', () => {});
  response.resume();
  const disconnected = new Promise(resolve => response.once('close', resolve));
  await closeVerificationServer(server);
  await disconnected;
  await closeVerificationServer(server);
  await assertReleased(port);
});

for (const scenario of ['ipc-stop', 'ipc-disconnect', 'slow-disconnect', 'ipc-cleanup-failure']) {
  test(`browser fixture backend exits naturally on ${scenario}`, bounded, async t => {
    const child = fork(fixture, [scenario], { execArgv: [], stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    const { result } = collect(child);
    const messages = [];
    child.on('message', message => {
      messages.push(message);
      if (scenario === 'slow-disconnect' && message.type === 'initializing') child.disconnect();
      if (message.type === 'ready') {
        if (scenario === 'ipc-disconnect') child.disconnect();
        else child.send('stats');
      }
      if (message.type === 'stats') {
        assert.equal(message.providerAttempts, 0);
        child.send('stop');
      }
    });
    const outcome = await result;
    assert.equal(outcome.code, scenario === 'ipc-cleanup-failure' ? 1 : 0, outcome.stderr);
    assert.deepEqual(outcome.records.find(item => item.type === 'opening').options, { port: 0 });
    assert.deepEqual(outcome.records.find(item => item.type === 'closed'), { type: 'closed', closeCount: 1, preserved: true });
    if (scenario === 'ipc-stop') assert.equal(messages.find(item => item.type === 'stopped').providerAttempts, 0);
    await assertReleased(outcome.records.find(item => item.type === 'listening').port);
  });
}
