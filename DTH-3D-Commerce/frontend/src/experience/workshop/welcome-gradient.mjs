// Hyper Blue Flow from E:/DTH_Welcome_Gradient, adapted to the shared R3F material.
export const WELCOME_GRADIENT_GLSL = /* glsl */ `
  vec3 welcomeGradient(vec2 uv, vec2 resolution, vec2 pointer, vec2 pointerFlow,
    float pointerAmount, float pointerStrength, float time) {
    float aspect = resolution.x / max(resolution.y, 1.0);
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 2.5;
    float t = time * 0.18 + 0.70;

    vec2 offset = (uv - pointer) * vec2(aspect, 1.0);
    float reach = exp(-dot(offset, offset) * 2.4);
    float influence = reach * pointerAmount * pointerStrength;
    vec2 curl = vec2(-offset.y, offset.x);
    p += (curl * 0.85 + offset * 0.12) * influence;
    // A bounded, decaying drag gives a short afterflow when the pointer stops.
    p -= pointerFlow * vec2(aspect, 1.0) * influence * 3.2;

    vec2 slowBend = vec2(
      sin(p.y * 1.06 + p.x * 0.21 + t * 0.47),
      cos(p.x * 0.94 - p.y * 0.34 - t * 0.39)
    );
    vec2 q = p + slowBend * 0.78;
    q += vec2(
      sin(q.y * 1.92 + t * 0.73),
      cos(q.x * 1.66 - t * 0.58)
    ) * 0.37;

    float sheetA = 0.5 + 0.5 * sin(q.x * 1.12 - q.y * 0.43 + t * 0.43);
    float sheetB = 0.5 + 0.5 * cos(q.y * 1.31 + q.x * 0.42 - t * 0.37);
    float sheetC = 0.5 + 0.5 * sin(q.x * 0.63 + q.y * 1.19 + t * 0.29 + 1.4);
    float field = sheetA * 0.40 + sheetB * 0.36 + sheetC * 0.24;

    // Dark Hyper Blue palette: #020617, #06113A, #0B1F6D, #1237CE, #2457FF.
    vec3 ink = vec3(2.0, 6.0, 23.0) / 255.0;
    vec3 navy = vec3(6.0, 17.0, 58.0) / 255.0;
    vec3 deepBlue = vec3(11.0, 31.0, 109.0) / 255.0;
    vec3 cobalt = vec3(18.0, 55.0, 206.0) / 255.0;
    vec3 hyper = vec3(36.0, 87.0, 255.0) / 255.0;
    vec3 color = mix(ink, navy, smoothstep(0.08, 0.48, field));
    color = mix(color, deepBlue, smoothstep(0.28, 0.68, field));
    color = mix(color, cobalt, smoothstep(0.50, 0.84, field));
    color = mix(color, hyper, smoothstep(0.76, 0.98, field) * 0.80);

    // Gentle edge falloff retains blue on both sides without a fixed spotlight.
    vec2 edge = (uv - 0.5) * 2.0;
    color *= 1.0 - 0.14 * smoothstep(0.45, 1.50, dot(edge, edge));

    // Stationary sub-byte dither prevents bands on large dark gradients.
    vec2 grainCell = mod(gl_FragCoord.xy, vec2(127.0, 113.0));
    float grain = fract(sin(dot(grainCell, vec2(0.1371, 0.4129))) * 4371.17);
    color += (grain - 0.5) / 255.0;
    return clamp(color, 0.0, 1.0);
  }
`;
