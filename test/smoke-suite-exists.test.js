// Triage for issue #16 - "Add a smoke test suite for the built static site".
// Uses Node's built-in test runner (no new dependencies): `node --test test/*.test.js`
// Expected to FAIL on current origin/main (the suite does not exist) and PASS
// after Builder adds yarn test:smoke, a fetch-based suite, and README docs.
// This file only asserts that those pieces exist; it is not the smoke suite itself.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const pkg = JSON.parse(read('package.json'));

const thisFile = path.basename(__filename);
const upgradeCheck = 'docusaurus-upgrade.test.js';

function implementationFiles() {
  const dir = path.join(root, 'test');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.js') && f !== thisFile && f !== upgradeCheck)
    .map((f) => path.join('test', f));
}

function implementationSource() {
  return implementationFiles().map(read).join('\n');
}

test('package.json defines a test:smoke script', () => {
  assert.ok(pkg.scripts, 'package.json has no scripts');
  assert.ok(
    typeof pkg.scripts['test:smoke'] === 'string' && pkg.scripts['test:smoke'].trim(),
    'missing scripts["test:smoke"] — issue #16 requires one command (e.g. yarn test:smoke) that serves the build and runs the suite',
  );
});

test('README documents how to run the smoke suite (yarn test:smoke)', () => {
  const readme = read('README.md');
  assert.match(
    readme,
    /test:smoke/,
    'README.md does not mention test:smoke',
  );
});

test('a smoke suite file exists under test/ (besides this existence check)', () => {
  const files = implementationFiles();
  assert.ok(
    files.length > 0,
    'no smoke implementation under test/ (only the upgrade check and this existence check are present)',
  );
});

test('the smoke suite covers homepage, derived recipe routes, 404s and wrong URLs via fetch', () => {
  const files = implementationFiles();
  assert.ok(
    files.length > 0,
    'no smoke implementation to inspect for required coverage',
  );
  const src = implementationSource();

  assert.match(src, /\bfetch\s*\(/, 'smoke suite does not use fetch()');
  assert.match(
    src,
    /\/nase-appetitlich-kucharka\//,
    'smoke suite does not check the homepage path /nase-appetitlich-kucharka/',
  );
  assert.match(
    src,
    /docs\/recepty/,
    'smoke suite does not refer to docs/recepty (needed to derive recipe routes or to read the sitemap)',
  );
  assert.ok(
    /\b404\b|nenalezena|neexistuje/i.test(src),
    'smoke suite does not check a made-up path / the Not Found page',
  );
  assert.ok(
    /\/recepty\/|trailingSlash|trailing-slash|misspell|pusinky-typo|outside the base|odd char/i.test(src),
    'smoke suite does not check wrong URLs (path outside the base URL, misspelled slug, odd characters, or a trailing-slash variant)',
  );
});
