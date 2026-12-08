import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAirQualityPayload, parseGeocodingPayload } from '../src/server/environment.js';

test('normalizes documented Open-Meteo current and hourly air-quality fields', () => {
  const times = Array.from({ length: 48 }, (_, hour) => {
    const date = new Date(Date.UTC(2026, 0, 1, hour));
    return date.toISOString().slice(0, 16);
  });
  const payload = {
    latitude: 28.6, longitude: 77.2, timezone: 'Asia/Kolkata',
    current: { time: '2026-01-01T12:00', us_aqi: 120, pm2_5: 45, pm10: 78, ozone: 30, nitrogen_dioxide: 16, sulphur_dioxide: 4, carbon_monoxide: 190 },
    current_units: { us_aqi: 'USAQI', pm2_5: 'µg/m³' },
    hourly: { time: times, us_aqi: times.map((_, i) => i), pm2_5: times.map((_, i) => i * 2) }
  };
  const parsed = parseAirQualityPayload(payload);
  assert.equal(parsed.current.us_aqi, 120);
  assert.equal(parsed.current.pm2_5, 45);
  assert.equal(parsed.current.sulphur_dioxide, 4);
  assert.equal(parsed.location.timezone, 'Asia/Kolkata');
  assert.equal(parsed.hourly.time.length, 24);
  assert.equal(parsed.hourly.time[0], '2026-01-01T12:00');
  assert.equal(parsed.hourly.us_aqi[0], 12);
  assert.equal(parsed.source, 'Open-Meteo Air Quality API · CAMS model');
  assert.ok(Number.isFinite(Date.parse(parsed.fetchedAt)));
});

test('preserves absent pollutant data as null and rejects malformed current responses', () => {
  const parsed = parseAirQualityPayload({ current: { time: '2026-01-01T12:00', pm2_5: 12, pm10: null } });
  assert.equal(parsed.current.pm2_5, 12);
  assert.equal(parsed.current.pm10, null);
  assert.equal(parsed.current.us_aqi, null);
  assert.throws(() => parseAirQualityPayload(null), /object/);
  assert.throws(() => parseAirQualityPayload({ current: {} }), /timestamp/);
  assert.throws(() => parseAirQualityPayload({ current: { time: '2026-01-01T12:00' } }), /No current pollutant/);
});

test('normalizes geocoding results and drops invalid coordinates', () => {
  const results = parseGeocodingPayload({ results: [
    { name: 'Delhi', admin1: 'Delhi', country: 'India', country_code: 'IN', latitude: 28.6, longitude: 77.2 },
    { name: 'Broken', latitude: 'north', longitude: 2 }
  ] });
  assert.deepEqual(results, [{ name: 'Delhi', admin: 'India', latitude: 28.6, longitude: 77.2, countryCode: 'IN' }]);
  assert.deepEqual(parseGeocodingPayload({}), []);
  assert.throws(() => parseGeocodingPayload([]), /object/);
});
