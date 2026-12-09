import { AQI_STANDARD_LABELS, buildRecommendations, calculateCpcbAqiFromHourly, calculateTripImpact, classifyAqi, getEmissionProfile, getExposureGuidance, MODE_LABELS } from '../src/core/logic.js';

const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const root = $('#view-root');
const state = {
  view: 'overview', location: null, air: null, airState: 'idle', airError: '',
  prefs: { household: 'general', commute: 'mixed', aqiStandard: 'auto', emissionsRegion: 'auto' }, searchTimer: 0, searchAbort: null, airAbort: null,
  messages: [], challengeDone: new Set(), aiPending: false, requestNo: 0
};
let toastTimer;

const VIEWS = {
  overview: ['Your air, at a glance', 'A clear read on local conditions, with practical ways to respond.'],
  routine: ['A routine that fits the air', 'Plan the day around current conditions and your household.'],
  indoor: ['Make indoor air work harder', 'Simple changes to reduce indoor sources and time ventilation well.'],
  mobility: ['Move with less impact', 'Compare practical travel choices and estimate the difference.'],
  community: ['Small actions. Shared momentum.', 'Use local context to make lower-pollution choices together.'],
  assistant: ['A thoughtful guide for your day', 'Ask a question about today’s conditions, your routine, or a lower-emission choice.']
};

const ICONS = {
  leaf: '✦', home: '⌂', wind: '↗', route: '⇢', community: '◎', spark: '✳', bulb: '◉', filter: '▤', cook: '♨', clean: '⌁', clock: '◷', chart: '▥'
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

function locationName() {
  return state.location ? [state.location.name, state.location.admin].filter(Boolean).join(', ') : 'Choose your city';
}

function aqiStandard() {
  if (state.prefs.aqiStandard !== 'auto') return state.prefs.aqiStandard;
  return state.location?.countryCode === 'IN' ? 'cpcb' : 'us';
}

function aqiLabel() { return AQI_STANDARD_LABELS[aqiStandard()]; }

function aqiHighThreshold() { return aqiStandard() === 'cpcb' ? 201 : 151; }

function emissionRegion() {
  if (state.prefs.emissionsRegion !== 'auto') return state.prefs.emissionsRegion;
  return state.location?.countryCode === 'IN' ? 'india' : 'uk';
}

function currentAqi() {
  if (aqiStandard() === 'cpcb') {
    return calculateCpcbAqiFromHourly(state.air?.hourly, state.air?.current?.time)?.value ?? null;
  }
  const value = state.air?.current?.us_aqi;
  return Number.isFinite(value) ? value : null;
}

function currentGuidance() {
  if (currentAqi() === null && state.location) return {
    priority: 'AQI unavailable',
    summary: `No usable modeled ${aqiLabel()} is available for ${locationName()} right now. Check a trusted local AQI source before planning strenuous outdoor activity.`,
    actions: ['Check a trusted local AQI source before strenuous outdoor activity.', 'Keep indoor smoke and cooking fumes low.']
  };
  return getExposureGuidance(currentAqi(), aqiStandard());
}

function aqiForHour(time, index) {
  if (aqiStandard() === 'cpcb') return calculateCpcbAqiFromHourly(state.air?.hourly, time)?.value ?? null;
  const value = state.air?.hourly?.us_aqi?.[index];
  return Number.isFinite(value) ? value : null;
}

function numberText(value, digits = 1) {
  if (!Number.isFinite(value)) return 'Unavailable';
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value);
}

function metricValue(value, unit) {
  if (!Number.isFinite(value)) return '<span class="muted-text">—</span>';
  return `${numberText(value)}<span class="metric-unit">${esc(unit)}</span>`;
}

function formatModelTime(value) {
  if (!value || typeof value !== 'string') return 'Model time unavailable';
  const [day, time] = value.split('T');
  return time ? `${day} · ${time}` : value;
}

function formatFetchedTime(value, timezone) {
  if (!value) return 'just now';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'just now';
  const options = { hour: 'numeric', minute: '2-digit' };
  if (typeof timezone === 'string' && timezone && timezone !== 'auto') options.timeZone = timezone;
  try {
    return new Intl.DateTimeFormat(undefined, options).format(date);
  } catch {
    delete options.timeZone;
    return new Intl.DateTimeFormat(undefined, options).format(date);
  }
}

function viewHeading() {
  const [title, description] = VIEWS[state.view];
  const place = state.location ? `<span class="pin" aria-hidden="true">⌖</span><strong>${esc(locationName())}</strong>` : '<strong>Location not selected</strong>';
  return `<div class="page-heading"><div><div class="eyebrow">BreatheWise · environmental intelligence</div><h1>${esc(title)}</h1><p class="heading-copy">${esc(description)}</p></div><div class="location-chip"><span class="pin" aria-hidden="true">⌖</span>${place}</div></div>`;
}

function errorBanner() {
  if (!state.airError) return '';
  return `<div class="error-banner" role="alert"><span class="info-symbol" aria-hidden="true">!</span><div><strong>Air-quality data unavailable</strong><p>${esc(state.airError)} Try refreshing or choose another location. No replacement values are being shown.</p></div></div>`;
}

function appDataNote() {
  const standardNote = aqiStandard() === 'cpcb'
    ? 'India CPCB National AQI estimate uses modeled hourly pollutant values and CPCB concentration breakpoints; at least three pollutants including PM2.5 or PM10 and minimum data coverage are required. It is not an official CPCB station reading.'
    : 'AQI uses the U.S. EPA scale.';
  return `<div class="data-note"><span class="info-symbol" aria-hidden="true">i</span><div><strong>Modeled conditions, not a street-level monitor.</strong> Open-Meteo provides regional modeled air-quality conditions from CAMS. The grid cell may be several kilometres from you; local readings can differ. ${esc(standardNote)} The selected location is sent to BreatheWise and Open-Meteo for this request. BreatheWise keeps no saved location profile; the server uses a brief in-memory cache. Hosting and provider request logs follow their own policies.</div></div>`;
}

function aqiTone(category) {
  if (!category) return 'band-unknown';
  const palette = { satisfactory: 'moderate', moderate: aqiStandard() === 'cpcb' ? 'sensitive' : 'moderate', poor: 'unhealthy', 'very-poor': 'very', severe: 'hazardous', 'very-unhealthy': 'very' };
  return `band-${palette[category.key] ?? category.key}`;
}

