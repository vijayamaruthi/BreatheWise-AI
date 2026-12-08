export const AQI_CATEGORIES = [
  { key: 'good', label: 'Good', min: 0, max: 50, color: '#16865b' },
  { key: 'moderate', label: 'Moderate', min: 51, max: 100, color: '#9c7700' },
  { key: 'sensitive', label: 'Unhealthy for sensitive groups', min: 101, max: 150, color: '#c45e12' },
  { key: 'unhealthy', label: 'Unhealthy', min: 151, max: 200, color: '#c43e3e' },
  { key: 'very-unhealthy', label: 'Very unhealthy', min: 201, max: 300, color: '#7851a9' },
  { key: 'hazardous', label: 'Hazardous', min: 301, max: 500, color: '#7d3030' }
];

export const CPCB_AQI_CATEGORIES = [
  { key: 'good', label: 'Good', min: 0, max: 50, color: '#16865b' },
  { key: 'satisfactory', label: 'Satisfactory', min: 51, max: 100, color: '#8a7200' },
  { key: 'moderate', label: 'Moderately polluted', min: 101, max: 200, color: '#bd5c16' },
  { key: 'poor', label: 'Poor', min: 201, max: 300, color: '#bd3d42' },
  { key: 'very-poor', label: 'Very poor', min: 301, max: 400, color: '#744c97' },
  { key: 'severe', label: 'Severe', min: 401, max: 500, color: '#6e2929' }
];

export const AQI_STANDARD_LABELS = Object.freeze({ us: 'U.S. EPA AQI', cpcb: 'India CPCB AQI' });

// CPCB national AQI pollutant concentration breakpoints. PM, NO2 and SO2 are
// supplied in µg/m³; CO is supplied to this function in mg/m³. The open-ended
// final band is extended using the previous finite segment's slope and capped
// at 500 so the estimate remains numeric and monotonic.
const CPCB_BREAKPOINTS = Object.freeze({
  pm2_5: [[0, 30, 0, 50], [31, 60, 51, 100], [61, 90, 101, 200], [91, 120, 201, 300], [121, 250, 301, 400]],
  pm10: [[0, 50, 0, 50], [51, 100, 51, 100], [101, 250, 101, 200], [251, 350, 201, 300], [351, 430, 301, 400]],
  nitrogen_dioxide: [[0, 40, 0, 50], [41, 80, 51, 100], [81, 180, 101, 200], [181, 280, 201, 300], [281, 400, 301, 400]],
  ozone: [[0, 50, 0, 50], [51, 100, 51, 100], [101, 168, 101, 200], [169, 208, 201, 300], [209, 748, 301, 400]],
  co: [[0, 1, 0, 50], [1.1, 2, 51, 100], [2.1, 10, 101, 200], [10.1, 17, 201, 300], [17.1, 34, 301, 400]],
  sulphur_dioxide: [[0, 40, 0, 50], [41, 80, 51, 100], [81, 380, 101, 200], [381, 800, 201, 300], [801, 1600, 301, 400]]
});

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
  walk: 'Walking', cycle: 'Cycling', bus: 'Public bus', rail: 'Rail / metro', motorcycle: 'Two-wheeler',
  carpool: 'Carpool (2 people)', car: 'Private car', electric: 'Electric car'
});

const factor = (value, factorUnit, basis, source) => Object.freeze({ value, factorUnit, basis, source });

