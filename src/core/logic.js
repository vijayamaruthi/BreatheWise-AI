export const AQI_CATEGORIES = [
  { key: 'good', label: 'Good', min: 0, max: 50, color: '#16865b' },
  { key: 'moderate', label: 'Moderate', min: 51, max: 100, color: '#9c7700' },
  { key: 'sensitive', label: 'Unhealthy for sensitive groups', min: 101, max: 150, color: '#c45e12' },
  { key: 'unhealthy', label: 'Unhealthy', min: 151, max: 200, color: '#c43e3e' },
  { key: 'very-unhealthy', label: 'Very unhealthy', min: 201, max: 300, color: '#7851a9' },
  { key: 'hazardous', label: 'Hazardous', min: 301, max: 500, color: '#7d3030' }
];

export const EMISSION_FACTORS = Object.freeze({
  walk: 0,
  cycle: 0,
  bus: 0.10385,
  rail: 0.0355,
  carpool: 0.08365,
  car: 0.1673,
  electric: 0.0436
});

export const MODE_LABELS = Object.freeze({
  walk: 'Walking', cycle: 'Cycling', bus: 'Public bus', rail: 'Rail / metro',
  carpool: 'Carpool (2 people)', car: 'Private car', electric: 'Electric car'
});

export function classifyUsAqi(value) {
  if (!Number.isFinite(value) || value < 0) return null;
  if (value > 500) return { ...AQI_CATEGORIES[5], label: 'Beyond AQI scale' };
  return AQI_CATEGORIES.find((category) => value <= category.max) ?? AQI_CATEGORIES[5];
}

// EPA 2024 PM2.5 concentration breakpoints. This helper is for transparent
// estimates only; modeled instantaneous PM2.5 is never substituted for API AQI.
export function estimateUsAqiFromPm25(concentration) {
  if (!Number.isFinite(concentration) || concentration < 0) return null;
  const c = Math.floor(concentration * 10) / 10;
  const ranges = [
    [0, 9.0, 0, 50], [9.1, 35.4, 51, 100], [35.5, 55.4, 101, 150],
    [55.5, 125.4, 151, 200], [125.5, 225.4, 201, 300], [225.5, 325.4, 301, 500]
  ];
  const range = ranges.find(([, high]) => c <= high);
  if (!range) return 500;
  const [lowC, highC, lowI, highI] = range;
  return Math.round(((highI - lowI) / (highC - lowC)) * (c - lowC) + lowI);
}

export function getExposureGuidance(aqi) {
  const category = classifyUsAqi(aqi);
  if (!category) return {
    priority: 'Check local air before planning',
    summary: 'Select a location to get the latest modeled air-quality conditions.',
    actions: ['Check a trusted local AQI source before strenuous outdoor activity.', 'Keep indoor smoke and cooking fumes low.']
  };
  const guidance = {
    good: ['Usual outdoor plans are reasonable for most people.', 'Choose walking, cycling or transit for short journeys when practical.'],
    moderate: ['People who are unusually sensitive can shorten or reduce intense outdoor activity.', 'For everyone, choose routes away from busy roads where practical.'],
    sensitive: ['Children, older adults and people with heart or lung conditions can make outdoor activity shorter and less intense.', 'Move strenuous activity indoors if it is comfortable and the indoor air is cleaner.'],
    unhealthy: ['Reduce strenuous outdoor activity and move exercise indoors when the indoor air is cleaner.', 'Use recirculation and effective filtration if available; avoid creating indoor smoke.'],
    'very-unhealthy': ['Keep outdoor time brief where possible and avoid strenuous activity outdoors.', 'Use a cleaner-air room with filtration; follow local public-health alerts.'],
    hazardous: ['Minimize time outdoors and avoid strenuous activity; follow local emergency and public-health guidance.', 'Use a cleaner-air indoor space with filtration if available.']
  }[category.key] ?? ['Follow local public-health guidance and reduce exposure.'];
  return { priority: category.label, summary: `U.S. AQI ${Math.round(aqi)} indicates ${category.label.toLowerCase()} conditions.`, actions: guidance };
}