function heroMarkup() {
  const value = currentAqi();
  const standard = aqiStandard();
  const category = classifyAqi(value, standard);
  const guide = currentGuidance();
  const busy = state.airState === 'loading';
  const readout = busy ? '<div class="loading-placeholder loading-hero"></div>' : value === null ? '—' : numberText(value, 0);
  const categoryText = busy ? 'Updating conditions' : category ? category.label : 'AQI unavailable';
  const tone = aqiTone(category);
  const summary = value === null ? (state.air ? 'The model did not return an AQI value for this location. Pollutant values may still be available below.' : 'Search for a city or use your location to get modeled conditions for the area around you.') : guide.summary;
  return `<div class="layout-grid">
    <section class="card hero-card ${tone}" aria-label="Current air quality">
      <div class="hero-copy"><div class="section-overline">Current modeled AQI · ${esc(aqiLabel())}</div><div class="aqi-value-row"><p class="aqi-readout">${readout}<span class="unit">Air Quality Index</span></p><span class="aqi-category">${esc(categoryText)}</span></div><p class="hero-summary">${esc(summary)}</p></div>
      <div class="hero-status"><div class="ring" aria-hidden="true"><span class="ring-inner">${category ? '◉' : '⌖'}</span></div><small>${category ? `AQI ${Math.round(value)} / 500` : 'Choose a location'}</small></div>
    </section>
    <section class="card side-guidance" aria-labelledby="guidance-title"><div class="guide-top"><h2 id="guidance-title">What this means</h2><span class="guidance-level">${esc(guide.priority)}</span></div><p class="guide-summary">${value === null ? state.location ? `A usable ${esc(aqiLabel())} is not available for this selected location.` : 'Your plan starts with reliable local context. Select a place to adapt these tips.' : 'A few small choices can make today more comfortable.'}</p><ul class="guide-list">${guide.actions.map((action) => `<li>${esc(action)}</li>`).join('')}</ul><div class="source-line"><span>Source: ${esc(aqiLabel())}</span><a href="${standard === 'cpcb' ? 'https://cpcb.nic.in/displaypdf.php?id=bmF0aW9uYWwtYWlyLXF1YWxpdHktaW5kZXgvSG93X0FRSV9DYWxjdWxhdGVkLnBkZg%3D%3D' : 'https://www.epa.gov/ozone-pollution-and-your-patients-health/patient-exposure-and-air-quality-index'}" target="_blank" rel="noreferrer">AQI method ↗</a></div></section>
    ${appDataNote()}
  </div>`;
}

function pollutantCards() {
  const current = state.air?.current ?? {};
  const units = state.air?.units ?? {};
  const metrics = [
    ['PM2.5', current.pm2_5, units.pm2_5 ?? 'µg/m³', 'Fine particles'],
    ['PM10', current.pm10, units.pm10 ?? 'µg/m³', 'Coarse particles'],
    ['Ozone', current.ozone, units.ozone ?? 'µg/m³', 'O₃'],
    ['Nitrogen dioxide', current.nitrogen_dioxide, units.nitrogen_dioxide ?? 'µg/m³', 'NO₂'],
    ['Sulphur dioxide', current.sulphur_dioxide, units.sulphur_dioxide ?? 'µg/m³', 'SO₂'],
    ['Carbon monoxide', current.carbon_monoxide, units.carbon_monoxide ?? 'µg/m³', 'CO']
  ];
  return `<div class="metric-grid">${metrics.map(([label, value, unit, detail]) => `<section class="card metric-card"><div class="metric-head"><span>${label}</span><span class="metric-glyph" aria-hidden="true">${label === 'PM2.5' ? '2.5' : label === 'PM10' ? '10' : detail}</span></div><div class="metric-value">${metricValue(value, unit)}</div><div class="metric-foot">${Number.isFinite(value) ? `${esc(detail)} · modeled` : 'Not returned for this location'}</div></section>`).join('')}</div>`;
}

function chartMarkup() {
  const hourly = state.air?.hourly;
  const currentHour = state.air?.current?.time?.slice(0, 13) ?? '';
  const points = (hourly?.time ?? []).map((time, index) => ({ time, value: aqiForHour(time, index) })).filter((item) => item.time.slice(0, 13) >= currentHour && Number.isFinite(item.value)).slice(0, 16);
  if (points.length < 2) return `<div class="chart-empty">${state.airState === 'loading' ? 'Updating hourly outlook…' : 'Hourly AQI outlook is unavailable for this location.'}</div>`;
  const width = 680, height = 142, left = 28, right = 10, top = 13, bottom = 22;
  const max = Math.max(50, ...points.map((item) => item.value));
  const scaleMax = Math.ceil(max / 50) * 50;
  const x = (i) => left + (i / (points.length - 1)) * (width - left - right);
  const y = (value) => top + ((scaleMax - value) / scaleMax) * (height - top - bottom);
  const line = points.map((point, i) => `${i ? 'L' : 'M'} ${x(i).toFixed(1)} ${y(point.value).toFixed(1)}`).join(' ');
  const area = `${line} L ${x(points.length - 1)} ${height - bottom} L ${x(0)} ${height - bottom} Z`;
  const labelIndices = [...new Set([0, Math.floor((points.length - 1) / 3), Math.floor((points.length - 1) * 2 / 3), points.length - 1])];
  const labels = labelIndices.map((i) => `<text class="chart-label" x="${x(i)}" y="${height - 3}" text-anchor="${i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}">${esc(points[i].time.includes('T') ? points[i].time.split('T')[1] : points[i].time)}</text>`).join('');
  const grid = [0, .5, 1].map((ratio) => { const yy = top + ratio * (height - top - bottom); const value = Math.round(scaleMax * (1 - ratio)); return `<line class="chart-gridline" x1="${left}" y1="${yy}" x2="${width - right}" y2="${yy}"/><text class="chart-label" x="${left - 6}" y="${yy + 3}" text-anchor="end">${value}</text>`; }).join('');
  const last = points.at(-1);
  const described = `${points.length} modeled hourly ${aqiLabel()} values. The latest shown value is ${Math.round(last.value)} at ${last.time.replace('T', ' ')} local model time.`;
  return `<figure class="chart-wrapper" aria-label="Hourly air quality index outlook"><svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="chart-title chart-desc" preserveAspectRatio="none"><title id="chart-title">Hourly ${esc(aqiLabel())} outlook</title><desc id="chart-desc">${esc(described)}</desc><defs><linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#64a17d" stop-opacity=".18"/><stop offset="100%" stop-color="#64a17d" stop-opacity="0"/></linearGradient></defs>${grid}<path class="chart-area" d="${area}"/><path class="chart-line" d="${line}"/><circle class="chart-point" cx="${x(points.length - 1)}" cy="${y(last.value)}" r="4"/>${labels}</svg><figcaption class="sr-only">${esc(described)}</figcaption></figure>`;
}

