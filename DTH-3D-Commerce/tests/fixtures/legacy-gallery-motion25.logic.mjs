/** RETIRED model-intro fixture: preserved for historical math regression only.
 * Not imported by the application; active entry uses statement-intro25.logic.mjs.
 * Pure scroll choreography in display coordinates, never mount coordinates.
 * The renderer owns the original assets. Scale is a target measured radius.
 * A single external scroll controller owns smoothing; this module has no clock.
 */
export const GALLERY_STATEMENT25 = 'This project is a chance to learn, experiment and push my limits.';
export const GALLERY_WORDS25 = Object.freeze(GALLERY_STATEMENT25.split(' '));
export const GALLERY_MODELS25 = Object.freeze([
  Object.freeze({ id: 'profender', modelUrl: '/models/ai-products/757e9e8c-96bb-4f0e-b2bd-6e87956cb80c.glb' }),
  Object.freeze({ id: 'x1r-gtr', modelUrl: '/models/ai-products/40762c2a-50bd-4514-a523-1ff523c9a9f0.glb' }),
  Object.freeze({ id: 'x1r-red', modelUrl: '/models/ai-products/587efa2d-8287-4fa2-aba4-9f075c521277.glb' }),
  Object.freeze({ id: 'ohlins', modelUrl: '/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb' }),
]);
// Identity only: Ohlins is an ordinary fourth introduction, not a hero gate.
export const GALLERY_TTX25 = GALLERY_MODELS25[3];
export const GALLERY_MOTION25 = Object.freeze({
  scrubSeconds: .18,
  baseScrollScreens: 9,
  arrivalStretch: 2, departureStretch: 2, orbitStretch: 1.5, exitStretch: 2,
  introductionEnd: .48, singleIntroductionEnd: .32,
  arrivalFraction: .32, centerHoldFraction: .16, modelSpacing: .84,
  textDelay: 0, textWordStagger: .011, textWordDuration: .059,
  readHold: .06, orbitDuration: .15, orbitRadians: Math.PI * 1.25,
  exitDuration: .16, exitTravelFraction: .88, exitRadians: Math.PI * .6,
  exitExpansion: 7, entryOutsideMargin: .3,
  settleDuration: .16, settleShrinkFraction: .4,
  exitClearFraction: .9, exitOutsideMargin: .05,
  statementFadeDuration: .06, studioDuration: .09,
  desktopOrbitX: 4.1, desktopOrbitY: 1.9, desktopOrbitZ: 1.4,
  desktopHeroRadius: 1.4, desktopPartRadius: .55,
  mobileOrbitX: 1.27, mobileOrbitY: 2.05, mobileOrbitZ: 1,
  mobileHeroRadius: .95, mobilePartRadius: .18,
});

const clamp = value => Math.max(0, Math.min(1, value));
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((value, index) => lerp(value, b[index], t));
const ease = value => { const t = clamp(value); return t * t * t * (t * (t * 6 - 15) + 10); };
const gentleArrival = value => Math.sin(clamp(value) * Math.PI / 2);
const gentleTravel = value => (1 - Math.cos(clamp(value) * Math.PI)) / 2;
const segment = (p, [start, end]) => clamp((p - start) / (end - start));
const canonicalAsset25 = value => typeof value === 'string'
  ? /^(\/models\/ai-products\/[a-zA-Z0-9_-]+\.glb)(?:\?v=[a-fA-F0-9]{64})?$/.exec(value)?.[1] || '' : '';
const validCount = count => Number.isSafeInteger(count) && count >= 1 && count <= 8;

export function validateGalleryMotionConfig25(config = GALLERY_MOTION25) {
  const positive = ['scrubSeconds', 'baseScrollScreens', 'arrivalStretch', 'departureStretch', 'orbitStretch', 'exitStretch',
    'introductionEnd', 'singleIntroductionEnd', 'arrivalFraction', 'centerHoldFraction', 'modelSpacing',
    'textWordStagger', 'textWordDuration', 'readHold', 'orbitDuration', 'orbitRadians', 'exitDuration', 'exitTravelFraction', 'exitRadians', 'exitExpansion', 'entryOutsideMargin', 'statementFadeDuration',
    'settleDuration', 'settleShrinkFraction', 'exitClearFraction', 'exitOutsideMargin', 'studioDuration',
    'desktopOrbitX', 'desktopOrbitY', 'desktopOrbitZ', 'desktopHeroRadius', 'desktopPartRadius',
    'mobileOrbitX', 'mobileOrbitY', 'mobileOrbitZ', 'mobileHeroRadius', 'mobilePartRadius'];
  if (!config || !positive.every(key => Number.isFinite(config[key]) && config[key] > 0)
    || !Number.isFinite(config.textDelay) || config.textDelay < 0
    || config.arrivalFraction + config.centerHoldFraction >= 1 || config.modelSpacing > 1
    || config.modelSpacing < config.arrivalFraction + config.centerHoldFraction
    || config.exitTravelFraction > 1 || config.settleShrinkFraction >= 1 || config.exitClearFraction >= 1
    || config.introductionEnd >= 1 || config.singleIntroductionEnd >= 1) {
    throw new TypeError('Invalid gallery motion configuration.');
  }
  return config;
}

