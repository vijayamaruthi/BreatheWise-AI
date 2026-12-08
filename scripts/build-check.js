import { access, readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const required = ['index.html', 'public/styles.css', 'public/app.js', 'server.js', 'src/core/logic.js', 'src/server/api.js', 'src/server/cache.js', 'src/server/limits.js'];
for (const file of required) await access(resolve(root, file));
for (const file of ['server.js', 'public/app.js', 'src/core/logic.js', 'src/server/environment.js', 'src/server/api.js', 'src/server/cache.js', 'src/server/limits.js', 'api/[...route].js']) {
  const result = spawnSync(process.execPath, ['--check', resolve(root, file)], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`${file}: ${result.stderr || result.stdout}`);
}
const packageJson = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
if (!packageJson.scripts?.start || !packageJson.scripts?.test) throw new Error('Missing start or test script.');
const totals = await Promise.all(required.map(async (file) => (await stat(resolve(root, file))).size));
const bytes = totals.reduce((sum, size) => sum + size, 0);
console.log(`Static app checks passed (${required.length} required files; ${bytes.toLocaleString()} bytes). No compilation step is required.`);