function overviewMarkup() {
  const current = state.air?.current;
  const created = state.air?.fetchedAt;
  const category = classifyAqi(currentAqi(), aqiStandard());
  const empty = !state.location;
  const overviewTop = empty ? `<section class="empty-cta"><div><div class="eyebrow">Local conditions, without the guesswork</div><h2>Start with a place you care about.</h2><p>Search a city or share your location when you’re ready. We’ll show modeled air-quality data with the source and time clearly labeled.</p></div><div class="empty-actions"><button class="primary-button" data-focus-search type="button">Search for a city</button><button class="secondary-button" data-geolocate type="button">Use my location</button><span class="quiet-text">Location access is requested only when you choose it.</span></div></section>` : '';
  const freshness = current ? `Model time: ${formatModelTime(current.time)}` : 'Model time unavailable';
  const chartHeading = current ? 'Next hours around you' : 'Hourly outlook';
  return `${viewHeading()}${errorBanner()}${overviewTop}<section class="card form-card standard-control"><div class="field"><label for="aqi-standard">AQI standard</label><select id="aqi-standard"><option value="auto" ${state.prefs.aqiStandard === 'auto' ? 'selected' : ''}>Automatic by selected country (${state.location?.countryCode === 'IN' ? 'CPCB India' : 'U.S. EPA'})</option><option value="cpcb" ${state.prefs.aqiStandard === 'cpcb' ? 'selected' : ''}>India CPCB National AQI estimate</option><option value="us" ${state.prefs.aqiStandard === 'us' ? 'selected' : ''}>U.S. EPA AQI</option></select></div><p class="field-help">CPCB is calculated from modeled hourly pollutants and shown only when source data coverage is sufficient.</p></section>${heroMarkup()}
    <div class="section-row"><div><h2>Pollutant snapshot</h2><p class="section-caption">Concentrations shown in the units returned by the model.</p></div><span class="location-chip">${current ? `Fetched ${esc(formatFetchedTime(created, state.air?.location?.timezone))} local time` : 'No reading selected'}</span></div>
    ${pollutantCards()}
    <div class="lower-grid"><section class="card chart-card"><div class="chart-title-row"><div><h2>${chartHeading}</h2><p class="section-caption">${esc(aqiLabel())} by hour · local model time</p></div><span class="chart-legend">AQI · ${category ? esc(category.label) : 'not available'}</span></div>${chartMarkup()}<p class="chart-foot">${current ? `${esc(freshness)}. Forecast values are modeled, not monitor readings.` : 'Choose a location to load the model outlook.'}</p></section>
    <section class="card routine-card"><div class="section-row tight"><div><h2>Today, made simpler</h2><p class="section-caption">A quick start for your household.</p></div><button class="text-link" data-view="routine" type="button">Open daily plan →</button></div><div class="timeline"><div class="timeline-item"><span class="timeline-time">Morning</span><strong>${category && currentAqi() >= aqiHighThreshold() ? 'Choose a cleaner-air start' : 'Check before you head out'}</strong><p>${category && currentAqi() >= aqiHighThreshold() ? 'Consider an indoor activity in a cleaner space.' : 'Recheck local air before longer outdoor plans.'}</p></div><div class="timeline-item"><span class="timeline-time">On the move</span><strong>Keep trips practical</strong><p>Bundle errands; avoid waiting right beside busy traffic.</p></div><div class="timeline-item"><span class="timeline-time">At home</span><strong>Reduce indoor sources</strong><p>Use kitchen extraction and avoid indoor smoke.</p></div></div></section></div>
    <div class="section-row"><div><h2>Make a practical change</h2><p class="section-caption">Tools for your home, travel and neighborhood.</p></div></div>
    <div class="feature-grid"><section class="card feature-card"><span class="feature-icon" aria-hidden="true">${ICONS.home}</span><h3>Improve indoor air</h3><p>Ventilate thoughtfully, control smoke and dust, and use filters well.</p><button class="text-link" data-view="indoor">Explore indoor tips →</button></section><section class="card feature-card"><span class="feature-icon" aria-hidden="true">${ICONS.route}</span><h3>Compare travel choices</h3><p>Estimate CO₂e for your routine using transparent, published factors.</p><button class="text-link" data-view="mobility">Use the calculator →</button></section><section class="card feature-card"><span class="feature-icon" aria-hidden="true">${ICONS.spark}</span><h3>Ask a follow-up</h3><p>Get a plain-language explanation based on this location’s conditions.</p><button class="text-link" data-view="assistant">Ask BreatheWise →</button></section></div>`;
}

function findLowerHour() {
  const hourly = state.air?.hourly;
  const now = state.air?.current?.time;
  if (!hourly?.time?.length || !now || !Number.isFinite(currentAqi())) return null;
  const candidates = hourly.time.map((time, index) => ({ time, aqi: aqiForHour(time, index) }))
    .filter((point) => point.time >= now && Number.isFinite(point.aqi) && point.aqi < currentAqi())
    .slice(0, 12);
  if (!candidates.length) return null;
  return candidates.reduce((best, candidate) => candidate.aqi < best.aqi ? candidate : best);
}

function plannerSteps() {
  const aqi = currentAqi();
  const lowerHour = findLowerHour();
  const high = aqi !== null && aqi >= aqiHighThreshold();
  const elevated = aqi !== null && aqi >= 101;
  const unknown = aqi === null;
  const walkCommute = state.prefs.commute === 'walk' || state.prefs.commute === 'cycle';
  const householdLabel = { general: 'your household', children: 'children in your household', 'older-adult': 'older adults in your household', respiratory: 'anyone with a heart or lung condition' }[state.prefs.household];
  const windows = lowerHour ? `The model shows a lower AQI of ${Math.round(lowerHour.aqi)} at ${lowerHour.time.includes('T') ? lowerHour.time.split('T')[1] : lowerHour.time} local model time over the next hours. This is a relative forecast, not a guarantee of clean air.` : 'No lower AQI window was identified in the returned hourly outlook.';
  return [
    ['Morning', 'Before the day begins', unknown ? 'Check a trusted local AQI source before scheduling strenuous outdoor activity. If you cannot check, keep plans flexible.' : high ? 'Replace outdoor exercise with an indoor option in a cleaner-air space. Check local alerts before leaving.' : `Check the hourly outlook before longer outdoor plans for ${householdLabel}. ${lowerHour && !elevated ? windows : 'No specific “best” hour can be inferred from current conditions alone.'}`, 'Modeled AQI can change during the day; this app cannot measure your indoor air.'],
    ['Travel', 'Getting where you need to go', high ? 'Reduce time close to busy roads when practical. Use transit or share a trip if it is available and keeps the journey practical; walking and cycling still mean breathing outdoor air.' : walkCommute ? 'On foot or by bike, pick a quieter route away from traffic if that is practical. Consider transit for the busiest road sections.' : 'Bundle nearby errands and compare a shared or transit trip. Choose the route and mode that works for your safety and access.', 'Lower-emission choices can reduce trip-related CO₂e; this does not automatically reduce every traveler’s exposure.'],
    ['Outdoor activity', 'Play, exercise and errands', unknown ? 'No outdoor activity window can be recommended without local air data. Check a trusted local forecast first.' : high ? 'Avoid strenuous outdoor activity and use an indoor alternative. If outdoor time is necessary, keep it as brief as practical and follow local public-health alerts.' : elevated ? `Keep outdoor activity shorter and less intense for ${householdLabel}. ${lowerHour ? windows : 'Move strenuous activity indoors if it is comfortable and the indoor air is cleaner.'}` : `For most people, normal outdoor plans can continue. ${lowerHour ? windows : 'Choose routes away from busy roads where practical.'}`, 'Children, older adults and people with heart or lung conditions may be more sensitive to air pollution.'],
    ['At home', 'Keep the indoor space comfortable', high ? 'Keep windows closed while outdoor air is poor, use a particle filter if available, and avoid smoke, candles and unvented combustion.' : 'Use kitchen extraction while cooking. Open windows only when outdoor air is cleaner than indoors and weather and security allow.', 'A portable HEPA filter can reduce particles when correctly sized; it does not remove most gases.'],
    ['Evening', 'Reset for tomorrow', 'Refresh conditions before planning tomorrow’s exercise or school-run route. Replace a longer car trip with a practical shared or transit option when possible.', 'The app uses a regional model grid; local street and indoor conditions can differ.']
  ];
}

