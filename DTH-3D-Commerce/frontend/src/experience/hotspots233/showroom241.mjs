import { clamp23, fitBox23, shortAngle23 } from '../commerce23/spatial23.logic.mjs';
import { journey233, posePosition233 } from './hotspots233.logic.mjs';

const MAX_PIXELS = { regular: 1_750_000, compact: 900_000 };

/** Control fill rate independently of device pixel density and viewport width. */
export function showroomPixelRatio241(width, height, deviceRatio, compact = false) {
  const pixels = Math.max(1, width) * Math.max(1, height);
  const budget = compact ? MAX_PIXELS.compact : MAX_PIXELS.regular;
  const limit = Math.min(clamp23(deviceRatio, .5, compact ? 1.25 : 1.6), Math.sqrt(budget / pixels));
  // Round down so resizing within a small interval does not reallocate at a new ratio.
  return Math.max(.5, Math.floor(limit * 20) / 20);
}

/** The parked overview fits this angle rather than reserving space for a constant yaw sweep. */
export function showroomOverview241(bounds, aspect, fov = 35) {
  return fitBox23({ ...bounds, aspect, fov, theta: -.32, phi: 1.42, padding: 1.12 });
}

const dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);

function distanceFromSegment(point, start, end) {
  const span = end.map((n, i) => n - start[i]);
  const offset = point.map((n, i) => n - start[i]);
  const along = clamp23(dot(offset, span) / Math.max(1e-9, dot(span, span)), 0, 1);
  return Math.hypot(...offset.map((n, i) => n - span[i] * along));
}

/** Use the existing retreat/orbit/approach safety path when a shortcut could cut through the bike. */
export function showroomJourney241(from, to, bounds) {
  const origin = posePosition233(from), destination = posePosition233(to);
  const center = bounds.min.map((n, i) => (n + bounds.max[i]) / 2);
  const radius = Math.hypot(...bounds.min.map((n, i) => n - bounds.max[i])) / 2;
  const distance = Math.hypot(...destination.map((n, i) => n - origin[i]));
  const targetTravel = Math.hypot(...to.target.map((n, i) => n - from.target[i]));
  if (distance < .001 && targetTravel < .001) return [];
  if (distanceFromSegment(center, origin, destination) >= radius + .12) {
    return [{ to, seconds: clamp23(.26 + distance * .055, .3, .58), linear: true }];
  }

  const legs = journey233(from, to, bounds);
  const sweep = Math.abs(shortAngle23(legs[0].to.theta, legs[1].to.theta) - legs[0].to.theta);
  return legs.map((leg, i) => ({
    ...leg,
    seconds: i === 1 ? clamp23(.24 + sweep * .085, .25, .5) : .19,
    linear: i !== 1,
  }));
}