export const EMISSION_PROFILES = Object.freeze({
  uk: Object.freeze({
    id: 'uk', label: 'UK 2025 comparison factors', emissionUnit: 'kg CO₂e',
    sourceUrl: 'https://www.gov.uk/government/collections/government-conversion-factors-for-company-reporting',
    factors: Object.freeze({
      walk: factor(0, 'kg CO₂e / passenger-km', 'Zero operational travel emissions; lifecycle emissions excluded.', 'Operational estimate'),
      cycle: factor(0, 'kg CO₂e / passenger-km', 'Zero operational travel emissions; lifecycle emissions excluded.', 'Operational estimate'),
      bus: factor(0.10385, 'kg CO₂e / passenger-km', 'Average local bus service.', 'UK DESNZ 2025'),
      rail: factor(0.0355, 'kg CO₂e / passenger-km', 'National rail average.', 'UK DESNZ 2025'),
      carpool: factor(0.08365, 'kg CO₂e / passenger-km', 'Average car factor divided by two occupants.', 'UK DESNZ 2025 + 2-person occupancy assumption'),
      car: factor(0.1673, 'kg CO₂e / vehicle-km', 'Average passenger car trip.', 'UK DESNZ 2025'),
      electric: factor(0.0436, 'kg CO₂e / vehicle-km', 'Average battery-electric car; source value converted from per mile.', 'UK DESNZ 2025')
    })
  }),
  india: Object.freeze({
    id: 'india', label: 'India comparison factors', emissionUnit: 'kg CO₂',
    sourceUrl: 'https://indiaghgp.org/transport-emission-factors',
    factors: Object.freeze({
      walk: factor(0, 'kg CO₂ / passenger-km', 'Zero operational travel emissions; lifecycle emissions excluded.', 'Operational estimate'),
      cycle: factor(0, 'kg CO₂ / passenger-km', 'Zero operational travel emissions; lifecycle emissions excluded.', 'Operational estimate'),
      bus: factor(0.015161, 'kg CO₂ / passenger-km', 'India intracity bus average; not applicable to BRTS or intercity services.', 'India GHG Program road transport paper (2015)'),
      rail: factor(0.00795, 'kg CO₂ / passenger-km', 'Approximate mean of reported suburban and non-suburban passenger rail factors.', 'India GHG Program rail transport paper (2015)'),
      carpool: factor(0.0765, 'kg CO₂ / passenger-km', 'Petrol sedan factor divided by two occupants.', 'India GHG Program road factor (2015) + 2-person occupancy assumption'),
      car: factor(0.153, 'kg CO₂ / vehicle-km', 'Petrol sedan under 1600 cc, including the paper’s 10% uplift.', 'India GHG Program road transport paper (2015)'),
      motorcycle: factor(0.0356, 'kg CO₂ / vehicle-km', 'Motorcycle under 135 cc, including the paper’s 10% uplift; one rider assumed.', 'India GHG Program road transport paper (2015)'),
      electric: factor(0.10905, 'kg CO₂ / vehicle-km', 'CEA grid factor × assumed 0.15 kWh/km; charging losses and vehicle lifecycle excluded.', 'CEA Version 22.0 + 0.15 kWh/km vehicle-efficiency assumption')
    })
  })
});

export function getEmissionProfile(region = 'uk') {
  return region === 'india' || region === 'IN' ? EMISSION_PROFILES.india : EMISSION_PROFILES.uk;
}

export function classifyUsAqi(value) {
  if (!Number.isFinite(value) || value < 0) return null;
  if (value > 500) return { ...AQI_CATEGORIES[5], label: 'Beyond AQI scale' };
  return AQI_CATEGORIES.find((category) => value <= category.max) ?? AQI_CATEGORIES[5];
}

export function classifyCpcbAqi(value) {
  if (!Number.isFinite(value) || value < 0) return null;
  const bounded = Math.min(500, value);
  return CPCB_AQI_CATEGORIES.find((category) => bounded <= category.max) ?? CPCB_AQI_CATEGORIES.at(-1);
}

export function classifyAqi(value, standard = 'us') {
  return standard === 'cpcb' ? classifyCpcbAqi(value) : classifyUsAqi(value);
}

export function calculateCpcbSubIndex(pollutant, concentration) {
  const bands = CPCB_BREAKPOINTS[pollutant];
  if (!bands || !Number.isFinite(concentration) || concentration < 0) return null;
  const value = pollutant === 'co' ? Math.round(concentration * 10) / 10 : Math.round(concentration);
  const band = bands.find(([low, high]) => value >= low && value <= high);
  if (band) {
    const [lowConcentration, highConcentration, lowIndex, highIndex] = band;
    if (highConcentration === lowConcentration) return lowIndex;
    return Math.round(((highIndex - lowIndex) / (highConcentration - lowConcentration)) * (value - lowConcentration) + lowIndex);
  }
  if (value < bands[0][0]) return 0;
  const [lowConcentration, highConcentration, lowIndex, highIndex] = bands.at(-1);
  const slope = (highIndex - lowIndex) / (highConcentration - lowConcentration);
  return Math.max(0, Math.min(500, Math.round(highIndex + slope * (value - highConcentration))));
}

