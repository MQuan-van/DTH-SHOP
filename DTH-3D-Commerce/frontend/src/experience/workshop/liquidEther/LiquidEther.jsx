// Adapted from React Bits LiquidEther, pinned 37f53df7efb61238b0fea9ea8be74e3cce62b959.
// Copyright (c) 2026 David Haz. See LICENSE.react-bits.md and SOURCE.md.

import { useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { liquidAutoActive, liquidWelcomeOpacity } from './liquid-ether-policy.mjs';
import './LiquidEther.css';

// Pixel dimensions remain owned by the existing R3F Canvas.
const MAX_CELLS = 42000;
const PRESSURE_STEPS = 16;
const PALETTE_SIZE = 256;

const VERTEX = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vUv = corners[gl_VertexID] * 0.5 + 0.5;
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}`;

const HEADER = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 fragColor;
uniform vec2 uTexel;
`;

const SPLAT = `${HEADER}
uniform sampler2D uVelocity;
uniform vec2 uSize;
uniform vec4 uSegment;
uniform vec2 uForce;
uniform float uRadius;

float segment(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  return length(p - a - ab * t);
}

void main() {
  float d = segment(vUv * uSize, uSegment.xy, uSegment.zw) / uRadius;
  vec2 velocity = texture(uVelocity, vUv).xy + uForce * exp(-d * d * 6.0);
  fragColor = vec4(velocity, 0.0, 1.0);
}`;

const SMOOTH = `${HEADER}
uniform sampler2D uVelocity;
uniform float uAmount;

void main() {
  vec2 center = texture(uVelocity, vUv).xy;
  vec2 around =
    texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).xy +
    texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).xy +
    texture(uVelocity, vUv - vec2(0.0, uTexel.y)).xy +
    texture(uVelocity, vUv + vec2(0.0, uTexel.y)).xy;
  fragColor = vec4(mix(center, around * 0.25, uAmount), 0.0, 1.0);
}`;

const DIVERGENCE = `${HEADER}
uniform sampler2D uVelocity;
uniform float uWalls;

void main() {
  vec2 center = texture(uVelocity, vUv).xy;
  float left = texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).x;
  float right = texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).x;
  float down = texture(uVelocity, vUv - vec2(0.0, uTexel.y)).y;
  float up = texture(uVelocity, vUv + vec2(0.0, uTexel.y)).y;
  float edge = uWalls > 0.5 ? -1.0 : 0.0;
  if (vUv.x - uTexel.x < 0.0) left = edge * center.x;
  if (vUv.x + uTexel.x > 1.0) right = edge * center.x;
  if (vUv.y - uTexel.y < 0.0) down = edge * center.y;
  if (vUv.y + uTexel.y > 1.0) up = edge * center.y;
  fragColor = vec4(0.5 * (right - left + up - down), 0.0, 0.0, 1.0);
}`;

const EDGE = `
uniform float uWalls;

float pressureAt(sampler2D field, vec2 uv) {
  vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
  return texture(field, uv).x * mix(inside.x * inside.y, 1.0, uWalls);
}
`;

const PRESSURE = `${HEADER}
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
${EDGE}
void main() {
  vec2 reach = uTexel * 2.0;
  float sum =
    pressureAt(uPressure, vUv - vec2(reach.x, 0.0)) +
    pressureAt(uPressure, vUv + vec2(reach.x, 0.0)) +
    pressureAt(uPressure, vUv - vec2(0.0, reach.y)) +
    pressureAt(uPressure, vUv + vec2(0.0, reach.y));
  fragColor = vec4(sum * 0.25 - texture(uDivergence, vUv).x, 0.0, 0.0, 1.0);
}`;

const PROJECT = `${HEADER}
uniform sampler2D uPressure;
uniform sampler2D uVelocity;
${EDGE}
void main() {
  float left = pressureAt(uPressure, vUv - vec2(uTexel.x, 0.0));
  float right = pressureAt(uPressure, vUv + vec2(uTexel.x, 0.0));
  float down = pressureAt(uPressure, vUv - vec2(0.0, uTexel.y));
  float up = pressureAt(uPressure, vUv + vec2(0.0, uTexel.y));
  vec2 velocity = texture(uVelocity, vUv).xy - 0.5 * vec2(right - left, up - down);
  fragColor = vec4(velocity, 0.0, 1.0);
}`;

