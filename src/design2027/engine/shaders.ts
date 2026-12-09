// GLSL for the depth-layer world. Kept in one place so the look can be tuned together.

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
    for (int i = 0; i < 5; i++) { v += a * vnoise(p); p *= 2.03; a *= 0.5; }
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

// uMode: 0 = opaque plate (dissolves by discard so it keeps writing depth),
//        1 = keyed alpha layer, 2 = additive light layer, 3 = text layer (straight alpha).
export const layerFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uMode;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uDissolve;
  uniform float uFogAmt;
  uniform vec3 uFog;
  uniform vec3 uEdge;
  uniform float uSeed;
  uniform float uWave;
  uniform float uAspect;
  uniform float uExposure;
  varying vec2 vUv;
  ${NOISE}
  void main() {
    vec2 uv = vUv;
    if (uWave > 0.0) {
      uv += vec2(fbm(uv * 3.0 + uTime * 0.03) - 0.5, fbm(uv * 3.0 - uTime * 0.025 + 7.0) - 0.5) * 0.018 * uWave;
    }
    vec4 tex = texture2D(uMap, uv);
    vec3 col = tex.rgb * uExposure;
    float a = uMode == 0.0 || uMode == 2.0 ? 1.0 : tex.a;

    // Atmospheric depth: far layers sink into the chamber's fog colour.
    col = mix(col, uFog, uFogAmt * (uMode == 2.0 ? 0.0 : 1.0));

    // Soft frame edges so loose layers never show a hard border while parallaxing.
    if (uMode != 0.0) {
      float edge = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x) * smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
      a *= edge;
    }

    // Noise dissolve as the camera flies through the layer, with an ember-like glowing rim.
    float glow = 0.0;
    if (uDissolve > 0.0) {
      float n = fbm(vec2(vUv.x * uAspect, vUv.y) * 3.2 + uSeed);
      float t = uDissolve * 1.12 - 0.06;
      float keep = smoothstep(t, t + 0.035, n);
      glow = (keep - smoothstep(t + 0.035, t + 0.11, n)) * 1.7 * a;
      if (uMode == 0.0) {
        if (n < t) discard;
      } else {
        a *= keep;
      }
    }
    col += uEdge * glow * (uMode == 2.0 ? 0.4 : 1.0) * step(0.001, uDissolve);

    if (uMode == 2.0) {
      gl_FragColor = vec4(col * uOpacity * (1.0 - uDissolve * 0.6), 1.0);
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
    gl_PointSize = aSize * uPixelRatio * (220.0 / max(dist, 0.5));
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.55 + 0.45 * sin(uTime * (0.6 + aPhase) + aPhase * 30.0);
    vAlpha = twinkle * smoothstep(0.6, 3.0, dist) * (1.0 - smoothstep(38.0, 60.0, dist));
    vColor = aColor;
  }
`;

export const particleFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = smoothstep(0.5, 0.0, d);
    a *= a;
    gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
  }
`;
