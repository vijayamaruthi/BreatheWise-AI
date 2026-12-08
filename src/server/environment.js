import { safeNumber } from '../core/logic.js';

export const AIR_VARIABLES = [
  'us_aqi', 'pm2_5', 'pm10', 'ozone', 'nitrogen_dioxide', 'sulphur_dioxide', 'carbon_monoxide'
];

export const AIR_HOURLY_VARIABLES = [
  'us_aqi', 'pm2_5', 'pm10', 'ozone', 'nitrogen_dioxide', 'sulphur_dioxide', 'carbon_monoxide'
];

export function parseAirQualityPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new TypeError('Air-quality response must be an object.');
  const current = payload.current;
  if (!current || typeof current !== 'object' || typeof current.time !== 'string' || !Number.isFinite(Date.parse(current.time))) {
    throw new TypeError('Air-quality response is missing a valid current timestamp.');
  }
  const values = Object.fromEntries(AIR_VARIABLES.map((key) => [key, safeNumber(current[key])]));
  if (Object.values(values).every((value) => value === null)) throw new TypeError('No current pollutant values were returned.');
  const hourlyRaw = payload.hourly;
  const hourly = { time: [], ...Object.fromEntries(AIR_HOURLY_VARIABLES.map((key) => [key, []])) };
  if (hourlyRaw && Array.isArray(hourlyRaw.time)) {
    const selectedTimes = hourlyRaw.time.slice(0, 96).filter((time) => typeof time === 'string' && Number.isFinite(Date.parse(time)));
    hourly.time = selectedTimes;
    for (const key of AIR_HOURLY_VARIABLES) {
      const values = Array.isArray(hourlyRaw[key]) ? hourlyRaw[key] : [];
      hourly[key] = selectedTimes.map((_, index) => safeNumber(values[index]));
    }
  }
  return {
    location: { latitude: safeNumber(payload.latitude), longitude: safeNumber(payload.longitude), timezone: typeof payload.timezone === 'string' ? payload.timezone : 'auto' },
    current: { time: current.time, ...values },
    units: Object.fromEntries(AIR_VARIABLES.map((key) => [key, typeof payload.current_units?.[key] === 'string' ? payload.current_units[key] : (key === 'us_aqi' ? 'US AQI' : 'µg/m³')])),
    hourly,
    source: 'Open-Meteo Air Quality API · CAMS model',
    fetchedAt: new Date().toISOString()
  };
}

export function parseGeocodingPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new TypeError('Geocoding response must be an object.');
  if (!Array.isArray(payload.results)) return [];
  return payload.results.slice(0, 8).flatMap((item) => {
    const latitude = safeNumber(item?.latitude);
    const longitude = safeNumber(item?.longitude);
    if (latitude === null || longitude === null || typeof item?.name !== 'string') return [];
    const admin = [item.admin1, item.country].filter((part) => typeof part === 'string' && part.length > 0 && part !== item.name);
    return [{ name: item.name.slice(0, 80), admin: admin.join(', ').slice(0, 120), latitude, longitude, countryCode: typeof item.country_code === 'string' ? item.country_code : '' }];
  });
}
