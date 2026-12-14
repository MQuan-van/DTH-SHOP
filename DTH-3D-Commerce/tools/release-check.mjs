import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { frontendEnvSummary, root } from './lib/release-config.mjs';

const args = process.argv.slice(2);
if (args.some(arg => !['--browser', '--https'].includes(arg))) {
  console.error('Usage: npm run release:check -- [--browser] [--https]');
  process.exit(1);
}
const browser = args.includes('--browser');
const https = args.includes('--https');
const publicEnv = await frontendEnvSummary().catch(() => null);
if (!publicEnv || publicEnv.secretLike) {
  console.error('FAIL Frontend environment. Install locked dependencies and remove secret-like VITE_* values before building.');
  process.exit(1);
}
const buildEnv = { ...process.env, VITE_STORE_MODE: 'api', VITE_SHOP_API_URL: '/api/shop' };
const testEnv = {
  ...buildEnv, DTH_CUSTOMER_JOURNEY250A_LOCAL_TEST: '1', DTH_RELEASE_BUILD_TEST: '1',
  DTH_CUSTOMER_JOURNEY250A_BROWSER: browser ? '1' : '0', DTH_RELEASE_HTTPS_TEST: https ? '1' : '0',
  DTH_CUSTOMER_JOURNEY250A_SCREENSHOTS: process.env.DTH_CUSTOMER_JOURNEY250A_SCREENSHOTS ||
    join(root, 'test-results', 'step25-1-journey'),
};

function run(label, args, env = buildEnv) {
  console.log('\n== ' + label + ' ==');
  const result = spawnSync(process.execPath, args, { cwd: root, env, stdio: 'inherit', windowsHide: true });
  if (result.status !== 0) {
    console.error('FAIL ' + label + '. Fix the failed requirement and rerun this command.');
    process.exit(result.status || 1);
  }
}

run('Check static bundle assets before building', ['tools/release-assets.mjs', '--bundle']);
run('Premium source regressions and same-origin API frontend build', ['tools/verify-premium24.mjs']);
run('Focused commerce, startup, assembly and asset regressions', ['--test',
  ...['backend-startup', 'release-readiness251', 'saved-builds236', 'saved-builds236.backend', 'build-saved-load236',
    'product-build-244a', 'build-transfer237', 'cart-quote.route', 'cart-quote.order', 'build-configuration235',
    'assembly-contract234b', 'assembly-lifecycle234b', 'mount-calibration242', 'ai-assets-20',
    'ai-assets-download', 'ai-assets-publication', 'ai-asset-preview', 'web-glb250b']
    .map(name => 'tests/' + name + '.test.mjs'),
]);
run('Check built asset bytes against the source inventory', ['tools/release-assets.mjs', '--bundle', '--build']);
run('Compiled release through Express and private loopback MongoDB', ['--test', 'tests/customer-journey250a.mongo.test.mjs'], testEnv);
if (!browser) console.log('NOT RUN Browser journey and live GLB rendering. Add --browser.');
if (!https) console.log('NOT RUN Production-like HTTPS auth. Add --https with local fixture cert/key.');
console.log('PASS Required isolated release checks. Live Atlas, hosting, and deployment require separate verification.');
