import {createServer} from 'vite';
import config from './vite.config.mjs';
const server=await createServer(config);
let closing=false;
async function close(){if(closing)return;closing=true;await server.close();}
process.once('SIGINT',()=>close().finally(()=>process.exit()));
process.once('SIGTERM',()=>close().finally(()=>process.exit()));
try{await server.listen();server.printUrls();}catch(error){await close();throw error;}
