/**
 * A fire on a dot matrix, in the right part of its box: each dot is lit by the flame passing over it.
 * `heat` 0–1 is how high it burns, `flare` 0–1 a gust.
 */
export const FIRE = `
uniform float2 size;
uniform float time;
uniform float heat;
uniform float flare;
// right and bottom of the label in the top left corner: the flames bend away from it
uniform float2 label;
uniform float4 cTip;
uniform float4 cBody;
uniform float4 cCore;
uniform float4 cOff;

const float P = 5.0;

float hash(float2 p) {
  float3 q = fract(p.xyx * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(float2 p) {
  float2 i = floor(p);
  float2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + float2(1, 0)), f.x),
             mix(hash(i + float2(0, 1)), hash(i + float2(1, 1)), f.x), f.y);
}

half4 main(float2 xy) {
  float2 cell = floor(xy / P);
  float2 at = (cell + 0.5) * P;
  // the hearth: a square as wide as the tile is high, against the right edge
  float side = min(size.y, size.x * 0.62);
  float2 p = float2((at.x - size.x + side * 0.5) / side * 2.0, (size.y - at.y) / size.y);

  float tall = 0.16 + 0.86 * heat + 0.3 * flare;
  float up = p.y / tall;
  // it leans and licks more the higher it gets
  float lean = (noise(float2(time * 0.9, p.y * 1.6 - time * 1.3)) - 0.5) * 0.9 * p.y;
  float x = abs(p.x + lean) / (0.86 - 0.12 * heat);
  float lick = noise(float2(p.x * 2.6, p.y * 3.2 - time * 2.1)) * 0.62
             + noise(float2(p.x * 6.0 + 9.0, p.y * 7.0 - time * 3.7)) * 0.38;
  float f = (1.0 - x * x) * 0.75 + 0.42 - up * 0.95 + (lick - 0.5) * (0.7 + 0.9 * p.y);
  float v = smoothstep(0.16, 0.62, f);
  float3 c = mix(cTip.rgb, cBody.rgb, smoothstep(0.2, 0.55, f));
  c = mix(c, cCore.rgb, smoothstep(0.62, 1.0, f));

  // sparks let go of the tips and die on the way up
  float column = hash(float2(cell.x, 3.0));
  float beat = time * (0.45 + 0.4 * column) + column * 17.0;
  float rise = fract(beat);
  float from = floor(tall * size.y * 0.55 / P);
  float to = floor(size.y / P);
  float row = floor((size.y - at.y) / P);
  float drift = hash(float2(cell.x, floor(beat)));
  float spark = step(0.72 - 0.25 * flare, drift) * step(abs(row - floor(mix(from, to, rise))), 0.5)
              * step(abs(p.x), 0.8) * (1.0 - rise) * (0.35 + 0.65 * heat);
  c = mix(c, cBody.rgb, step(v, spark));
  v = max(v, spark);

  float2 past = max(at - label, 0.0);
  v *= smoothstep(1.0, 16.0, length(past));

  // the matrix it burns on, fading out towards the number
  float off = 0.55 * smoothstep(-1.5, 0.1, p.x) * smoothstep(1.0, 16.0, length(past));
  float r = P * 0.36;
  float a = smoothstep(r + 0.25, r - 0.25, distance(xy, at));
  c = mix(cOff.rgb, c, v);
  a *= max(off, v);
  return half4(half3(c) * a, a);
}`;
