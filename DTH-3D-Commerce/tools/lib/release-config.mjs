import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const publicDir = join(root, 'frontend', 'public');
export const distDir = join(root, 'frontend', 'dist');
export const readJson = async file => JSON.parse(await readFile(file, 'utf8'));

export async function backendEnv() {
  const { default: dotenv } = await import('dotenv');
  const contents = await readFile(join(root, 'backend', '.env')).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  return { ...dotenv.parse(contents), ...process.env };
}

export async function frontendEnvSummary() {
  const { loadEnv } = await import('vite');
  const env = loadEnv('production', join(root, 'frontend'));
  const secretLike = Object.entries(env).some(([name, value]) =>
    /(?:KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|MONGO_URI)$/i.test(name) || /mongodb(?:\+srv)?:\/\//i.test(value));
  const mode = env.VITE_STORE_MODE || 'preview';
  return {
    secretLike,
    mode: ['api', 'preview', 'flow'].includes(mode) ? mode : 'invalid',
    sameOrigin: (env.VITE_SHOP_API_URL || '/api/shop').replace(/\/$/, '') === '/api/shop',
  };
}

export function runtimeDirs(env) {
  function directory(key, fallback) {
    const configured = env[key];
    return configured ? resolve(root, 'backend', configured) : join(root, 'data', 'ai-assets', fallback);
  }
  return { inbox: directory('AI_ASSET_INBOX', 'inbox'), output: directory('AI_ASSET_OUTPUT', 'generated') };
}

export function localApi(env) {
  const port = Number(env.PORT || 5000);
  const host = env.HOST || '127.0.0.1';
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  if (['localhost', '0.0.0.0', '127.0.0.1'].includes(host)) return new URL('http://127.0.0.1:' + port);
  if (['::', '::1'].includes(host)) return new URL('http://[::1]:' + port);
  return null;
}

export async function localJson(endpoint, env) {
  const base = localApi(env);
  if (!base) return { ok: false, reason: 'LOCAL_BIND_REQUIRED' };
  let response;
  try {
    response = await fetch(new URL(endpoint, base), { redirect: 'error', signal: AbortSignal.timeout(3000) });
    if (!response.ok || !/^application\/json\b/i.test(response.headers.get('content-type') || '')) {
      return { ok: false, reason: 'HTTP_' + response.status };
    }
    const reader = response.body.getReader();
    try {
      const chunks = [];
      let bytes = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.length;
        if (bytes > 4 * 1024 * 1024) { await reader.cancel(); return { ok: false, reason: 'RESPONSE_LIMIT' }; }
        chunks.push(value);
      }
      return { ok: true, data: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
    } finally {
      reader.releaseLock();
    }
  } catch (error) {
    const code = error.cause?.code;
    return { ok: false, reason: ['ECONNREFUSED', 'ECONNRESET'].includes(code) ? code : 'REQUEST_FAILED' };
  } finally {
    if (response?.body && !response.body.locked) await response.body.cancel().catch(() => {});
  }
}
