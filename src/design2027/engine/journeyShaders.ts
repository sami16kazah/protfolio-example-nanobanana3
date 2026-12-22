// GLSL for the one-shot journey. Colours are handled as display values throughout (no colour management),
// so nested pictures, blending and the final pass all agree.

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

export const quadVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * One picture of the journey.
 *  uDolly / uShift  real depth from the relief map: near pixels rush outwards while the camera dives,
 *                   and lean against the pointer. The portal's own plane (uDepth0) never moves, so the
 *                   next picture always sits exactly in its frame.
 *  uEdge            softness of this picture's own border while it is still small inside the previous one.
 *  uFx              what is alive in the picture (city lights, status LEDs, signals, dust, water…).
 */
export const plateFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uRelief;
  uniform float uHasRelief;
  uniform float uDepth0;
  uniform float uDolly;
  uniform vec2 uShift;
  uniform vec4 uPortal;
  uniform float uEdge;
  uniform float uOrganic;
  uniform float uRound;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uLive;
  uniform float uSun;
  uniform vec2 uSunAt;
  uniform int uFx;
  varying vec2 vUv;
  const float A = 1.7777778;
  ${NOISE}

  // The relief has 256 steps. Magnified, those steps would show as contour lines, so it is read softly.
  float relief(vec2 p) {
    vec2 o = vec2(0.0036, 0.0064);
    return (texture2D(uRelief, p + o * vec2(0.4, 1.0), 3.0).r + texture2D(uRelief, p + o * vec2(1.0, -0.4), 3.0).r
          + texture2D(uRelief, p - o * vec2(0.4, 1.0), 3.0).r + texture2D(uRelief, p - o * vec2(1.0, -0.4), 3.0).r) * 0.25;
  }

  void main() {
    vec2 uv = vUv;
    float depth = uDepth0;
    if (uHasRelief > 0.5) {
      vec2 p = uv;
      for (int i = 0; i < 5; i++) {
        depth = relief(p);
        float d = depth - uDepth0;
        p = uPortal.xy + (uv - uPortal.xy) / max(0.35, 1.0 + d * uDolly) - uShift * d;
      }
      uv = clamp(p, 0.001, 0.999);
    }

    // Water moves: only the lake, only its blue surface.
    if (uFx == 6 && uLive > 0.0) {
      vec3 c0 = texture2D(uMap, uv).rgb;
      float water = smoothstep(0.02, 0.16, c0.b - c0.r) * smoothstep(0.645, 0.60, uv.y) * smoothstep(0.17, 0.26, uv.y + uv.x * 0.0);
      float far = smoothstep(0.2, 0.62, uv.y);
      float w = sin(uv.y * mix(240.0, 620.0, far) + uTime * 1.7 + vnoise(uv * vec2(9.0, 40.0) + uTime * 0.25) * 6.0);
      uv += vec2(w * 0.0008, cos(uv.y * 260.0 - uTime * 1.2) * 0.0005) * water * uLive;
    }

    vec3 col = texture2D(uMap, uv).rgb;
    float l = luma(col);
    float lamp = smoothstep(0.05, 0.25, l - luma(texture2D(uMap, uv, 4.0).rgb));
    // Neighbouring lights shimmer a little apart; a steeper pattern would draw contour lines of its own.
    float clock = vnoise(uv * vec2(A, 1.0) * 70.0) * 5.0;
    float blink = sin(uTime * 1.5 + clock) * sin(uTime * 0.63 + clock * 1.7);

    if (uFx == 0) {
      // Orbit: city lights shimmer through the air; the sun waits behind the limb.
      col *= 1.0 + lamp * smoothstep(0.0, 0.14, col.r - col.b) * 0.45 * blink * uLive;
      vec2 s = (uv - uSunAt) * vec2(A, 1.0);
      float r = length(s);
      float glow = exp(-r * 7.5) * 0.85 + exp(-r * 2.4) * 0.30;
      float streak = exp(-abs(s.y) * 90.0) * exp(-abs(s.x) * 2.2) * 0.55;
      col += (vec3(1.0, 0.66, 0.34) * glow + vec3(0.65, 0.78, 1.0) * streak) * uSun * (0.94 + 0.06 * sin(uTime * 0.8));
    } else if (uFx == 1) {
      col += vec3(1.0, 0.82, 0.6) * exp(-length((uv - vec2(0.98, 0.72)) * vec2(A, 1.0)) * 2.2) * (0.10 + 0.03 * sin(uTime * 0.5)) * uLive;
    } else if (uFx == 2) {
      // Data hall: requests run through the aisle as waves of light, towards the far wall.
      float reach = length((uv - uPortal.xy) * vec2(A, 1.0));
      float wave = pow(0.5 + 0.5 * sin(9.0 / (reach + 0.16) + uTime * 1.9), 14.0) * smoothstep(0.16, 0.5, reach);
      col += vec3(0.42, 0.55, 1.0) * wave * 0.10 * uLive;
      col *= 1.0 + lamp * 0.25 * blink * uLive;
    } else if (uFx == 3) {
      col *= 1.0 + (0.025 * sin(uTime * 2.1) + 0.02 * sin(uTime * 5.3)) * smoothstep(0.1, 0.5, col.r - col.b) * uLive;
    } else if (uFx == 4) {
      // Circuit board: signals leave the processor along the gold traces.
      float gold = smoothstep(0.02, 0.2, col.r - col.b) * smoothstep(-0.02, 0.10, l - luma(texture2D(uMap, uv, 3.0).rgb));
      float along = length((uv - uPortal.xy) * vec2(A, 1.35));
      float lane = vnoise(vec2(floor(uv.y * 74.0) * 3.7, 1.0)) * 9.0;
      float pulse = pow(0.5 + 0.5 * sin(along * 15.0 - uTime * 2.4 + lane), 18.0);
      col += (vec3(1.0, 0.78, 0.34) * 1.15 * gold + vec3(0.2, 0.9, 0.55) * 0.05) * pulse * uLive * smoothstep(0.2, 0.42, along);
    } else if (uFx == 5) {
      // Library: daylight from the window falls through dusty air.
      vec2 q = (uv - vec2(uPortal.x, uPortal.y - 0.05)) * vec2(A, 1.0);
      float ang = atan(q.x, -q.y);
      float shaft = smoothstep(0.62, 0.15, abs(ang - 0.42)) * exp(-length(q) * 1.5) * smoothstep(0.02, 0.3, length(q));
      float rays = 0.55 + 0.45 * vnoise(vec2(ang * 16.0, uTime * 0.12));
      col += vec3(0.62, 0.78, 1.0) * shaft * rays * 0.30 * uLive;
      col *= 1.0 + lamp * 0.12 * blink * uLive;
    }

    // Border of this picture while it still hangs inside the previous one.
    vec2 e = min(vUv, 1.0 - vUv) * vec2(A, 1.0);
    float a;
    if (uOrganic > 0.0) {
      vec2 c = (vUv - 0.5) * 2.0;
      float n = vnoise(vUv * vec2(5.0, 4.0) + 3.0) * 0.55 + vnoise(vUv * vec2(13.0, 9.0)) * 0.25;
      // A gap in the clouds that widens until its rim has left the window.
      float open = (1.0 - uOrganic) * 1.4;
      float cloud = 1.0 - smoothstep(0.52 + open, 1.0 + open, length(c * vec2(1.0, 1.05)) + (n - 0.4) * 0.5);
      a = cloud * smoothstep(0.0, max(uEdge, 0.0005), min(e.x, e.y) - uOrganic * 0.34 * (1.0 - n));
    } else {
      vec2 k = max(vec2(uRound) - e, 0.0);
      float inset = uRound - length(k);
      float d = min(min(e.x, e.y), inset + step(min(k.x, k.y), 0.0) * 10.0);
      a = smoothstep(0.0, max(uEdge, 0.0005), d);
    }
    gl_FragColor = vec4(col, a * uOpacity);
  }