function plannerMarkup() {
  const aqi = currentAqi();
  const alert = aqi !== null && aqi >= aqiHighThreshold();
  const steps = plannerSteps();
  const recommendations = buildRecommendations({ aqi, pm25: state.air?.current?.pm2_5, household: state.prefs.household, commute: state.prefs.commute, aqiStandard: aqiStandard() });
  return `${viewHeading()}${errorBanner()}<section class="section-banner ${alert ? 'alert-banner' : ''}"><span class="feature-icon" aria-hidden="true">${alert ? '!' : ICONS.clock}</span><div class="section-banner-copy"><h2>${alert ? 'Reduce exposure first' : aqi === null ? 'Add local context' : 'A flexible daily rhythm'}</h2><p>${alert ? `The selected location is at ${aqiLabel()} ${Math.round(aqi)}. The plan prioritizes less outdoor exposure and cleaner indoor alternatives. It does not tell you that outdoor air is safe.` : aqi === null ? 'Select a city to adapt the plan. Until then, use local air-quality information before strenuous outdoor activity.' : `The routine reflects ${locationName()} at ${aqiLabel()} ${Math.round(aqi)}. Conditions can change; recheck before longer outdoor activity.`}</p></div></section>
    <section class="card form-card planner-controls"><h2>Shape the recommendations</h2><p class="section-caption">These choices stay in this browser session and are not sent unless you ask the AI assistant.</p><div class="form-grid top-gap"><div class="field"><label for="household-select">Who are you planning for?</label><select id="household-select"><option value="general" ${state.prefs.household === 'general' ? 'selected' : ''}>General household</option><option value="children" ${state.prefs.household === 'children' ? 'selected' : ''}>Children / school-age family</option><option value="older-adult" ${state.prefs.household === 'older-adult' ? 'selected' : ''}>Older adults</option><option value="respiratory" ${state.prefs.household === 'respiratory' ? 'selected' : ''}>Someone with a heart or lung condition</option></select></div><div class="field"><label for="commute-select">Usual commute</label><select id="commute-select"><option value="mixed" ${state.prefs.commute === 'mixed' ? 'selected' : ''}>A mix of options</option><option value="transit" ${state.prefs.commute === 'transit' ? 'selected' : ''}>Public transit</option><option value="walk" ${state.prefs.commute === 'walk' ? 'selected' : ''}>Walking</option><option value="cycle" ${state.prefs.commute === 'cycle' ? 'selected' : ''}>Cycling</option><option value="car" ${state.prefs.commute === 'car' ? 'selected' : ''}>Private car</option></select></div></div></section>
    <div class="recommendation-list">${steps.map(([time, heading, advice, why]) => `<article class="planner-step"><div class="planner-step-head"><span class="time-badge">${esc(time)}</span><h3>${esc(heading)}</h3></div><p>${esc(advice)}</p><p class="why"><strong>Why:</strong> ${esc(why)}</p></article>`).join('')}</div>
    <div class="section-row"><div><h2>Recommendation engine</h2><p class="section-caption">Rules are deterministic for exposure advice; explanations are tied to current model context.</p></div></div>
    <div class="recommendation-list">${recommendations.map((rec, i) => `<article class="card recommendation-card"><span class="rec-number">0${i + 1}</span><div class="rec-copy"><h3>${esc(rec.action)}</h3><p><strong>Problem:</strong> ${esc(rec.problem)}. <strong>Reason:</strong> ${esc(rec.reason)}</p><p><strong>Expected benefit:</strong> ${esc(rec.expectedBenefit)}</p><p><strong>How:</strong> ${esc(rec.implementation)} <strong>Context:</strong> ${esc(rec.context)}</p></div><span class="rec-priority ${rec.priority.toLowerCase()}">${esc(rec.priority)} priority</span></article>`).join('')}</div>
    <p class="method-note">These are general environmental suggestions, not medical advice. Follow local public-health instructions and any care plan from your clinician.</p>`;
}

function indoorMarkup() {
  const aqi = currentAqi();
  const poor = aqi !== null && aqi >= 101;
  const severe = aqi !== null && aqi >= aqiHighThreshold();
  const band = aqi === null ? 'No local AQI yet' : `${Math.round(aqi)} · ${classifyAqi(aqi, aqiStandard())?.label ?? 'AQI'}`;
  const tips = [
    { icon: ICONS.wind, title: 'Ventilate at the right time', advice: severe ? 'Keep windows and exterior doors closed while outdoor air is poor, if indoor heat, moisture and other conditions allow. Ventilate when outdoor air is cleaner and it is safe to do so.' : 'When possible, ventilate when outdoor air is cleaner than indoor air. Use your local AQI and avoid opening windows beside heavy traffic.', why: 'Outdoor particles can enter through open windows, while indoor moisture and gases also need to be managed.', tag: severe ? 'AQI-aware' : 'Check outside first' },
    { icon: ICONS.filter, title: 'Run an appropriately sized particle filter', advice: 'If you have a portable air cleaner, choose a unit with a suitable clean-air delivery rate for the room and a high-efficiency particle filter. Run it as directed and keep doors and windows closed during high outdoor particle pollution.', why: 'Filtration can reduce particles in a room; effectiveness depends on room size, airflow and use. HEPA filters do not remove most gases.', tag: 'Particles' },
    { icon: ICONS.cook, title: 'Capture cooking fumes at the source', advice: 'Use a range hood that vents outdoors while cooking and for a short time after. If you do not have one, open a window only when outdoor air is cleaner and safe; use back burners when practical.', why: 'Cooking can produce particles and gases. Source capture can keep some of them from spreading through the home.', tag: 'Kitchen' },
    { icon: ICONS.clean, title: 'Keep dust from becoming airborne', advice: 'Use a damp cloth or damp mop for dust. Vacuum with a well-sealed machine and suitable filter when outdoor conditions permit; avoid dry sweeping during a pollution episode.', why: 'Damp cleaning can reduce particles stirred back into room air.', tag: 'Cleaning' },
    { icon: ICONS.bulb, title: 'Avoid avoidable indoor pollution', advice: 'Do not smoke indoors. Limit candles, incense and other combustion sources; avoid ozone-generating air cleaners. Never use fuel-burning grills or heaters indoors.', why: 'Combustion and some cleaning devices can add particles or gases indoors.', tag: 'Source control' },
    { icon: ICONS.clock, title: 'Maintain filters and equipment', advice: 'Check the filter manufacturer’s replacement schedule and inspect the filter more often during dusty periods. Use only filters compatible with your HVAC system and follow its operating guidance.', why: 'A dirty or poorly fitted filter may restrict airflow or perform differently from its intended rating.', tag: 'Maintenance' }
  ];
  return `${viewHeading()}${errorBanner()}<section class="section-banner ${poor ? 'alert-banner' : ''}"><span class="feature-icon" aria-hidden="true">${ICONS.home}</span><div class="section-banner-copy"><h2>${poor ? 'Outdoor air is elevated right now' : 'A few controllable sources make a difference'}</h2><p>${poor ? `Current context: ${band}. Consider a cleaner-air room and reduce indoor sources. Keep ventilation balanced; indoor heat, humidity and other pollutants matter too.` : `Current context: ${band}. Check the outdoor AQI before ventilating. No indoor sensor data is connected, so this app cannot tell whether your home air is clean.`}</p></div></section>
    <div class="feature-grid">${tips.map((tip) => `<article class="card feature-card"><span class="feature-icon" aria-hidden="true">${tip.icon}</span><h3>${esc(tip.title)}</h3><p>${esc(tip.advice)}</p><div class="section-caption"><strong>${esc(tip.tag)}</strong> · ${esc(tip.why)}</div></article>`).join('')}</div>
    <section class="card card-pad margin-top"><h2>About plants and air cleaning</h2><p class="heading-copy">Houseplants can be part of a comfortable home, but they are not a substitute for ventilation, source control or a properly sized air cleaner. No live indoor pollutant measurement is available in BreatheWise.</p><div class="source-line"><span>Guidance source</span><a href="https://www.airnow.gov/wildfires/when-smoke-is-in-the-air/" target="_blank" rel="noreferrer">AirNow: reduce exposure indoors ↗</a><span>·</span><a href="https://www.epa.gov/indoor-air-quality-iaq/air-cleaners-and-air-filters-home" target="_blank" rel="noreferrer">EPA: air cleaners and filters ↗</a></div></section>
    <p class="method-note">Adapt these steps to building safety, outdoor conditions, temperature and local guidance. This is general environmental information, not medical advice.</p>`;
}

