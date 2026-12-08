# BreatheWise AI

**Breathe Smarter. Live Cleaner. Protect Tomorrow.**

BreatheWise is an urban air-quality assistant for families and communities. It connects regional modeled conditions to practical daily routines, indoor-air actions and lower-emission travel comparisons.

## Challenge

Hack2Skill PromptWars Virtual — Challenge 6: Urban Air Quality Assistant.

## Features

- City search and opt-in browser geolocation. Coordinates remain in page memory only.
- Modeled current pollutant concentrations and hourly outlook; missing fields remain unavailable.
- Automatic AQI standard selection: CPCB National AQI estimate for Indian geocoded cities; U.S. EPA AQI elsewhere. The user can override the standard.
- Household-aware daily routine planner, indoor-air guidance, community action ideas and optional share action.
- Mobility comparisons with a UK comparison set or India-specific transport factors, selected automatically by city or manually.
- Transparent weekly travel-emissions calculator with units, sources and assumptions shown per mode.
- Optional Gemini explanations using structured JSON output. Built-in rules remain available when Gemini is missing or unavailable.
- Keyboard-operable city search, skip navigation, visible focus, reduced-motion support and announced page/search status.

## Technology and architecture

The app uses browser-native JavaScript, CSS and HTML with Node.js built-in APIs; there are no runtime or development dependencies.

```text
index.html                 Accessible application shell
public/app.js              Client state, views and interaction flows
public/styles.css          Responsive interface and reduced-motion rules
src/core/logic.js          AQI rules, recommendations and emission arithmetic
src/server/environment.js  Open-Meteo response validation and normalization
src/server/api.js          API proxy, Gemini integration and input/output validation
src/server/cache.js        Bounded expiring LRU cache
src/server/limits.js       Bounded per-process request limits
server.js                  Local Node server and static file host
api/[...route].js          Vercel serverless API entry point
test/                      Node built-in automated and accessibility checks
docs/SELF-AUDIT.md          Six-parameter competition self-audit
```

The static browser client calls same-origin `/api` routes. Provider keys stay on the server. The Node server is useful locally or on a Node host; `vercel.json` and `api/[...route].js` provide a serverless deployment shape.

## Environmental data and AQI methods

- **City search:** Open-Meteo Geocoding API. The selected country code drives the automatic AQI and transport-factor choices.
- **Air quality:** Open-Meteo Air Quality API, requesting U.S. AQI and hourly PM2.5, PM10, ozone, nitrogen dioxide, sulphur dioxide and carbon monoxide. The endpoint requests one past day plus two forecast days so the CPCB calculation has a preceding averaging window.
- **Model status:** Open-Meteo/CAMS output is regional modeled data, not a CPCB or U.S. EPA station observation. The grid can be several kilometres from a user and may differ from local sensors.
- **U.S. AQI:** Uses Open-Meteo’s `us_aqi` field. Missing AQI is shown as unavailable; pollutant concentrations are not substituted for the provider’s AQI.
- **India CPCB:** The estimate applies CPCB concentration breakpoints and linear sub-index interpolation to modeled hourly values. PM2.5, PM10, NO2 and SO2 use trailing 24-hour means; CO and O3 use trailing 8-hour means. At least three pollutant sub-indices, including PM2.5 or PM10, are required. The implementation requires at least 16 valid hourly values in the preceding 24-hour coverage window for each sub-index and at least 6 values in the trailing 8-hour CO/O3 window. The highest available sub-index is shown. Open-Meteo does not supply CPCB’s NH3 or Pb fields here, so the estimate uses the six supported pollutants only. CPCB’s Severe breakpoints are open-ended; above their published lower bound the implementation extends the preceding segment’s slope and caps the estimate at 500. These choices are disclosed implementation assumptions, not a claim of official CPCB certification.
- **Timestamps:** The dashboard displays the model timestamp and fetch time separately. Hourly outlook times are in the location’s model timezone.