const ADVECT = `${HEADER}
uniform sampler2D uVelocity;
uniform vec2 uStep;
uniform float uKeep;
uniform float uWalls;

vec2 at(vec2 uv) {
  vec2 outside = max(-uv, uv - 1.0) / uTexel;
  float open = clamp(1.0 - max(outside.x, outside.y) / 1.5, 0.0, 1.0);
  return texture(uVelocity, uv).xy * mix(open, 1.0, uWalls);
}

void main() {
  vec2 start = vUv - at(vUv) * uStep;
  vec2 back = start + at(start) * uStep;
  vec2 corrected = vUv - (back - vUv) * 0.5;
  vec2 origin = corrected - at(corrected) * uStep;
  vec2 a = at(origin + vec2(-0.5, -0.5) * uTexel);
  vec2 b = at(origin + vec2(0.5, -0.5) * uTexel);
  vec2 c = at(origin + vec2(-0.5, 0.5) * uTexel);
  vec2 d = at(origin + vec2(0.5, 0.5) * uTexel);
  vec2 velocity = clamp(at(origin), min(min(a, b), min(c, d)), max(max(a, b), max(c, d)));
  fragColor = vec4(velocity * uKeep, 0.0, 1.0);
}`;

const DISPLAY = `${HEADER}
uniform sampler2D uVelocity;
uniform sampler2D uPalette;
uniform vec2 uSimSize;
uniform float uSpeedScale;
uniform float uLight;
uniform vec4 uBackground;
uniform float uOpacity;

vec2 velocityAt(vec2 uv) {
  vec2 st = uv * uSimSize - 0.5;
  vec2 i = floor(st);
  vec2 f = st - i;
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  vec2 w0 = (-f3 + 3.0 * f2 - 3.0 * f + 1.0) / 6.0;
  vec2 w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0;
  vec2 w2 = (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 h0 = (i - 0.5 + w1 / g0) / uSimSize;
  vec2 h1 = (i + 1.5 + w3 / g1) / uSimSize;
  vec2 a = texture(uVelocity, vec2(h0.x, h0.y)).xy;
  vec2 b = texture(uVelocity, vec2(h1.x, h0.y)).xy;
  vec2 c = texture(uVelocity, vec2(h0.x, h1.y)).xy;
  vec2 d = texture(uVelocity, vec2(h1.x, h1.y)).xy;
  return g0.y * (g0.x * a + g1.x * b) + g1.y * (g0.x * c + g1.x * d);
}

void main() {
  float speed = length(velocityAt(vUv)) * uSpeedScale;
  float level = speed < 0.75 ? speed : 0.75 + 0.25 * tanh((speed - 0.75) * 4.0);
  vec3 ink = texture(uPalette, vec2(level, 0.5)).rgb;
  float alpha = level;
  if (uLight > 0.5) {
    float hollow = smoothstep(0.7, 1.6, speed);
    alpha = smoothstep(0.08, 0.5, level) * mix(0.85, 0.1, hollow);
  } else {
    float hot = 1.0 - exp(-max(speed - 0.75, 0.0) * 1.2);
    ink = mix(ink, min(ink * 1.8 + 0.06, vec3(1.0)), hot);
  }
  vec3 color = ink * alpha + uBackground.rgb * uBackground.a * (1.0 - alpha);
  float coverage = alpha + uBackground.a * (1.0 - alpha);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  color += (grain - 0.5) / 255.0 * step(0.002, coverage);
  fragColor = vec4(clamp(color, vec3(0.0), vec3(coverage)), coverage) * uOpacity;
}`;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const keepFor = (persistence, dt) => Math.pow(0.5, dt / (0.35 + persistence * persistence * 12));