function mobilityMarkup() {
  const profile = getEmissionProfile(emissionRegion());
  const modes = Object.keys(profile.factors);
  const trip = state.prefs.trip ?? {};
  const currentMode = modes.includes(trip.currentMode) ? trip.currentMode : 'car';
  const alternativeMode = modes.includes(trip.alternativeMode) ? trip.alternativeMode : 'rail';
  const rows = modes.map((mode) => {
    const item = profile.factors[mode];
    return `<tr><td class="mode-name">${esc(MODE_LABELS[mode])}</td><td class="factor-cell">${numberText(item.value, 6)} ${esc(item.factorUnit)}</td><td>${esc(item.basis)} Source: ${esc(item.source)}.</td></tr>`;
  }).join('');
  const link = profile.id === 'india'
    ? `<a href="${profile.sourceUrl}" target="_blank" rel="noreferrer">India GHG Program factors ↗</a> · <a href="https://cea.nic.in/cdm-co2-baseline-view?lang=en&mappingId=234" target="_blank" rel="noreferrer">CEA grid factors ↗</a>`
    : `<a href="${profile.sourceUrl}" target="_blank" rel="noreferrer">UK Government GHG conversion factors ↗</a>`;
  const profileMethod = profile.id === 'india'
    ? 'India factors report CO₂ from older 2015 road and rail studies; they are not fleet- or route-specific. The bus value is intracity only and excludes BRTS/intercity services. Carpool assumes two people; the EV value combines the CEA grid factor with an assumed 0.15 kWh/km efficiency. Lifecycle effects are excluded.'
    : 'UK values are 2025 comparison factors. The carpool value halves the average car factor for two occupants; the EV value is converted from the source per-mile factor. These are not route-specific lifecycle inventory values.';
  const methodNote = `Impact = daily round-trip distance × travel days/week × factor. Units vary by mode: passenger-km for transit/shared modes and vehicle-km for private vehicles. Private vehicle factors model one vehicle for the entered trip. Walking and cycling count zero operational travel emissions; lifecycle impacts are excluded. ${profileMethod}`;
  return `${viewHeading()}<section class="section-banner"><span class="feature-icon" aria-hidden="true">${ICONS.route}</span><div class="section-banner-copy"><h2>The best choice is the one that fits the trip</h2><p>Public and shared modes usually spread emissions across passengers. Walking and cycling have no operational vehicle emissions, but busy-road exposure and personal access still matter—especially when outdoor air is poor.</p></div></section>
    <section class="card card-pad"><div class="field"><label for="emissions-region">Emission factor set</label><select id="emissions-region"><option value="auto" ${state.prefs.emissionsRegion === 'auto' ? 'selected' : ''}>Automatic by selected country (${profile.id === 'india' ? 'India' : 'UK comparison'})</option><option value="india" ${state.prefs.emissionsRegion === 'india' ? 'selected' : ''}>India</option><option value="uk" ${state.prefs.emissionsRegion === 'uk' ? 'selected' : ''}>UK comparison set</option></select></div><h2 class="mobility-form-heading">Compare a daily trip</h2><p class="section-caption">Enter the total distance you travel each day (round trip) and how many days you make it.</p><form id="impact-form" class="form-grid top-gap"><div class="field"><label for="trip-distance">Distance per travel day</label><input id="trip-distance" type="number" min="0.1" max="500" step="0.1" placeholder="e.g. 18" value="${esc(trip.distance ?? '')}" inputmode="decimal"><span class="field-help">Kilometres for the full day, not one way.</span></div><div class="field"><label for="trip-days">Travel days each week</label><input id="trip-days" type="number" min="1" max="7" step="1" value="${esc(trip.days ?? '5')}" inputmode="numeric"></div><div class="field"><label for="trip-current">Current option</label><select id="trip-current">${modes.map((mode) => `<option value="${mode}" ${mode === currentMode ? 'selected' : ''}>${esc(MODE_LABELS[mode])}</option>`).join('')}</select></div><div class="field"><label for="trip-alternative">Alternative to compare</label><select id="trip-alternative">${modes.map((mode) => `<option value="${mode}" ${mode === alternativeMode ? 'selected' : ''}>${esc(MODE_LABELS[mode])}</option>`).join('')}</select></div></form><div id="impact-output" aria-live="polite"></div></section>
    <div class="section-row"><div><h2>Planning factors</h2><p class="section-caption">${esc(profile.label)} · ${esc(profile.emissionUnit)}; actual results vary by vehicle, occupancy, route and grid mix.</p></div></div>
    <section class="card card-pad"><div class="table-scroll"><table class="compact-table"><thead><tr><th>Mode</th><th>Factor</th><th>Basis and source</th></tr></thead><tbody>${rows}</tbody></table></div><p class="method-note">${esc(methodNote)}</p><p class="method-note">${link}</p></section>`;
}

function updateImpact() {
  const output = $('#impact-output');
  if (!output) return;
  const distance = $('#trip-distance').value;
  const days = $('#trip-days').value;
  if (!distance) { output.innerHTML = '<p class="method-note">Add a distance to calculate a weekly estimate. No travel impact is assumed until you enter one.</p>'; return; }
  try {
    const result = calculateTripImpact({ distanceKm: distance, daysPerWeek: Number(days), currentMode: $('#trip-current').value, alternativeMode: $('#trip-alternative').value, region: emissionRegion() });
    const change = result.changeKg < 0 ? `${numberText(Math.abs(result.changeKg), 2)} kg avoided` : result.changeKg > 0 ? `${numberText(result.changeKg, 2)} kg more` : 'No estimated change';
    output.innerHTML = `<div class="impact-results"><div class="result-box"><span>Weekly distance</span><strong>${numberText(result.weeklyDistanceKm, 1)} km</strong><small>Same trip distance both ways</small></div><div class="result-box"><span>Current estimated ${esc(result.emissionUnit)}</span><strong>${numberText(result.currentKg, 3)} kg</strong><small>${numberText(result.factorCurrent, 6)} ${esc(result.factorCurrentUnit)}</small></div><div class="result-box"><span>Alternative estimate</span><strong>${numberText(result.alternativeKg, 3)} kg</strong><small>${numberText(result.factorAlternative, 6)} ${esc(result.factorAlternativeUnit)} · ${esc(change)} vs current</small></div></div><p class="method-note">Estimated avoided ${esc(result.emissionUnit)}: <strong>${numberText(result.avoidedKg, 3)} kg per week</strong>. This compares average travel emissions only; it does not predict local pollutant concentrations or personal exposure.</p>`;
  } catch (error) {
    output.innerHTML = `<p class="method-note" role="alert">${esc(error.message)}</p>`;
  }
}

