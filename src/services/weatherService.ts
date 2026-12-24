/**
 * Optional weather in the Today header, from Open-Meteo (free, no key). Sends only the city the user
 * typed, then that city's coordinates. Never throws: a failure just means no weather is shown.
 */
import { z } from 'zod';

import { type SkyKind, skyKind, type SunHours } from '@/domain/sky';

const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const TIMEOUT_MS = 10_000;
export const WEATHER_TTL_MS = 60 * 60_000;

/** `sky` and `sun` paint the sky behind the header; without them it only follows the clock. */
export type Weather = { place: string; tempC: number; sky?: SkyKind; sun?: SunHours };
export type WeatherCache = Weather & { city: string; at: number };

export type WeatherResult =
  | { ok: true; weather: Weather }
  /** offline: no connection · notFound: no such city · changed: anything else */
  | { ok: false; reason: 'offline' | 'notFound' | 'changed' };

const geocodeSchema = z.object({
  // Open-Meteo leaves `results` out when nothing matches
  results: z
    .array(z.object({ name: z.string(), latitude: z.number(), longitude: z.number() }))
    .optional(),
});
const forecastSchema = z.object({
  current: z.object({ temperature_2m: z.number(), weather_code: z.number().optional() }),
  daily: z.object({ sunrise: z.array(z.string()), sunset: z.array(z.string()) }).optional(),
});

/** "2026-12-22T06:26" → 6.43, or null for anything else */
function hourOf(local: string | undefined): number | null {
  const m = /T(\d{2}):(\d{2})/.exec(local ?? '');
  return m ? Number(m[1]) + Number(m[2]) / 60 : null;
}

/** The cached reading if it is for this city and under an hour old (a clock set back makes it stale). */
export function freshWeather(
  cache: WeatherCache | null,
  city: string,
  now: number,
): Weather | null {
  if (!cache || cache.city !== city) return null;
  const age = now - cache.at;
  return age >= 0 && age < WEATHER_TTL_MS ? cache : null;
}

/** The current temperature in a city, in whole °C, with its sky and today's sunrise and sunset. */
export async function fetchWeather(
  city: string,
  fetchImpl: typeof fetch = fetch,
): Promise<WeatherResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const get = async (url: string): Promise<unknown> => {
    const res = await fetchImpl(url, { signal: controller.signal });
    return res.ok ? res.json() : null;
  };
  try {
    const name = encodeURIComponent(city.trim());
    const found = geocodeSchema.safeParse(
      await get(`${GEOCODE}?name=${name}&count=1&language=en&format=json`),
    );
    if (!found.success) return { ok: false, reason: 'changed' };
    const place = found.data.results?.[0];
    if (!place) return { ok: false, reason: 'notFound' };
    const forecast = forecastSchema.safeParse(
      await get(
        `${FORECAST}?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code&daily=sunrise,sunset&timezone=auto&forecast_days=1`,
      ),
    );
    if (!forecast.success) return { ok: false, reason: 'changed' };
    // + 0 turns −0 into 0
    const { current, daily } = forecast.data;
    const weather: Weather = { place: place.name, tempC: Math.round(current.temperature_2m) + 0 };
    if (current.weather_code !== undefined) weather.sky = skyKind(current.weather_code);
    const [rise, set] = [hourOf(daily?.sunrise[0]), hourOf(daily?.sunset[0])];
    // a polar day or night has neither
    if (rise !== null && set !== null && rise < set) weather.sun = { rise, set };
    return { ok: true, weather };
  } catch (e) {
    return { ok: false, reason: e instanceof SyntaxError ? 'changed' : 'offline' };
  } finally {
    clearTimeout(timer);
  }
}
