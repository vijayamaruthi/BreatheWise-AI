import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../public/styles.css', import.meta.url), 'utf8');
const app = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');

function luminance(hex) {
  let value = hex.slice(1);
  if (value.length === 3) value = [...value].map((part) => part + part).join('');
  const [r, g, b] = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16) / 255).map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground, background = '#ffffff') {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

test('application shell has named landmarks, skip navigation, status, and search labels', () => {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /class="skip-link" href="#main-content"/);
  assert.match(html, /<main id="main-content"/);
  assert.match(html, /<nav class="main-nav"[^>]*id="main-nav"/);
  assert.match(html, /<label class="sr-only" for="city-input">Search a city<\/label>/);
  assert.match(html, /id="city-input"[^>]*aria-controls="search-results"/);
  assert.match(html, /id="search-results" role="region"/);
  assert.match(html, /id="search-status" role="status" aria-live="polite"/);
  assert.doesNotMatch(html, /id="view-root"[^>]*aria-live=/);
  assert.match(html, /id="view-status" role="status" aria-live="polite"/);
  assert.match(html, /<noscript>/);
});

test('all static form labels point to controls and interactive state has accessible names', () => {
  const labels = [...html.matchAll(/<label[^>]*for="([^"]+)"/g)].map((match) => match[1]);
  for (const id of labels) assert.match(html, new RegExp(`id="${id}"`), `missing control for label ${id}`);
  assert.match(html, /aria-label="Use my current location"/);
  assert.match(html, /aria-label="Refresh air quality data"/);
  assert.match(app, /aria-current', 'page'/);
  assert.match(app, /event\.key === 'ArrowDown'/);
  assert.match(app, /event\.key === 'ArrowUp'/);
  assert.match(app, /event\.key === 'Escape'/);
  assert.match(app, /role="img" aria-labelledby="chart-title chart-desc"/);
  assert.match(app, /const profileMethod = profile\.id === 'india'/);
  assert.match(app, /India factors report CO₂ from older 2015 road and rail studies/);
  assert.match(app, /UK values are 2025 comparison factors/);
});

test('text and focus colors meet contrast thresholds for the light interface', () => {
  const foundForegrounds = [...css.matchAll(/(?:^|[;{])\s*color:\s*(#[0-9a-fA-F]{3,8})/gm)].map((match) => match[1].toLowerCase());
  const literalForegrounds = [...new Set(foundForegrounds)].filter((color) => color !== '#fff' && color !== '#ffffff');
  for (const foreground of literalForegrounds) assert.ok(contrast(foreground) >= 4.5, `${foreground} has less than 4.5:1 contrast on white`);
  const palette = Object.fromEntries([...css.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)].map((match) => [match[1], match[2]]));
  for (const token of ['ink', 'muted', 'green', 'green-dark', 'blue', 'amber', 'red']) {
    assert.ok(contrast(palette[token]) >= 4.5, `--${token} has less than 4.5:1 contrast on white`);
  }
  const focus = css.match(/:focus-visible\s*\{[^}]*outline:\s*3px solid (#[0-9a-fA-F]{6})/);
  assert.ok(focus, 'visible keyboard focus outline is required');
  assert.ok(contrast(focus[1]) >= 3, 'focus indicator contrast is below 3:1');
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /min-height:\s*44px/);
});