`;

/** Cut-out layers in front of a picture. uDrift slides soft ones (clouds) past each other. */
export const frontVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vWorld;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xy;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
export const frontFragment = /* glsl */ `
  uniform vec4 uClip;
  uniform float uClipSoft;
  varying vec2 vWorld;
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uDrift;
  varying vec2 vUv;
  void main() {
    vec4 t;
    if (uDrift > 0.0) {
      vec2 a = vUv + vec2(sin(uTime * 0.05) * uDrift, 0.0);
      vec2 b = vec2(1.0 - vUv.x, vUv.y) * vec2(1.12, 1.06) - vec2(0.06 + sin(uTime * 0.037 + 1.0) * uDrift * 1.6, 0.0);
      vec4 p = texture2D(uMap, a), q = texture2D(uMap, clamp(b, 0.002, 0.998));
      t = mix(q * vec4(1.0, 1.0, 1.0, 0.7), p, p.a);
      t.a = max(p.a, q.a * 0.7);
    } else {
      t = texture2D(uMap, vUv);
    }
    // Until the camera is inside, the foreground is only seen through the frame, like the rest of the room.
    vec2 k = uClip.zw - abs(vWorld - uClip.xy);
    float inside = smoothstep(0.0, uClipSoft, min(k.x, k.y));
    gl_FragColor = vec4(t.rgb, t.a * uOpacity * inside);
  }
