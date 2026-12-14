import dns from 'node:dns';
import { isIP } from 'node:net';

// Explicit opt-in, applied before Atlas SRV/TXT resolution. Never changes OS DNS.
export function configureMongoDns(uri, setting, setServers = servers => dns.setServers(servers)) {
  if (!String(uri).startsWith('mongodb+srv://') || !setting?.trim()) return false;
  const servers = [...new Set(setting.split(',').map(value => value.trim()))];
  if (servers.some(value => !isIP(value))) {
    throw new Error('MONGO_DNS_SERVERS must contain only comma-separated DNS IP addresses.');
  }
  setServers(servers);
  return true;
}

const dnsCodes = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ENODATA', 'ESERVFAIL', 'EREFUSED']);
const certificateCodes = new Set([
  'CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID', 'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'ERR_TLS_CERT_ALTNAME_INVALID',
]);
const socketCodes = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENETUNREACH', 'EHOSTUNREACH']);
const tlsCodes = new Set(['ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR', 'ERR_SSL_SSLV3_ALERT_HANDSHAKE_FAILURE', 'ERR_SSL_WRONG_VERSION_NUMBER']);

function mongoCauses(error) {
  const causes = [];
  function collect(cause) {
    for (let depth = 0; cause && depth < 4 && !causes.includes(cause); depth++, cause = cause.cause) {
      causes.push(cause);
    }
  }
  collect(error);
  const servers = error?.reason?.servers;
  if (servers instanceof Map) {
    let remaining = 8;
    for (const server of servers.values()) {
      collect(server?.error);
      if (--remaining === 0) break;
    }
  }
  return causes;
}

// Log a stage/code and an actionable hint, never raw URI-bearing errors/stacks.
export function startupFailure(error, stage = 'startup') {
  const name = /^[A-Za-z][A-Za-z0-9]*$/.test(error?.name || '') ? error.name : 'Error';
  const phase = ['MongoDB connection', 'collection/index initialization', 'application initialization', 'HTTP listen'].includes(stage) ? stage : 'startup';
  const causes = phase === 'MongoDB connection' ? mongoCauses(error) : [error];
  const codeOf = cause => String(cause?.code ?? '');
  const causeCode = causes.map(codeOf).find(value => value === '18' || dnsCodes.has(value) ||
    certificateCodes.has(value) || socketCodes.has(value) || tlsCodes.has(value));
  const code = causeCode || (/^[A-Za-z0-9_]+$/.test(codeOf(error)) ? codeOf(error) : '');
  const dnsFailure = causes.some(cause => /^query(?:Srv|Txt)\b/.test(String(cause?.syscall || cause?.message || '')));
  const tlsFailure = tlsCodes.has(code) || causes.some(cause =>
    /before secure TLS connection was established|SSL routines|TLS handshake/i.test(String(cause?.message || '')));
  let hint = 'Check the environment settings for this startup stage.';
  if (dnsFailure) hint = 'Atlas DNS SRV/TXT lookup failed. Check system DNS or configure MONGO_DNS_SERVERS in backend/.env.';
  else if (code === 'EADDRINUSE') hint = 'The backend port is already in use. Reuse the running API or stop its terminal before starting another.';
  else if (code === '18' || causes.some(cause => cause?.codeName === 'AuthenticationFailed')) hint = 'MongoDB authentication failed. Check the Atlas database user/password and URI encoding.';
  else if (code === '85' || code === '86') hint = 'MongoDB index definitions conflict. Review the existing indexes; do not delete data to work around this error.';
  else if (dnsCodes.has(code)) hint = 'The MongoDB hostname could not be resolved. Check your DNS and the configured hostname.';
  else if (certificateCodes.has(code)) hint = 'MongoDB TLS certificate verification failed. Check the system clock and certificate trust.';
  else if (tlsFailure) hint = 'MongoDB TLS handshake failed. Check the connection to the cluster from this network.';
  else if (code === 'ECONNREFUSED') hint = 'The configured service refused the connection. Check the MongoDB host and port.';
  else if (code === 'ECONNRESET') hint = 'The MongoDB connection was reset. Check the network or VPN path to the cluster.';
  else if (socketCodes.has(code)) hint = 'The MongoDB network path is unreachable or timed out. Check access to the cluster host and port.';
  else if (['MongoNetworkError', 'MongoNetworkTimeoutError', 'MongoServerSelectionError', 'MongooseServerSelectionError'].includes(name)) {
    hint = 'MongoDB is unreachable. Check Atlas IP Access List, network/TLS and cluster availability.';
  } else if (error?.message === 'Production requires explicit SHOP_ORIGINS.') hint = error.message;
  return `Startup failed during ${phase} (${name}${code ? `, ${code}` : ''}). ${hint}`;
}
