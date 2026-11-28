// GLSL ES 3.0 (WebGL2). q = normierte Ausgabekoordinate, (0,0) oben links.

export const VERT = `#version 300 es
in vec2 aPos;
out vec2 q;
void main() {
  q = aPos;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, 1.0 - aPos.y * 2.0, 0.0, 1.0);
}`;

/** Zeichnet eine Ebene (Bild/Video/Text) mit Transformation + Farbfilter */
export const LAYER_FRAG = `#version 300 es
precision highp float;
in vec2 q;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uFit;      // Skalierung für cover/contain
uniform vec2 uPivot;
uniform float uZoom;
uniform vec2 uOffset;
uniform float uOpacity;
uniform bool uFlipY;
// Filter
uniform float uExposure, uContrast, uSaturation, uTemperature, uFade, uVignette, uGrain, uMono;
uniform vec3 uTint, uShadows, uHighlights;
uniform float uSeed;
uniform bool uFilter;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }

void main() {
  vec2 p = uPivot + (q - uPivot) / uZoom - uOffset;
  vec2 uv = 0.5 + (p - 0.5) * uFit;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { outColor = vec4(0.0); return; }
  if (uFlipY) uv.y = 1.0 - uv.y;
  vec4 c = texture(uTex, uv);
  if (uFilter && c.a > 0.0) {
    vec3 col = c.rgb / c.a;
    col *= pow(2.0, uExposure);
    col += vec3(uTemperature, uTemperature * 0.2, -uTemperature) * 0.5;
    col *= uTint;
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col += uShadows * (1.0 - smoothstep(0.0, 0.5, l)) + uHighlights * smoothstep(0.5, 1.0, l);
    col = mix(col, vec3(l), uMono);
    col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uSaturation);
    col = (col - 0.5) * uContrast + 0.5;
    col = mix(vec3(uFade), vec3(1.0 - uFade * 0.3), col);
    float d = distance(q, vec2(0.5));
    col *= 1.0 - uVignette * smoothstep(0.3, 0.85, d);
    col += (hash(q * 1000.0) - 0.5) * uGrain;
    c = vec4(clamp(col, 0.0, 1.0) * c.a, c.a);
  }
  outColor = c * uOpacity;
}`;

