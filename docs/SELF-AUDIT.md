# BreatheWise AI — Production and Six-Parameter Competition Audit

Audit date: 2026-12-09. This is a source, automated-test, and local production-mode review. No deployment or Hack2Skill submission was performed.

## 1. Code quality

**Current implementation:** A single-page browser app, shared pure AQI/emissions logic, a small Node API layer, bounded cache/rate-limit helpers, a Vercel function entry point, and Node built-in tests. No runtime or development dependencies are required.

**Improvements completed:** Added a strict static asset allowlist to the local server after finding that a general path resolver could expose root files such as package metadata, documentation, and server source. The production build now stages only five browser-facing files in `dist/`; Vercel is configured to serve that output directory, excluding tests, docs, local environment files and backend modules from static delivery. HTML-linked assets receive content-hash query versions, while the shared JavaScript module is emitted under a content-hashed filename and imported with a normal relative path. Kept the existing app routes and behavior. The Gemini response parser supports current REST `steps` responses, rejects malformed structured output, and retains an older response parser only as a transition fallback. Improved focus restoration after city selection, assistant submission and community-action rerendering.

**Evidence:** `scripts/build-check.js` syntax-checks server/client modules, validates the Node/Vercel config, and verifies the exact staged file list. `test/static-assets.test.js`, `test/api.test.js`, and `test/accessibility.test.js` cover the security, behavior and focus contracts.

**Remaining weaknesses:** The front end remains a hand-written single JS module, and the server/API modules are intentionally small rather than framework-based. No static type checker or external lint suite is configured.

## 2. Security

**Current implementation:** Provider calls use fixed upstream hosts. Gemini credentials are read on the server and placed in the request header only. Input is bounded and normalized; model output is schema-checked and escaped before rendering. The local server serves only explicitly listed assets. Vercel’s static output is separately allowlisted by the build. CSP, MIME, referrer, frame, permissions and one-year HSTS headers are configured. No `.env` file or real credential was found in the reviewed workspace; `.env.example` contains an empty API-key placeholder and `.env` is ignored.

**Improvements completed:** Added 60 requests/minute per-client limiting to the AQI route (city search is 30/minute and Gemini is 8/minute). API request bodies are capped at 4 KB, modeled provider JSON at 2 MB, and Gemini output bodies at 64 KB. Responses carrying location-related inputs use `private, no-store`; a bounded process-local cache still avoids repeated upstream calls. Oversized upstream bodies are cancelled. Health output reports whether Gemini is configured without revealing a key.

**Evidence:** API tests exercise 413/429/502/503 paths, response caps, no-store cache headers, provider error redaction, static path refusal, and the mocked Gemini secret-header flow. Production HTTP checks confirmed forbidden root files return 404 from the local server and API responses include the configured security headers.

**Remaining risks:** The limiter and cache are process-local, reset on cold starts and do not coordinate across serverless instances. The limiter trusts the reverse proxy’s appended `x-forwarded-for` client address; hosting must preserve that contract. There was no live credential scan of the GitHub account, external penetration test, distributed abuse test or hosted-edge header check. Coordinates are sent to BreatheWise and Open-Meteo when the user selects a city or grants geolocation; they are not stored in an app profile, but host/provider logs follow their own policies.

## 3. Efficiency

**Current implementation:** Plain HTML/CSS/JS, no dependencies or build-time bundler, debounced city lookup, abortable searches, bounded upstream request durations, bounded response bodies and short-lived server cache. Initial location-free load does not need an upstream data request. A chosen city causes one geocoding request and one AQI request.

**Measured locally:** Production-mode static payloads totaled 117,347 bytes uncompressed: HTML 5,415 B, app module 60,418 B, CSS 31,998 B, shared browser logic 19,155 B and icon 361 B. On this machine, warm local static responses took about 1.6–2.2 ms. In the measured upstream-backed production-mode run, a geocode cache miss took 990 ms and its hit 2.4 ms; an AQI miss took 959 ms and its hit 1.6 ms. AQI response headers are `private, no-store`, so browser/shared caches do not retain location results; the server’s five-minute memory cache remains active. Node-host static assets cache for five minutes; Vercel output versions HTML-linked assets in their query strings and uses a content-hashed filename for its JavaScript module import. Search waits 320 ms before issuing a lookup and cancels an older request. Selecting a city produces one geocode request and one AQI request; the no-location initial page did not require upstream data.

**Remaining weaknesses:** Upstream miss latency depends on Open-Meteo/network availability. No browser render trace, Lighthouse run, production RUM or multi-user load test was available. The measured static transfer sizes are uncompressed source bytes, not a compressed CDN transfer.

## 4. Testing and AI integration

**Current implementation:** Tests cover U.S. AQI classification, CPCB breakpoints/interpolation/coverage, standard-specific recommendations, India and UK transport arithmetic, provider normalization, coordinate validation, assistant input/output bounds, Gemini request/response parsing, upstream failures, cache/rate-limit bounds, static exposure and selected accessibility semantics/contrast.

**Improvements completed:** Expanded test coverage for air-route limiting, no-store location responses, Gemini response-size caps and the static deployment allowlist. The production check stages only the expected five files and checks the deployment config. Browser review exercised dashboard, Delhi CPCB and U.S. EPA switching, city search, daily planner, indoor guidance, India mobility/emissions, community action, keyboard navigation, responsive layout, Gemini fallback and error display.

