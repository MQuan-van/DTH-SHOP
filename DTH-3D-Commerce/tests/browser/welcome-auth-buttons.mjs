/** Actual native auth-submit QA; every API response is an isolated browser fixture. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { createServer as createPortProbe } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import sharp from 'sharp';
import viteConfig from '../../frontend/vite.config.mjs';
import { buildNVXDemoCatalog } from '../../shared/nvx.mjs';
const require = createRequire(import.meta.url);
const bundled = join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || (existsSync(bundled) ? bundled : 'playwright'));
const output = process.env.DTH_AUTH_SUBMIT_EVIDENCE || process.env.DTH_WELCOME_BUTTONS_EVIDENCE;
assert.ok(output, 'Set DTH_AUTH_SUBMIT_EVIDENCE.'); await mkdir(output, { recursive: true });
const desktop = { width: 1440, height: 900 }, mobile = { width: 390, height: 844 };
const catalog = buildNVXDemoCatalog(require('../../shared/catalog.json'));
const user = { id: 'auth-submit-fixture-user', email: 'auth-submit@example.test', role: 'customer', createdAt: '2026-01-01T00:00:00.000Z', garageVehicleIds: [], garageRevision: 0, savedVehicleId: null };
const password = 'isolated-auth-submit-pass-123', rejection = 'Fixture credentials rejected.';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const shell = page => page.locator('.workshop-shell'), welcome = page => shell(page).locator('.workshop-welcome');
const enter = page => welcome(page).getByRole('button', { name: 'Enter workshop', exact: true });
const form = page => shell(page).locator('.workshop-form'), submit = page => form(page).locator('.dth-auth-submit-button');
const mode = (page, register) => shell(page).locator(`[data-workshop-mode="${register ? 'register' : 'signIn'}"]`);
const back = page => shell(page).getByRole('button', { name: 'Back to Welcome', exact: true });
const input = (page, name) => form(page).locator(`[name="${name}"]`);
const capture = (page, name) => page.screenshot({ path: join(output, `${name}.png`) });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
async function fixture(browser, base, options = {}) {
  const context = await browser.newContext({ viewport: options.mobile ? mobile : desktop, deviceScaleFactor: 1, isMobile: Boolean(options.mobile), hasTouch: Boolean(options.mobile), reducedMotion: options.reduced ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
  const state = { session: null, outcome: 'reject', hold: null }, evidence = { errors: [], unexpected: [], blockedWrites: [], authPosts: [], glbs: [] };
  await context.addInitScript(() => { sessionStorage.setItem('dth.ignition.seen.v1', '1'); });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base.origin) return route.abort();
    if (url.pathname.endsWith('.glb')) { evidence.glbs.push(url.pathname); return route.abort(); }
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (request.method() === 'POST' && ['/api/shop/auth/login', '/api/shop/auth/register'].includes(url.pathname)) {
      const body = request.postDataJSON(); evidence.authPosts.push({ pathname: url.pathname, fields: Object.keys(body).sort(), correct: body.email === user.email && body.password === password });
      const outcome = state.outcome, hold = state.hold; await hold?.promise;
      if (outcome === 'success') { state.session = user; return route.fulfill({ status: url.pathname.endsWith('/register') ? 201 : 200, json: { user, csrf: 'auth-submit-fixture-csrf' } }); }
      return route.fulfill({ status: 401, json: { message: rejection } });
    }
    if (request.method() !== 'GET') { evidence.blockedWrites.push(`${request.method()} ${url.pathname}`); return route.fulfill({ status: 403, json: {} }); }
    const responses = { '/api/shop/auth/me': { user: state.session, csrf: 'auth-submit-fixture-csrf' }, '/api/shop/products': { data: catalog.products }, '/api/shop/vehicles': { data: catalog.vehicles }, '/api/shop/ai-assets/models': { data: {} }, '/api/shop/account/orders': { data: [], total: 0, pageSize: 10 }, '/api/shop/account/builds': { data: [] }, '/api/shop/chat/conversations': { data: [] }, '/api/shop/account/garage': { user: state.session, garage: { vehicleIds: [], defaultVehicleId: null, revision: 0 } } };
    if (url.pathname === '/api/shop/chat/events') return route.fulfill({ status: 204 });
    if (responses[url.pathname]) return route.fulfill({ json: responses[url.pathname] });
    evidence.unexpected.push(url.pathname); return route.fulfill({ status: 404, json: {} });
  });
  const page = await context.newPage(); page.setDefaultTimeout(20000); page.on('pageerror', error => evidence.errors.push(error.message));
  return { context, page, state, evidence };
}
async function open(page, base, path = '/') { await page.goto(new URL(path, base).href, { waitUntil: 'domcontentloaded' }); await page.locator('[data-dth-intro-state="complete"]').waitFor({ state: 'attached', timeout: 45000 }); await shell(page).waitFor(); await page.evaluate(() => document.fonts.ready); }
async function settle(page) { let previous = -1, quiet = 0; for (let i = 0; i < 35; i++) { const current = await page.evaluate(() => scrollY); quiet = Math.abs(current - previous) < .5 ? quiet + 1 : 0; if (quiet >= 3) break; previous = current; await wait(80); } await wait(100); }
async function active(page, register) {
  await settle(page); await shell(page).and(page.locator(`[data-phase="auth"][data-mode="${register ? 'register' : 'sign-in'}"]`)).waitFor();
  assert.equal(await form(page).count(), 1); assert.equal(await form(page).getAttribute('aria-label'), register ? 'Create a new account' : 'Sign in');
  assert.equal(await input(page, 'confirmPassword').count(), register ? 1 : 0); assert.equal(await submit(page).count(), 1); assert.equal(await submit(page).getAttribute('type'), 'submit');
  assert.equal(await shell(page).locator('.dth-auth-submit-button').count(), 1); assert.equal(await welcome(page).locator('.dth-auth-submit-button, .dth-welcome-auth-button').count(), 0);
  const anchor = Number(await shell(page).getAttribute(register ? 'data-register-scroll' : 'data-signin-scroll')); assert.ok(Math.abs(await page.evaluate(() => scrollY) - anchor) < 3); return { register, anchor };
}
async function choose(page, register) { await mode(page, register).click(); return active(page, register); }
async function fill(page, register) { await input(page, 'email').fill(user.email); await input(page, 'password').fill(password); if (register) await input(page, 'confirmPassword').fill(password); }
function valid(evidence, posts = false) { for (const key of ['errors', 'unexpected', 'blockedWrites', 'glbs']) assert.deepEqual(evidence[key], [], key); if (!posts) assert.deepEqual(evidence.authPosts, []); }
async function noOverflow(page) { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); }
async function target(page) {
  const b = await submit(page).boundingBox(), f = await form(page).boundingBox(); assert.ok(b.height >= 44 && b.width > f.width * .75); assert.ok(b.x >= 0 && b.x + b.width <= page.viewportSize().width && b.y >= 0 && b.y + b.height <= page.viewportSize().height + 1);
  assert.equal(await submit(page).locator('svg:not([aria-hidden="true"])').count(), 0); return b;
}
async function blue(button, name) {
  const { data, info } = await sharp(await button.screenshot({ path: join(output, `${name}.png`) })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const sample = (x, y) => { const i = (Math.round(y) * info.width + Math.round(x)) * info.channels; return [...data.subarray(i, i + 3)]; };
  const pixels = [[5, info.height / 2], [info.width - 6, info.height / 2], [info.width / 2, 5], [info.width / 2, info.height - 6]].map(([x, y]) => sample(x, y)); assert.ok(pixels.every(([r, g, b]) => b > r + 50 && b > g + 35));
  let colored = 0, total = 0; for (let y = 6; y < info.height - 6; y++) for (let x = 6; x < info.width - 6; x++) { const [r, g, b] = sample(x, y); total++; if (b > r + 50 && b > g + 35) colored++; }
  const share = colored / total; assert.ok(share > .85); return { width: info.width, height: info.height, interiorBlueShare: share, edgePixels: pixels };
}
async function reverse(page) { await page.mouse.move(8, page.viewportSize().height / 2); await page.mouse.wheel(0, -(await page.evaluate(() => scrollY))); await settle(page); assert.ok(await page.evaluate(() => scrollY) < 2); await shell(page).and(page.locator('[data-phase="welcome"]')).waitFor(); await enter(page).waitFor(); }
async function desktopCheck(browser, base) {
  const { context, page, evidence } = await fixture(browser, base);
  try {
    await open(page, base); await page.locator('[data-liquid-ether-ready="true"]').waitFor({ timeout: 60000 }); assert.equal(await welcome(page).locator('.dth-auth-submit-button, .dth-welcome-auth-button').count(), 0); await capture(page, 'welcome-desktop'); const title = await page.locator('.workshop-title').boundingBox();
    await enter(page).click(); const signIn = await active(page, false), signinTarget = await target(page); await capture(page, 'signin-desktop'); await submit(page).hover(); await wait(950); const signinBlue = await blue(submit(page), 'signin-submit-hover'); await capture(page, 'signin-desktop-hover');
    await input(page, 'password').focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); assert.equal(await submit(page).evaluate(node => node === document.activeElement), true);
    const focus = await submit(page).evaluate(node => ({ visible: node.matches(':focus-visible'), outline: getComputedStyle(node).outlineStyle, width: getComputedStyle(node).outlineWidth })); assert.ok(focus.visible && focus.outline !== 'none' && parseFloat(focus.width) >= 2); await capture(page, 'signin-submit-keyboard-focus');
    await submit(page).click(); assert.equal(await input(page, 'email').getAttribute('aria-invalid'), 'true'); assert.equal(evidence.authPosts.length, 0);
    const register = await choose(page, true), registerTarget = await target(page); await capture(page, 'register-desktop'); await submit(page).hover(); await wait(950); const registerBlue = await blue(submit(page), 'register-submit-hover'); await capture(page, 'register-desktop-hover');
    await fill(page, true); await input(page, 'confirmPassword').fill('different-fixture-password'); await submit(page).click(); assert.equal(await input(page, 'confirmPassword').getAttribute('aria-invalid'), 'true'); assert.equal(evidence.authPosts.length, 0);
    await choose(page, false); await choose(page, true); await back(page).click(); await settle(page); await enter(page).click(); await active(page, false); await reverse(page); const reversed = await page.locator('.workshop-title').boundingBox(); assert.ok(Math.abs(title.y - reversed.y) < 3); await capture(page, 'welcome-desktop-reversed'); await noOverflow(page); valid(evidence);
    return { viewport: desktop, placement: 'native submit inside active form; original Welcome Enter', signIn, register, signinTarget, registerTarget, signinBlue, registerBlue, focus, localValidationZeroPosts: true, modeNavigationAndScrollReverse: true };
  } catch (error) { await capture(page, 'failure-desktop'); throw error; } finally { await context.close(); }
}
async function mobileCheck(browser, base) {
  const { context, page, evidence } = await fixture(browser, base, { mobile: true });
  try { await open(page, base); await page.locator('[data-liquid-ether-ready="true"]').waitFor({ timeout: 60000 }); assert.equal(await welcome(page).locator('.dth-auth-submit-button, .dth-welcome-auth-button').count(), 0); await capture(page, 'welcome-mobile-390');
    await enter(page).tap(); await active(page, false); const signinTarget = await target(page); await capture(page, 'signin-mobile-390'); await submit(page).tap(); assert.equal(await input(page, 'email').getAttribute('aria-invalid'), 'true');
    await mode(page, true).tap(); await active(page, true); const registerTarget = await target(page); await capture(page, 'register-mobile-390'); await submit(page).tap(); assert.equal(evidence.authPosts.length, 0); await back(page).tap(); await settle(page); await noOverflow(page); valid(evidence); return { viewport: mobile, emulatedTouch: true, signinTarget, registerTarget, noOverflow: true, invalidTapPosts: 0 };
  } catch (error) { await capture(page, 'failure-mobile'); throw error; } finally { await context.close(); }
}
async function reducedCheck(browser, base) {
  const { context, page, evidence } = await fixture(browser, base, { reduced: true });
  try { await open(page, base); await enter(page).click(); await active(page, false); const results = [];
    for (const register of [false, true]) { await choose(page, register); const css = await submit(page).evaluate(node => [node, ...node.querySelectorAll('*')].map(child => ({ duration: getComputedStyle(child).transitionDuration, animations: child.getAnimations().filter(animation => animation.playState === 'running').length }))); assert.ok(css.every(item => item.duration.split(',').every(value => parseFloat(value) <= .001) && item.animations === 0)); await submit(page).hover(); await wait(80); const coverage = await blue(submit(page), register ? 'register-reduced-hover' : 'signin-reduced-hover'); await capture(page, register ? 'register-reduced-motion' : 'signin-reduced-motion'); results.push({ register, css, coverage }); }
    await noOverflow(page); valid(evidence); return results;
  } catch (error) { await capture(page, 'failure-reduced'); throw error; } finally { await context.close(); }
}
async function requestCheck(browser, base) {
  const results = [];
  for (const register of [false, true]) { const { context, page, state, evidence } = await fixture(browser, base, { reduced: true });
    try { await open(page, base, '/login?return=%2Faccount%3Fview%3Dorders'); await active(page, false); if (register) await choose(page, true);
      await submit(page).click(); assert.equal(await input(page, 'email').getAttribute('aria-invalid'), 'true'); await input(page, 'email').fill(user.email); await input(page, 'password').fill('short'); await submit(page).click(); assert.equal(await input(page, 'password').getAttribute('aria-invalid'), 'true'); assert.equal(evidence.authPosts.length, 0); await fill(page, register);
      if (register) { await input(page, 'confirmPassword').fill('different-fixture-password'); await submit(page).click(); assert.equal(await input(page, 'confirmPassword').getAttribute('aria-invalid'), 'true'); assert.equal(evidence.authPosts.length, 0); await input(page, 'confirmPassword').fill(password); }
      const attempts = [];
      for (const activation of ['click', 'Enter']) { state.hold = deferred(); const count = evidence.authPosts.length;
        if (activation === 'click') await submit(page).click(); else await input(page, register ? 'confirmPassword' : 'password').press('Enter');
        await form(page).and(page.locator('[aria-busy="true"]')).waitFor(); await page.waitForFunction(() => document.querySelector('.workshop-form .dth-auth-submit-button')?.disabled); assert.equal(await submit(page).getAttribute('aria-busy'), 'true'); assert.equal(await submit(page).innerText(), register ? 'Creating account…' : 'Signing in…'); assert.equal(evidence.authPosts.length, count + 1);
        const b = await submit(page).boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.keyboard.press('Enter'); await form(page).evaluate(node => { node.requestSubmit(); node.requestSubmit(); }); await wait(300); assert.equal(evidence.authPosts.length, count + 1); await capture(page, `${register ? 'register' : 'signin'}-loading-${activation.toLowerCase()}`);
        state.hold.resolve(); state.hold = null; await form(page).getByRole('alert').filter({ hasText: rejection }).waitFor(); assert.equal(await submit(page).isEnabled(), true); assert.ok([null, 'false'].includes(await submit(page).getAttribute('aria-busy'))); assert.equal(await input(page, 'password').inputValue(), password); assert.equal(evidence.authPosts.length, count + 1); assert.equal(new URL(page.url()).pathname, '/login');
        const post = evidence.authPosts.at(-1); assert.equal(post.pathname, `/api/shop/auth/${register ? 'register' : 'login'}`); assert.deepEqual(post.fields, ['email', 'password']); assert.equal(post.correct, true); attempts.push({ activation, isolatedPosts: 1, busyLabelAndDisabled: true, duplicatesBlocked: true, rejectedAndReenabled: true, payloadFields: post.fields });
      }
      await capture(page, register ? 'register-rejected' : 'signin-rejected'); valid(evidence, true); results.push({ register, validationPosts: 0, totalIsolatedAuthPosts: evidence.authPosts.length, attempts });
    } catch (error) { state.hold?.resolve(); await capture(page, register ? 'failure-register-requests' : 'failure-signin-requests'); throw error; } finally { state.hold?.resolve(); await context.close(); }
  }
  return results;
}
async function successCheck(browser, base) {
  const results = [];
  for (const register of [false, true]) { const { context, page, state, evidence } = await fixture(browser, base, { reduced: true });
    try { state.outcome = 'success'; await open(page, base, '/login?return=%2Faccount%3Fview%3Dorders'); await active(page, false); if (register) await choose(page, true); await fill(page, register); if (register) await input(page, 'confirmPassword').press('Enter'); else await submit(page).click();
      await page.waitForURL(url => url.pathname === '/account' && url.searchParams.get('view') === 'orders'); assert.equal(evidence.authPosts.length, 1); assert.equal(state.session.id, user.id); valid(evidence, true); results.push({ register, activation: register ? 'Enter' : 'click', fixtureSuccess: true, destination: '/account?view=orders', isolatedAuthPosts: 1, productionAuthentication: 'NOT RUN' });
    } catch (error) { await capture(page, register ? 'failure-register-success' : 'failure-signin-success'); throw error; } finally { await context.close(); }
  }
  return results;
}
async function statesCheck(browser, base) {
  const { context, page, evidence } = await fixture(browser, base);
  const read = () => submit(page).evaluate(node => { const css = n => getComputedStyle(n), root = css(node), text = css(node.querySelector('.dth-auth-submit-button__text')), circle = css(node.querySelector('.dth-auth-submit-button__circle')), out = css(node.querySelector('.dth-auth-submit-button__arrow--out')), incoming = css(node.querySelector('.dth-auth-submit-button__arrow--in')), c = node.querySelector('.dth-auth-submit-button__circle').getBoundingClientRect(); return { radius: parseFloat(root.borderTopLeftRadius), textX: new DOMMatrixReadOnly(text.transform).m41, arrowOut: parseFloat(out.right), arrowIn: parseFloat(incoming.left), clientWidth: node.clientWidth, width: node.offsetWidth, height: node.offsetHeight, circle: { width: c.width, height: c.height, opacity: parseFloat(circle.opacity) }, scale: parseFloat(root.scale) || 1, transitions: Object.fromEntries(Object.entries({ root, text, circle, out, incoming }).map(([name, s]) => [name, { duration: s.transitionDuration, easing: s.transitionTimingFunction }])) }; });
  const near = (a, b, label, tolerance = .1) => assert.ok(Math.abs(a - b) <= tolerance, `${label}: ${a} vs ${b}`);
  try { await open(page, base); await enter(page).click(); await active(page, false); const results = [];
    for (const register of [false, true]) { await choose(page, register); await page.mouse.move(8, 300); await wait(950); const normal = await read(); near(normal.radius, 100, 'Normal radius'); near(normal.textX, -12, 'Normal text'); near(normal.arrowOut, 16, 'Normal outgoing arrow'); near(normal.arrowIn, normal.clientWidth * -.25, 'Normal incoming arrow', .5); near(normal.circle.width, 20, 'Normal circle width'); near(normal.circle.height, 20, 'Normal circle height'); near(normal.circle.opacity, 0, 'Normal opacity');
      for (const [name, s] of Object.entries(normal.transitions)) { assert.ok(s.duration.split(',').every(value => Math.abs(parseFloat(value) - (name === 'root' ? .6 : .8)) < .001)); assert.ok(s.easing.replaceAll(' ', '').split('cubic-bezier').filter(Boolean).every(value => /^\(0\.23,1,0\.32,1\),?$/.test(value))); }
      await submit(page).hover(); await wait(950); const hover = await read(); near(hover.radius, 12, 'Hover radius'); near(hover.textX, 12, 'Hover text'); near(hover.arrowOut, hover.clientWidth * -.25, 'Hover outgoing arrow', .5); near(hover.arrowIn, 16, 'Hover incoming arrow'); near(hover.circle.width, hover.circle.height, 'Circle square', .5); assert.ok(hover.circle.width >= Math.hypot(hover.width, hover.height)); const coverage = await blue(submit(page), register ? 'register-state-hover' : 'signin-state-hover');
      await page.mouse.down(); await wait(950); const pressed = await read(); near(pressed.scale, .95, 'Pressed scale', .002); await capture(page, register ? 'register-submit-pressed' : 'signin-submit-pressed'); await page.mouse.move(8, 300); await page.mouse.up(); await wait(950); assert.equal(evidence.authPosts.length, 0); results.push({ register, normal, hover, pressed, coverage });
    }
    valid(evidence); return results;
  } catch (error) { await page.mouse.up(); await capture(page, 'failure-states'); throw error; } finally { await context.close(); }
}
process.env.VITE_STORE_MODE = 'api'; process.env.VITE_SHOP_API_URL = '/api/shop';
const probe = createPortProbe(); await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve)); const port = probe.address().port; await new Promise(resolve => probe.close(resolve));
const vite = await createServer({ ...viteConfig, root: fileURLToPath(new URL('../../frontend/', import.meta.url)), configFile: false, envFile: false, cacheDir: join(output, '.vite'), server: { ...viteConfig.server, host: '127.0.0.1', port, strictPort: true, hmr: false, proxy: {} } });
const selected = new Set(process.argv.slice(2)); let browser;
try { await vite.listen(); const base = new URL(vite.resolvedUrls.local[0]); browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const results = selected.size ? await readFile(join(output, 'results.json'), 'utf8').then(JSON.parse).catch(() => ({})) : {};
  for (const [name, check] of Object.entries({ desktop: desktopCheck, mobile: mobileCheck, reduced: reducedCheck, requests: requestCheck, success: successCheck, states: statesCheck })) { if (selected.size && !selected.has(`--${name}`)) continue; results[name] = await check(browser, base); await writeFile(join(output, 'results.json'), JSON.stringify(results, null, 2)); console.log(`PASS ${name}`); }
  const files = ['frontend/src/experience/workshop/WorkshopShell.jsx', 'frontend/src/experience/workshop/workshop.css', 'frontend/src/experience/workshop/AuthSubmitButton.jsx', 'frontend/src/experience/workshop/auth-submit-button.css', 'frontend/src/experience/access181/AccessScreen181.jsx'];
  const hashes = Object.fromEntries(await Promise.all(files.map(async file => [file, createHash('sha256').update(await readFile(file)).digest('hex')]))); await writeFile(join(output, 'source-hashes.json'), JSON.stringify(hashes, null, 2));
  await writeFile(join(output, 'browser-qa.md'), '# Native auth-submit browser QA\n\nActual React application; Chrome/SwiftShader, isolated OS-assigned Vite ports and intercepted in-memory API responses. No production backend/database requests. Desktop1440×900, emulated-touch390×844 and reduced motion. See results.json for per-check evidence. Every auth POST is fulfilled by the fixture; success navigation is not production authentication proof. No physical phone/trackpad, GLB rendering or GPU FPS claim. Browser/Vite close in finally.\n');
} finally { try { await browser?.close(); } finally { await vite.close(); } }

