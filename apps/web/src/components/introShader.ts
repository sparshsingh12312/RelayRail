/**
 * The intro scene as one fragment shader: night fog on an Indian broad-gauge line, raymarched as a
 * real volume. A train's twin headlamps cut beams through the fog as it comes at the camera, a
 * signal changes from red to green, the train thunders past with its lit windows smeared by speed,
 * and the fog then burns away in wisps to reveal the site underneath.
 *
 * Everything the shader needs that changes over time is computed in JS and passed as uniforms, so
 * the timeline lives in one place (Intro.tsx).
 */
export const VERT = /* glsl */ `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const FRAG = /* glsl */ `
precision highp float;

uniform vec2 uRes;
uniform float uTime;
uniform float uTrainZ;   // z of the train's nose; it runs toward +z, the camera sits near z = 2
uniform float uSpeed;    // metres per second, for motion blur and fog push
uniform float uSignal;   // 0 red, 1 green
uniform float uReveal;   // 0 fogged in, 1 fog gone and the page fully shown
uniform float uShake;
uniform float uFade;     // fade in from black

const float GAUGE = 0.838;      // half of India's 1676 mm broad gauge
const float HALF_W = 1.6;       // half the width of the train
const float H_TOP = 4.2;
const float H_BOT = 0.45;
const vec3 LAMP_COL = vec3(1.0, 0.9, 0.74);

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x),
        mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x),
        mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

float fbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 3; i++) {
    s += a * noise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return s / 0.875;
}

/** Fog extinction at a point: drifting banks, thicker low down, pushed ahead of the train. */
float fogAt(vec3 p) {
  vec3 q = p;
  float near = exp(-abs(p.z - uTrainZ) * 0.12) * exp(-abs(p.x) * 0.25);
  q.z -= near * uSpeed * 0.12;
  q.x += near * sin(p.z * 0.3 + uTime * 3.0) * 1.2;
  q += vec3(0.35, 0.05, 0.9) * uTime;
  float n = fbm(q * vec3(0.16, 0.24, 0.12));
  float banks = smoothstep(0.28, 0.85, n);
  float height = exp(-max(p.y, 0.0) * 0.11);
  return (0.018 + 0.09 * banks) * height;
}

/** Henyey-Greenstein: fog scatters light mostly forward, so beams aimed at you glow. */
float phase(float c) {
  const float g = 0.55;
  float d = 1.0 + g * g - 2.0 * g * c;
  return (1.0 - g * g) / (4.0 * 3.14159 * d * sqrt(d));
}

vec3 lampPos(int i) {
  if (i == 0) return vec3(-0.42, 3.72, uTrainZ + 0.1);
  return vec3(0.42, 3.72, uTrainZ + 0.1);
}

vec3 signalPos() { return vec3(4.4, 4.7, -24.0); }
vec3 signalCol() { return mix(vec3(1.0, 0.08, 0.04), vec3(0.1, 1.0, 0.45), uSignal); }

/** How strongly a headlamp lights point p (beam cone, distance, shadow of the fog in between). */
float lampLight(vec3 p, vec3 lp, float sigma, out vec3 l) {
  vec3 v = p - lp;
  float d2 = dot(v, v);
  l = v * inversesqrt(d2);
  float cone = smoothstep(0.86, 0.985, dot(l, normalize(vec3(0.0, -0.07, 1.0))));
  float front = smoothstep(uTrainZ - 0.2, uTrainZ + 0.6, p.z);
  float spill = 0.02;
  return (cone + spill) * front * exp(-sigma * sqrt(d2)) / (d2 + 1.5);
}