function hourTimestamp(value) {
  if (typeof value !== 'string') return Number.NaN;
  const normalized = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value) ? `${value}:00Z` : value;
  return Date.parse(normalized);
}

export function calculateCpcbAqiFromHourly(hourly, targetTime) {
  if (!hourly || !Array.isArray(hourly.time) || !hourly.time.length) return null;
  const target = hourTimestamp(targetTime);
  if (!Number.isFinite(target)) return null;
  const readings = hourly.time.map((time, index) => ({
    time: hourTimestamp(time),
    pm2_5: hourly.pm2_5?.[index],
    pm10: hourly.pm10?.[index],
    nitrogen_dioxide: hourly.nitrogen_dioxide?.[index],
    sulphur_dioxide: hourly.sulphur_dioxide?.[index],
    ozone: hourly.ozone?.[index],
    carbon_monoxide: hourly.carbon_monoxide?.[index]
  })).filter((row) => Number.isFinite(row.time) && row.time <= target);
  const subindices = {};
  const sampleCounts = {};
  const pollutants = [
    ['pm2_5', 'pm2_5', 24, 16], ['pm10', 'pm10', 24, 16],
    ['nitrogen_dioxide', 'nitrogen_dioxide', 24, 16], ['sulphur_dioxide', 'sulphur_dioxide', 24, 16],
    ['ozone', 'ozone', 8, 6], ['carbon_monoxide', 'co', 8, 6]
  ];
  for (const [field, pollutant, hours, minimumSamples] of pollutants) {
    const start = target - hours * 60 * 60 * 1000;
    const values = readings.filter((row) => row.time > start && row[field] !== null && Number.isFinite(row[field]) && row[field] >= 0).map((row) => row[field]);
    sampleCounts[field] = values.length;
    // CPCB calls for 16 hours of data to calculate a sub-index. For the
    // shorter CO/O3 window, also require six of the most recent eight hourly
    // model values before averaging that pollutant.
    const coverageStart = target - 24 * 60 * 60 * 1000;
    const coverageCount = readings.filter((row) => row.time > coverageStart && row[field] !== null && Number.isFinite(row[field]) && row[field] >= 0).length;
    if (coverageCount < 16 || values.length < minimumSamples) continue;
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const concentration = field === 'carbon_monoxide' ? mean / 1000 : mean;
    const subindex = calculateCpcbSubIndex(pollutant, concentration);
    if (subindex !== null) subindices[field] = subindex;
  }
  const available = Object.keys(subindices);
  if (available.length < 3 || !available.some((key) => key === 'pm2_5' || key === 'pm10')) return null;
  const dominantPollutant = available.reduce((highest, key) => subindices[key] > subindices[highest] ? key : highest, available[0]);
  const value = subindices[dominantPollutant];
  return { value, category: classifyCpcbAqi(value), dominantPollutant, subindices, sampleCounts };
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

export function getExposureGuidance(aqi, standard = 'us') {
  const category = classifyAqi(aqi, standard);
  if (!category) return {
    priority: 'Check local air before planning',
    summary: 'Select a location to get the latest modeled air-quality conditions.',
    actions: ['Check a trusted local AQI source before strenuous outdoor activity.', 'Keep indoor smoke and cooking fumes low.']
  };
  const guidanceByCategory = standard === 'cpcb' ? {
    good: ['Usual outdoor plans are reasonable for most people.', 'Choose walking, cycling or transit for short journeys when conditions and access allow.'],
    satisfactory: ['People who are unusually sensitive can shorten or reduce intense outdoor activity.', 'For everyone, choose routes away from busy roads where practical.'],
    moderate: ['Children, older adults and people with heart or lung conditions can make outdoor activity shorter and less intense.', 'Move strenuous activity indoors if it is comfortable and the indoor air is cleaner.'],
    poor: ['Reduce strenuous outdoor activity and move exercise indoors when the indoor air is cleaner.', 'Use recirculation and effective filtration if available; avoid creating indoor smoke.'],
    'very-poor': ['Keep outdoor time brief where possible and avoid strenuous activity outdoors.', 'Use a cleaner-air room with filtration; follow local public-health alerts.'],
    severe: ['Minimize time outdoors and avoid strenuous activity; follow local emergency and public-health guidance.', 'Use a cleaner-air indoor space with filtration if available.']
  } : {
    good: ['Usual outdoor plans are reasonable for most people.', 'Choose walking, cycling or transit for short journeys when practical.'],
    moderate: ['People who are unusually sensitive can shorten or reduce intense outdoor activity.', 'For everyone, choose routes away from busy roads where practical.'],
    sensitive: ['Children, older adults and people with heart or lung conditions can make outdoor activity shorter and less intense.', 'Move strenuous activity indoors if it is comfortable and the indoor air is cleaner.'],
    unhealthy: ['Reduce strenuous outdoor activity and move exercise indoors when the indoor air is cleaner.', 'Use recirculation and effective filtration if available; avoid creating indoor smoke.'],
    'very-unhealthy': ['Keep outdoor time brief where possible and avoid strenuous activity outdoors.', 'Use a cleaner-air room with filtration; follow local public-health alerts.'],
    hazardous: ['Minimize time outdoors and avoid strenuous activity; follow local emergency and public-health guidance.', 'Use a cleaner-air indoor space with filtration if available.']
  };
  const guidance = guidanceByCategory[category.key] ?? ['Follow local public-health guidance and reduce exposure.'];
  return { priority: category.label, summary: `${AQI_STANDARD_LABELS[standard] ?? AQI_STANDARD_LABELS.us} ${Math.round(aqi)} indicates ${category.label.toLowerCase()} conditions.`, actions: guidance };
}

export function buildRecommendations({ aqi, pm25, household = 'general', commute = 'mixed', aqiStandard = 'us' } = {}) {
  const category = classifyAqi(aqi, aqiStandard);
  const severeThreshold = aqiStandard === 'cpcb' ? 201 : 151;
  const severe = Number.isFinite(aqi) && aqi >= severeThreshold;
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
      context: category ? `Current modeled ${AQI_STANDARD_LABELS[aqiStandard] ?? AQI_STANDARD_LABELS.us} ${Math.round(aqi)} (${category.label}); PM2.5 ${Number.isFinite(pm25) ? `${pm25} µg/m³` : 'not available'}.` : 'Live pollution context is not available yet.'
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

export function calculateTripImpact({ distanceKm, daysPerWeek, currentMode, alternativeMode, region = 'uk', countryCode } = {}) {
  const distance = Number(distanceKm);
  const days = Number(daysPerWeek);
  if (!Number.isFinite(distance) || distance <= 0 || distance > 500) throw new RangeError('Distance must be between 0 and 500 km per day.');
  if (!Number.isInteger(days) || days < 1 || days > 7) throw new RangeError('Travel days must be between 1 and 7.');
  const profile = getEmissionProfile(countryCode === 'IN' ? 'india' : region);
  const currentFactor = profile.factors[currentMode];
  const alternativeFactor = profile.factors[alternativeMode];
  if (!currentFactor || !alternativeFactor) throw new TypeError('Choose a supported transport mode.');
  const weeklyDistanceKm = distance * days;
  const currentKg = weeklyDistanceKm * currentFactor.value;
  const alternativeKg = weeklyDistanceKm * alternativeFactor.value;
  return {
    weeklyDistanceKm,
    currentKg,
    alternativeKg,
    avoidedKg: Math.max(0, currentKg - alternativeKg),
    changeKg: alternativeKg - currentKg,
    factorCurrent: currentFactor.value,
    factorAlternative: alternativeFactor.value,
    factorCurrentUnit: currentFactor.factorUnit,
    factorAlternativeUnit: alternativeFactor.factorUnit,
    emissionUnit: profile.emissionUnit,
    profile: profile.id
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