const parseColor = value => {
  const text = String(value || '').trim();
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const full = hex[1].length === 3 ? hex[1].replace(/./g, digit => digit + digit) : hex[1];
    return [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16) / 255);
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
  if (rgb) return [rgb[1], rgb[2], rgb[3]].map(channel => clamp(parseFloat(channel) / 255, 0, 1));
  return null;
};

const toLinear = channel => (channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4));

const buildPalette = colors => {
  const stops = [];
  colors.forEach(color => {
    const parsed = parseColor(color);
    if (parsed) stops.push(parsed);
  });
  if (!stops.length) stops.push([1, 1, 1]);
  const values = stops.map(color => color.map(toLinear));
  const data = new Uint8Array(PALETTE_SIZE * 4);
  for (let index = 0; index < PALETTE_SIZE; index++) {
    const t = clamp((index / (PALETTE_SIZE - 1)) * values.length - 0.5, 0, values.length - 1);
    const from = Math.min(Math.floor(t), Math.max(values.length - 2, 0));
    const to = Math.min(from + 1, values.length - 1);
    const k = t - from;
    const eased = k * k * (3 - 2 * k);
    for (let channel = 0; channel < 3; channel++) {
      const value = values[from][channel] + (values[to][channel] - values[from][channel]) * eased;
      data[index * 4 + channel] = Math.round(clamp(value, 0, 1) * 255);
    }
    data[index * 4 + 3] = 255;
  }
  return data;
};

const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
};

const link = (gl, fragmentSource) => {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = vertex && fragment ? gl.createProgram() : null;
  if (!vertex || !fragment || !program) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let index = 0; index < count; index++) {
    const info = gl.getActiveUniform(program, index);
    if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms };
};

const DTH_SETTINGS = Object.freeze({
  colors: ['#020617', '#06113A', '#0B1F6D', '#1237CE', '#2457FF'],
  intensity: 6,
  force: 14,
  radius: 260,
  persistence: 0.92,
  viscosity: 0.12,
  resolution: 0.4,
  autoSpeed: 0.2,
  autoIntensity: 2.6,
  autoResumeDelay: 900,
});