function introductionWindow25(index, count, config) {
  const baseEnd = count === 1 ? config.singleIntroductionEnd : config.introductionEnd;
  const baseSlot = baseEnd / (1 + (count - 1) * config.modelSpacing), centralCount = Math.ceil(count / 2);
  const arrival = baseSlot * config.arrivalFraction * config.arrivalStretch;
  const hold = baseSlot * config.centerHoldFraction;
  const departure = baseSlot * (1 - config.arrivalFraction - config.centerHoldFraction) * config.departureStretch;
  const centralStep = arrival + hold + departure * config.modelSpacing;
  const central = index < centralCount;
  const start = central ? index * centralStep : centralCount * centralStep + (index - centralCount) * arrival * config.modelSpacing;
  const arrivalEnd = start + arrival, holdEnd = central ? arrivalEnd + hold : arrivalEnd;
  const departureEnd = central ? holdEnd + departure : holdEnd;
  const end = central ? departureEnd + config.settleDuration : arrivalEnd;
  return { index, central, start, end, vacated: departureEnd,
    arrival: [start, arrivalEnd], hold: [arrivalEnd, holdEnd], departure: [holdEnd, departureEnd], settle: [departureEnd, end] };
}

/** Midpoint derives from the actual ordinal that has vacated the centre. */
export function galleryMotionSchedule25(count, config = GALLERY_MOTION25) {
  validateGalleryMotionConfig25(config);
  if (!validCount(count)) throw new TypeError('Invalid gallery model count.');
  const introductions = Array.from({ length: count }, (_, index) => introductionWindow25(index, count, config));
  const midpointOrdinal = Math.ceil(count / 2), statementStart = introductions[midpointOrdinal - 1].vacated + config.textDelay;
  const statementEnd = statementStart + config.textWordStagger * (GALLERY_WORDS25.length - 1) + config.textWordDuration;
  const introductionEnd = Math.max(...introductions.map(window => window.end)), readStart = Math.max(introductionEnd, statementEnd);
  const orbitStart = readStart + config.readHold, orbitEnd = orbitStart + config.orbitDuration * config.orbitStretch;
  const arrivalUnits = introductions[0].arrival[1] - introductions[0].arrival[0];
  const exitFlight = Math.max(config.exitDuration / count * config.exitTravelFraction * config.exitStretch, arrivalUnits);
  const exitEnd = orbitEnd + count * exitFlight / config.exitTravelFraction, fadeEnd = exitEnd + config.statementFadeDuration;
  const totalUnits = fadeEnd + config.studioDuration;
  const units = {
    introductions, midpointOrdinal, introduction: [0, introductionEnd],
    statementReveal: [statementStart, statementEnd], read: [statementEnd, orbitStart],
    orbit: [orbitStart, orbitEnd], exit: [orbitEnd, exitEnd], statementFade: [exitEnd, fadeEnd],
    studio: [fadeEnd, totalUnits], theme: [exitEnd, totalUnits], exitFlight,
  };
  const normalized = {};
  for (const [key, value] of Object.entries(units)) if (Array.isArray(value) && key !== 'introductions') normalized[key] = value.map(n => n / totalUnits);
  normalized.introductions = introductions.map(window => ({ ...window, start: window.start / totalUnits, end: window.end / totalUnits, vacated: window.vacated / totalUnits,
    arrival: window.arrival.map(n => n / totalUnits), hold: window.hold.map(n => n / totalUnits), departure: window.departure.map(n => n / totalUnits), settle: window.settle.map(n => n / totalUnits) }));
  return { ...normalized, midpointOrdinal, totalUnits, scrollScreens: config.baseScrollScreens * totalUnits, units };
}

