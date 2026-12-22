import { useEffect } from 'react';

import type { AppSettings } from '@/domain/settings';
import { setSetting } from '@/features/settings/repo';
import {
  fetchWeather,
  freshWeather,
  type Weather,
  type WeatherResult,
} from '@/services/weatherService';

let running: { city: string; result: Promise<WeatherResult> } | null = null;

async function load(city: string): Promise<WeatherResult> {
  const r = await fetchWeather(city);
  if (r.ok) setSetting('weatherCache', { ...r.weather, city, at: Date.now() });
  return r;
}

/** Fetches a city's weather and keeps it for the next hour. Today and Settings share one request. */
export function refreshWeather(city: string): Promise<WeatherResult> {
  if (running?.city === city) return running.result;
  const mine = {
    city,
    result: load(city).finally(() => {
      if (running === mine) running = null;
    }),
  };
  running = mine;
  return mine.result;
}

const RETRY_MS = 10 * 60_000;

/** The current reading, or null when it is off, still loading or unreachable. */
export function useWeather(settings: AppSettings, now: number): Weather | null {
  const { on, city } = settings.weather;
  const weather = on && city ? freshWeather(settings.weatherCache, city, now) : null;
  const wanted = on && city !== '' && weather === null;
  // changes every ten minutes, so a failed fetch is tried again but never hammered
  const attemptNo = Math.floor(now / RETRY_MS);
  useEffect(() => {
    if (wanted) refreshWeather(city).catch((e) => console.warn('[weather] not saved', e));
  }, [wanted, city, attemptNo]);
  return weather;
}
