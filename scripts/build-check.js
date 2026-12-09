import { access, copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const required = ['index.html', 'public/styles.css', 'public/app.js', 'server.js', 'src/core/logic.js', 'src/server/api.js', 'src/server/cache.js', 'src/server/limits.js', 'src/server/static-assets.js'];
for (const file of required) await access(resolve(root, file));
for (const file of ['server.js', 'public/app.js', 'src/core/logic.js', 'src/server/environment.js', 'src/server/api.js', 'src/server/cache.js', 'src/server/limits.js', 'src/server/static-assets.js', 'api/[...route].js']) {
  const result = spawnSync(process.execPath, ['--check', resolve(root, file)], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`${file}: ${result.stderr || result.stdout}`);
}
const packageJson = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
if (!packageJson.scripts?.start || !packageJson.scripts?.test) throw new Error('Missing start or test script.');
if (!packageJson.engines?.node || Number(packageJson.engines.node.replace(/[^0-9.]/g, '').split('.')[0]) < 20) throw new Error('Node.js 20 or newer must be specified.');
const vercel = JSON.parse(await readFile(resolve(root, 'vercel.json'), 'utf8'));
if (vercel.buildCommand !== 'npm run build' || vercel.outputDirectory !== 'dist') throw new Error('Vercel must build and serve the isolated dist output.');
if (!vercel.functions?.['api/[...route].js']?.maxDuration) throw new Error('Missing Vercel API function configuration.');
const configuredHeaders = new Map((vercel.headers ?? []).flatMap((route) => (route.headers ?? []).map(({ key, value }) => [key.toLowerCase(), value])));
for (const header of ['strict-transport-security', 'content-security-policy', 'x-content-type-options', 'x-frame-options', 'permissions-policy']) {
  if (!configuredHeaders.has(header)) throw new Error(`Missing Vercel security header: ${header}`);
}
const serverSource = await readFile(resolve(root, 'server.js'), 'utf8');
if (!serverSource.includes("'Strict-Transport-Security': 'max-age=31536000'")) throw new Error('Production Node server must set HSTS.');

// Vercel's static output must contain only browser assets. Keep backend source,
// docs, tests, local configuration and package metadata out of the public tree.
const output = resolve(root, 'dist');
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const fingerprint = async (source) => createHash('sha256').update(await readFile(resolve(root, source))).digest('hex').slice(0, 12);
const [appVersion, cssVersion, iconVersion, logicVersion] = await Promise.all([
  fingerprint('public/app.js'), fingerprint('public/styles.css'), fingerprint('public/leaf.svg'), fingerprint('src/core/logic.js')
]);
const logicFilename = `logic-${logicVersion}.js`;
let html = await readFile(resolve(root, 'index.html'), 'utf8');
html = html.replace('href="/leaf.svg"', `href="/leaf.svg?v=${iconVersion}"`)
  .replace('href="/styles.css"', `href="/styles.css?v=${cssVersion}"`)
  .replace('src="/app.js"', `src="/app.js?v=${appVersion}"`);
await writeFile(resolve(output, 'index.html'), html);
let app = await readFile(resolve(root, 'public/app.js'), 'utf8');
const sourceLogicSpecifier = "'../src/core/logic.js'";
if (!app.includes(sourceLogicSpecifier)) throw new Error('The browser app must import the shared AQI and emissions module.');
app = app.replace(sourceLogicSpecifier, `'./${logicFilename}'`);
await writeFile(resolve(output, 'app.js'), app);
await copyFile(resolve(root, 'public/styles.css'), resolve(output, 'styles.css'));
await copyFile(resolve(root, 'public/leaf.svg'), resolve(output, 'leaf.svg'));
await copyFile(resolve(root, 'src/core/logic.js'), resolve(output, logicFilename));

async function listFiles(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...await listFiles(resolve(directory, entry.name), relative));
    else files.push(relative);
  }
  return files;
}
const expectedOutput = ['app.js', 'index.html', 'leaf.svg', logicFilename, 'styles.css'].sort();
const actualOutput = (await listFiles(output)).sort();
if (JSON.stringify(actualOutput) !== JSON.stringify(expectedOutput)) throw new Error(`Unexpected files in deployment output: ${actualOutput.join(', ')}`);
const stagedHtml = await readFile(resolve(output, 'index.html'), 'utf8');
const stagedApp = await readFile(resolve(output, 'app.js'), 'utf8');
for (const [path, version, content] of [
  ['/app.js', appVersion, stagedHtml], ['/styles.css', cssVersion, stagedHtml], ['/leaf.svg', iconVersion, stagedHtml]
]) if (!content.includes(`${path}?v=${version}`)) throw new Error(`Missing content version for ${path}.`);
const moduleSpecifiers = [...stagedApp.matchAll(/\b(?:from\s*|import\s*)['"]([^'"]+)['"]/g)].map((match) => match[1]);
if (moduleSpecifiers.length !== 1 || moduleSpecifiers[0] !== `./${logicFilename}`) {
  throw new Error(`Expected the app to import ./${logicFilename}; found ${moduleSpecifiers.join(', ') || 'no module imports'}.`);
}
if (moduleSpecifiers.some((specifier) => specifier.startsWith('.') && specifier.includes('?'))) {
  throw new Error('Local JavaScript module imports must not contain query strings.');
}
for (const specifier of moduleSpecifiers.filter((item) => item.startsWith('.'))) {
  const importedFile = resolve(output, specifier);
  if (!importedFile.startsWith(`${output}${sep}`)) throw new Error(`Module import escapes the deployment output: ${specifier}`);
  await access(importedFile);
}
const totals = await Promise.all(required.map(async (file) => (await stat(resolve(root, file))).size));
const bytes = totals.reduce((sum, size) => sum + size, 0);
const outputBytes = (await Promise.all(actualOutput.map(async (file) => (await stat(resolve(output, file))).size))).reduce((sum, size) => sum + size, 0);
console.log(`Production checks passed (${required.length} source files checked; ${bytes.toLocaleString()} bytes). Staged ${actualOutput.length} public assets (${outputBytes.toLocaleString()} bytes) in dist/; ${moduleSpecifiers[0]} resolves to ${logicFilename}.`);