`;

/** The name: it stands behind the planet, so the limb of the Earth really covers it. */
export const nameVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vPlate;
  uniform vec3 uPlate;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vPlate = (w.xy - uPlate.xy) / uPlate.z / vec2(1.7777778, 1.0) + 0.5;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
export const nameFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uMatte;
  uniform float uHasMatte;
  uniform float uOpacity;
  uniform float uSun;
  uniform vec2 uSunAt;
  varying vec2 vUv;
  varying vec2 vPlate;
  void main() {
    vec4 t = texture2D(uMap, vUv);
    float earth = uHasMatte > 0.5 ? smoothstep(0.15, 0.85, texture2D(uMatte, clamp(vPlate, 0.0, 1.0), 2.0).r) : 0.0;
    float r = length((vPlate - uSunAt) * vec2(1.7777778, 1.0));
    vec3 lit = mix(t.rgb, t.rgb * vec3(1.0, 0.80, 0.58), exp(-r * 2.6) * uSun * 0.8);
    // Letters darken towards the limb, like anything seen through that much air.
    float low = smoothstep(0.0, 0.10, vPlate.y - 0.5);
    gl_FragColor = vec4(lit * mix(0.66, 0.95, low), t.a * (1.0 - earth) * uOpacity);
  }
`;

export const spriteFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uMatte;
  uniform float uHasMatte;
  uniform float uBehind;
  uniform float uOpacity;
  uniform float uDim;
  varying vec2 vUv;
  varying vec2 vPlate;
  void main() {
    vec4 t = texture2D(uMap, vUv);
    float earth = uHasMatte > 0.5 ? texture2D(uMatte, clamp(vPlate, 0.0, 1.0)).r : 0.0;
    gl_FragColor = vec4(t.rgb * uDim, t.a * uOpacity * (1.0 - earth * uBehind));
  }
`;

/** Dust in the air of every scene: it streams past the camera whenever the camera moves. */
export const dustVertex = /* glsl */ `
  uniform float uZoom;
  uniform float uTime;
  uniform float uPixel;
  uniform float uSpeed;
  uniform vec2 uCenter;
  attribute vec3 aSeed;
  varying float vA;
  void main() {
    float z = fract(aSeed.z - uZoom * 0.55 - uTime * 0.0045);
    float near = 0.13 / (z + 0.05);
    vec2 p = uCenter + aSeed.xy * near + vec2(sin(uTime * 0.11 + aSeed.z * 40.0), cos(uTime * 0.09 + aSeed.x * 30.0)) * 0.012;
    vA = smoothstep(1.0, 0.75, z) * smoothstep(0.0, 0.12, z) * (0.35 + 0.65 * fract(aSeed.z * 17.0));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 0.0, 1.0);
    gl_PointSize = uPixel * (1.0 + near * 2.2) * (1.0 + uSpeed * 0.6);
  }
`;
export const dustFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vA;
  void main() {
    float a = smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(uColor * a * vA * uOpacity, 1.0);
  }
`;