function communityMarkup() {
  const aqi = currentAqi();
  const category = classifyAqi(aqi, aqiStandard());
  const status = aqi === null ? 'No local status yet' : `Modeled ${aqiLabel()} ${Math.round(aqi)} · ${category.label}`;
  const actions = [
    ['Share a cleaner route', 'Choose a quieter route away from busy roads when walking or cycling is practical.'],
    ['Make one shared trip', 'Combine errands, carpool or use transit for one journey where access and timing work.'],
    ['Create a cleaner room', 'Reduce indoor smoke and dust; use appropriately sized filtration when available.'],
    ['Pass on the context', 'Share today’s modeled status with its source and timestamp so others can make their own plan.']
  ];
  return `${viewHeading()}${errorBanner()}<section class="section-banner"><span class="feature-icon" aria-hidden="true">${ICONS.community}</span><div class="section-banner-copy"><h2>Local context, clearly labeled</h2><p>${state.location ? `For ${locationName()}, BreatheWise currently shows: ${status}. This is modeled regional data from Open-Meteo/CAMS, not a community report or street-level monitor.` : 'Choose a city to show modeled local conditions. BreatheWise does not collect or invent community pollution reports.'}</p></div></section>
    <div class="section-row"><div><h2>Practical community actions</h2><p class="section-caption">No signup or tracking. Mark an action when you try it today.</p></div></div><div class="feature-grid">${actions.map(([title, copy], i) => `<article class="card challenge-card ${state.challengeDone.has(i) ? 'is-done' : ''}"><span class="challenge-label">Action ${i + 1} · today</span><h3>${esc(title)}</h3><p>${esc(copy)}</p><button class="challenge-action" data-challenge="${i}" aria-pressed="${state.challengeDone.has(i)}">${state.challengeDone.has(i) ? 'Done for today' : 'I tried this today'}</button></article>`).join('')}</div>
    <section class="card card-pad margin-top"><div class="section-row tight"><div><h2>Share a grounded insight</h2><p class="section-caption">Share only when you choose; the message says when data is modeled.</p></div><button class="secondary-button" id="share-insight">Share insight</button></div><p class="method-note">Community health depends on local services and public data. For official alerts, check your city or regional environmental agency; BreatheWise has no neighborhood sensor network.</p></section>`;
}

function fallbackAnswer(question) {
  const text = question.toLowerCase();
  const aqi = currentAqi();
  const guide = currentGuidance();
  if (/outside|outdoor|play|exercise|safe|children|school/.test(text)) {
    return { response: aqi === null ? 'I don’t have modeled air-quality data for a selected place yet. Check a trusted local AQI forecast before planning longer or strenuous outdoor activity.' : `${guide.summary} For a family plan, use the hourly outlook as a relative guide and recheck before activity. This model is not a personal safety assessment.`, actions: guide.actions.slice(0, 3), source: 'Built-in rules · AQI aware' };
  }
  if (/indoor|home|purif|filter|ventilat|window|smoke|dust|kitchen/.test(text)) {
    return { response: aqi !== null && aqi >= 101 ? 'While outdoor air is elevated, limit outdoor particles entering the home when indoor conditions allow. Reduce indoor sources and use a suitable particle filter if available. Ventilate when outdoor air is cleaner; indoor air is not measured here.' : 'Use kitchen extraction while cooking, avoid smoking and indoor combustion, and clean dust with a damp cloth. Open windows when outdoor air is cleaner than indoor air and conditions allow.', actions: ['Use a correctly sized high-efficiency particle filter if available.', 'HEPA filtration helps particles but does not remove most gases.', 'Check outdoor conditions before ventilating.'], source: 'Built-in guidance' };
  }
  if (/transport|travel|commute|car|walk|cycle|bus|train|mobility/.test(text)) {
    return { response: 'For the same trip, transit or a shared ride can reduce average per-passenger greenhouse-gas emissions compared with a solo car. Walking and cycling have no operational vehicle emissions, but road exposure and access matter. Use the calculator to compare a distance you enter.', actions: ['Bundle errands where practical.', 'Choose quieter routes if walking or cycling.', 'Treat CO₂e as an estimate, not an air-quality measurement.'], source: 'Built-in guidance' };
  }
  if (/carbon|footprint|emission|co2/.test(text)) {
    return { response: 'The mobility calculator compares your entered distance and travel days using published average factors. I don’t estimate a personal footprint without those trip details.', actions: ['Compare your current travel mode with one practical alternative.', 'The output is weekly CO₂e, not a measured value.', 'Open the Mobility page to enter a distance.'], source: 'Built-in guidance' };
  }
  return { response: aqi === null ? 'I can help with routine planning, indoor air and lower-emission travel. Select a location for modeled air-quality context.' : `${guide.summary} I can help you plan a routine, manage indoor sources or compare travel choices using this location’s modeled conditions.`, actions: guide.actions.slice(0, 3), source: 'Built-in rules · AQI aware' };
}

function chatMessageMarkup(message) {
  const body = esc(message.text).replace(/\n/g, '<br>');
  const actions = message.actions?.length ? `<ul>${message.actions.map((action) => `<li>${esc(action)}</li>`).join('')}</ul>` : '';
  return `<article class="message ${message.role}"><p>${body}</p>${actions}<div class="message-meta">${esc(message.source ?? (message.role === 'user' ? 'You' : 'BreatheWise'))}</div></article>`;
}

