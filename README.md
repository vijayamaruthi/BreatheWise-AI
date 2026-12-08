# BreatheWise AI

**Breathe Smarter. Live Cleaner. Protect Tomorrow.**

BreatheWise is an urban air-quality assistant for families and communities. It connects modeled outdoor conditions to practical daily routines, indoor-air actions and lower-emission travel comparisons.

## Challenge

Hack2Skill PromptWars Virtual — Challenge 6: Urban Air Quality Assistant.

## Features

- City search and opt-in browser geolocation. Coordinates are kept in page memory only.
- Modeled current AQI and pollutant concentrations, plus a responsive hourly U.S. AQI chart. Missing fields stay unavailable; the app never fills live gaps with example data.
- Deterministic AQI categories and exposure guidance using the U.S. EPA AQI scale.
- A household-aware daily routine planner with morning, travel, outdoor activity, indoor and evening suggestions.
- Indoor-air guidance for ventilation, source control, particle filtration, cooking, dust and maintenance.
- Mobility comparisons for walking, cycling, bus, rail, carpool, private car and electric car.
- A weekly CO₂e calculator with its assumptions and factors visible.
- Community action ideas and an opt-in share action. BreatheWise does not fabricate neighborhood reports or participation counts.
- Optional Gemini responses with structured JSON output. Deterministic guidance remains visible if Gemini is absent or unavailable.

## Technology and architecture

The repository began empty. The implementation uses browser-native JavaScript, CSS and HTML with Node.js built-in APIs; there are no runtime or development dependencies to install.

```text
index.html                 Accessible application shell
public/app.js              Client state, views and interaction flows
public/styles.css          Responsive interface and reduced-motion rules
src/core/logic.js          AQI rules, recommendations and emission arithmetic
src/server/environment.js  Open-Meteo response validation and normalization
src/server/api.js          API proxy, caching, validation and rate limits
server.js                  Local Node server and static file host
api/[...route].js          Vercel serverless API entry point
test/                      Node built-in automated tests
docs/SELF-AUDIT.md          Six-parameter competition self-audit
```

The static browser client calls same-origin `/api` routes. Server-side routes call the documented Open-Meteo APIs and, optionally, Gemini. Provider keys are never sent to the browser. The Node server is useful locally or on a Node host; `vercel.json` and `api/[...route].js` provide a serverless deployment shape.

## Environmental data

- **City search:** Open-Meteo Geocoding API. Search results use GeoNames location names and coordinates.
- **Air quality:** Open-Meteo Air Quality API, requesting `us_aqi`, PM2.5, PM10, ozone, nitrogen dioxide, sulphur dioxide and carbon monoxide. Current values and the hourly outlook are model output based on CAMS. Open-Meteo describes the current fields as model-derived current conditions; they are not street-level monitor measurements. Grid-cell resolution and available values differ by region.
- **AQI standard:** U.S. EPA AQI, using the `us_aqi` field. When an AQI field is missing, the app says it is unavailable. It does not infer a current AQI from a pollutant concentration.
- **Timestamps:** The dashboard displays the model timestamp and data-fetch time separately. Times in the hourly outlook are the location’s local model time.