/** Owns only fluid resources. The supplied renderer, canvas and context are borrowed. */
export function createLiquidEtherEngine(renderer, initialWidth, initialHeight) {
  const gl = renderer.getContext();
  const canvas = renderer.domElement;
  const textures = new Set(), framebuffers = new Set(), programs = {};
  const targets = {};
  let vao = null, disposed = false, paletteTexture;
  const size = { width: 1, height: 1 }, grid = { width: 0, height: 0 };
  const pointer = { ready: false, moved: false, x: 0, y: 0, fromX: 0, fromY: 0, last: 0 };
  const auto = { phase: 0.4, x: 0, y: 0, ready: false, ramp: 0 };
  const opening = { active: true, time: 0 };
  const splats = [];
  let lastInput = -Infinity, last = null;
  const settings = DTH_SETTINGS;

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (!gl.isContextLost()) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindVertexArray(null);
      gl.useProgram(null);
      for (const target of framebuffers) gl.deleteFramebuffer(target);
      for (const texture of textures) gl.deleteTexture(texture);
      for (const entry of Object.values(programs)) gl.deleteProgram(entry.program);
      if (vao) gl.deleteVertexArray(vao);
    }
    framebuffers.clear(); textures.clear();
    for (const key of Object.keys(targets)) delete targets[key];
    renderer.resetState();
  }

  function deleteTarget(target) {
    if (!target) return;
    gl.deleteTexture(target.texture); textures.delete(target.texture);
    gl.deleteFramebuffer(target.framebuffer); framebuffers.delete(target.framebuffer);
  }

  function makeTarget(width, height, channels) {
    const texture = gl.createTexture();
    if (!texture) throw new Error('LiquidEther texture allocation failed.');
    textures.add(texture);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, channels === 2 ? gl.RG16F : gl.R16F,
      width, height, 0, channels === 2 ? gl.RG : gl.RED, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer();
    if (!framebuffer) throw new Error('LiquidEther framebuffer allocation failed.');
    framebuffers.add(framebuffer);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('LiquidEther float framebuffer is unavailable.');
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { texture, framebuffer };
  }

  function resize(width, height) {
    const cssWidth = Math.max(1, width), cssHeight = Math.max(1, height);
    const base = settings.resolution * 0.5;
    const scale = base * Math.min(1, Math.sqrt(MAX_CELLS / (cssWidth * cssHeight * base * base)));
    const gridWidth = clamp(Math.round(cssWidth * scale), 16, 1024);
    const gridHeight = clamp(Math.round(cssHeight * scale), 16, 1024);
    size.width = cssWidth; size.height = cssHeight;
    if (gridWidth === grid.width && gridHeight === grid.height) return;
    for (const key of Object.keys(targets)) { deleteTarget(targets[key]); delete targets[key]; }
    grid.width = gridWidth; grid.height = gridHeight;
    targets.velocity = makeTarget(gridWidth, gridHeight, 2);
    targets.velocityNext = makeTarget(gridWidth, gridHeight, 2);
    targets.divergence = makeTarget(gridWidth, gridHeight, 1);
    targets.pressure = makeTarget(gridWidth, gridHeight, 1);
    targets.pressureNext = makeTarget(gridWidth, gridHeight, 1);
    auto.ready = false; pointer.ready = false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function swap(a, b) { const held = targets[a]; targets[a] = targets[b]; targets[b] = held; }
  function bindTexture(unit, texture, location) {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture); gl.uniform1i(location, unit);
  }
  function run(entry, output, bind) {
    gl.useProgram(entry.program);
    gl.uniform2f(entry.uniforms.uTexel, 1 / grid.width, 1 / grid.height);
    bind(entry.uniforms);
    gl.bindFramebuffer(gl.FRAMEBUFFER, output ? output.framebuffer : null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function simulate(dt) {
    gl.viewport(0, 0, grid.width, grid.height);
    gl.disable(gl.BLEND);
    for (const splat of splats) {
      run(programs.splat, targets.velocityNext, u => {
        bindTexture(0, targets.velocity.texture, u.uVelocity);
        gl.uniform2f(u.uSize, size.width, size.height);
        gl.uniform4f(u.uSegment, splat.ax, splat.ay, splat.bx, splat.by);
        gl.uniform2f(u.uForce, splat.vx, splat.vy); gl.uniform1f(u.uRadius, splat.radius);
      });
      swap('velocity', 'velocityNext');
    }
    splats.length = 0;
    const passes = Math.ceil(settings.viscosity * 4);
    for (let pass = 0; pass < passes; pass++) {
      run(programs.smooth, targets.velocityNext, u => {
        bindTexture(0, targets.velocity.texture, u.uVelocity);
        gl.uniform1f(u.uAmount, Math.min(1, settings.viscosity * 4 - pass) * 0.9);
      });
      swap('velocity', 'velocityNext');
    }
    run(programs.divergence, targets.divergence, u => {
      bindTexture(0, targets.velocity.texture, u.uVelocity); gl.uniform1f(u.uWalls, 0);
    });
    const pressureSteps = size.width < 600 ? 12 : PRESSURE_STEPS;
    for (let iteration = 0; iteration < pressureSteps; iteration++) {
      run(programs.pressure, targets.pressureNext, u => {
        bindTexture(0, targets.pressure.texture, u.uPressure);
        bindTexture(1, targets.divergence.texture, u.uDivergence); gl.uniform1f(u.uWalls, 0);
      });
      swap('pressure', 'pressureNext');
    }
    run(programs.project, targets.velocityNext, u => {
      bindTexture(0, targets.pressure.texture, u.uPressure);
      bindTexture(1, targets.velocity.texture, u.uVelocity); gl.uniform1f(u.uWalls, 0);
    });
    swap('velocity', 'velocityNext');
    run(programs.advect, targets.velocityNext, u => {
      bindTexture(0, targets.velocity.texture, u.uVelocity);
      gl.uniform2f(u.uStep, dt / size.width, dt / size.height);
      gl.uniform1f(u.uKeep, keepFor(settings.persistence, dt)); gl.uniform1f(u.uWalls, 0);
    });
    swap('velocity', 'velocityNext');
  }
  function render(opacity) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    run(programs.display, null, u => {
      bindTexture(0, targets.velocity.texture, u.uVelocity); bindTexture(1, paletteTexture, u.uPalette);
      gl.uniform2f(u.uSimSize, grid.width, grid.height);
      gl.uniform1f(u.uSpeedScale, 1.25 * settings.intensity / (0.84 * Math.max(size.width, size.height)));
      gl.uniform1f(u.uLight, 0); gl.uniform4f(u.uBackground, 2 / 255, 6 / 255, 23 / 255, 1);
      gl.uniform1f(u.uOpacity, opacity);
    });
  }
  function wander(t) {
    const x = 0.62 * Math.sin(t * 0.83 + 1.3) + 0.38 * Math.sin(t * 1.71 + 0.4);
    const y = 0.6 * Math.sin(t * 1.07 + 2.1) + 0.4 * Math.cos(t * 0.61 + 0.7);
    return [(0.5 + 0.41 * x) * size.width, (0.5 + 0.41 * y) * size.height];
  }
  function sweep(t) {
    const k = clamp(t / 1.4, 0, 1), eased = 1 - Math.pow(1 - k, 3);
    const angle = -0.6 + eased * 3.6, reach = 0.08 + 0.3 * eased;
    return [(0.5 + Math.cos(angle) * reach * 1.1) * size.width,
      (0.5 + Math.sin(angle) * reach * (size.width / size.height) * 0.75) * size.height];
  }
  function addStroke(from, to, dt, scale, radius) {
    splats.push({ ax: from[0], ay: from[1], bx: to[0], by: to[1],
      vx: clamp((to[0] - from[0]) / dt * scale, -6000, 6000),
      vy: clamp((to[1] - from[1]) / dt * scale, -6000, 6000), radius });
  }

  function move(x, y, now) {
    if (disposed || !Number.isFinite(x) || !Number.isFinite(y)) return;
    if (!pointer.ready) {
      pointer.x = pointer.fromX = x; pointer.y = pointer.fromY = y;
      pointer.last = now; pointer.ready = true; lastInput = now;
    }
    if (Math.hypot(x - pointer.x, y - pointer.y) <= 0.5) return;
    lastInput = now; opening.active = false;
    pointer.x = x; pointer.y = y; pointer.moved = true;
  }
  function leave() { pointer.ready = false; pointer.moved = false; }

  function frame(now, width, height, opacity) {
    if (disposed) return 'paused';
    if (gl.isContextLost()) throw new Error('LiquidEther WebGL context is unavailable.');
    resize(width, height);
    const dt = last === null ? 0 : clamp((now - last) / 1000, 0, 1 / 30);
    last = now;
    const pace = Math.min(1, dt * 60);
    const idle = liquidAutoActive({ now, lastMotion: lastInput, delay: settings.autoResumeDelay });
    let state = 'pointer';
    if (opening.active && dt > 0) {
      state = 'intro';
      const from = sweep(opening.time); opening.time += dt;
      const fade = Math.sin(Math.min(1, opening.time / 1.4) * Math.PI);
      addStroke(from, sweep(opening.time), dt, 0.2 * fade, settings.radius);
      if (opening.time > 1.4) opening.active = false;
    } else if (idle && dt > 0) {
      state = 'auto'; auto.ramp = Math.min(1, auto.ramp + dt / 0.8);
      auto.phase += dt * settings.autoSpeed * 1.6;
      const spot = wander(auto.phase);
      if (auto.ready) {
        const gust = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(auto.phase * 2.6), 2);
        const scale = settings.force / 20 * 0.45 * settings.autoIntensity * auto.ramp * auto.ramp * gust * pace;
        addStroke([auto.x, auto.y], spot, dt, scale, settings.radius);
      }
      auto.x = spot[0]; auto.y = spot[1]; auto.ready = true;
    } else { auto.ramp = 0; }
    if (pointer.moved && dt > 0) {
      pointer.moved = false;
      addStroke([pointer.fromX, pointer.fromY], [pointer.x, pointer.y],
        Math.max(now - pointer.last, 8) / 1000, settings.force / 20 * 0.15 * pace, settings.radius);
      pointer.fromX = pointer.x; pointer.fromY = pointer.y; pointer.last = now;
    }
    gl.bindVertexArray(vao);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true);
    if (dt > 0) simulate(dt);
    render(opacity);
    return state;
  }

  try {
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) {
      throw new Error('LiquidEther requires a renderable float framebuffer.');
    }
    for (const [name, source] of Object.entries({ splat: SPLAT, smooth: SMOOTH, divergence: DIVERGENCE,
      pressure: PRESSURE, project: PROJECT, advect: ADVECT, display: DISPLAY })) {
      const entry = link(gl, source);
      if (!entry) throw new Error('LiquidEther shader initialization failed.');
      programs[name] = entry;
    }
    vao = gl.createVertexArray();
    if (!vao) throw new Error('LiquidEther vertex array allocation failed.');
    paletteTexture = gl.createTexture();
    if (!paletteTexture) throw new Error('LiquidEther palette allocation failed.');
    textures.add(paletteTexture);
    gl.bindTexture(gl.TEXTURE_2D, paletteTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PALETTE_SIZE, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
      buildPalette(settings.colors));
    resize(initialWidth, initialHeight);
    renderer.resetState();
    return { frame, move, leave, dispose };
  } catch (error) { dispose(); throw error; }
}