function assistantMarkup() {
  const guidance = currentGuidance();
  const category = classifyAqi(currentAqi(), aqiStandard());
  const greeting = state.location ? `${locationName()} · ${category ? `AQI ${Math.round(currentAqi())} · ${category.label}` : 'AQI unavailable'}` : 'No location selected · general guidance';
  const messages = state.messages.length ? state.messages.map(chatMessageMarkup).join('') : `<article class="message assistant"><p>Hi, I’m BreatheWise. I can help make a practical plan for local air conditions, indoor air or everyday travel choices.</p><div class="message-meta">${esc(greeting)}</div></article>`;
  const pending = state.aiPending ? '<article class="message assistant" aria-label="BreatheWise is preparing a response"><p>Checking your question against the available context<span class="busy-dots" aria-hidden="true"><span></span><span></span><span></span></span></p><div class="message-meta">One moment</div></article>' : '';
  return `${viewHeading()}<div class="assistant-layout"><section class="card chat-card"><div class="chat-head"><div><h2>Ask BreatheWise</h2><p class="section-caption">${esc(greeting)}</p></div><span class="assistant-badge">${state.aiPending ? 'Thinking' : 'Safety rules active'}</span></div><div class="chat-messages" id="chat-messages" role="log" aria-live="polite" aria-relevant="additions text">${messages}${pending}</div><div class="chat-suggestions"><button class="suggestion" data-question="Is it a good time for my children to play outside?">Outdoor play</button><button class="suggestion" data-question="How can I improve indoor air today?">Indoor air</button><button class="suggestion" data-question="Which commute option has less impact?">Travel choices</button></div><form class="assistant-form" id="assistant-form"><label class="sr-only" for="assistant-input">Ask an air-quality question</label><textarea id="assistant-input" maxlength="500" rows="2" placeholder="Ask about your day…" required></textarea><button class="primary-button" type="submit" ${state.aiPending ? 'disabled' : ''}>Ask</button></form></section>
    <aside class="chat-side"><section class="card side-card safety-card"><div class="safety-title"><span class="info-symbol" aria-hidden="true">!</span><h3>Safety context always comes first</h3></div><p>${esc(guidance.summary)}</p><ul>${guidance.actions.map((action) => `<li>${esc(action)}</li>`).join('')}</ul></section><section class="card side-card"><h3>How this assistant works</h3><p>Deterministic rules provide the exposure guidance. If Gemini is configured, it may add a plain-language explanation and practical actions. Its output cannot replace the safety guidance shown here.</p><p>AI may be unavailable or wrong. No medical diagnosis is provided.</p></section><section class="card side-card"><h3>What goes into a question?</h3><p>Your message and selected context (city label, AQI standard and value, available pollutant values, model time, household and commute choices) are sent to the app server and, when configured, Gemini. BreatheWise does not save this conversation. Hosting and provider processing or request logs may follow their own retention policies.</p></section></aside></div>`;
}

