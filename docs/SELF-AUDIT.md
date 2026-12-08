# BreatheWise AI — Six-Parameter Competition Self-Audit

This audit describes the current source tree after Phase 2 competition optimization. It reports evidence and unresolved work without assigning a score. No deployment or Hack2Skill submission was performed.

## 1. Code quality

**Completed:** Preserved the existing single-page app and project structure. AQI rules, transport factors, environmental parsing, API handlers, cache/limit utilities, UI and tests remain separated. Added India CPCB categories and six-pollutant sub-index calculations, standard-aware guidance, region-specific emission profiles and model response parsing. Missing inputs remain unavailable instead of receiving fabricated values. No package dependencies were added.

**Evidence:** `src/core/logic.js` contains CPCB breakpoint interpolation, coverage checks and both emissions profiles. `src/server/environment.js` normalizes the full hourly series needed for past-window calculations. `src/server/cache.js` and `src/server/limits.js` isolate bounded server utilities.

**Remaining limitations:** The browser client remains a hand-written single file rather than a typed component system. The supported CPCB estimator omits NH3 and Pb and extends open-ended Severe concentration bands with a disclosed extrapolation rule. India transport factors are older published averages with simplifying assumptions.

## 2. Security

**Completed:** Provider keys remain server-only. API paths use fixed upstream hosts; browser data cannot select the provider URL. Request bodies are limited to 4 KB, fetched upstream JSON to 2 MB, coordinates and text are validated, Gemini output is schema-checked and HTML-escaped, and public responses do not expose provider error details. Cache size is capped at 250 LRU entries. The per-process rate-limit table is capped at 10,000 client identities and refuses new entries at capacity rather than clearing active budgets. Existing CSP and browser security headers remain in place. Gemini uses a separate system instruction, no tools and `store: false`.

**Evidence:** API tests cover request bounds, mocked provider failure, malformed model output, no key leakage, response size caps and proxy-appended client identity. Guardrail tests cover cache expiry/eviction and rate-limit capacity.

**Remaining limitations:** The cache and limiter are process-local, reset on cold starts and do not coordinate across instances. Production rate-limit identity depends on the hosting reverse proxy appending a trusted client address. No external penetration test or distributed abuse-control service was available.

## 3. Efficiency and performance

**Completed:** The static app retains zero dependencies. Air-data requests fetch one day of history and two forecast days, enough to compute CPCB rolling windows. City search remains debounced and abortable; city and air requests can be aborted. Air data caches for five minutes, city results for one hour, and cache memory is bounded. Gemini output is capped at 300 tokens.

**Evidence:** `npm run build` checks syntax and deployable files; the production assets remain plain HTML/CSS/JS. The upstream JSON reader enforces a 2 MB cap.

**Remaining limitations:** No real-user performance telemetry or Lighthouse run was available. Cache sharing is absent across serverless instances. A future shared cache should be introduced only if traffic requires it.

## 4. Testing and AI integration

**Completed:** The expanded Node built-in suite covers U.S. AQI, CPCB category thresholds and interpolation, CPCB minimum data coverage and dominant pollutant, standard-aware safety recommendations, India and UK transport arithmetic, coordinate and provider payload validation, Gemini input/output contracts, current Interactions REST `steps`, request schema and headers, malformed/upstream provider responses, response-size controls, cache/limiter bounds and accessibility semantics/contrast.

**Evidence:** `npm run check` runs the production structure/syntax validation and the full test suite. Gemini tests mock the Google endpoint and assert `Api-Revision`, model, structured response format, token cap, AQI context and secret-header handling.

**Remaining limitations:** No Gemini key was configured, so tests do not make a live provider call or verify account-specific model access, quota or latency. There is no external CI workflow or browser automation dependency. Provider-shaped fixtures cannot prove live upstream availability.

## 5. Accessibility

**Completed:** The shell includes named navigation, a skip link, labeled city search, dedicated search and page status announcements, `aria-current` navigation state, visible keyboard focus, reduced-motion handling and accessible chart title/description. Search results are ordinary keyboard-operable buttons; ArrowDown/ArrowUp move through them and Escape closes the region. Small text colors and focus indicators were darkened and contrast thresholds are tested in the built-in suite.

**Evidence:** `test/accessibility.test.js` checks landmarks, labels, status relationships, keyboard handlers, chart naming, reduced-motion support, static text contrast of at least 4.5:1 on white, focus indicator contrast of at least 3:1 and minimum navigation target height.

**Remaining limitations:** The audit is a static/code-level check plus manual browser review. No axe/WCAG scanner, full VoiceOver/NVDA task audit, independent accessibility review or low-vision user study was run. Contrast tests cover the interface’s text palette on its light surfaces, not every browser-specific rendering or third-party widget.

## 6. Problem statement alignment

**Completed:** The app preserves all existing daily planning, indoor-air, community, mobility and assistant functions. Indian geocoded cities default to an explicitly labeled CPCB AQI estimate based on Open-Meteo hourly PM2.5, PM10, NO2, SO2, CO and O3. Users can choose CPCB or U.S. EPA manually. The mobility page selects India GHG Program factors for Indian locations, discloses mode units and assumptions, and links to the transport papers and CEA grid-factor source. Gemini uses the selected AQI standard while deterministic advice remains visible.

**Evidence:** See the [CPCB calculation notes and source links](../README.md#environmental-data-and-aqi-methods), [India and UK emission methodology](../README.md#mobility-estimate-methodology), and `test/logic.test.js` / `test/api.test.js`.

**Remaining limitations:** Open-Meteo/CAMS is a regional model, not a monitor network. CPCB values are estimates, omit two official pollutants and are not CPCB-certified. India bus/rail/road factors come from older studies and are not personalized to route, fleet, occupancy or current fuel/grid mix. No indoor sensor, city alert feed or community reporting network is integrated. General advice is not medical guidance.

## Readiness summary

Phase 2 closes the main India-specific AQI and travel-factor gaps, aligns the Gemini REST parser with current `steps` responses, increases automated coverage, improves keyboard/search semantics and contrast, and adds hard memory bounds and upstream response caps. Remaining release work is a live Gemini/provider check in the eventual deployment environment, a screen-reader and independent accessibility review, real-user performance measurement, and a distributed rate limit if public traffic requires it. The application remains undeployed and unsubmitted to Hack2Skill.