/** Übergänge zwischen zwei bereits gerenderten Bildern (FBOs) */
export const TRANSITION_FRAG = `#version 300 es
precision highp float;
in vec2 q;
out vec4 outColor;
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uP;
uniform int uType;
uniform float uSeed;
uniform vec2 uRes;

vec4 A(vec2 p) { return texture(uA, vec2(p.x, 1.0 - p.y)); }
vec4 B(vec2 p) { return texture(uB, vec2(p.x, 1.0 - p.y)); }
vec4 Ain(vec2 p) { return (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) ? vec4(0,0,0,1) : A(p); }
vec4 Bin(vec2 p) { return (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) ? vec4(0,0,0,1) : B(p); }
float rnd(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
float ease(float t) { return t * t * (3.0 - 2.0 * t); }

vec4 blurA(vec2 p, float r) {
  vec4 s = vec4(0.0);
  for (int x = -3; x <= 3; x++) for (int y = -3; y <= 3; y++) s += A(p + vec2(float(x), float(y)) * r / 3.0 / uRes * vec2(uRes.y / uRes.x, 1.0) * 0.6);
  return s / 49.0;
}
vec4 blurB(vec2 p, float r) {
  vec4 s = vec4(0.0);
  for (int x = -3; x <= 3; x++) for (int y = -3; y <= 3; y++) s += B(p + vec2(float(x), float(y)) * r / 3.0 / uRes * vec2(uRes.y / uRes.x, 1.0) * 0.6);
  return s / 49.0;
}

void main() {
  float p = clamp(uP, 0.0, 1.0);
  float e = ease(p);
  float soft = 0.015;
  vec4 c;
  if (uType == 0) { c = mix(A(q), B(q), p); }
  else if (uType == 1) { c = p < 0.5 ? mix(A(q), vec4(0,0,0,1), p * 2.0) : mix(vec4(0,0,0,1), B(q), (p - 0.5) * 2.0); }
  else if (uType == 2) {
    float f = 1.0 - abs(p - 0.5) * 2.0;
    vec4 base = p < 0.5 ? A(q) : B(q);
    c = mix(base, vec4(1.0), pow(f, 1.5));
  }
  else if (uType == 3) { c = mix(A(q), B(q), smoothstep(1.0 - e - soft, 1.0 - e + soft, q.x)); }
  else if (uType == 4) { c = mix(B(q), A(q), smoothstep(e - soft, e + soft, q.x)); }
  else if (uType == 5) { c = mix(A(q), B(q), smoothstep(1.0 - e - soft, 1.0 - e + soft, q.y)); }
  else if (uType == 6) { c = mix(B(q), A(q), smoothstep(e - soft, e + soft, q.y)); }
  else if (uType == 7) { c = q.x < 1.0 - e ? A(q + vec2(e, 0.0)) : B(q - vec2(1.0 - e, 0.0)); }
  else if (uType == 8) { c = q.x > e ? A(q - vec2(e, 0.0)) : B(q + vec2(1.0 - e, 0.0)); }
  else if (uType == 9) { c = q.y < 1.0 - e ? A(q + vec2(0.0, e)) : B(q - vec2(0.0, 1.0 - e)); }
  else if (uType == 10) { c = q.y > e ? A(q - vec2(0.0, e)) : B(q + vec2(0.0, 1.0 - e)); }
  else if (uType == 11) {
    vec4 a = A(0.5 + (q - 0.5) / (1.0 + e * 1.5));
    vec4 b = B(0.5 + (q - 0.5) / (0.6 + 0.4 * e));
    c = mix(a, b, smoothstep(0.35, 0.75, p));
  }
  else if (uType == 12) {
    vec4 a = Ain(0.5 + (q - 0.5) * (1.0 + e * 0.8));
    vec4 b = B(0.5 + (q - 0.5) / (1.6 - 0.6 * e));
    c = mix(a, b, smoothstep(0.3, 0.7, p));
  }
  else if (uType == 13) {
    float t = floor(p * 18.0);
    float band = floor(q.y * 24.0);
    float r = rnd(vec2(band, t));
    float amt = sin(p * 3.14159) * 0.12;
    vec2 off = vec2((r - 0.5) * amt * step(0.4, r), 0.0);
    bool useB = rnd(vec2(band * 3.1, t + 7.0)) < p;
    vec2 pq = q + off;
    float split = amt * 0.15;
    vec4 base = useB ? B(pq) : A(pq);
    float rr = useB ? B(pq + vec2(split, 0.0)).r : A(pq + vec2(split, 0.0)).r;
    float bb = useB ? B(pq - vec2(split, 0.0)).b : A(pq - vec2(split, 0.0)).b;
    c = vec4(rr, base.g, bb, 1.0);
    if (rnd(vec2(t, band * 0.7)) > 0.97) c.rgb = vec3(1.0) - c.rgb;
  }
  else if (uType == 14) {
    float r = sin(p * 3.14159) * 40.0;
    c = mix(blurA(q, r), blurB(q, r), smoothstep(0.3, 0.7, p));
  }
  else if (uType == 15) {
    vec2 d = (q - 0.5) * vec2(uRes.x / uRes.y, 1.0);
    float rad = e * 0.75;
    c = mix(B(q), A(q), smoothstep(rad - 0.01, rad + 0.01, length(d)));
  }
  else if (uType == 16) {
    float s = max(1.0, sin(p * 3.14159) * 60.0);
    vec2 cell = s / uRes;
    vec2 pq = (floor(q / cell) + 0.5) * cell;
    c = p < 0.5 ? A(pq) : B(pq);
  }
  else {
    float ang = e * 6.28318 * 0.5;
    vec2 d = q - 0.5;
    float asp = uRes.x / uRes.y;
    d.x *= asp;
    float s1 = 1.0 + e * 2.0;
    mat2 r1 = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
    vec2 pa = r1 * d / s1; pa.x /= asp;
    float ang2 = (1.0 - e) * -3.14159;
    mat2 r2 = mat2(cos(ang2), -sin(ang2), sin(ang2), cos(ang2));
    vec2 pb = r2 * d * (1.0 + (1.0 - e) * 2.0); pb.x /= asp;
    c = mix(Ain(pa + 0.5), Bin(pb + 0.5), smoothstep(0.4, 0.6, p));
  }
  outColor = c;
}`;