Sources: [CPCB National AQI calculation method](https://www.cpcb.nic.in/displaypdf.php?id=bmF0aW9uYWwtYWlyLXF1YWxpdHktaW5kZXgvSG93X0FRSV9DYWxjdWxhdGVkLnBkZg%3D%3D), [CPCB AQI breakpoints and categories](https://cpcb.nic.in/displaypdf.php?id=bmF0aW9uYWwtYWlyLXF1YWxpdHktaW5kZXgvQWJvdXRfQVFJLnBkZg%3D%3D), [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api), [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api), [U.S. EPA AQI guidance](https://www.epa.gov/ozone-pollution-and-your-patients-health/patient-exposure-and-air-quality-index).

## Gemini integration

Gemini is optional. Set `GEMINI_API_KEY` in the server environment to enable personalized explanations. The server calls the Gemini Interactions REST API with structured JSON output, a separate system instruction, no tools, `store: false`, and a bounded output configuration. REST `steps` text is parsed and validated before returning. The request includes the selected AQI standard so the model receives the right label and high-condition threshold. Deterministic guidance remains visible and cannot be replaced by model output.

Google’s [Interactions API](https://ai.google.dev/api/interactions-api), [structured-output guide](https://ai.google.dev/gemini-api/docs/structured-output), and [Interactions API migration guide](https://ai.google.dev/gemini-api/docs/interactions-breaking-changes-may-2026) document the current request and response format. Automated tests mock the provider and cover the current `steps` response, request headers/schema, malformed output and upstream failures. No live Gemini request was made because this environment has no configured API key; confirm the selected model and quota in the target Google AI project before enabling it.

## Mobility estimate methodology

The calculator multiplies entered daily round-trip distance by travel days per week and a mode factor. It displays each mode’s unit because private vehicles use vehicle-kilometres while transit and shared modes use passenger-kilometres.

**India profile:** India GHG Program road and rail factors are older, published estimates. They include 0.015161 kg CO₂/passenger-km for intracity bus (not BRTS or intercity), approximately 0.00795 kg CO₂/passenger-km for rail, 0.153 kg CO₂/vehicle-km for a petrol sedan under 1600 cc after the paper’s 10% uplift, and 0.0356 kg CO₂/vehicle-km for a motorcycle under 135 cc after the paper’s uplift. Carpool divides the sedan factor by two occupants. The EV estimate is 0.10905 kg CO₂/vehicle-km, combining the CEA Version 22.0 grid factor of 0.727 kg CO₂/kWh with an assumed 0.15 kWh/km vehicle efficiency. Charging losses, vehicle manufacture, lifecycle emissions and local grid variation are excluded. India values report CO₂, not full lifecycle CO₂e.

**UK comparison profile:** Uses the prior UK Government 2025 comparison values: average car 0.1673, local bus 0.10385, national rail 0.0355 kg CO₂e/passenger-km and battery-electric car 0.0436 kg CO₂e/vehicle-km. Carpool halves the average-car passenger-km factor for two occupants. Walking and cycling count zero operational travel emissions; lifecycle impacts are excluded.

These are comparison estimates, not formal inventory values or local air-quality measurements. Factors vary with vehicle, occupancy, route, service and electricity mix. Recheck source publications before formal reporting.

Sources: [India GHG Program transport factors](https://indiaghgp.org/transport-emission-factors), [India road transport paper](https://indiaghgp.org/sites/default/files/Road%20Transport%20Technical%20Paper.pdf), [India rail transport paper](https://indiaghgp.org/sites/default/files/Rail%20Transport%20Emission.pdf), [CEA emissions database](https://cea.nic.in/cdm-co2-baseline-view?lang=en&mappingId=234), [UK Government conversion factors](https://www.gov.uk/government/collections/government-conversion-factors-for-company-reporting).

## Install and run

Requirements: Node.js 20 or newer.

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000). No `npm install` is required. For automatic local restarts:

```bash
npm run dev
```

To enable Gemini locally, copy `.env.example` to `.env` and add your key. `.env` is ignored by Git, and the local server does not replace process-level environment variables. On Vercel, configure `GEMINI_API_KEY` only in project environment settings; never add it to source code or client configuration.

## Checks and tests

```bash
npm run build   # syntax and deployable-file checks; no compilation step is needed
npm test        # Node built-in tests
npm run check   # both commands above
```

The test suite covers U.S. and CPCB AQI breakpoints, CPCB averaging/coverage requirements, recommendation thresholds, UK and India transport-factor arithmetic, Open-Meteo normalization, assistant input/output validation, mocked Gemini REST requests and responses, upstream failures and size limits, cache and rate-limit bounds, and static accessibility semantics/contrast.

## Deployment

### Vercel

Import the repository into Vercel with the project root set to this directory. The app is served as static files from the project root and `public/`; `/api/*` is handled by the Node serverless function. Add `GEMINI_API_KEY` only if personalized Gemini responses are wanted. `vercel.json` configures response security headers. No build command or dependency installation is required; `npm run build` provides a production-structure check.

### Node host

Use a Node.js 20+ host, set `PORT` and optional `GEMINI_API_KEY` in its secret environment, and run `npm start`. Place the app behind an HTTPS reverse proxy for production traffic.

## Security, privacy and performance

- Gemini keys are read only by server code and sent in the provider request header.
- Same-origin API routes call fixed provider hosts; user input does not choose an upstream URL.
- API request bodies are capped at 4 KB; upstream JSON bodies are capped at 2 MB; assistant questions, output fields and result counts are bounded and validated.
- The expiring LRU cache holds at most 250 entries. The in-memory rate limiter holds at most 10,000 client keys and rejects new keys at capacity instead of resetting active limits.
- CSP, frame, referrer, MIME and permissions headers are set. User and AI text is HTML-escaped before rendering.
- Geolocation is requested only after the user activates the control. Coordinates and preferences stay in page memory; there is no account, analytics, database or location persistence.
- Gemini requests use `store: false`; provider processing remains subject to Google’s current terms and account settings.
- There are no third-party runtime dependencies, browser scripts or build artifacts.

## Assumptions and limitations

- CAMS/Open-Meteo values are regional model estimates, not street-level measurements or official station readings.
- The CPCB estimate omits NH3 and Pb because they are not present in the requested Open-Meteo fields. It is not CPCB-certified, and sparse or unsupported pollutant coverage produces an unavailable estimate.
- General AQI advice is environmental information, not medical advice. Follow local alerts and individual care plans.
- No indoor sensor is connected; the app cannot compare indoor and outdoor concentrations.
- India transport factors are based on older 2015 working papers and simplified vehicle/occupancy assumptions. The EV efficiency value is an app assumption, not a CEA vehicle factor.
- Gemini’s end-to-end route is mock-tested, but a live key, provider quota and deployment environment were not available for a live call.
- Caches and rate limits are per process and reset on serverless cold starts. There is no distributed abuse-control backend.
- Static accessibility checks and keyboard semantics are tested. A third-party WCAG scanner, VoiceOver/NVDA screen-reader audit and independent user review remain outstanding.

## Competition alignment

See the [six-parameter self-audit](docs/SELF-AUDIT.md) for completed improvements, evidence and remaining work. The app is not deployed or submitted to Hack2Skill by this repository workflow.
