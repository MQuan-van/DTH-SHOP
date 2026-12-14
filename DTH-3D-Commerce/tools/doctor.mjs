import { spawnSync } from 'node:child_process';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { startupFailure } from '../backend/commerce/startup.mjs';
import { backendEnv, distDir, frontendEnvSummary, readJson, root, localJson } from './lib/release-config.mjs';
import { inventory } from './release-assets.mjs';

function mongoTarget(uri) {
  if (typeof uri !== 'string' || !/^mongodb(?:\+srv)?:\/\//i.test(uri)) return 'unknown';
  const connectionHosts = uri.replace(/^mongodb(?:\+srv)?:\/\//i, '').split('?')[0].split('@').at(-1).split('/')[0];
  if (/\.mongodb\.net(?::\d+)?(?:,|$)/i.test(connectionHosts)) return 'Atlas';
  if (connectionHosts.split(',').every(host => /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host))) return 'local';
  return 'remote';
}

async function ping() {
  let stage = 'config';
  try {
    const { mongoUri } = await import('../backend/commerce/config.mjs');
    const { withMongoClient } = await import('./lib/probe-mongo.mjs');
    stage = 'connect';
    await withMongoClient(mongoUri, async client => {
      stage = 'ping';
      const result = await client.db().command({ ping: 1 }, { signal: AbortSignal.timeout(3000) });
      if (result.ok !== 1) throw new Error();
    });
    console.log('PASS MongoDB connect/ping (application driver).');
  } catch (error) {
    const diagnosis = stage === 'config' ? 'Check the backend environment and MONGO_DNS_SERVERS.' :
      startupFailure(error, 'MongoDB connection');
    console.log('FAIL MongoDB ' + stage + '. ' + diagnosis);
    process.exitCode = 1;
  }
}

function validOrigins(raw, production) {
  const entries = (raw || '').split(',').map(value => value.trim()).filter(Boolean);
  return (!production || entries.length > 0) && entries.every(value => {
    try {
      const url = new URL(value);
      return url.origin === value && (url.protocol === 'https:' || (!production && url.protocol === 'http:'));
    } catch { return false; }
  });
}

async function dependencies() {
  const manifest = await readJson(join(root, 'package.json'));
  const lock = await readJson(join(root, 'package-lock.json'));
  const [major, minor] = process.versions.node.split('.').map(Number);
  const nodeOk = (major === 22 && minor >= 12) || major === 24;
  const npm = /^npm\/(\d+\.\d+\.\d+)(?:\s|$)/.exec(process.env.npm_config_user_agent || '')?.[1];
  const npmOk = npm && Number(npm.split('.')[0]) >= 7 && lock.lockfileVersion === 3;
  const problems = [];
  if (manifest.engines.node !== lock.packages['']?.engines?.node) problems.push('root engines/lock mismatch');
  for (const workspace of ['frontend', 'backend']) {
    const pkg = await readJson(join(root, workspace, 'package.json'));
    const locked = lock.packages[workspace];
    if (!manifest.workspaces.includes(workspace) || !locked || locked.name !== pkg.name) {
      problems.push(workspace + ' workspace/lock mismatch');
      continue;
    }
    for (const field of ['dependencies', 'devDependencies']) {
      const declared = Object.entries(pkg[field] || {});
      if (declared.length !== Object.keys(locked[field] || {}).length) problems.push(workspace + '/' + field + ' lock mismatch');
      for (const [name, range] of declared) {
        if (locked[field]?.[name] !== range) problems.push(workspace + '/' + name + ' lock mismatch');
        const installed = (await Promise.all([workspace + '/node_modules/' + name, 'node_modules/' + name].map(async key => {
          const data = await readJson(join(root, key, 'package.json')).catch(() => null);
          return data && { package: data, lock: lock.packages[key] };
        }))).find(Boolean);
        if (!installed || installed.package.version !== installed.lock?.version) problems.push(workspace + '/' + name + ' missing or version mismatch');
      }
    }
  }
  return { nodeOk, npmOk, npm, problems };
}

async function doctor() {
  const report = (ok, message) => {
    console.log((ok ? 'PASS ' : 'FAIL ') + message);
    if (!ok) process.exitCode = 1;
  };
  const checks = await dependencies();
  report(checks.nodeOk, 'Node ' + process.versions.node + ' · requires Node 22.12+ (22.x) or 24.x.');
  report(checks.npmOk, 'npm ' + (checks.npm || 'unknown') + ' · run via npm run doctor with npm 7+ to read lockfile v3.');
  report(!checks.problems.length, 'Workspace dependencies. ' + (checks.problems.length ? 'Run npm ci: ' + checks.problems.join(', ') : 'Direct versions match lock.'));
  const env = await backendEnv();
  const production = env.NODE_ENV === 'production';

  const target = mongoTarget(env.MONGO_URI || 'mongodb://127.0.0.1:27017/dth_3d_commerce');
  const mongoConfigOk = target !== 'unknown' && (!production || !!env.MONGO_URI?.trim());
  report(mongoConfigOk, 'MongoDB target: ' + target + '. Production needs explicit MONGO_URI.');
  report(validOrigins(env.SHOP_ORIGINS, production), 'SHOP_ORIGINS · production needs exact HTTPS origins.');
  report(!env.TRUST_PROXY || ['0', '1'].includes(env.TRUST_PROXY), 'TRUST_PROXY · unset/0, or 1 for exactly one trusted hop.');
  report(!env.MESHY_API_BASE || env.MESHY_API_BASE === 'https://api.meshy.ai', 'Optional Meshy API base.');
  const strictTls = env.NODE_TLS_REJECT_UNAUTHORIZED !== '0';
  report(strictTls, strictTls ? 'TLS verification remains enabled.' : 'Remove NODE_TLS_REJECT_UNAUTHORIZED=0.');
  const result = await localJson('/api/shop/health', env);
  report(result.ok && result.data?.success === true, 'API listener/liveness' + (result.ok ? '.' : ' (' + result.reason + '). Check HOST/PORT and start the backend.'));
  report(await access(join(distDir, 'index.html')).then(() => true, () => false), 'Frontend build index · run npm run build.');
  const frontend = await frontendEnvSummary().catch(() => null);
  report(frontend && !frontend.secretLike && frontend.mode !== 'invalid' && frontend.sameOrigin,
    frontend?.secretLike ? 'Frontend environment may expose a secret through VITE_*. Move it to backend configuration.' :
      'Frontend environment · valid store mode and same-origin /api/shop required for this release.');
  const assets = await inventory({ env }).catch(() => null);
  report(assets?.failed.length === 0, assets ? 'Assets: ' + assets.files.length + ' entries, ' + assets.failed.length +
    ' required issues. Use npm run release:assets.' : 'Assets could not be inspected. Use npm run release:assets.');
  if (process.argv.includes('--offline')) {
    console.log('NOT RUN MongoDB connect/ping (offline requested).');
    return;
  }
  if (!mongoConfigOk || !strictTls) {
    console.log('BLOCKED MongoDB connect/ping (invalid or unsafe configuration).');
    return;
  }
  const child = spawnSync(process.execPath, [join(root, 'tools', 'doctor.mjs'), '--mongo-worker'], {
    cwd: root, timeout: 18000, encoding: 'utf8', windowsHide: true,
  });
  if (child.stdout) process.stdout.write(child.stdout);
  if (child.status !== 0) {
    if (!child.stdout) console.log(child.error?.code === 'ETIMEDOUT' ? 'FAIL MongoDB diagnostic timed out.' : 'FAIL MongoDB diagnostic could not run.');
    process.exitCode = 1;
  }
}

(process.argv.includes('--mongo-worker') ? ping() : doctor()).catch(() => {
  console.error('FAIL Project Doctor could not load its environment or dependency metadata.');
  process.exitCode = 1;
});
