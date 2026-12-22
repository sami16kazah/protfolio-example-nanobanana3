// GLSL for the depth-layer world.

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * vnoise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
`;

export const layerVertex = /* glsl */ `
  uniform float uTime;
  uniform float uWave;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    if (uWave > 0.0) {
      p.z += sin(uv.x * 6.0 + uTime * 0.35) * 0.012 * uWave + cos(uv.y * 5.0 + uTime * 0.27) * 0.01 * uWave;
    }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

// uMode: 0 = plate (opaque image whose borders melt into the fog), 1 = keyed alpha layer,
//        2 = additive light layer, 3 = text / UI sprite (straight alpha).
//
// Plates can carry two companions made by Nano Banana 3: a blueprint "twin" and a depth map.
//   uBuild  0 = blueprint, 1 = real world; a scan front travels across the picture in between.
//   uLens   x-ray lens around the pointer (x, y, radius in device pixels), cutting through every layer.
//   uShift  view offset for per-pixel relief from the depth map.
// Keyed layers have no twin: in the blueprint state they are redrawn as line art from their own edges.
export const layerFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uTwin;
  uniform sampler2D uRelief;
  uniform float uHasTwin;
  uniform float uHasRelief;
  uniform float uMode;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uFogAmt;
  uniform vec3 uFog;
  uniform vec3 uAccent;
  uniform float uWave;
  uniform float uFlow;
  uniform float uTwinkle;
  uniform float uExposure;
  uniform float uBuild;
  uniform float uDrawable;
  uniform float uBuildKind;
  uniform float uAspect;
  uniform float uEdge;
  uniform vec2 uShift;
  uniform vec3 uLens;
  uniform vec2 uTexel;
  varying vec2 vUv;
  ${NOISE}

  float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

  // Line art from a keyed layer's own edges (blueprint state of cut-out objects).
  vec4 lineArt(vec2 uv, vec4 tex) {
    vec4 l = texture2D(uMap, uv - vec2(uTexel.x, 0.0));
    vec4 r = texture2D(uMap, uv + vec2(uTexel.x, 0.0));
    vec4 d = texture2D(uMap, uv - vec2(0.0, uTexel.y));
    vec4 u = texture2D(uMap, uv + vec2(0.0, uTexel.y));
    float inner = length(vec2(luma(r.rgb) - luma(l.rgb), luma(u.rgb) - luma(d.rgb))) * min(tex.a, 1.0);
    float rim = length(vec2(r.a - l.a, u.a - d.a));
    float line = clamp(smoothstep(0.035, 0.22, inner) + rim, 0.0, 1.0);
    vec3 ink = mix(vec3(0.006, 0.010, 0.022), mix(vec3(0.05, 0.42, 0.85), vec3(0.16, 0.62, 0.95), line), line);
    return vec4(ink, max(tex.a * 0.55, line * max(tex.a, rim)));
  }

  // 0 where the scan front starts, 1 where it ends.
  float buildField(vec2 uv, float depth) {
    float n = (vnoise(uv * vec2(uAspect, 1.0) * 9.0) - 0.5) * 0.05;
    if (uBuildKind < 0.5) return clamp(length((uv - 0.5) * vec2(uAspect, 1.0)) / (0.52 * length(vec2(uAspect, 1.0))), 0.0, 1.0) + n;
    if (uBuildKind < 1.5) return uv.x + n;
    if (uBuildKind < 2.5) return uv.y + n;
    return (1.0 - depth) + n;
  }

  void main() {
    vec2 uv = vUv;
    if (uWave > 0.0) {
      uv += vec2(fbm(uv * 3.0 + uTime * 0.03) - 0.5, fbm(uv * 3.0 - uTime * 0.025 + 7.0) - 0.5) * 0.018 * uWave;
    }

    float depth = 0.5;
    if (uHasRelief > 0.5) {
      // Fixed-point relief: follow the depth map until the sampled depth agrees with the offset.
      vec2 p = uv;
      for (int i = 0; i < 5; i++) { depth = texture2D(uRelief, p).r; p = uv - uShift * (depth - 0.35); }
      uv = p;
    }

    vec4 tex = texture2D(uMap, uv);
    vec3 col = tex.rgb * uExposure;
    float a = uMode == 0.0 || uMode == 2.0 ? 1.0 : tex.a;

    if (uTwinkle > 0.0) {
      // Small bright lights (windows, status LEDs) flicker on their own clocks.
      float lamp = smoothstep(0.06, 0.26, luma(tex.rgb) - luma(texture2D(uMap, uv, 4.5).rgb));
      float clock = vnoise(uv * vec2(uAspect, 1.0) * 120.0) * 26.0;
      col *= 1.0 + lamp * uTwinkle * 0.7 * sin(uTime * 1.6 + clock) * sin(uTime * 0.7 + clock * 1.7);
    }
    if (uFlow > 0.0) {
      // Packets of light running along the trails.
      float lane = uv.x * 1.3 - uv.y * 0.55;
      float pulse = pow(0.5 + 0.5 * sin(lane * 16.0 - uTime * 2.6 + vnoise(uv * 5.0) * 4.0), 5.0);
      col *= mix(1.0, 0.42 + 1.9 * pulse, uFlow);
    }

    col = mix(col, uFog, uFogAmt * (uMode == 2.0 ? 0.0 : 1.0));

    // ---- blueprint state: scan front + x-ray lens
    float dl = length(gl_FragCoord.xy - uLens.xy) - uLens.z;
    float inside = step(1.0, uLens.z) * (1.0 - smoothstep(-1.5, 0.5, dl));
    float ring = step(1.0, uLens.z) * (exp(-dl * dl * 0.35) * 0.9 + exp(-abs(dl) * 0.16) * 0.22);
    if (uMode == 0.0 && uHasTwin > 0.5) {
      vec3 ink = mix(texture2D(uTwin, uv).rgb, uFog, uFogAmt * 0.35);
      float f = buildField(vUv, depth);
      float front = uBuild * 1.3 - 0.12;
      float built = 1.0 - smoothstep(front - 0.012, front, f);
      float line = (exp(-pow((f - front) * 260.0, 2.0)) + exp(-abs(f - front) * 38.0) * 0.28) * step(0.001, uBuild) * step(uBuild, 0.999);
      col = mix(ink * 1.15, col, built);
      col = mix(col, ink * 1.25, inside * built);
      col += uAccent * line + vec3(0.13, 0.52, 0.94) * ring;
    } else if (uMode == 1.0 && uDrawable > 0.5 && (uBuild < 0.999 || dl < 14.0)) {
      vec4 la = lineArt(uv, tex);
      float real = uBuild * (1.0 - inside);
      col = mix(la.rgb, col, real) + vec3(0.13, 0.52, 0.94) * ring * a;
      a = mix(la.a, a, real);
    } else if (uMode == 2.0) {
      col *= mix(0.45, 1.0, uBuild * (1.0 - inside));
    }

    if (uMode == 0.0) {
      // Plate borders dissolve into the fog (= clear colour), so turning the camera never reveals an edge.
      float e = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x) * smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
      col = mix(uFog, col, e);
    } else if (uEdge > 0.5) {
      float e = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x) * smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
      a *= e;
    }

    if (uMode == 2.0) {
      gl_FragColor = vec4(col * a * uOpacity, 1.0);
    } else {
      gl_FragColor = vec4(col, a * uOpacity);
    }
    #include <colorspace_fragment>
  }
`;

export const particleVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.x += sin(uTime * 0.12 + aPhase * 6.2831) * 0.35;
    p.y += cos(uTime * 0.09 + aPhase * 4.0) * 0.25 + sin(uTime * 0.05 + aPhase) * 0.2;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = -mv.z;
    gl_PointSize = aSize * uPixelRatio * (200.0 / max(dist, 0.5));
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.55 + 0.45 * sin(uTime * (0.6 + aPhase) + aPhase * 30.0);
    vAlpha = twinkle * smoothstep(0.6, 3.0, dist) * (1.0 - smoothstep(34.0, 56.0, dist));
    vColor = aColor;
  }
`;

export const particleFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float a = smoothstep(0.5, 0.0, length(c));
    a *= a;
    gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
  }
`;