/** Lit windows along the side of the coaches, blurred by speed. */
vec3 sideWindows(vec3 p) {
  float u = uTrainZ - p.z;               // metres back from the nose
  if (u < 19.0) return vec3(0.0);        // the locomotive has no windows
  u -= 19.0;
  float coach = mod(u, 23.4);
  float inCoach = step(1.4, coach) * step(coach, 22.6);
  float blur = 0.08 + uSpeed * 0.028;
  float w = smoothstep(-blur, blur, 0.5 - abs(mod(u, 1.9) - 0.95));
  float band = smoothstep(1.95, 2.05, p.y) * smoothstep(2.8, 2.7, p.y);
  float flicker = 0.85 + 0.15 * hash2(vec2(floor(u / 23.4), 3.0));
  return vec3(1.0, 0.72, 0.42) * (0.35 + 0.75 * w) * band * inCoach * flicker;
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = (frag - 0.5 * uRes) / uRes.y;

  // Camera: beside the line at head height, looking down the track into the fog.
  vec3 ro = vec3(3.0, 1.65, 2.0);
  float sh = uShake;
  ro += sh * vec3(sin(uTime * 61.0), sin(uTime * 47.0 + 1.0), 0.0) * 0.035;
  vec3 ta = vec3(-0.35, 1.95, -60.0);
  vec3 fw = normalize(ta - ro);
  vec3 rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(rt, fw);
  float zoom = 1.55 + (uReveal * 0.25);
  vec3 rd = normalize(fw * zoom + uv.x * rt + uv.y * up);

  // Surfaces: the train (a long box) and the ground.
  float tHit = 1e5;
  int kind = 0; // 0 sky, 1 ground, 2 train nose, 3 train side
  vec3 bmin = vec3(-HALF_W, H_BOT, uTrainZ - 400.0);
  vec3 bmax = vec3(HALF_W, H_TOP, uTrainZ);
  vec3 inv = 1.0 / rd;
  vec3 t0 = (bmin - ro) * inv;
  vec3 t1 = (bmax - ro) * inv;
  vec3 tn = min(t0, t1);
  vec3 tf = max(t0, t1);
  float tN = max(max(tn.x, tn.y), tn.z);
  float tF = min(min(tf.x, tf.y), tf.z);
  if (tN > 0.0 && tN < tF) {
    tHit = tN;
    kind = (tN == tn.z) ? 2 : 3;
  }
  if (rd.y < 0.0) {
    float tg = -ro.y / rd.y;
    if (tg < tHit && tg < 300.0) { tHit = tg; kind = 1; }
  }

  // March the fog up to the first surface.
  float fogLeft = 1.0 - smoothstep(0.0, 0.7, uReveal);
  float sigAvg = 0.05 * fogLeft;
  float tMax = min(tHit, 90.0);
  const int STEPS = 36;
  float dt = tMax / float(STEPS);
  float jitter = hash2(frag + fract(uTime * 7.3) * 91.0);
  vec3 col = vec3(0.0);
  float T = 1.0;
  vec3 ambient = vec3(0.075, 0.095, 0.125);
  for (int i = 0; i < STEPS; i++) {
    float t = (float(i) + jitter) * dt;
    vec3 p = ro + rd * t;
    float s = fogAt(p) * fogLeft;
    if (s < 0.0005) continue;
    vec3 light = ambient;
    for (int k = 0; k < 2; k++) {
      vec3 l;
      float e = lampLight(p, lampPos(k), sigAvg, l);
      light += LAMP_COL * 820.0 * e * phase(dot(l, -rd));
    }
    vec3 sv = p - signalPos();
    float sd2 = dot(sv, sv);
    light += signalCol() * 14.0 * phase(dot(sv * inversesqrt(sd2), -rd)) / (sd2 + 0.6);
    float a = exp(-s * dt);
    col += T * light * (1.0 - a);
    T *= a;
  }

  // Surface shading.
  vec3 surf = vec3(0.0);
  vec3 p = ro + rd * tHit;
  if (kind == 1) {
    float gravel = 0.6 + 0.5 * noise(p * 9.0);
    surf = vec3(0.03, 0.031, 0.034) * gravel;
    float sl = step(abs(p.x), 1.35) * step(mod(p.z, 0.65), 0.24);
    surf = mix(surf, vec3(0.055, 0.055, 0.06), sl);
    for (int k = 0; k < 2; k++) {
      vec3 l;
      float e = lampLight(p, lampPos(k), sigAvg, l);
      surf += LAMP_COL * 900.0 * e * max(-l.y, 0.0) * 0.06;
    }
    float rail = smoothstep(0.045, 0.02, abs(abs(p.x) - GAUGE));
    float ahead = step(uTrainZ, p.z);
    float glint = exp(-(p.z - uTrainZ) * 0.045) * ahead * 3.5 + 0.04;
    surf = mix(surf, vec3(0.7, 0.74, 0.8) * glint, rail);
    float fade = exp(-tHit * 0.002);
    surf *= fade;
  } else if (kind == 2) {
    surf = vec3(0.015, 0.018, 0.024);
    vec2 m = vec2(abs(p.x) - 1.15, p.y - 1.0);
    surf += vec3(1.0, 0.55, 0.15) * 0.6 * smoothstep(0.12, 0.05, length(m));
  } else if (kind == 3) {
    surf = vec3(0.014, 0.017, 0.022) + sideWindows(p);
    surf += vec3(0.04, 0.05, 0.07) * smoothstep(3.6, 3.65, p.y) * smoothstep(3.75, 3.7, p.y);
  } else {
    surf = mix(vec3(0.02, 0.026, 0.034), vec3(0.004, 0.006, 0.01), clamp(rd.y * 3.0, 0.0, 1.0));
  }
  col += T * surf;

  // Glare where you look straight into a lamp: core, halo and a lens streak.
  for (int k = 0; k < 3; k++) {
    vec3 lp = k < 2 ? lampPos(k) : signalPos();
    vec3 lc = k < 2 ? LAMP_COL * 820.0 : signalCol() * 10.0;
    vec3 dl = lp - ro;
    float D = length(dl);
    vec3 n = dl / D;
    if (dot(n, fw) < 0.0) continue;
    vec3 diff = rd - n;
    float dx = dot(diff, rt);
    float dy = dot(diff, up);
    float a2 = dx * dx + dy * dy;
    float vis = exp(-sigAvg * D * 1.3) / (D * D + 1.0);
    float core = exp(-a2 * 60000.0);
    float halo = 0.0025 / (a2 + 0.0004);
    float streak = k < 2 ? exp(-abs(dy) * 500.0) * exp(-abs(dx) * 4.0) * 0.35 : 0.0;
    col += lc * vis * (core * 0.8 + halo * 0.04 + streak);
  }

  // Grade: cold shadows, filmic curve, vignette, grain.
  col = aces(col * 1.15);
  col = pow(col, vec3(0.92, 0.96, 1.0));
  vec2 q = frag / uRes;
  col *= 0.35 + 0.65 * pow(16.0 * q.x * q.y * (1.0 - q.x) * (1.0 - q.y), 0.22);
  col += (hash2(frag + fract(uTime) * 300.0) - 0.5) * 0.035;
  col *= uFade;

  // Reveal: the fog burns away in wisps, with a faint bright rim on each edge.
  float wisps = fbm(vec3(uv * 1.7 + vec2(uTime * 0.15, 0.0), uTime * 0.5)) * 0.55
    + 0.45 * (1.0 - length(uv * vec2(0.8, 1.0)));
  float r = uReveal * 1.5 - 0.25;
  float alpha = smoothstep(r - 0.16, r + 0.16, 1.0 - wisps);
  // As the fog lifts, what is left of it catches a little light before it goes.
  col += vec3(0.1, 0.12, 0.15) * smoothstep(0.0, 0.5, uReveal) * (1.0 - smoothstep(0.6, 1.0, alpha));
  gl_FragColor = vec4(col * alpha, alpha);
}
`;
