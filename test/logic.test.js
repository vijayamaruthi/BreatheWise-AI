import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AQI_CATEGORIES, buildRecommendations, calculateTripImpact, classifyUsAqi,
  estimateUsAqiFromPm25, getExposureGuidance, validateCoordinates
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

test('validates coordinate presence, type and WGS84 bounds', () => {
  assert.deepEqual(validateCoordinates('28.61', '77.20'), { latitude: 28.61, longitude: 77.2 });
  assert.equal(validateCoordinates(null, null), null);
  assert.equal(validateCoordinates('', ''), null);
  assert.equal(validateCoordinates(91, 0), null);
  assert.equal(validateCoordinates(0, -181), null);
});