export function buildRecommendations({ aqi, pm25, household = 'general', commute = 'mixed' } = {}) {
  const category = classifyUsAqi(aqi);
  const severe = Number.isFinite(aqi) && aqi >= 151;
  const elevated = Number.isFinite(aqi) && aqi >= 101;
  const sensitive = ['children', 'older-adult', 'respiratory'].includes(household);
  const recommendations = [
    {
      problem: severe ? 'High outdoor pollution' : elevated ? 'Elevated outdoor pollution' : 'Daily travel emissions',
      action: severe ? 'Move planned exercise indoors or reschedule it.' : elevated ? 'Keep outdoor activity shorter and choose a less strenuous option if anyone is sensitive.' : 'Bundle nearby errands and use transit, walking or cycling when conditions and access allow.',
      reason: severe ? 'Reducing time and effort outdoors lowers inhaled pollution.' : elevated ? 'Activity level and time outdoors affect the amount of polluted air breathed.' : 'Fewer single-occupant car trips reduce fuel use and tailpipe emissions.',
      expectedBenefit: severe ? 'Less time breathing polluted outdoor air.' : 'Lower exposure or fewer vehicle kilometres, depending on the choice.',
      priority: severe ? 'High' : elevated || sensitive ? 'Medium' : 'Routine',
      implementation: severe ? 'Choose an indoor alternative in a space with cleaner air.' : 'Combine errands or select a lower-emission route that works for your day.',
      context: category ? `Current modeled U.S. AQI ${Math.round(aqi)} (${category.label}); PM2.5 ${Number.isFinite(pm25) ? `${pm25} µg/m³` : 'not available'}.` : 'Live pollution context is not available yet.'
    },
    {
      problem: 'Indoor particles and gases',
      action: severe ? 'Keep windows closed while outdoor air is poor; use a correctly sized particle filter if available.' : 'Ventilate when outdoor air is cleaner than indoor air and use kitchen extraction while cooking.',
      reason: 'Outdoor particles can enter indoors, while cooking and smoke can add pollution inside.',
      expectedBenefit: 'Can reduce indoor particle build-up when used appropriately; results depend on the home and equipment.',
      priority: severe ? 'High' : 'Medium',
      implementation: 'Check outdoor conditions before opening windows; avoid smoking, candles and unvented combustion indoors.',
      context: 'Ventilation timing should reflect both outdoor pollution and indoor sources.'
    },
    {
      problem: 'Commute-related emissions',
      action: commute === 'car' ? 'Try one shared or transit trip this week where it fits your route.' : 'Keep using the lowest-emission practical option for the trip.',
      reason: 'Shared and public transport generally spread trip emissions across more passengers.',
      expectedBenefit: 'Estimated CO₂e can be compared in the mobility calculator; local tailpipe pollution may also fall when car trips are replaced.',
      priority: 'Routine',
      implementation: 'Compare the same distance and travel days before changing your routine.',
      context: 'Emission estimates are illustrative averages and vary with vehicle, occupancy, grid and service.'
    }
  ];
  return recommendations;
}

export function calculateTripImpact({ distanceKm, daysPerWeek, currentMode, alternativeMode }) {
  const distance = Number(distanceKm);
  const days = Number(daysPerWeek);
  if (!Number.isFinite(distance) || distance <= 0 || distance > 500) throw new RangeError('Distance must be between 0 and 500 km per day.');
  if (!Number.isInteger(days) || days < 1 || days > 7) throw new RangeError('Travel days must be between 1 and 7.');
  if (!(currentMode in EMISSION_FACTORS) || !(alternativeMode in EMISSION_FACTORS)) throw new TypeError('Choose a supported transport mode.');
  const weeklyDistanceKm = distance * days;
  const currentKg = weeklyDistanceKm * EMISSION_FACTORS[currentMode];
  const alternativeKg = weeklyDistanceKm * EMISSION_FACTORS[alternativeMode];
  return {
    weeklyDistanceKm,
    currentKg,
    alternativeKg,
    avoidedKg: Math.max(0, currentKg - alternativeKg),
    changeKg: alternativeKg - currentKg,
    factorCurrent: EMISSION_FACTORS[currentMode],
    factorAlternative: EMISSION_FACTORS[alternativeMode]
  };
}

export function validateCoordinates(latitude, longitude) {
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) return null;
  if (typeof latitude === 'string' && latitude.trim() === '') return null;
  if (typeof longitude === 'string' && longitude.trim() === '') return null;
  if (!['number', 'string'].includes(typeof latitude) || !['number', 'string'].includes(typeof longitude)) return null;
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { latitude: lat, longitude: lon };
}

export function safeNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
