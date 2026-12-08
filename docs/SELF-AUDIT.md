# BreatheWise AI — Six-Parameter Self-Audit

This audit describes the implementation in this repository. Scores are not assigned because live service credentials, a production deployment and independent review are not available in this environment.

## 1. Code quality

**Implemented:** Small separated modules for AQI and emission rules, environmental parsing, API routes, client UI and tests. No external packages are required. Data is normalized before display; null measurements remain null.

**Weaknesses:** The client is a small hand-written single-page app rather than a typed component framework. API route and cache code have no shared persistent backend store.

**Next measurable improvements:** Add TypeScript and contract schemas if the app grows beyond its current scope; keep the production client bundle below 250 KB compressed; require parsing tests for every new data field.

## 2. Security

**Implemented:** API keys stay server-side; fixed upstream hosts; strict coordinate and message limits; bounded request body and structured AI output validation; request rate limits; short memory caches; HTML escaping; CSP and browser security headers; location is opt-in and not persisted. Gemini requests use a separate system instruction and `store: false`.

**Weaknesses:** The in-memory rate limiter and cache reset on serverless cold starts and do not coordinate across instances. There is no account-level abuse protection or external penetration test.

**Next measurable improvements:** Add a distributed per-IP budget if public usage grows; run a dependency/security scan on every release (the current dependency count is zero); test malformed paths, oversized bodies and prompt-injection strings in deployment CI.

## 3. Efficiency

**Implemented:** No frameworks or chart libraries; one server-side API proxy; five-minute air-data cache and one-hour city-search cache; debounced city search; abortable city and air requests; capped model output and eight assistant requests per minute per process/IP.

**Weaknesses:** The initial city is intentionally blank to avoid assuming a user location. Hourly model data is not prefetched. Serverless instances do not share caches.

**Next measurable improvements:** Target under 100 KB total compressed first-load assets; measure real-user LCP below 2.5 seconds on a mid-range mobile connection; use a shared cache only if traffic justifies it.

## 4. Testing

**Implemented:** Node built-in automated coverage for AQI boundaries, PM2.5 AQI interpolation, recommendation choices, emissions, coordinate validation, API parsing, missing and malformed fields, Gemini schema validation, API validation, a mocked valid upstream response and upstream error handling.

**Weaknesses:** Tests use provider-shaped fixtures rather than live provider calls; there is no browser automation dependency, CI workflow or visual regression suite. A deployed Gemini request was not run because no API key is configured.

**Next measurable improvements:** Add a CI job for `npm run check`; add browser tests for search, geolocation denial, every navigation view and calculator inputs; add a 360 px/768 px/1440 px screenshot review and a keyboard-only pass.

## 5. Accessibility

**Implemented:** Semantic landmarks, skip link, labeled forms, keyboard-operable buttons, visible focus treatment, reduced-motion support, textual AQI categories alongside colors, chart description, status announcements and readable errors.

**Weaknesses:** No automated axe/WCAG scan or screen-reader test has been run. The city-result keyboard interaction is intentionally basic.

**Next measurable improvements:** Verify WCAG 2.2 AA contrast with a contrast tool; run axe-core with zero serious/critical findings; test VoiceOver and NVDA on every module; verify search listbox arrow, escape and selection behavior.

## 6. Problem statement alignment

**Implemented:** Live modeled conditions and source labels; lower-emission daily choices; household/commute-aware routine suggestions; practical indoor guidance; mobility comparison; transparent emissions calculator; community action cards; optional Gemini context with deterministic safety rules.

**Weaknesses:** Data is regional model output rather than local monitor observations. Travel emission factors are fixed 2025 UK averages, and no user indoor measurements are available. Gemini is optional and requires user-provided deployment configuration.

**Next measurable improvements:** Review the annual emissions factors once per year; evaluate recommendations with at least 20 household travel scenarios; compare displayed AQI timestamps and pollutants against Open-Meteo fixtures and local monitors where licensed data is available; validate the assistant’s AQI safety behavior across all six categories.

## Final readiness

The source is deployable as a small Node or Vercel app and the repository has no package dependencies, credentials or build artifacts. Production readiness still depends on environment configuration, a successful provider call from the deployment region, browser-level accessibility and responsive review, and a public repository/deployment decision. The application does not push or submit anything to Hack2Skill.