export function galleryIntroductionWindow25(index, count, config = GALLERY_MOTION25) {
  if (!validCount(count) || !Number.isSafeInteger(index) || index < 0 || index >= count) throw new TypeError('Invalid gallery introduction.');
  validateGalleryMotionConfig25(config);
  return galleryMotionSchedule25(count, config).introductions[index];
}

export function galleryPartWindow25(index, count, stage = 'entry', config = GALLERY_MOTION25) {
  if (!validCount(count) || !Number.isSafeInteger(index) || index < 0 || index >= count || !['entry', 'exit'].includes(stage)) throw new TypeError('Invalid gallery part window.');
  const schedule = galleryMotionSchedule25(count, config);
  if (stage === 'entry') return [schedule.introductions[index].start, schedule.introductions[index].end];
  const duration = (schedule.exit[1] - schedule.exit[0]) / count, start = schedule.exit[0] + index * duration;
  return [start, start + duration * config.exitTravelFraction];
}

/** Four verified live catalog bindings, source-defined order, no fake records. */
export function gallerySequenceProducts25(products, { maxModels = 4 } = {}) {
  if (!Array.isArray(products) || !Number.isSafeInteger(maxModels) || maxModels < 1 || maxModels > 4) throw new TypeError('Invalid gallery sequence catalog.');
  const seen = new Set(), models = [];
  for (const binding of GALLERY_MODELS25) {
    const product = products.find(record => record?.id === binding.id && canonicalAsset25(record.modelUrl) === binding.modelUrl);
    if (!product || seen.has(binding.modelUrl)) continue;
    seen.add(binding.modelUrl); models.push(product);
    if (models.length === maxModels) break;
  }
  return { models, available: models.length >= 2, reason: models.length >= 2 ? '' : 'verified-intro-assets-unavailable' };
}

function layout25(aspect, config) {
  const compact = aspect < 1, halfWidth = Math.tan(Math.PI / 10) * 10 * aspect;
  return {
    compact, halfWidth,
    x: compact ? Math.max(.35, Math.min(config.mobileOrbitX, halfWidth - .22)) : Math.max(1.8, Math.min(config.desktopOrbitX, halfWidth - .8)),
    y: compact ? config.mobileOrbitY : config.desktopOrbitY, z: compact ? config.mobileOrbitZ : config.desktopOrbitZ,
    heroRadius: compact ? Math.min(config.mobileHeroRadius, halfWidth * .72) : config.desktopHeroRadius,
    outerRadius: compact ? config.mobilePartRadius : config.desktopPartRadius,
    camera: { position: [0, 0, 10], target: [0, 0, 0], fov: 36 },
  };
}

function baseAngle25(index, count) {
  const central = Math.ceil(count / 2), remaining = count - central;
  if (index < central) return central === 1 ? -Math.PI / 4 : -Math.PI * .34 + index / (central - 1) * Math.PI * .68;
  return remaining === 1 ? Math.PI * .75 : Math.PI * .75 + (index - central) / (remaining - 1) * Math.PI * .5;
}
function ringPosition25(theta, layout, radial = 1) {
  return [layout.x * Math.cos(theta) * radial, layout.y * Math.sin(theta) * radial, layout.z * Math.sin(theta)];
}

/** Exact signed distances to the fixed perspective camera's normalized planes.
 * Bounding-sphere outside is conservative for the entire original silhouette.
 */
export function gallerySphereFrustum25(position, radius, aspect, { fov = 36, distance = 10, near = .01, far = 100 } = {}) {
  if (!Array.isArray(position) || position.length !== 3 || !position.every(Number.isFinite)
    || ![radius, aspect, fov, distance, near, far].every(Number.isFinite) || radius <= 0 || aspect <= 0
    || fov <= 0 || fov >= 180 || near <= 0 || far <= near) throw new TypeError('Invalid gallery sphere bounds.');
  const [x, y, z] = position, depth = distance - z;
  const vertical = Math.tan(fov * Math.PI / 360), horizontal = vertical * aspect;
  const planes = [(depth * horizontal - x) / Math.hypot(1, horizontal), (depth * horizontal + x) / Math.hypot(1, horizontal),
    (depth * vertical - y) / Math.hypot(1, vertical), (depth * vertical + y) / Math.hypot(1, vertical), depth - near, far - depth];
  const minimum = Math.min(...planes);
  return { outside: minimum < -radius, intersects: minimum >= -radius, inside: minimum >= radius, minimum, planes };
}

function outsideX25(sign, radius, z, aspect, margin) {
  const horizontal = Math.tan(Math.PI / 10) * aspect;
  return sign * ((10 - z) * horizontal + (radius + margin) * Math.hypot(1, horizontal));
}

