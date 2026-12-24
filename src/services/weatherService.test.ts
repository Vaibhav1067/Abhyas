import fixture from './__fixtures__/weather-chennai.json';
import { fetchWeather, freshWeather, WEATHER_TTL_MS } from './weatherService';

/** A fake fetch that answers each call in turn and records the addresses. */
function fakeFetch(...bodies: unknown[]) {
  const urls: string[] = [];
  const impl = (async (url: string) => {
    urls.push(url);
    return { ok: true, json: async () => bodies[urls.length - 1] };
  }) as unknown as typeof fetch;
  return { impl, urls };
}

describe('fetchWeather (no network: a fake fetch)', () => {
  it('finds the city, then reads its temperature; sends nothing else', async () => {
    const { impl, urls } = fakeFetch(fixture.geocode, fixture.forecast);
    expect(await fetchWeather(' New Delhi & co ', impl)).toEqual({
      ok: true,
      weather: { place: 'Chennai', tempC: 27 },
    });
    expect(urls).toEqual([
      'https://geocoding-api.open-meteo.com/v1/search?name=New%20Delhi%20%26%20co&count=1&language=en&format=json',
      'https://api.open-meteo.com/v1/forecast?latitude=13.08784&longitude=80.27847&current=temperature_2m,weather_code&daily=sunrise,sunset&timezone=auto&forecast_days=1',
    ]);
  });

  it('brings the sky and the sun along when they are there, and does without them', async () => {
    const full = {
      current: { temperature_2m: 27.4, weather_code: 61 },
      daily: { time: ['2026-12-22'], sunrise: ['2026-12-22T06:26'], sunset: ['2026-12-22T17:48'] },
    };
    const r = await fetchWeather('A', fakeFetch(fixture.geocode, full).impl);
    expect(r).toEqual({
      ok: true,
      weather: {
        place: 'Chennai',
        tempC: 27,
        sky: 'rain',
        sun: { rise: 6 + 26 / 60, set: 17 + 48 / 60 },
      },
    });
    const polar = { ...full, daily: { sunrise: [''], sunset: [''] } };
    const night = await fetchWeather('A', fakeFetch(fixture.geocode, polar).impl);
    expect(night.ok && night.weather.sun).toBeUndefined();
  });

  it('notFound when Open-Meteo leaves out the results', async () => {
    const { impl, urls } = fakeFetch({ generationtime_ms: 0.4 });
    expect(await fetchWeather('Xyzzy', impl)).toEqual({ ok: false, reason: 'notFound' });
    expect(urls).toHaveLength(1);
  });

  it('changed on an unknown shape or an error status', async () => {
    const changed = { ok: false, reason: 'changed' };
    expect(await fetchWeather('A', fakeFetch('<html>').impl)).toEqual(changed);
    expect(await fetchWeather('A', fakeFetch(fixture.geocode, {}).impl)).toEqual(changed);
    const down = (async () => ({ ok: false })) as unknown as typeof fetch;
    expect(await fetchWeather('A', down)).toEqual(changed);
  });

  it('offline when the request itself fails', async () => {
    const failing = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(await fetchWeather('A', failing)).toEqual({ ok: false, reason: 'offline' });
  });

  it('never shows −0°', async () => {
    const cold = { current: { temperature_2m: -0.3 } };
    const r = await fetchWeather('A', fakeFetch(fixture.geocode, cold).impl);
    expect(r.ok && Object.is(r.weather.tempC, 0)).toBe(true);
  });
});

describe('freshWeather', () => {
  const cache = { city: 'Chennai', place: 'Chennai', tempC: 27, at: 1_000_000 };
  it('holds for an hour, for the same city only', () => {
    expect(freshWeather(cache, 'Chennai', cache.at)).toBe(cache);
    expect(freshWeather(cache, 'Chennai', cache.at + WEATHER_TTL_MS)).toBeNull();
    expect(freshWeather(cache, 'Pune', cache.at)).toBeNull();
    expect(freshWeather(null, 'Chennai', cache.at)).toBeNull();
  });
  it('is stale once the clock was set back', () => {
    expect(freshWeather(cache, 'Chennai', cache.at - 1)).toBeNull();
  });
});
