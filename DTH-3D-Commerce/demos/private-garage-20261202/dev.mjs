import { createServer } from 'vite';
import config from './vite.config.mjs';
const server = await createServer(config);
try { await server.listen(); server.printUrls(); }
catch (error) { await server.close(); throw error; }
let closing = false;
async function close() { if (closing) return; closing = true; await server.close(); process.exitCode = 0; }
process.once('SIGINT', close); process.once('SIGTERM', close);