function introductionPose25(index, count, p, window, layout, reduced, config, aspect) {
  const waiting = ringPosition25(baseAngle25(index, count), layout);
  const centre = [0, 0, .35], radius = window.central ? layout.heroRadius : layout.outerRadius;
  const target = window.central ? centre : waiting;
  const spawn = [outsideX25(-1, radius, target[2], aspect, config.entryOutsideMargin), target[1], target[2]];
  const outside = [outsideX25(1, layout.heroRadius, centre[2], aspect, config.entryOutsideMargin), centre[1], centre[2]];
  const arrival = segment(p, window.arrival), departure = window.central ? segment(p, window.departure) : 1;
  const settled = window.central ? segment(p, window.settle) : Number(p >= window.arrival[1]);
  if (reduced) {
    const position = window.central && p < window.hold[1] ? centre : window.central && p < window.departure[1] ? outside : waiting;
    return { position, scale: window.central && p < window.departure[1] ? layout.heroRadius : layout.outerRadius,
      visible: p >= window.arrival[1], arrival, departure, settled };
  }
  if (!window.central) return { position: mix(spawn, waiting, gentleArrival(arrival)), scale: layout.outerRadius, visible: p > window.start, arrival, departure, settled };
  if (p <= window.arrival[1]) return { position: mix(spawn, centre, gentleArrival(arrival)), scale: layout.heroRadius, visible: p > window.start, arrival, departure, settled };
  if (p <= window.hold[1]) return { position: centre, scale: layout.heroRadius, visible: true, arrival, departure, settled };
  if (p <= window.departure[1]) return { position: mix(centre, outside, gentleTravel(departure)), scale: layout.heroRadius, visible: true, arrival, departure, settled };
  // Right-plane signed distance and radius are affine here: moving both end
  // poses and radius with the same interpolation keeps the entire silhouette
  // outside during shrink. Re-enter from the nearest safe peripheral spawn.
  const shrink = clamp(settled / config.settleShrinkFraction), back = clamp((settled - config.settleShrinkFraction) / (1 - config.settleShrinkFraction));
  const peripheralSpawn = [outsideX25(1, layout.outerRadius, waiting[2], aspect, config.entryOutsideMargin), waiting[1], waiting[2]];
  const position = settled <= config.settleShrinkFraction ? mix(outside, peripheralSpawn, gentleTravel(shrink))
    : mix(peripheralSpawn, waiting, gentleTravel(back));
  return { position, scale: lerp(layout.heroRadius, layout.outerRadius, gentleTravel(shrink)), visible: true, arrival, departure, settled };
}

const exitBoundaryCache25 = new WeakMap();
function exitBoundary25(index, count, aspect, layout, config) {
  let cache = exitBoundaryCache25.get(config);
  if (!cache) { cache = new Map(); exitBoundaryCache25.set(config, cache); }
  const key = [index, count, aspect].join(':');
  if (cache.has(key)) return cache.get(key);
  const theta = baseAngle25(index, count) + config.orbitRadians;
  const point = q => ringPosition25(theta + config.exitRadians * q, layout, 1 + config.exitExpansion * q);
  const clear = (q, margin) => gallerySphereFrustum25(point(q), layout.outerRadius, aspect).minimum < -layout.outerRadius - margin;
  const solve = margin => {
    if (clear(0, margin)) return 0;
    let low = 0, high = 1;
    for (let step = 1; step <= 96; step++) {
      const next = step / 96;
      if (clear(next, margin)) { high = next; low = (step - 1) / 96; break; }
      low = next;
    }
    for (let step = 0; step < 44; step++) { const mid = (low + high) / 2; if (clear(mid, margin)) high = mid; else low = mid; }
    return high;
  };
  const result = { clear: solve(1e-7), end: solve(config.exitOutsideMargin) };
  if (cache.size >= 128) cache.delete(cache.keys().next().value);
  cache.set(key, result);
  return result;
}

/** Existing selected Studio product re-enters after the statement is gone.
 * A presentation pose, not another product/asset or another Canvas.
 */
export function sampleStudioPose25(aspect, studio) {
  if (!Number.isFinite(aspect) || aspect <= 0 || !Number.isFinite(studio)) throw new TypeError('Invalid Studio display pose.');
  const p = clamp(studio), compact = aspect < 1;
  const radius = compact ? Math.max(.2, Math.min(1.45, aspect * 3.249 - .08)) : 2.05;
  const target = compact ? [0, 1.05, 0] : [Math.min(1.9, Math.max(.2, aspect * 3.249 - 2.05 - .18)), 0, 0];
  return { position: mix([target[0], -5.5, -.35], target, p), rotation: [0, 0, 0], scale: lerp(radius * .92, radius, p), visible: p > 0 };
}