/** Last pass: motion blur along the dive, glow, grain, and the blueprint view. */
export const finalFragment = /* glsl */ `
  uniform sampler2D uScene;
  uniform vec2 uSize;
  uniform vec2 uCenter;
  uniform float uBlur;
  uniform float uGlow;
  uniform float uTime;
  uniform float uVignette;
  uniform vec3 uBlue;
  uniform vec3 uLens;
  varying vec2 vUv;
  ${NOISE}

  vec3 soft(vec2 uv, float lod) {
    vec2 o = exp2(lod) * 0.5 / uSize;
    return (textureLod(uScene, uv + vec2(o.x, o.y), lod).rgb + textureLod(uScene, uv + vec2(-o.x, o.y), lod).rgb
          + textureLod(uScene, uv + vec2(o.x, -o.y), lod).rgb + textureLod(uScene, uv - o, lod).rgb) * 0.25;
  }

  vec3 blueprint(vec2 uv) {
    vec2 px = 1.6 / uSize;
    float l = luma(textureLod(uScene, uv - vec2(px.x, 0.0), 1.0).rgb), r = luma(textureLod(uScene, uv + vec2(px.x, 0.0), 1.0).rgb);
    float d = luma(textureLod(uScene, uv - vec2(0.0, px.y), 1.0).rgb), u = luma(textureLod(uScene, uv + vec2(0.0, px.y), 1.0).rgb);
    float m = luma(soft(uv, 5.0));
    float g = length(vec2(r - l, u - d)) / (0.10 + m * 0.55);
    float line = smoothstep(0.06, 0.55, g);
    vec2 cell = abs(fract(gl_FragCoord.xy / 48.0) - 0.5);
    float grid = smoothstep(0.485, 0.5, max(cell.x, cell.y)) * 0.10;
    vec3 paper = mix(vec3(0.020, 0.055, 0.135), vec3(0.035, 0.10, 0.22), luma(soft(uv, 4.0)));
    return paper + vec3(0.22, 0.55, 0.95) * grid + mix(vec3(0.20, 0.55, 0.95), vec3(0.82, 0.93, 1.0), line) * line;
  }

  void main() {
    vec2 toC = uCenter - vUv;
    vec3 col;
    if (uBlur > 0.0015) {
      float j = hash(gl_FragCoord.xy + fract(uTime) * 61.0);
      col = vec3(0.0);
      float w = 0.0;
      for (int i = 0; i < 12; i++) {
        float t = (float(i) + j) / 12.0;
        float k = 1.0 - t * 0.55;
        vec2 p = vUv + toC * uBlur * t;
        // The faintest split of red and blue, only while moving fast.
        col += vec3(texture2D(uScene, p + toC * uBlur * 0.03).r, texture2D(uScene, p).g, texture2D(uScene, p - toC * uBlur * 0.03).b) * k;
        w += k;
      }
      col /= w;
    } else {
      col = texture2D(uScene, vUv).rgb;
    }

    vec3 g = max(soft(vUv, 3.0) - 0.62, 0.0) * 0.5 + max(soft(vUv, 4.0) - 0.58, 0.0) * 0.6 + max(soft(vUv, 5.0) - 0.52, 0.0) * 0.7;
    col += g * uGlow;

    float edge = length((vUv - 0.5) * vec2(1.0, 0.9)) * 1.4142;
    col *= 1.0 - uVignette * smoothstep(0.55, 1.15, edge);
    col += (hash(gl_FragCoord.xy + fract(uTime * 7.0) * 113.0) - 0.5) * 0.022;

    if (uBlue.z > 1.0 || uLens.z > 1.0) {
      float inB = uBlue.z > 1.0 ? 1.0 - smoothstep(-2.0, 0.0, length(gl_FragCoord.xy - uBlue.xy) - uBlue.z) : 0.0;
      float dl = length(gl_FragCoord.xy - uLens.xy) - uLens.z;
      float inL = uLens.z > 1.0 ? 1.0 - smoothstep(-1.5, 0.0, dl) : 0.0;
      vec3 bp = blueprint(vUv);
      col = mix(col, bp, inB * (1.0 - inL));
      col += vec3(0.4, 0.75, 1.0) * exp(-dl * dl * 0.12) * step(1.0, uLens.z) * inB;
      float rim = length(gl_FragCoord.xy - uBlue.xy) - uBlue.z;
      col += vec3(0.4, 0.75, 1.0) * exp(-abs(rim) * 0.06) * 0.5 * step(1.0, uBlue.z);
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;