/** Same Canvas and R3F scheduler as Auth: this component never creates a renderer or RAF. */
export default function LiquidEther({ backdropRef, rootRef, progressRef, paused = false, onFailure }) {
  const { gl: renderer, size } = useThree();
  const engine = useRef(null), failed = useRef(false), failure = useRef(onFailure);
  failure.current = onFailure;
  useLayoutEffect(() => {
    const host = backdropRef.current;
    if (paused) { if (host) host.dataset.liquidEtherState = 'paused'; return; }
    let owned;
    try { owned = createLiquidEtherEngine(renderer, size.width, size.height); engine.current = owned; failed.current = false; }
    catch { if (host) host.dataset.liquidEtherState = 'fallback'; failed.current = true; failure.current?.(); return; }
    const root = rootRef.current;
    const move = event => {
      if (event.pointerType === 'touch') return;
      const rect = host?.getBoundingClientRect();
      if (!rect?.width || !rect?.height || event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
        owned.leave(); return;
      }
      owned.move(event.clientX - rect.left, rect.bottom - event.clientY, performance.now());
    };
    const leave = () => owned.leave();
    root?.addEventListener('pointermove', move, { passive: true });
    root?.addEventListener('pointerleave', leave);
    root?.addEventListener('pointercancel', leave);
    return () => {
      root?.removeEventListener('pointermove', move);
      root?.removeEventListener('pointerleave', leave);
      root?.removeEventListener('pointercancel', leave);
      owned.dispose(); if (engine.current === owned) engine.current = null;
      if (host) { delete host.dataset.liquidEtherReady; delete host.dataset.liquidEtherState; }
    };
    // Size changes resize owned targets during the shared frame, without rebuilding the renderer.
  }, [paused, renderer, backdropRef, rootRef]);
  useFrame(({ scene, camera, size: currentSize }) => {
    renderer.render(scene, camera);
    const owned = engine.current;
    if (!owned || failed.current || document.hidden) return;
    try {
      renderer.resetState();
      const state = owned.frame(performance.now(), currentSize.width, currentSize.height,
        liquidWelcomeOpacity(progressRef?.current));
      const host = backdropRef.current;
      if (host) {
        if (host.dataset.liquidEtherReady !== 'true') host.dataset.liquidEtherReady = 'true';
        if (host.dataset.liquidEtherState !== state) host.dataset.liquidEtherState = state;
      }
    } catch {
      failed.current = true; owned.dispose(); engine.current = null;
      if (backdropRef.current) { delete backdropRef.current.dataset.liquidEtherReady; backdropRef.current.dataset.liquidEtherState = 'fallback'; }
      failure.current?.();
    } finally { renderer.resetState(); }
  }, 1);
  return null;
}