Sources: [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api), [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api), [U.S. EPA AQI guidance](https://www.epa.gov/ozone-pollution-and-your-patients-health/patient-exposure-and-air-quality-index).

## AI integration

Gemini is optional. Set `GEMINI_API_KEY` on the server to enable personalized explanations. The integration uses the Gemini Interactions API with structured JSON output, a separate server-side system instruction, no tools, and `store: false`. The server validates every response before returning it. It also caps request size, question length, output length and request frequency. A rule-based answer remains available when Gemini is not configured, fails, times out or returns invalid output.

The interface always keeps deterministic AQI guidance visible, even when Gemini responds. The model does not supply air measurements or override the exposure rules. The app identifies Gemini output separately from built-in guidance.

Google’s [Interactions API](https://ai.google.dev/api/interactions-api) and [structured-output guide](https://ai.google.dev/gemini-api/docs/structured-output) document the endpoint and JSON schema format used here. The configured model is `gemini-4-hydrogen`; verify model availability and quotas for your Google AI project before deployment.

## Mobility estimate methodology

The calculator reports **estimated weekly CO₂-equivalent (CO₂e)**, calculated as:

```text
distance per travel day × travel days per week × mode factor
```

The displayed comparison set uses fixed 2025 UK Government GHG factors: average car 0.1673, average local bus 0.10385, and national rail 0.0355 kg CO₂e per passenger-km; average battery-electric car 0.0436 kg CO₂e/km (converted from 0.07015 kg CO₂e/mile). Carpool is an illustrative assumption: half the average-car passenger-km factor, representing two occupants. Walking and cycling are set to zero **operational vehicle emissions**, not zero lifecycle emissions. Factors are visible in the Mobility page and are not live, location-specific estimates. Recheck the [current annual UK Government conversion-factor publication](https://www.gov.uk/government/collections/government-conversion-factors-for-company-reporting) before formal reporting.

These estimates compare greenhouse gases only. They do not predict local pollutant concentrations, exposure, vehicle manufacture or every electricity-grid mix. Mode choice should also consider accessibility, route safety and outdoor air.

## Install and run

Requirements: Node.js 20 or newer.

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000). No `npm install` is required. For automatic local restarts:

```bash
npm run dev
```

To enable Gemini locally, copy `.env.example` to `.env` and add your key:

```text
GEMINI_API_KEY=your_server_side_key
PORT=3000
```

`.env` is ignored by Git. The local server reads it without replacing process-level environment variables. On Vercel, configure `GEMINI_API_KEY` in project environment settings; never add it to source code or client configuration.

## Checks and tests

```bash
npm run build   # syntax and deployable-file checks; no compilation step is needed
npm test        # Node built-in tests
npm run check   # both commands above
```

The test suite covers AQI category boundaries and concentration calculations, deterministic recommendations, trip arithmetic and validation, environmental response parsing, malformed/missing values, assistant input/output validation, API request handling, successful mocked data parsing, and graceful upstream failures.

## Deployment

### Vercel

Import the repository into Vercel with the project root set to this directory. The app is served as static files from the project root and `public/`; `/api/*` is handled by the Node serverless function. Add `GEMINI_API_KEY` only if personalized Gemini responses are wanted. `vercel.json` configures response security headers. No build command or dependency install is required; the `build` script can be used as the project build check.

### Node host

Use a Node.js 20+ host, set `PORT` and optional `GEMINI_API_KEY` in its secret environment, and run `npm start`. Place the app behind an HTTPS reverse proxy for production traffic.

## Security and privacy

- The Gemini key is read only by server code and sent in the provider’s API header.
- Same-origin APIs avoid exposing an open proxy; hostnames are fixed in server code.
- Inputs are size-limited and validated. User and AI text is HTML-escaped in the browser.
- API responses include restrictive CSP, frame, referrer, MIME and permissions headers. Geolocation is permitted only for the current origin.
- Air and geocode responses use short server memory caches. Assistant requests are rate-limited; user text is not cached by this app.
- No account, analytics, database or location persistence is implemented. Selecting a city stores coordinates only in page memory. Geolocation is requested only after the user activates the button.
- Gemini Interactions requests set `store: false`. Provider processing remains subject to Google’s current terms and account settings.
- Dependencies: none. There is no third-party browser script or unsafe HTML rendering path.

## Assumptions and limitations

- CAMS/Open-Meteo data is modeled, regional output and can differ from nearby sensors and street conditions. It can be missing or temporarily unavailable.
- AQI guidance is general environmental information, not medical advice. Follow local alerts and individual care plans.
- No indoor sensor is connected. The app cannot compare indoor and outdoor concentrations, and filtration effectiveness varies by building and equipment.
- The daily planner does not claim an activity hour is safe. It can show a lower modeled hourly AQI as a relative comparison only.
- The emissions factors are fixed 2025 UK comparison factors, not dynamic values and not a universal regional average.
- The community page has no sensor network or reporting service. Its awareness status is only the selected modeled location.
- Gemini requires a separately configured key and account quota. The built-in assistant works without it.
- Automated checks do not replace a full cross-browser audit, independent accessibility review, production API-key validation or official Hack2Skill submission review.

## Competition alignment

Read the [six-parameter self-audit](docs/SELF-AUDIT.md) for implemented strengths, remaining limitations and measurable follow-up work.
