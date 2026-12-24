/** px between two dots of the sky */
export const SKY_PITCH = 6;
/** pieces of text it keeps quiet around */
export const SKY_TEXTS = 4;

/**
 * The sky as a field of dots, one colour each. On paper a stronger colour is a bigger dot, as in
 * print; at night the dots are one size and glow. Around text they shrink away.
 */
export const SKY = `
uniform float2 size;
uniform float time;
uniform float2 sun;
uniform float2 moon;
uniform float day;
uniform float low;
uniform float phase;
uniform float clouds;
uniform float rain;
uniform float snow;
uniform float glows;
uniform float quiet;
uniform float4 texts[${SKY_TEXTS}];
uniform float4 cSun;
uniform float4 cLow;
uniform float4 cDusk;
uniform float4 cDay;
uniform float4 cNight;
uniform float4 cMoon;
uniform float4 cStar;
uniform float4 cCloud;
uniform float4 cRain;

const float P = ${SKY_PITCH}.0;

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
  float down = at.y / size.y;
  float dark = 1.0 - day;

  // washes: how much of each colour this dot carries
  float grain = noise(cell * 0.13 + float2(time * 0.05, 0.0));
  float night = dark * (0.66 - 0.6 * down) * (0.75 + 0.5 * grain);
  float band = (down - 0.62) / 0.24;
  float dusk = low * exp(-band * band) * mix(0.55 + 0.35 * grain, 0.45, glows);
  float light = day * (1.0 - low) * 0.17 * (0.5 + grain);
  float toSun = distance(at, sun);
  float glow = smoothstep(0.0, 0.4, day) * mix(0.62, 0.4, glows) * exp(-toSun * toSun / 5200.0);
  float4 cHot = mix(cSun, cLow, low);
  // the glow stays lighter than the sun itself: small text sits in it
  float4 cGlow = mix(cHot, cSun, 0.35 * low * (1.0 - glows));
  float sum = night + dusk + light + glow + 0.0001;
  float3 c = (cNight.rgb * night + cDusk.rgb * dusk + cDay.rgb * light + cGlow.rgb * glow) / sum;
  float v = 1.0 - (1.0 - night) * (1.0 - dusk) * (1.0 - light) * (1.0 - glow);

  // stars, each blinking in its own time, and now and then one that falls
  float h = hash(cell + 7.0);
  float star = step(0.972, h) * dark * (1.0 - 0.7 * down);
  star *= 0.55 + 0.45 * sin(time * (0.6 + 2.0 * fract(h * 91.0)) + h * 400.0);
  float go = floor(time / 11.0);
  float t = (time - go * 11.0) / 0.9;
  float2 from = float2(size.x * (0.1 + 0.4 * hash(float2(go, 3.0))), size.y * 0.1);
  float2 head = from + float2(190.0, 62.0) * t;
  float2 way = normalize(float2(190.0, 62.0));
  float behind = dot(head - at, way);
  float aside = abs(dot(head - at, float2(-way.y, way.x)));
  float falling = step(t, 1.0) * step(0.0, behind) * step(aside, P * 0.6) * dark;
  star = max(star, falling * (1.0 - smoothstep(0.0, 74.0, behind)) * (1.0 - t * t));
  c = mix(c, cStar.rgb, smoothstep(0.1, 0.4, star));
  v = max(v, star);

  // clouds drift over it all
  float puff = noise(cell * float2(0.09, 0.2) + float2(time * 0.12, 0.0)) * 0.65
             + noise(cell * float2(0.2, 0.4) + float2(time * 0.2, 9.0)) * 0.35;
  float cloud = clouds * smoothstep(0.42, 0.75, puff) * mix(0.9, 0.5, glows);

  // the disc of the sun, and of the moon as it is tonight
  float disc = smoothstep(27.0, 25.0, toSun) * min(1.0, day + low);
  c = mix(c, cHot.rgb, disc);
  v = max(v, disc);
  float2 m = at - moon;
  float inMoon = smoothstep(27.0, 25.0, length(m)) * smoothstep(0.35, 0.0, day);
  // a crescent of one dot is no crescent: never thinner than two
  float edge = clamp(cos(6.2831853 * phase), -0.6, 0.6) * sqrt(max(0.0, 676.0 - m.y * m.y));
  float lit = phase < 0.5 ? smoothstep(-2.0, 2.0, m.x - edge) : smoothstep(-2.0, 2.0, -m.x - edge);
  c = mix(c, cMoon.rgb, inMoon * lit);
  v = mix(v, mix(0.12, 1.0, lit), inMoon);

  c = mix(c, cCloud.rgb, cloud);
  v = max(v * (1.0 - 0.5 * cloud), cloud);

  // rain in columns, snow that sways
  float fall = hash(float2(cell.x, 5.0));
  float drop = fract(fall * 7.0 + time * (0.9 + 0.5 * fall)) * 1.3 * size.y - at.y;
  float wet = rain * step(0.55, fract(fall * 13.0)) * step(0.0, drop) * (1.0 - smoothstep(0.0, 26.0, drop));
  c = mix(c, cRain.rgb, step(0.05, wet));
  v = max(v, wet);
  float flake = hash(float2(cell.x + floor(1.5 * sin(time * 0.7 + cell.y * 0.35)), cell.y - floor(time * 3.0)));
  float white = snow * step(0.955, flake);
  c = mix(c, cStar.rgb, white);
  v = max(v, white * 0.8);

  // away from the text, and gone before the first tile
  float away = 1000.0;
  for (int i = 0; i < ${SKY_TEXTS}; i++) {
    float2 d = abs(at - (texts[i].xy + texts[i].zw * 0.5)) - texts[i].zw * 0.5;
    if (texts[i].z > 0.0) away = min(away, length(max(d, 0.0)));
  }
  v *= mix(quiet, 1.0, smoothstep(0.0, 26.0, away));
  v *= 1.0 - smoothstep(0.62, 0.97, down);
  v = clamp(v, 0.0, 1.0);

  float r = mix(P * 0.54 * sqrt(v), P * 0.33, glows);
  float a = smoothstep(r + 0.2, r - 0.2, distance(xy, at)) * mix(step(0.012, v), v, glows);
  return half4(half3(c) * a, a);
}`;