export function sampleGalleryMotion25(progress, count, aspect = 16 / 9, { reduced = false, config = GALLERY_MOTION25 } = {}) {
  if (!Number.isFinite(progress) || !Number.isFinite(aspect) || aspect <= 0) throw new TypeError('Invalid gallery motion sample.');
  const schedule = galleryMotionSchedule25(count, config), p = clamp(progress), layout = layout25(aspect, config);
  const orbit = ease(segment(p, schedule.orbit)), orbitAngle = reduced ? 0 : orbit * config.orbitRadians;
  const parts = schedule.introductions.map((window, index) => {
    const intro = introductionPose25(index, count, p, window, layout, reduced, config, aspect);
    const exitWindow = galleryPartWindow25(index, count, 'exit', config), exit = segment(p, exitWindow);
    let position = intro.position, scale = intro.scale;
    if (p >= schedule.orbit[0]) {
      const theta = baseAngle25(index, count) + orbitAngle;
      position = ringPosition25(theta, layout); scale = layout.outerRadius;
      if (exit > 0) {
        const boundary = exitBoundary25(index, count, aspect, layout, config);
        const q = reduced ? (exit >= .5 ? boundary.end : 0)
          : exit <= config.exitClearFraction ? boundary.clear * gentleTravel(exit / config.exitClearFraction)
            : lerp(boundary.clear, boundary.end, gentleTravel((exit - config.exitClearFraction) / (1 - config.exitClearFraction)));
        const exitTheta = baseAngle25(index, count) + config.orbitRadians + config.exitRadians * q;
        position = reduced && exit < .5 ? position : ringPosition25(exitTheta, layout, 1 + config.exitExpansion * q);
      }
    }
    const outside = gallerySphereFrustum25(position, scale, aspect).outside;
    const visible = intro.visible && !((reduced ? exit >= .5 : exit >= 1) && outside);
    const partPhase = !visible && exit > 0 ? 'gone' : exit > 0 ? 'exit' : p >= schedule.orbit[0] ? 'orbit'
      : p < window.start ? 'not-entered' : p < window.arrival[1] ? 'arrival'
        : window.central && p <= window.hold[1] ? 'hold' : window.central && p < window.departure[1] ? 'departure'
          : window.central && p < window.settle[1] ? 'settle' : 'periphery';
    return { index, position, rotation: reduced ? [0, 0, 0] : [0, orbit * .22, Math.sin(index * 1.7) * .08],
      scale, visible, entry: segment(p, [window.start, window.end]), exit, phase: partPhase,
      central: window.central, arrival: intro.arrival, departure: intro.departure, settle: intro.settled,
      vacated: p >= window.vacated, outside };
  });
  const started = p >= schedule.statementReveal[0], fade = ease(segment(p, schedule.statementFade));
  const statementOpacity = started ? 1 - fade : 0;
  const words = GALLERY_WORDS25.map((text, index) => {
    const start = schedule.statementReveal[0] + index * config.textWordStagger / schedule.totalUnits;
    const reveal = reduced || p >= schedule.statementReveal[1] ? Number(started)
      : ease(segment(p, [start, start + config.textWordDuration / schedule.totalUnits]));
    return { text, reveal, opacity: started ? .06 + .94 * reveal : 0, blur: reduced ? 0 : 6 * (1 - reveal), y: reduced ? 0 : 8 * (1 - reveal) };
  });
  const fullyRevealed = words.every(word => word.reveal === 1);
  const phase = p < schedule.statementReveal[0] ? 'introduce' : p < schedule.statementReveal[1] ? 'statement-reveal'
    : p < schedule.orbit[0] ? 'read' : p < schedule.exit[0] ? 'orbit' : p < schedule.statementFade[0] ? 'exit'
      : p < schedule.studio[0] ? 'statement-fade' : p < 1 ? 'studio' : 'complete';
  return { progress: p, phase, parts, orbitAngle, schedule,
    statement: { words, opacity: statementOpacity, reveal: reduced ? Number(started) : segment(p, schedule.statementReveal), fullyRevealed, started },
    theme: ease(segment(p, schedule.theme)), studio: ease(segment(p, schedule.studio)), camera: layout.camera,
  };
}
