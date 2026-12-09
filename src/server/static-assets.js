import path from 'node:path';

const PUBLIC_FILES = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/app.js', 'public/app.js'],
  ['/styles.css', 'public/styles.css'],
  ['/leaf.svg', 'public/leaf.svg'],
  ['/src/core/logic.js', 'src/core/logic.js']
]);
const BUILD_FILES = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/app.js', 'app.js'],
  ['/styles.css', 'styles.css'],
  ['/leaf.svg', 'leaf.svg']
]);
const HASHED_LOGIC_ASSET = /^\/logic-[a-f\d]{12}\.js$/;

// Serve only assets the browser needs. Project-root paths may contain secrets,
// source, tests or deployment configuration and must never be exposed directly.
export function resolvePublicAsset(root, pathname, { built = false } = {}) {
  if (built && HASHED_LOGIC_ASSET.test(pathname)) return path.resolve(root, pathname.slice(1));
  const relativePath = (built ? BUILD_FILES : PUBLIC_FILES).get(pathname);
  return relativePath ? path.resolve(root, relativePath) : null;
}
