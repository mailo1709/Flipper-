// GLSL ES 3.0 (WebGL2). q = normierte Ausgabekoordinate, (0,0) oben links.

export const VERT = `#version 300 es
in vec2 aPos;
out vec2 q;
void main() {
  q = aPos;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, 1.0 - aPos.y * 2.0, 0.0, 1.0);
}`;

/**
 * Zeichnet eine Ebene (Bild/Video/Text):
 * Transform (Position/Größe/Drehung) → Effekt-Verzerrung → Ken Burns → Fit → Chroma Key → Filter → Effekt-Farbe → Maske.
 */
export const LAYER_FRAG = `#version 300 es
precision highp float;
in vec2 q;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uFit;
uniform vec2 uPivot;
uniform float uScale;
uniform float uRot;
uniform float uAspect;
uniform bool uRecenter;
uniform float uZoom;
uniform vec2 uOffset;
uniform float uOpacity;
uniform vec2 uFlip;
uniform highp sampler3D uLut;
uniform float uLutMix;
uniform float uLutSize;
uniform highp sampler3D uLut2;
uniform float uLut2Mix;
uniform float uLut2Size;
uniform sampler2D uMatte;
uniform bool uUseMatte;
uniform vec4 uCrop;
// Filter
uniform bool uFilter;
uniform float uExposure, uContrast, uSaturation, uTemperature, uFade, uVignette, uGrain, uMono;
uniform vec3 uTint, uShadows, uHighlights;
uniform float uSeed;
// Chroma Key
uniform bool uChroma;
uniform vec3 uKeyColor;
uniform float uSim, uSmooth;
// Maske
uniform int uMask;
uniform vec4 uMaskRect;
uniform float uMaskFeather;
uniform bool uMaskInvert;
// Farbseite (Profi-Farbkorrektur)
uniform bool uGrade;
// Bereich (Power Window): 0 aus, 1 Kreis, 2 Rechteck, 3 Verlauf, 4 freie Form
uniform int uWin;
uniform vec4 uWinRect;
uniform float uWinRot;
uniform float uWinFeather;
uniform bool uWinInvert;
uniform vec2 uWinPts[12];
uniform int uWinN;
uniform vec3 uLift, uGamma, uGain, uOffs;
uniform float uTintG, uVib, uShad, uHigh, uWhite, uBlack, uHueG, uSharp;
uniform sampler2D uCurve;
uniform bool uCurves;
uniform bool uHslOn;
uniform vec3 uHsl[8];
uniform bool uQual, uQShow, uQInvert;
uniform vec3 uQHue;   // Farbton-Mitte, Breite (Grad), Weichheit
uniform vec4 uQRange; // Sättigung von/bis, Helligkeit von/bis
uniform vec3 uQCorr;  // Farbton, Sättigung, Helligkeit in der Auswahl
// Vorher/Nachher: links von uSplit (0..1) ohne Farbkorrektur; < 0 = aus
uniform float uSplit;
// Effekt
uniform int uEffect;
uniform float uFx;
uniform float uTime;

const float PI = 3.14159265;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
float hash1(float n) { return fract(sin(n) * 43758.5453); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

vec4 S(vec2 box) {
  vec2 kb = 0.5 + (box - 0.5) / uZoom - uOffset;
  vec2 uv = 0.5 + (kb - 0.5) * uFit;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
  uv = mix(uv, 1.0 - uv, uFlip);
  vec2 cuv = mix(uCrop.xy, uCrop.zw, uv);
  vec4 tc = texture(uTex, cuv);
  if (uUseMatte) tc *= smoothstep(0.3, 0.7, texture(uMatte, cuv).a);
  return tc;
}

vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }

vec2 fxUV(vec2 b) {
  float I = uFx;
  vec2 c = b - 0.5;
  if (uEffect == 1) b.x += sin(b.y * 40.0 + uTime * 9.0) * 0.003 * I + (hash1(floor(uTime * 12.0) + floor(b.y * 60.0)) - 0.5) * 0.004 * I;
  else if (uEffect == 3) { float t = floor(uTime * 14.0); float band = floor(b.y * 22.0); float r = hash1(band * 7.1 + t); if (r > 1.0 - 0.35 * I) b.x += (hash1(band + t * 3.3) - 0.5) * 0.12 * I; }
  else if (uEffect == 8) { float n = mix(160.0, 22.0, I); b = (floor(b * vec2(n * 0.5625, n)) + 0.5) / vec2(n * 0.5625, n); }
  else if (uEffect == 9) { if (b.x > 0.5) b.x = 1.0 - b.x; }
  else if (uEffect == 10) { if (b.y > 0.5) b.y = 1.0 - b.y; }
  else if (uEffect == 11) { vec2 v = c * vec2(uAspect, 1.0); float a = atan(v.y, v.x); float r = length(v); float seg = PI / 3.0; a = mod(a, seg); a = abs(a - seg * 0.5); b = 0.5 + vec2(cos(a), sin(a)) * r / vec2(uAspect, 1.0); }
  else if (uEffect == 16) { float p = pow(abs(sin(uTime * PI * 2.0)), 8.0); b = 0.5 + c / (1.0 + 0.1 * I * p); }
  else if (uEffect == 17) { float ph = fract(uTime * 1.1); float p = exp(-pow((ph - 0.1) * 18.0, 2.0)) + 0.7 * exp(-pow((ph - 0.3) * 18.0, 2.0)); b = 0.5 + c / (1.0 + 0.08 * I * p); }
  else if (uEffect == 20) { b.x += sin(b.y * 18.0 + uTime * 4.0) * 0.015 * I; b.y += cos(b.x * 14.0 + uTime * 3.0) * 0.01 * I; }
  else if (uEffect == 21) { vec2 v = c * vec2(uAspect, 1.0); float r = length(v); float k = 1.0 + I * 0.9 * r * r; b = 0.5 + c / k; }
  else if (uEffect == 22) { vec2 v = c * vec2(uAspect, 1.0); float r = length(v); float a = I * 3.0 * max(0.0, 0.6 - r) * sin(uTime * 0.8 + 1.0); b = 0.5 + rot(v, a) / vec2(uAspect, 1.0); }
  else if (uEffect == 32) { b.y = 0.5 + (fract(b.y * 3.0) - 0.5) * 0.55; }
  return b;
}

vec4 sampleFx(vec2 b) {
  float I = uFx;
  if (uEffect == 1 || uEffect == 2 || uEffect == 31) {
    vec2 off = uEffect == 31 ? (b - 0.5) * 0.02 * I : vec2(0.006 * I * (uEffect == 1 ? 0.7 : 1.4), 0.0);
    vec4 g = S(b);
    return vec4(S(b + off).r, g.g, S(b - off).b, g.a);
  }
  if (uEffect == 7) {
    vec4 s = vec4(0.0); float d = 0.004 * I;
    for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) s += S(b + vec2(float(x), float(y)) * d * vec2(1.0, 0.5625));
    return s / 25.0;
  }
  if (uEffect == 14 || uEffect == 15) {
    float d = 0.0016;
    float l = luma(S(b - vec2(d, 0.0)).rgb), r = luma(S(b + vec2(d, 0.0)).rgb), u = luma(S(b - vec2(0.0, d)).rgb), w = luma(S(b + vec2(0.0, d)).rgb);
    vec4 base = S(b);
    if (uEffect == 14) { float e = clamp(1.0 - length(vec2(r - l, w - u)) * 6.0 * I, 0.0, 1.0); return vec4(vec3(e), base.a); }
    float e = 0.5 + (r - l + w - u) * 2.0 * I; return vec4(mix(base.rgb, vec3(e), 0.8), base.a);
  }
  return S(b);
}

vec3 fxColor(vec3 col, vec2 b) {
  float I = uFx;
  if (uEffect == 1) { col += (hash(b * 900.0 + uTime) - 0.5) * 0.08 * I; col *= 0.92 + 0.08 * sin(b.y * 900.0); col = mix(col, col * vec3(1.05, 0.95, 1.1), I); }
  else if (uEffect == 4) col *= 1.0 - I * 0.35 * step(0.5, fract(b.y * 320.0));
  else if (uEffect == 5) col += (hash(b * 1200.0 + floor(uTime * 24.0)) - 0.5) * 0.22 * I;
  else if (uEffect == 6) col *= 1.0 - I * smoothstep(0.25, 0.8, distance(b, vec2(0.5)));
  else if (uEffect == 12) col = mix(col, 1.0 - col, I);
  else if (uEffect == 13) { float n = mix(12.0, 3.0, I); col = floor(col * n + 0.5) / n; }
  else if (uEffect == 18) { float p = pow(max(0.0, sin(uTime * PI * 1.5)), 30.0); col += p * I; }
  else if (uEffect == 19) col *= step(0.5, fract(uTime * 6.0)) * I + (1.0 - I) + 0.15;
  else if (uEffect == 23) { vec2 g = vec2(b.x * 90.0, b.y * 8.0 + uTime * 18.0 + hash1(floor(b.x * 90.0)) * 10.0); float s = step(0.92, hash1(floor(g.x) * 3.1)) * smoothstep(0.0, 0.6, fract(g.y)) * (1.0 - fract(g.y)); col = mix(col * (1.0 - 0.15 * I), vec3(0.8, 0.85, 0.95), s * 0.6 * I); }
  else if (uEffect == 24) { float f = 0.0; for (int k = 0; k < 3; k++) { float sc = 30.0 + float(k) * 25.0; vec2 g = b * vec2(sc * uAspect, sc) + vec2(sin(uTime + float(k)) * 2.0, uTime * (2.0 + float(k))); vec2 id = floor(g); vec2 fr = fract(g) - 0.5; float h = hash1(id.x * 13.0 + id.y * 7.0 + float(k)); f += step(0.85, h) * smoothstep(0.18, 0.05, length(fr)); } col = mix(col, vec3(1.0), clamp(f, 0.0, 1.0) * I); }
  else if (uEffect == 25) { vec2 p = vec2(0.8 + 0.2 * sin(uTime * 0.7), 0.2 + 0.15 * cos(uTime * 0.5)); float g = smoothstep(0.9, 0.0, distance(b, p)); col += vec3(1.0, 0.55, 0.2) * g * 0.6 * I; }
  else if (uEffect == 26) { float l = luma(col); col = mix(col, vec3(l) * vec3(1.1, 0.95, 0.75), I); float flick = 1.0 + (hash1(floor(uTime * 24.0)) - 0.5) * 0.12 * I; col *= flick; float sx = hash1(floor(uTime * 8.0)); col *= 1.0 - I * 0.5 * smoothstep(0.002, 0.0, abs(b.x - sx)) * step(0.5, hash1(floor(uTime * 8.0) + 3.0)); col += (hash(b * 700.0 + floor(uTime * 24.0)) - 0.5) * 0.12 * I; col *= 1.0 - 0.5 * I * smoothstep(0.3, 0.8, distance(b, vec2(0.5))); }
  else if (uEffect == 27) { float l = luma(col) * 1.6; vec3 nv = vec3(0.1, 1.0, 0.2) * l + (hash(b * 800.0 + uTime) - 0.5) * 0.15; nv *= 1.0 - smoothstep(0.35, 0.75, distance(b, vec2(0.5))); col = mix(col, nv, I); }
  else if (uEffect == 28) { float l = luma(col); vec3 th = l < 0.33 ? mix(vec3(0.0, 0.0, 0.4), vec3(0.6, 0.0, 0.7), l / 0.33) : l < 0.66 ? mix(vec3(0.6, 0.0, 0.7), vec3(1.0, 0.4, 0.0), (l - 0.33) / 0.33) : mix(vec3(1.0, 0.4, 0.0), vec3(1.0, 1.0, 0.6), (l - 0.66) / 0.34); col = mix(col, th, I); }
  else if (uEffect == 29) { float l = luma(col); col = mix(col, mix(vec3(0.12, 0.05, 0.35), vec3(1.0, 0.45, 0.55), l), I); }
  else if (uEffect == 30) { float n = 90.0; vec2 g = b * vec2(n * uAspect, n); vec2 cell = fract(g) - 0.5; float l = luma(col); float dot_ = smoothstep(0.05, 0.0, length(cell) - 0.5 * sqrt(1.0 - l)); col = mix(col, vec3(1.0 - dot_), I); }
  return col;
}

// ── Farbseite ──
vec3 rgb2hsl(vec3 c) {
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float l = (mx + mn) * 0.5, d = mx - mn;
  if (d < 1e-5) return vec3(0.0, 0.0, l);
  float s = d / (1.0 - abs(2.0 * l - 1.0) + 1e-5);
  float h;
  if (mx == c.r) h = mod((c.g - c.b) / d, 6.0); else if (mx == c.g) h = (c.b - c.r) / d + 2.0; else h = (c.r - c.g) / d + 4.0;
  return vec3(mod(h * 60.0 + 360.0, 360.0), min(s, 1.0), l);
}
vec3 hsl2rgb(vec3 h) {
  vec3 k = mod(vec3(0.0, 8.0, 4.0) + h.x / 30.0, 12.0);
  float a = h.y * min(h.z, 1.0 - h.z);
  return h.z - a * clamp(min(k - 3.0, 9.0 - k), -1.0, 1.0);
}
const float HC[8] = float[8](0.0, 30.0, 60.0, 120.0, 180.0, 225.0, 270.0, 315.0);
float bandW(float h, int i) {
  float c = HC[i], pv = HC[(i + 7) % 8], nx = HC[(i + 1) % 8];
  float d = mod(h - c + 540.0, 360.0) - 180.0;
  float span = d >= 0.0 ? mod(nx - c + 360.0, 360.0) : mod(c - pv + 360.0, 360.0);
  return max(0.0, 1.0 - abs(d) / span);
}
float sm(float a, float b, float x) { return a == b ? step(a, x) : smoothstep(a, b, x); }
float qualMatte(vec3 h) {
  float soft = max(0.001, uQHue.z);
  float dh = abs(mod(h.x - uQHue.x + 540.0, 360.0) - 180.0);
  float hw = uQHue.y * 0.5;
  float kh = 1.0 - sm(hw, hw + soft * 60.0 + 0.001, dh);
  float ks = sm(uQRange.x - soft * 0.2, uQRange.x, h.y) * (1.0 - sm(uQRange.y, uQRange.y + soft * 0.2 + 0.001, h.y));
  float kl = sm(uQRange.z - soft * 0.2, uQRange.z, h.z) * (1.0 - sm(uQRange.w, uQRange.w + soft * 0.2 + 0.001, h.z));
  float k = kh * ks * kl;
  return uQInvert ? 1.0 - k : k;
}
vec3 gradeCol(vec3 col, out float k) {
  k = 0.0;
  if (uQual) k = qualMatte(rgb2hsl(clamp(col, 0.0, 1.0)));
  col += uOffs;
  col = col * (1.0 + uGain) + uLift * (1.0 - col);
  col = pow(max(col, 0.0), 1.0 / max(vec3(0.1), 1.0 + uGamma));
  if (uWhite != 0.0 || uBlack != 0.0) { float bp = -uBlack * 0.1, wp = 1.0 - uWhite * 0.2; col = (col - bp) / (wp - bp); }
  float l = luma(col);
  col += uShad * 0.25 * (1.0 - smoothstep(0.0, 0.55, l)) + uHigh * 0.25 * smoothstep(0.45, 1.0, l);
  col *= vec3(1.0 + uTintG * 0.06, 1.0 - uTintG * 0.08, 1.0 + uTintG * 0.06);
  if (uVib != 0.0) {
    float s = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
    col = mix(vec3(luma(col)), col, 1.0 + uVib * (1.0 - clamp(s, 0.0, 1.0)));
  }
  if (uHueG != 0.0) { vec3 hh = rgb2hsl(clamp(col, 0.0, 1.0)); hh.x = mod(hh.x + uHueG * 180.0 + 360.0, 360.0); col = hsl2rgb(hh); }
  if (uCurves) {
    vec3 cc = clamp(col, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0;
    col = vec3(texture(uCurve, vec2(cc.r, 0.5)).r, texture(uCurve, vec2(cc.g, 0.5)).g, texture(uCurve, vec2(cc.b, 0.5)).b);
  }
  if (uHslOn) {
    vec3 h = rgb2hsl(clamp(col, 0.0, 1.0));
    float dh = 0.0, ds = 0.0, dl = 0.0;
    for (int i = 0; i < 8; i++) { float w = bandW(h.x, i); dh += w * uHsl[i].x; ds += w * uHsl[i].y; dl += w * uHsl[i].z; }
    float sw = smoothstep(0.02, 0.2, h.y);
    h.x = mod(h.x + dh * sw + 360.0, 360.0);
    h.y = clamp(h.y * (1.0 + ds * sw), 0.0, 1.0);
    h.z = clamp(h.z + dl * 0.35 * sw * (1.0 - abs(2.0 * h.z - 1.0)), 0.0, 1.0);
    col = hsl2rgb(h);
  }
  if (uQual && !uQShow) {
    vec3 h = rgb2hsl(clamp(col, 0.0, 1.0));
    vec3 h2 = vec3(mod(h.x + uQCorr.x * 60.0 + 360.0, 360.0), clamp(h.y * (1.0 + uQCorr.y), 0.0, 1.0), clamp(h.z + uQCorr.z * 0.35, 0.0, 1.0));
    col = mix(col, hsl2rgb(h2), k);
  }
  return col;
}

float sdHeart(vec2 p) { p.x = abs(p.x); p.y = -p.y + 0.35; if (p.y + p.x > 1.0) return sqrt(dot(p - vec2(0.25, 0.75), p - vec2(0.25, 0.75))) - sqrt(2.0) / 4.0; return sqrt(min(dot(p - vec2(0.0, 1.0), p - vec2(0.0, 1.0)), dot(p - 0.5 * max(p.x + p.y, 0.0), p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y); }
float sdStar(vec2 p, float r, float rf) { vec2 k1 = vec2(0.809016994375, -0.587785252292); vec2 k2 = vec2(-k1.x, k1.y); p.x = abs(p.x); p -= 2.0 * max(dot(k1, p), 0.0) * k1; p -= 2.0 * max(dot(k2, p), 0.0) * k2; p.x = abs(p.x); p.y -= r; vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0.0, 1.0); float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r); return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y); }

float sdPoly(vec2 p) {
  float d = 1e9, s = 1.0;
  for (int i = 0; i < 12; i++) {
    if (i >= uWinN) break;
    int jj = i == 0 ? uWinN - 1 : i - 1;
    vec2 vi = uWinPts[i] * vec2(uAspect, 1.0), vj = uWinPts[jj] * vec2(uAspect, 1.0);
    vec2 e = vj - vi, w = p - vi;
    vec2 bb = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-9), 0.0, 1.0);
    d = min(d, dot(bb, bb));
    bvec3 c = bvec3(p.y >= vi.y, p.y < vj.y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
  }
  return s * sqrt(d);
}
float winAlpha(vec2 p) {
  if (uWin == 0) return 1.0;
  vec2 m = (p - uWinRect.xy) * vec2(uAspect, 1.0);
  m = rot(m, uWinRot);
  float f = max(0.001, uWinFeather * 0.5);
  float d;
  if (uWin == 1) d = length(m / (uWinRect.zw * vec2(uAspect, 1.0) * 0.5)) - 1.0;
  else if (uWin == 2) { vec2 r = abs(m) / (uWinRect.zw * vec2(uAspect, 1.0) * 0.5); d = max(r.x, r.y) - 1.0; }
  else if (uWin == 3) d = m.y / (uWinRect.w * 0.5);
  else d = sdPoly(m) / max(0.05, min(uWinRect.z * uAspect, uWinRect.w) * 0.5);
  float a = 1.0 - smoothstep(-f, f, d);
  return uWinInvert ? 1.0 - a : a;
}

float maskAlpha(vec2 b) {
  if (uMask == 0) return 1.0;
  vec2 m = (b - uMaskRect.xy) / (uMaskRect.zw * 0.5);
  float f = max(0.001, uMaskFeather * 4.0);
  float d;
  if (uMask == 1) d = length(m) - 1.0;
  else if (uMask == 2) d = max(abs(m.x), abs(m.y)) - 1.0;
  else if (uMask == 3) { vec2 qd = abs(m) - vec2(1.0 - 0.3); d = length(max(qd, 0.0)) + min(max(qd.x, qd.y), 0.0) - 0.3; }
  else if (uMask == 4) d = sdHeart(m * 0.75 + vec2(0.0, 0.0));
  else if (uMask == 5) d = sdStar(vec2(m.x, -m.y), 0.95, 0.45);
  else d = m.y;
  float a = 1.0 - smoothstep(-f, f, d);
  return uMaskInvert ? 1.0 - a : a;
}

void main() {
  vec2 d = (q - uPivot) * vec2(uAspect, 1.0);
  d = rot(d, -uRot) / vec2(uAspect, 1.0);
  vec2 b = uPivot + d / uScale;
  if (uRecenter) b -= (uPivot - 0.5);
  if (b.x < 0.0 || b.x > 1.0 || b.y < 0.0 || b.y > 1.0) { outColor = vec4(0.0); return; }
  float ma = maskAlpha(b);
  if (ma <= 0.0) { outColor = vec4(0.0); return; }
  vec2 fb = fxUV(b);
  vec4 c = sampleFx(fb);
  if (c.a <= 0.0) { outColor = vec4(0.0); return; }
  vec3 col = c.rgb / c.a;
  float a = c.a;
  if (uGrade && uSharp > 0.0 && q.x >= uSplit) {
    // Schärfe: Unscharf-Maskierung mit 4 Nachbarpixeln der Quelle
    vec2 px = 1.0 / vec2(textureSize(uTex, 0));
    vec4 n = sampleFx(fb + vec2(px.x, 0.0)) + sampleFx(fb - vec2(px.x, 0.0)) + sampleFx(fb + vec2(0.0, px.y)) + sampleFx(fb - vec2(0.0, px.y));
    vec3 blur = n.a > 0.0 ? n.rgb / n.a : col;
    col = col + (col - blur) * uSharp * 1.5 * winAlpha(q);
  }
  if (uChroma) {
    float cbK = -0.169 * uKeyColor.r - 0.331 * uKeyColor.g + 0.5 * uKeyColor.b;
    float crK = 0.5 * uKeyColor.r - 0.419 * uKeyColor.g - 0.081 * uKeyColor.b;
    float cb = -0.169 * col.r - 0.331 * col.g + 0.5 * col.b;
    float cr = 0.5 * col.r - 0.419 * col.g - 0.081 * col.b;
    float dist = distance(vec2(cb, cr), vec2(cbK, crK));
    float k = smoothstep(uSim * 0.5, uSim * 0.5 + uSmooth * 0.5 + 0.001, dist);
    a *= k;
    // Farbsaum entfernen (Spill)
    float spill = clamp(1.0 - k, 0.0, 1.0);
    col = mix(col, vec3(luma(col)), spill * 0.6);
  }
  bool graded = q.x >= uSplit;
  vec3 pre = col; // für den Bereich: Grundlagen + Filter + Farbkorrektur wirken nur darin
  if (uFilter && graded) {
    col *= pow(2.0, uExposure);
    col += vec3(uTemperature, uTemperature * 0.2, -uTemperature) * 0.5;
    col *= uTint;
    float l = luma(col);
    col += uShadows * (1.0 - smoothstep(0.0, 0.5, l)) + uHighlights * smoothstep(0.5, 1.0, l);
    col = mix(col, vec3(l), uMono);
    col = mix(vec3(luma(col)), col, uSaturation);
    col = (col - 0.5) * uContrast + 0.5;
    col = mix(vec3(uFade), vec3(1.0 - uFade * 0.3), col);
    col *= 1.0 - uVignette * smoothstep(0.3, 0.85, distance(q, vec2(0.5)));
    col += (hash(q * 1000.0) - 0.5) * uGrain;
  }
  float qk = 0.0;
  if (uGrade && graded) col = gradeCol(col, qk);
  float wa = (uGrade && graded) ? winAlpha(q) : 1.0;
  if (uGrade && graded && uWin > 0) col = mix(pre, col, wa);
  if (uLutMix > 0.0 && graded) {
    vec3 lc = clamp(col, 0.0, 1.0) * ((uLutSize - 1.0) / uLutSize) + 0.5 / uLutSize;
    col = mix(col, texture(uLut, lc).rgb, uLutMix);
  }
  if (uLut2Mix > 0.0 && graded) {
    vec3 lc2 = clamp(col, 0.0, 1.0) * ((uLut2Size - 1.0) / uLut2Size) + 0.5 / uLut2Size;
    col = mix(col, texture(uLut2, lc2).rgb, uLut2Mix);
  }
  if (uGrade && graded && uQual && uQShow) col = vec3(qk * wa);
  if (uEffect > 0) col = fxColor(col, b);
  a *= ma * uOpacity;
  outColor = vec4(clamp(col, 0.0, 1.0) * a, a);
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
uniform sampler2D uMask;
uniform float uSoft;
uniform bool uInvert;

vec4 A(vec2 p) { return texture(uA, vec2(p.x, 1.0 - p.y)); }
vec4 B(vec2 p) { return texture(uB, vec2(p.x, 1.0 - p.y)); }
bool outside(vec2 p) { return p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0; }
vec4 Ain(vec2 p) { return outside(p) ? vec4(0, 0, 0, 1) : A(p); }
vec4 Bin(vec2 p) { return outside(p) ? vec4(0, 0, 0, 1) : B(p); }
float rnd(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
float ease(float t) { return t * t * (3.0 - 2.0 * t); }
vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }

vec4 blurA(vec2 p, float r) { vec4 s = vec4(0.0); for (int x = -3; x <= 3; x++) for (int y = -3; y <= 3; y++) s += A(p + vec2(float(x), float(y)) * r / 3.0 / uRes * vec2(uRes.y / uRes.x, 1.0) * 0.6); return s / 49.0; }
vec4 blurB(vec2 p, float r) { vec4 s = vec4(0.0); for (int x = -3; x <= 3; x++) for (int y = -3; y <= 3; y++) s += B(p + vec2(float(x), float(y)) * r / 3.0 / uRes * vec2(uRes.y / uRes.x, 1.0) * 0.6); return s / 49.0; }

// Schieben mit Bewegungsunschärfe: A wandert in Richtung dv hinaus, B folgt nach
vec4 slideAB(vec2 w, vec2 dv) { return outside(w) ? B(w - dv) : A(w); }
vec4 whip(vec2 dv, float e, float p) {
  vec4 s = vec4(0.0); float sp = sin(p * 3.14159) * 0.35;
  for (int i = 0; i < 14; i++) { float k = (float(i) / 13.0 - 0.5) * sp; s += slideAB(q + dv * clamp(e + k, 0.0, 1.0), dv); }
  return s / 14.0;
}

void main() {
  float p = clamp(uP, 0.0, 1.0);
  float e = ease(p);
  float soft = 0.015;
  float asp = uRes.x / uRes.y;
  vec4 c;
  if (uType == 99) {
    // Luma-Wipe: quadratische Maske, seitenrichtig „füllend“ eingepasst
    vec2 mq = 0.5 + (q - 0.5) * vec2(min(1.0, asp), min(1.0, 1.0 / asp));
    float m = texture(uMask, mq).r;
    if (uInvert) m = 1.0 - m;
    float s = max(0.001, uSoft);
    float t = smoothstep(m - s, m + s, p * (1.0 + 2.0 * s) - s);
    c = mix(A(q), B(q), t);
  }
  else if (uType == 0) { c = mix(A(q), B(q), p); }
  else if (uType == 1) { c = p < 0.5 ? mix(A(q), vec4(0, 0, 0, 1), p * 2.0) : mix(vec4(0, 0, 0, 1), B(q), (p - 0.5) * 2.0); }
  else if (uType == 2) { float f = 1.0 - abs(p - 0.5) * 2.0; c = mix(p < 0.5 ? A(q) : B(q), vec4(1.0), pow(f, 1.5)); }
  else if (uType == 3) { c = mix(A(q), B(q), smoothstep(1.0 - e - soft, 1.0 - e + soft, q.x)); }
  else if (uType == 4) { c = mix(B(q), A(q), smoothstep(e - soft, e + soft, q.x)); }
  else if (uType == 5) { c = mix(A(q), B(q), smoothstep(1.0 - e - soft, 1.0 - e + soft, q.y)); }
  else if (uType == 6) { c = mix(B(q), A(q), smoothstep(e - soft, e + soft, q.y)); }
  else if (uType == 7) { c = q.x < 1.0 - e ? A(q + vec2(e, 0.0)) : B(q - vec2(1.0 - e, 0.0)); }
  else if (uType == 8) { c = q.x > e ? A(q - vec2(e, 0.0)) : B(q + vec2(1.0 - e, 0.0)); }
  else if (uType == 9) { c = q.y < 1.0 - e ? A(q + vec2(0.0, e)) : B(q - vec2(0.0, 1.0 - e)); }
  else if (uType == 10) { c = q.y > e ? A(q - vec2(0.0, e)) : B(q + vec2(0.0, 1.0 - e)); }
  else if (uType == 11) { c = mix(A(0.5 + (q - 0.5) / (1.0 + e * 1.5)), B(0.5 + (q - 0.5) / (0.6 + 0.4 * e)), smoothstep(0.35, 0.75, p)); }
  else if (uType == 12) { c = mix(Ain(0.5 + (q - 0.5) * (1.0 + e * 0.8)), B(0.5 + (q - 0.5) / (1.6 - 0.6 * e)), smoothstep(0.3, 0.7, p)); }
  else if (uType == 13) {
    float t = floor(p * 18.0); float band = floor(q.y * 24.0); float r = rnd(vec2(band, t));
    float amt = sin(p * 3.14159) * 0.12; vec2 off = vec2((r - 0.5) * amt * step(0.4, r), 0.0);
    bool useB = rnd(vec2(band * 3.1, t + 7.0)) < p; vec2 pq = q + off; float split = amt * 0.15;
    vec4 base = useB ? B(pq) : A(pq);
    c = vec4(useB ? B(pq + vec2(split, 0.0)).r : A(pq + vec2(split, 0.0)).r, base.g, useB ? B(pq - vec2(split, 0.0)).b : A(pq - vec2(split, 0.0)).b, 1.0);
    if (rnd(vec2(t, band * 0.7)) > 0.97) c.rgb = vec3(1.0) - c.rgb;
  }
  else if (uType == 14) { float r = sin(p * 3.14159) * 40.0; c = mix(blurA(q, r), blurB(q, r), smoothstep(0.3, 0.7, p)); }
  else if (uType == 15) { vec2 d = (q - 0.5) * vec2(asp, 1.0); float rad = e * 0.75; c = mix(B(q), A(q), smoothstep(rad - 0.01, rad + 0.01, length(d))); }
  else if (uType == 16) { float s = max(1.0, sin(p * 3.14159) * 60.0); vec2 cell = s / uRes; vec2 pq = (floor(q / cell) + 0.5) * cell; c = p < 0.5 ? A(pq) : B(pq); }
  else if (uType == 17) {
    vec2 d = (q - 0.5) * vec2(asp, 1.0);
    vec2 pa = rot(d, -e * 3.14159) / (1.0 + e * 2.0); pa.x /= asp;
    vec2 pb = rot(d, (1.0 - e) * 3.14159) * (1.0 + (1.0 - e) * 2.0); pb.x /= asp;
    c = mix(Ain(pa + 0.5), Bin(pb + 0.5), smoothstep(0.4, 0.6, p));
  }
  else if (uType == 18) { vec2 d = (q - 0.5) * vec2(asp, 1.0); float a = atan(d.x, -d.y) / 6.28318 + 0.5; c = a < e ? B(q) : A(q); }
  else if (uType == 19) { float f = fract(q.y * 10.0); c = f < e ? B(q) : A(q); }
  else if (uType == 20) { vec2 g = floor(q * vec2(6.0, 10.0)); float o = mod(g.x + g.y, 2.0) * 0.5; float th = o * 0.9 + rnd(g) * 0.15 + 0.1; c = p > th ? B(q) : A(q); }
  else if (uType == 21) { float n = rnd(floor(q * uRes / 3.0)); c = n < p ? B(q) : A(q); }
  else if (uType == 22) { vec2 d = q - 0.5; float l = length(d * vec2(asp, 1.0)); vec2 off = d / max(l, 0.001) * sin(l * 40.0 - p * 25.0) * 0.03 * sin(p * 3.14159); c = mix(A(q + off), B(q + off), smoothstep(0.3, 0.7, p)); }
  else if (uType == 23) { float w = e * 0.5; vec2 pa = vec2(q.x < 0.5 ? q.x + w : q.x - w, q.y); bool inA = (q.x < 0.5 - w) || (q.x > 0.5 + w); vec2 pb = 0.5 + (q - 0.5) / (0.7 + 0.3 * e); c = inA ? A(pa) : B(pb); }
  else if (uType == 24) { c = q.x < 1.0 - e ? Ain(vec2(q.x / max(0.001, 1.0 - e), q.y)) : Bin(vec2((q.x - (1.0 - e)) / max(0.001, e), q.y)); }
  else if (uType == 25) { float n = rnd(floor(q * 40.0)) * 0.3; float burn = smoothstep(0.0, 1.0, p * 1.6 - q.x * 0.6 - n); vec3 fire = vec3(1.0, 0.6, 0.2) * (1.0 - abs(burn - 0.5) * 2.0) * 1.5; c = mix(A(q), B(q), smoothstep(0.45, 0.55, burn)); c.rgb += fire; }
  else if (uType == 26) { vec2 d = (q - 0.5) * vec2(asp, 1.0); float r = length(d); float a = sin(p * 3.14159) * 6.0 * max(0.0, 0.8 - r); vec2 pq = rot(d, a); pq.x /= asp; pq += 0.5; c = mix(A(pq), B(pq), smoothstep(0.35, 0.65, p)); }
  else if (uType == 27) { vec4 sa = vec4(0.0), sb = vec4(0.0); float s = sin(p * 3.14159) * 0.15; for (int i = 0; i < 12; i++) { float k = 1.0 - s * float(i) / 12.0; sa += A(0.5 + (q - 0.5) * k); sb += B(0.5 + (q - 0.5) * k); } c = mix(sa / 12.0, sb / 12.0, smoothstep(0.35, 0.65, p)); }
  else if (uType == 28) { float o = sin(p * 3.14159) * 0.06; vec4 a = vec4(A(q + vec2(o, 0.0)).r, A(q).g, A(q - vec2(o, 0.0)).b, 1.0); vec4 b2 = vec4(B(q + vec2(o, 0.0)).r, B(q).g, B(q - vec2(o, 0.0)).b, 1.0); c = mix(a, b2, smoothstep(0.4, 0.6, p)); }
  else if (uType == 29) { vec2 d = abs(q - 0.5) * vec2(asp, 1.0); c = (d.x + d.y) < e * 1.3 ? B(q) : A(q); }
  else if (uType == 30) { c = abs(q.x - 0.5) < e * 0.5 ? B(q) : A(q); }
  else if (uType == 32) { c = whip(vec2(1.0, 0.0), e, p); }
  else if (uType == 33) { c = whip(vec2(-1.0, 0.0), e, p); }
  else if (uType == 34) { c = whip(vec2(0.0, 1.0), e, p); }
  else if (uType == 35) { c = whip(vec2(0.0, -1.0), e, p); }
  else if (uType == 36) {
    // Zoom-Punch: A schießt nach vorn, B kommt aus der Nähe zurück, kurzer Blitz in der Mitte
    float z = p < 0.5 ? 1.0 + ease(p * 2.0) * 2.5 : 3.5 - ease((p - 0.5) * 2.0) * 2.5;
    float s = sin(p * 3.14159) * 0.25; vec4 acc = vec4(0.0);
    for (int i = 0; i < 12; i++) { vec2 pp = 0.5 + (q - 0.5) / z * (1.0 - s * float(i) / 12.0); acc += p < 0.5 ? A(pp) : B(pp); }
    c = acc / 12.0; c.rgb += vec3(pow(1.0 - abs(p - 0.5) * 2.0, 8.0)) * 0.7;
  }
  else if (uType == 37) {
    float t = floor(p * 28.0); float amp = sin(p * 3.14159) * 0.07;
    vec2 off = (vec2(rnd(vec2(t, 1.0)), rnd(vec2(t, 2.0))) - 0.5) * amp * 2.0; vec2 pp = 0.5 + (q - 0.5) / 1.12 + off;
    float k = smoothstep(0.45, 0.55, p); float o = amp * 0.25;
    vec4 a = vec4(A(pp + vec2(o, 0.0)).r, A(pp).g, A(pp - vec2(o, 0.0)).b, 1.0);
    vec4 b2 = vec4(B(pp + vec2(o, 0.0)).r, B(pp).g, B(pp - vec2(o, 0.0)).b, 1.0);
    c = mix(a, b2, k);
  }
  else if (uType == 38) {
    vec2 d = (q - 0.5) * vec2(asp, 1.0); float z = 1.0 + sin(p * 3.14159) * 0.8; float bl = sin(p * 3.14159) * 0.35; vec4 acc = vec4(0.0);
    for (int i = 0; i < 12; i++) { vec2 pp = rot(d, e * 6.28318 + (float(i) / 11.0 - 0.5) * bl) * z; pp.x /= asp; pp += 0.5; acc += p < 0.5 ? A(fract(pp)) : B(fract(pp)); }
    c = acc / 12.0;
  }
  else if (uType == 39) {
    c = mix(A(q), B(q), smoothstep(0.3, 0.7, p));
    float g = sin(p * 3.14159) * smoothstep(1.1, 0.0, length((q - vec2(e * 1.6 - 0.3, 0.35)) * vec2(asp, 1.0)));
    vec3 leak = vec3(1.0, 0.55, 0.2) * g * 1.3;
    c.rgb = 1.0 - (1.0 - c.rgb) * (1.0 - clamp(leak, 0.0, 1.0));
  }
  else if (uType == 40) {
    vec2 pa = vec2(0.5 + (q.x - 0.5) / (1.0 + e * 5.0), q.y); vec2 pb = vec2(0.5 + (q.x - 0.5) / (1.0 + (1.0 - e) * 5.0), q.y);
    c = mix(A(pa), B(pb), smoothstep(0.4, 0.6, p));
  }
  else if (uType == 41) {
    float st = floor(q.x * 3.0); float dir = mod(st, 2.0) < 0.5 ? 1.0 : -1.0;
    float lp = ease(clamp((p - st * 0.12) / 0.76, 0.0, 1.0)); vec2 w = q + vec2(0.0, dir * lp);
    c = outside(w) ? B(w - vec2(0.0, dir)) : A(w);
  }
  else if (uType == 42) {
    float sx = cos(p * 3.14159); float x = 0.5 + (q.x - 0.5) / max(abs(sx), 0.001);
    vec2 pp = vec2(x, q.y);
    c = outside(pp) ? vec4(0, 0, 0, 1) : (p < 0.5 ? A(pp) : B(vec2(x, q.y)));
    c.rgb *= 0.55 + 0.45 * abs(sx);
  }
  else { float f = 1.0 - abs(p - 0.5) * 2.0; c = mix(p < 0.5 ? A(q) : B(q), vec4(0, 0, 0, 1), pow(f, 1.2)); }
  outColor = c;
}`;
