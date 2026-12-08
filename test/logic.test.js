import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AQI_CATEGORIES, buildRecommendations, calculateCpcbAqiFromHourly, calculateCpcbSubIndex,
  calculateTripImpact, classifyAqi, classifyCpcbAqi, classifyUsAqi,
  estimateUsAqiFromPm25, getEmissionProfile, getExposureGuidance, validateCoordinates
} from '../src/core/logic.js';

test('classifies the published U.S. AQI ranges consistently', () => {
  assert.equal(classifyUsAqi(0).label, 'Good');
  assert.equal(classifyUsAqi(50).label, 'Good');
  assert.equal(classifyUsAqi(51).label, 'Moderate');
  assert.equal(classifyUsAqi(100).label, 'Moderate');
  assert.equal(classifyUsAqi(101).label, 'Unhealthy for sensitive groups');
  assert.equal(classifyUsAqi(151).label, 'Unhealthy');
  assert.equal(classifyUsAqi(201).label, 'Very unhealthy');
  assert.equal(classifyUsAqi(301).label, 'Hazardous');
  assert.equal(classifyUsAqi(501).label, 'Beyond AQI scale');
  assert.equal(classifyUsAqi(null), null);
  assert.equal(AQI_CATEGORIES.length, 6);
});

test('interpolates U.S. PM2.5 AQI estimates and rejects invalid values', () => {
  assert.equal(estimateUsAqiFromPm25(0), 0);
  assert.equal(estimateUsAqiFromPm25(9), 50);
  assert.equal(estimateUsAqiFromPm25(35.5), 101);
  assert.equal(estimateUsAqiFromPm25(326), 500);
  assert.equal(estimateUsAqiFromPm25(-0.1), null);
  assert.equal(estimateUsAqiFromPm25('20'), null);
});

test('implements CPCB categories and published PM2.5 breakpoint examples', () => {
  assert.equal(classifyCpcbAqi(50).label, 'Good');
  assert.equal(classifyCpcbAqi(51).label, 'Satisfactory');
  assert.equal(classifyCpcbAqi(101).label, 'Moderately polluted');
  assert.equal(classifyCpcbAqi(201).label, 'Poor');
  assert.equal(classifyCpcbAqi(301).label, 'Very poor');
  assert.equal(classifyCpcbAqi(401).label, 'Severe');
  assert.equal(classifyAqi(151, 'us').label, 'Unhealthy');
  assert.equal(classifyAqi(151, 'cpcb').label, 'Moderately polluted');
  assert.equal(calculateCpcbSubIndex('pm2_5', 30), 50);
  assert.equal(calculateCpcbSubIndex('pm2_5', 31), 51);
  assert.equal(calculateCpcbSubIndex('pm2_5', 45), 75);
  assert.equal(calculateCpcbSubIndex('pm2_5', 60), 100);
  assert.equal(calculateCpcbSubIndex('pm2_5', -1), null);
  assert.equal(calculateCpcbSubIndex('unknown', 10), null);
});

test('calculates CPCB AQI from hourly model values only with adequate coverage', () => {
  const times = Array.from({ length: 24 }, (_, hour) => `2026-01-01T${String(hour).padStart(2, '0')}:00`);
  const hourly = {
    time: times, pm2_5: Array(24).fill(20), pm10: Array(24).fill(40),
    nitrogen_dioxide: Array(24).fill(30), sulphur_dioxide: Array(24).fill(null),
    ozone: Array(24).fill(null), carbon_monoxide: Array(24).fill(null)
  };
  const result = calculateCpcbAqiFromHourly(hourly, times.at(-1));
  assert.equal(result.value, 40);
  assert.equal(result.category.label, 'Good');
  assert.equal(result.dominantPollutant, 'pm10');
  assert.equal(result.sampleCounts.pm2_5, 24);
  assert.equal(calculateCpcbAqiFromHourly({ ...hourly, pm2_5: Array(24).fill(null).map((_, i) => i < 15 ? 20 : null) }, times.at(-1)), null);
  assert.equal(calculateCpcbAqiFromHourly({ ...hourly, nitrogen_dioxide: Array(24).fill(null) }, times.at(-1)), null);
});

test('uses cautious deterministic guidance for elevated and missing AQI', () => {
  const severe = getExposureGuidance(180);
  assert.equal(severe.priority, 'Unhealthy');
  assert.match(severe.actions.join(' '), /strenuous outdoor activity/i);
  assert.match(getExposureGuidance(null).summary, /select a location/i);
  const recommendations = buildRecommendations({ aqi: 220, pm25: 54, household: 'children', commute: 'car' });
  assert.match(recommendations[0].action, /indoors|reschedule/i);
  assert.equal(recommendations[0].priority, 'High');
  assert.equal(recommendations.length, 3);
});

test('CPCB recommendations use CPCB labels and its Poor exposure threshold', () => {
  assert.equal(getExposureGuidance(180, 'cpcb').priority, 'Moderately polluted');
  assert.equal(getExposureGuidance(210, 'cpcb').priority, 'Poor');
  assert.equal(buildRecommendations({ aqi: 180, aqiStandard: 'cpcb' })[0].priority, 'Medium');
  assert.equal(buildRecommendations({ aqi: 201, aqiStandard: 'cpcb' })[0].priority, 'High');
});

test('calculates weekly trip emissions using the same distance and factor assumptions', () => {
  const result = calculateTripImpact({ distanceKm: 10, daysPerWeek: 5, currentMode: 'car', alternativeMode: 'rail' });
  assert.equal(result.weeklyDistanceKm, 50);
  assert.equal(result.currentKg, 8.365);
  assert.equal(result.alternativeKg, 1.775);
  assert.equal(result.avoidedKg, 6.59);
  assert.throws(() => calculateTripImpact({ distanceKm: 0, daysPerWeek: 5, currentMode: 'car', alternativeMode: 'rail' }), /Distance/);
  assert.throws(() => calculateTripImpact({ distanceKm: 2, daysPerWeek: 8, currentMode: 'car', alternativeMode: 'rail' }), /Travel days/);
  assert.throws(() => calculateTripImpact({ distanceKm: 2, daysPerWeek: 5, currentMode: 'plane', alternativeMode: 'rail' }), /transport mode/);
});

test('uses documented India factors and preserves factor units and profile source', () => {
  const india = getEmissionProfile('india');
  assert.equal(india.factors.bus.value, 0.015161);
  assert.equal(india.factors.bus.factorUnit, 'kg CO₂ / passenger-km');
  assert.match(india.factors.bus.basis, /intracity/i);
  assert.equal(india.factors.motorcycle.value, 0.0356);
  assert.equal(india.factors.electric.value, 0.10905);
  const result = calculateTripImpact({ distanceKm: 10, daysPerWeek: 5, currentMode: 'car', alternativeMode: 'rail', countryCode: 'IN' });
  assert.ok(Math.abs(result.currentKg - 7.65) < 1e-10);
  assert.ok(Math.abs(result.alternativeKg - 0.3975) < 1e-10);
  assert.equal(result.emissionUnit, 'kg CO₂');
  assert.equal(result.factorCurrentUnit, 'kg CO₂ / vehicle-km');
  assert.equal(result.profile, 'india');
});

test('validates coordinate presence, type and WGS84 bounds', () => {
  assert.deepEqual(validateCoordinates('28.61', '77.20'), { latitude: 28.61, longitude: 77.2 });
  assert.equal(validateCoordinates(null, null), null);
  assert.equal(validateCoordinates('', ''), null);
  assert.equal(validateCoordinates(91, 0), null);
  assert.equal(validateCoordinates(0, -181), null);
});
