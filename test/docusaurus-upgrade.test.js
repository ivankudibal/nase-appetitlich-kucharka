// Triage for issue #12 - "Upgrade Docusaurus na nejnovější verzi (3.10.x)".
// Uses Node's built-in test runner (no new dependencies): `node --test test/*.test.js`
// Expected to FAIL on the current state and PASS after the upgrade is done.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const pkg = JSON.parse(read('package.json'));
const TARGET_MINOR = '3.10'; // issue title: "nejnovější verzi (3.10.x)"; latest on npm = 3.10.2

const allDeps = {...pkg.dependencies, ...pkg.devDependencies};
const docusaurusDeps = Object.entries(allDeps).filter(([n]) => n.startsWith('@docusaurus/'));

// Strip range operators: "^3.1.1" -> "3.1.1"
const bare = (range) => range.replace(/^[\^~>=<\s]+/, '');

test('package.json: every @docusaurus/* dependency is on the same version', () => {
  const versions = new Set(docusaurusDeps.map(([, r]) => bare(r)));
  assert.equal(
    versions.size,
    1,
    `@docusaurus/* versions differ: ${JSON.stringify(Object.fromEntries(docusaurusDeps))}`,
  );
});

test(`package.json: every @docusaurus/* dependency targets ${TARGET_MINOR}.x`, () => {
  for (const [name, range] of docusaurusDeps) {
    assert.ok(
      bare(range).startsWith(`${TARGET_MINOR}.`),
      `${name} is "${range}", expected ${TARGET_MINOR}.x`,
    );
  }
});

test('yarn.lock: all installed @docusaurus/* packages resolve to one 3.10.x version', () => {
  const lock = read('yarn.lock');
  const resolved = new Set();
  const re = /^"?(@docusaurus\/[^@\n"]+)@[^\n]*:\n {2}version "([^"]+)"/gm;
  let m;
  // react-loadable and responsive-loader are versioned independently of Docusaurus
  const independent = new Set(['@docusaurus/react-loadable', '@docusaurus/responsive-loader']);
  while ((m = re.exec(lock))) if (!independent.has(m[1])) resolved.add(m[2]);
  assert.ok(resolved.size > 0, 'no @docusaurus/* entries found in yarn.lock');
  assert.deepEqual(
    [...resolved].filter((v) => !v.startsWith(`${TARGET_MINOR}.`)),
    [],
    `yarn.lock resolves @docusaurus/* to: ${[...resolved].join(', ')}`,
  );
});

test('package.json engines.node requires >=22.0 (Docusaurus 3.10 needs Node >=20)', () => {
  assert.equal(
    pkg.engines.node,
    '>=22.0',
    `engines.node is "${pkg.engines.node}", expected ">=22.0"`,
  );
  const major = parseInt(bare(pkg.engines.node), 10);
  assert.ok(major >= 22, `engines.node is "${pkg.engines.node}"`);
});

for (const wf of ['.github/workflows/test-deploy.yml', '.github/workflows/deploy.yml']) {
  test(`${wf} installs Node 22 from .nvmrc`, () => {
    const src = read(wf);
    const m = src.match(/^\s*node-version-file:\s*['"]?(\.nvmrc)['"]?\s*$/m);
    assert.ok(m, `no node-version-file: .nvmrc in ${wf}`);
    assert.equal(
      read(m[1]).trim(),
      'lts/jod',
      `${wf} should install Node 22 via .nvmrc (lts/jod)`,
    );
    assert.doesNotMatch(
      src,
      /^\s*node-version:\s*['"]?\d+/m,
      `${wf} still hard-codes node-version`,
    );
  });
}