**Evidence:** `npm run check` is the release gate: production staging/config/syntax validation followed by Node’s complete test suite. The latest run passed all 33 tests. Browser checks used the production-mode local server. Simulated Gemini tests assert endpoint, request schema, token limit, safety context, `store: false`, response validation and secret handling. A build-output regression test checks the generated module path and confirms it resolves to the content-hashed asset.

**Remaining weaknesses:** No Gemini API key was available, so live API/account/model/quota/latency verification is pending. Browser geolocation permission was not granted during this audit; test it on a real device/browser before release. Functional browser review is manual, not an automated cross-browser end-to-end suite. Live provider outages were simulated for tests rather than induced in production.

## 5. Accessibility

**Current implementation:** Named landmarks, skip link, labeled search and forms, native buttons/inputs, visible keyboard focus, reduced-motion support, status regions, chart title/description, and keyboard-operable city results. Navigation updates `aria-current`; search and view updates have status announcements.

**Improvements completed:** Restored focus after rerendering the city result, assistant chat and community action; stopped rendering precise geolocation coordinates in the visible city/admin label. The accessibility test now checks foreground/background pairs on the app’s light surfaces, including colored status badges and white-on-button states, instead of comparing every color only to white. Increased small text-action targets to at least 24 px high.

**Evidence:** Automated tests assert accessible names, labels, landmark/status semantics, keyboard search handlers, focus restoration hooks, reduced-motion handling, text contrast ≥4.5:1 for checked pairs, focus contrast ≥3:1, and minimum target heights. Browser checks reviewed keyboard search/selection, focus after selection/community/assistant updates, and all six views at 320 px and 390 px; document width matched viewport after fixing a mobile calculator select overflow.

**Remaining weaknesses:** No axe or equivalent WCAG scanner, independent audit, VoiceOver/NVDA task review, zoom/reflow user study or formal WCAG 2.2 AA conformance claim was performed. Color tests cover identified UI pairs rather than every possible inherited or browser-rendered state. Screen-reader reading order and real geolocation permission dialogs require human verification.

## 6. Problem statement alignment

**Current implementation:** City-aware modeled air conditions and pollutant outlook; India CPCB AQI estimate and U.S. EPA AQI; daily planning, indoor-air guidance, mobility comparisons, emissions calculator, community actions and optional Gemini explanations with deterministic fallback.

**Improvements completed:** India locations default to the disclosed CPCB estimate, and the transport calculator selects India factors automatically. AQI and emission methods, source links and assumptions are documented in the README. Assistant request context carries the selected AQI standard and appropriate high-condition threshold. The fallback remains available when Gemini is unconfigured or unavailable.

**Evidence:** See the [AQI methods](../README.md#environmental-data-and-aqi-methods), [transport methodology](../README.md#mobility-estimate-methodology), and logic/API tests. The Delhi manual browser path displayed modeled pollutant data and CPCB estimate; selecting U.S. EPA changed the displayed scale.

**Remaining weaknesses:** Open-Meteo/CAMS output is a regional model, not an official monitor measurement. The CPCB estimate supports six pollutants, omits NH3 and Pb, requires minimum coverage, and extends the open-ended Severe range by an explicitly documented rule. India mobility factors are older average factors and do not model route, fleet, occupancy or current grid mix. There is no local alert feed, indoor sensor or community reporting network. Advice is general environmental information, not medical guidance.

## Deployment readiness and human verification

- Node.js engine requirement is `>=20`; local production checks used Node `v24.18.0`. No package install is needed.
- `npm run build` stages the static app into `dist/` (117,347 bytes in this run); `vercel.json` explicitly uses that build command/output directory. HTML-linked assets use content-hash query versions and the generated app imports the shared logic from `./logic-<hash>.js`; the build verifies that this import resolves. Vercel’s API function is `api/[...route].js`, with a 20-second maximum duration and optional `GEMINI_API_KEY` configured in host secrets.
- `npm start` rebuilds and starts the existing Node HTTP host. Set `NODE_ENV=production` to make it serve the same isolated `dist/` output as Vercel; set `PORT` and terminate TLS at the host/reverse proxy.
- The 2026-12-09 deployment attempt found no local `.vercel` project link or GitHub deployment record. The dashboard required sign-in and the available local CLI session could not authenticate, so no deployment was initiated and no URL was produced. The source has no production key configured in this workspace. The latest `npm run check` passed 33/33 tests; `npm run build` stages five assets (117,347 bytes); a local production-mode server smoke check verified the homepage/assets/health endpoint, invalid-coordinate rejection, private-file 404s and response security headers. These checks do not substitute for a hosted build or production tests.
- HTTPS, Vercel API routing and limits, hosted headers, deployment behavior, cache behavior, production performance, geolocation prompt and live API responses remain unverified because no deployment was available.
- Before enabling Gemini, verify the selected model is enabled for the target Google AI account and make a real request with its secret configured. Do not paste keys into source or browser configuration.
- Human verification is required to sign in to Vercel and link the existing project, then verify real geolocation permission behavior, screen-reader navigation, hosting request logs/privacy, hosted API routing/headers, and live Gemini account behavior.

## Overall assessment

The source and local production build are prepared for deployment review, and all 33 automated tests pass. India AQI and emission support, fallback behavior, test coverage, accessibility semantics, response limits, static-file isolation and deployment output were improved without removing application features. This run did not achieve a production deployment, so no production URL, live feature results, security headers, or production performance measurements can be reported. Production approval remains conditional on Vercel access, hosted build/routing validation, live Gemini verification if enabled, geolocation permission testing, and human accessibility review. The application remains undeployed and unsubmitted.