function render() {
  $$('#main-nav .nav-item, #mobile-nav .nav-item').forEach((button) => {
    const active = button.dataset.view === state.view;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  if (state.view === 'overview') root.innerHTML = overviewMarkup();
  if (state.view === 'routine') root.innerHTML = plannerMarkup();
  if (state.view === 'indoor') root.innerHTML = indoorMarkup();
  if (state.view === 'mobility') root.innerHTML = mobilityMarkup();
  if (state.view === 'community') root.innerHTML = communityMarkup();
  if (state.view === 'assistant') root.innerHTML = assistantMarkup();
  root.setAttribute('aria-busy', state.airState === 'loading' || state.aiPending ? 'true' : 'false');
  bindViewEvents();
}

function setView(view) {
  if (!VIEWS[view]) return;
  state.view = view;
  render();
  $('#view-status').textContent = `${VIEWS[view][0]} page`;
  window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  $('#main-content').focus({ preventScroll: true });
}

function bindViewEvents() {
  $$('[data-view]', root).forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
  $$('[data-focus-search]').forEach((button) => button.addEventListener('click', () => $('#city-input').focus()));
  $$('[data-geolocate]').forEach((button) => button.addEventListener('click', useGeolocation));
  $('#household-select')?.addEventListener('change', (event) => { state.prefs.household = event.target.value; render(); $('#household-select')?.focus(); });
  $('#commute-select')?.addEventListener('change', (event) => { state.prefs.commute = event.target.value; render(); $('#commute-select')?.focus(); });
  $('#aqi-standard')?.addEventListener('change', (event) => { state.prefs.aqiStandard = event.target.value; render(); $('#aqi-standard')?.focus(); });
  $('#emissions-region')?.addEventListener('change', (event) => { state.prefs.emissionsRegion = event.target.value; render(); $('#emissions-region')?.focus(); });
  const rememberTrip = () => {
    state.prefs.trip = { distance: $('#trip-distance')?.value ?? '', days: $('#trip-days')?.value ?? '5', currentMode: $('#trip-current')?.value ?? 'car', alternativeMode: $('#trip-alternative')?.value ?? 'rail' };
    updateImpact();
  };
  ['trip-distance', 'trip-days', 'trip-current', 'trip-alternative'].forEach((id) => { $(`#${id}`)?.addEventListener('input', rememberTrip); $(`#${id}`)?.addEventListener('change', rememberTrip); });
  $('#impact-form')?.addEventListener('submit', (event) => event.preventDefault());
  $$('[data-challenge]').forEach((button) => button.addEventListener('click', () => {
    const id = Number(button.dataset.challenge);
    if (state.challengeDone.has(id)) state.challengeDone.delete(id); else state.challengeDone.add(id);
    render();
    $(`[data-challenge="${id}"]`)?.focus();
  }));
  $('#share-insight')?.addEventListener('click', shareInsight);
  $$('.suggestion').forEach((button) => button.addEventListener('click', () => { $('#assistant-input').value = button.dataset.question; $('#assistant-form').requestSubmit(); }));
  $('#assistant-form')?.addEventListener('submit', submitQuestion);
  if (state.view === 'mobility') updateImpact();
  if (state.view === 'assistant') $('#chat-messages')?.scrollTo({ top: $('#chat-messages').scrollHeight, behavior: 'smooth' });
}

function bindNavigation() {
  const links = ['overview', 'routine', 'indoor', 'mobility', 'community', 'assistant'];
  $('#mobile-nav').innerHTML = links.map((view) => {
    const labels = { overview: 'Overview', routine: 'Daily plan', indoor: 'Indoor air', mobility: 'Mobility', community: 'Community', assistant: 'Ask AI' };
    const glyph = { overview: '◫', routine: '◷', indoor: '⌂', mobility: '↗', community: '◎', assistant: '✳' };
    return `<button class="nav-item ${view === state.view ? 'is-active' : ''}" type="button" data-view="${view}" ${view === state.view ? 'aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${glyph[view]}</span><span>${labels[view]}</span></button>`;
  }).join('');
  $$('#main-nav .nav-item, #mobile-nav .nav-item').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
  $$('.brand, .mobile-brand').forEach((button) => button.addEventListener('click', (event) => { if (event.currentTarget.matches('a')) event.preventDefault(); setView('overview'); }));
}

async function searchCities(query) {
  const results = $('#search-results');
  const input = $('#city-input');
  const status = $('#search-status');
  if (state.searchAbort) state.searchAbort.abort();
  state.searchAbort = new AbortController();
  results.hidden = false;
  results.innerHTML = '<div class="search-empty">Searching city names…</div>';
  status.textContent = 'Searching city names.';
  try {
    const response = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`, { signal: state.searchAbort.signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'City search is unavailable.');
    if (!data.results?.length) { results.innerHTML = '<div class="search-empty">No matching cities. Try a city and country.</div>'; status.textContent = 'No matching cities.'; return; }
    results.innerHTML = data.results.map((result, i) => `<button class="search-result" type="button" data-result="${i}"><span class="result-pin" aria-hidden="true">⌖</span><span class="search-result-copy"><strong>${esc(result.name)}</strong><small>${esc(result.admin || result.countryCode || 'City')}</small></span></button>`).join('');
    status.textContent = `${data.results.length} city results. Use the arrow keys to move through results and Enter to select.`;
    $$('.search-result', results).forEach((button) => button.addEventListener('click', () => {
      const result = data.results[Number(button.dataset.result)];
      chooseLocation({ ...result, source: 'city search' });
      $('#city-input').value = locationName();
      results.hidden = true;
      status.textContent = `${locationName()} selected.`;
      requestAnimationFrame(() => input.focus());
    }));
    results.querySelectorAll('.search-result').forEach((button) => button.addEventListener('keydown', (event) => {
      const choices = $$('.search-result', results);
      const index = choices.indexOf(event.currentTarget);
      if (event.key === 'ArrowDown') { event.preventDefault(); choices[(index + 1) % choices.length]?.focus(); }
      if (event.key === 'ArrowUp') { event.preventDefault(); if (index === 0) input.focus(); else choices[index - 1]?.focus(); }
      if (event.key === 'Escape') { results.hidden = true; input.focus(); }
    }));
  } catch (error) {
    if (error.name !== 'AbortError') { results.innerHTML = `<div class="search-empty">${esc(error.message || 'City search failed. Check your connection.')}</div>`; status.textContent = error.message || 'City search failed.'; }
  }
}

function chooseLocation(location) {
  state.location = { name: location.name, admin: location.admin ?? '', latitude: location.latitude, longitude: location.longitude, countryCode: location.countryCode ?? '', source: location.source ?? '' };
  state.air = null;
  state.airError = '';
  state.messages = [];
  setView('overview');
  loadAirQuality();
}

async function loadAirQuality() {
  if (!state.location) { showToast('Choose a city or use your location first.'); return; }
  if (state.airAbort) state.airAbort.abort();
  state.airAbort = new AbortController();
  state.airState = 'loading';
  state.airError = '';
  const refresh = $('#refresh-button');
  refresh.classList.add('is-loading');
  render();
  try {
    const query = new URLSearchParams({ lat: state.location.latitude, lon: state.location.longitude });
    const response = await fetch(`/api/air-quality?${query}`, { signal: state.airAbort.signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Modeled air-quality data is unavailable.');
    state.air = data;
    state.airState = 'ready';
    state.airError = '';
  } catch (error) {
    if (error.name === 'AbortError') return;
    state.airState = 'error';
    state.air = null;
    state.airError = error.message || 'Modeled air-quality data is unavailable. Check your connection and retry.';
  } finally {
    refresh.classList.remove('is-loading');
  }
  render();
}

function useGeolocation() {
  if (!navigator.geolocation) { showToast('Location access is not available in this browser. Search for a city instead.'); return; }
  const button = $('#geo-button');
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  showToast('Requesting your location…');
  navigator.geolocation.getCurrentPosition(async (position) => {
    const { latitude, longitude } = position.coords;
    try {
      // Open-Meteo has forward geocoding only; avoid showing the coordinates in the UI.
      chooseLocation({ name: 'Current location', latitude, longitude, source: 'browser location' });
      $('#city-input').value = 'Current location';
      showToast('Location selected. Loading modeled conditions.');
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }, (error) => {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    const message = error.code === 1 ? 'Location permission was not granted. Search for a city instead.' : error.code === 3 ? 'Location request timed out. Try again or search for a city.' : 'Could not determine your location. Search for a city instead.';
    showToast(message);
  }, { enableHighAccuracy: false, timeout: 9000, maximumAge: 120000 });
}

function shareText() {
  const aqi = currentAqi();
  if (!state.location || aqi === null) return `BreatheWise: local AQI is unavailable for this place right now. No live value is being shared.`;
  const category = classifyAqi(aqi, aqiStandard());
  const modelTime = state.air?.current?.time ? formatModelTime(state.air.current.time) : 'time unavailable';
  return `BreatheWise · ${locationName()}: modeled ${aqiLabel()} ${Math.round(aqi)} (${category.label}), ${modelTime}. Source: Open-Meteo/CAMS model; not a street-level monitor.`;
}

async function shareInsight() {
  const text = shareText();
  try {
    if (navigator.share) await navigator.share({ title: 'BreatheWise local air insight', text });
    else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); showToast('Insight copied to clipboard.'); }
    else showToast('Sharing is unavailable in this browser.');
  } catch (error) {
    if (error.name !== 'AbortError') showToast('Could not share this insight.');
  }
}

async function submitQuestion(event) {
  event.preventDefault();
  if (state.aiPending) return;
  const input = $('#assistant-input');
  const message = input.value.trim();
  if (message.length < 2) { showToast('Add a little more to your question.'); return; }
  state.messages.push({ role: 'user', text: message, source: 'You' });
  const fallback = fallbackAnswer(message);
  const assistantIndex = state.messages.push({ role: 'assistant', ...fallback }) - 1;
  state.aiPending = true;
  input.value = '';
  render();
  $('#assistant-input')?.focus();
  const requestId = ++state.requestNo;
  try {
    const response = await fetch('/api/assistant', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message, context: {
        aqi: currentAqi(), aqiStandard: aqiStandard(), city: state.location?.name ?? '', modelTime: state.air?.current?.time ?? '',
        pollutants: Object.fromEntries(['pm2_5', 'pm10', 'ozone', 'nitrogen_dioxide', 'sulphur_dioxide', 'carbon_monoxide'].map((key) => [key, Number.isFinite(state.air?.current?.[key]) ? state.air.current[key] : null])),
        household: state.prefs.household, commute: state.prefs.commute,
        activity: /play|school|child/i.test(message) ? 'school-run' : /exercise|run|walk/i.test(message) ? 'exercise' : /travel|commute|bus|train|car/i.test(message) ? 'commute' : 'general'
      } })
    });
    const data = await response.json();
    if (requestId === state.requestNo && response.ok && typeof data.response === 'string' && Array.isArray(data.actions)) {
      // Rule guidance remains visible in the safety panel and cannot be replaced by AI text.
      state.messages[assistantIndex] = { role: 'assistant', text: data.response, actions: data.actions.slice(0, 4), source: data.source || 'Gemini · personalized explanation' };
    }
  } catch { /* The deterministic response already rendered; keep it as the fallback. */ }
  state.aiPending = false;
  render();
  $('#assistant-input')?.focus();
}

function initSearch() {
  const form = $('#city-search');
  const input = $('#city-input');
  const results = $('#search-results');
  input.addEventListener('input', () => {
    clearTimeout(state.searchTimer);
    const query = input.value.trim();
    if (query.length < 2) { if (state.searchAbort) state.searchAbort.abort(); results.hidden = true; $('#search-status').textContent = ''; return; }
    state.searchTimer = setTimeout(() => searchCities(query), 320);
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearTimeout(state.searchTimer);
    const query = input.value.trim();
    if (query.length < 2) { showToast('Enter at least two characters to search.'); return; }
    searchCities(query);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { results.hidden = true; }
    if (event.key === 'ArrowDown') { event.preventDefault(); $('.search-result', results)?.focus(); }
  });
  document.addEventListener('click', (event) => { if (!form.contains(event.target)) results.hidden = true; });
}

$('#refresh-button').addEventListener('click', loadAirQuality);
$('#geo-button').addEventListener('click', useGeolocation);
initSearch();
bindNavigation();
render();

