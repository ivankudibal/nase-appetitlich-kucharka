// Triage for issue #19 - "Upgrade the Node.js toolchain from 20 to 22".
// Uses Node's built-in test runner (no new dependencies): `node --test test/*.test.js`
// Expected to FAIL on current origin/main (pins still target Node 20) and PASS
// after Builder updates .nvmrc, engines, both workflows, and the README.
// This file only asserts the acceptance criteria. It does not perform the upgrade.
//
// After the pin change, test/docusaurus-upgrade.test.js must also be updated:
// it currently requires a literal `node-version: <digits>` in both workflows,
// which will fail once CI switches to `node-version-file: .nvmrc`.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const pkg = JSON.parse(read('package.json'));

test('.nvmrc is lts/jod', () => {
  const value = read('.nvmrc').trim();
  assert.equal(value, 'lts/jod', `.nvmrc is "${value}", expected "lts/jod"`);
});

test("package.json engines.node is exactly '>=22.0'", () => {
  const actual = pkg.engines && pkg.engines.node;
  assert.equal(actual, '>=22.0', `engines.node is ${JSON.stringify(actual)}, expected ">=22.0"`);
});

for (const wf of ['.github/workflows/deploy.yml', '.github/workflows/test-deploy.yml']) {
  test(`${wf} installs Node from .nvmrc via node-version-file (no hard-coded node-version: 20)`, () => {
    const src = read(wf);
    assert.match(
      src,
      /^\s*node-version-file:\s*['"]?\.nvmrc['"]?\s*$/m,
      `${wf} does not set node-version-file: .nvmrc`,
    );
    assert.doesNotMatch(
      src,
      /^\s*node-version:\s*['"]?20['"]?\s*$/m,
      `${wf} still has a hard-coded node-version: 20`,
    );
    assert.match(
      src,
      /^\s*cache:\s*yarn\s*$/m,
      `${wf} must keep cache: yarn`,
    );
  });
}

test('README describes the Node 22 / lts/jod toolchain accurately', () => {
  const readme = read('README.md');
  assert.match(readme, /lts\/jod/, 'README.md does not mention lts/jod');
  assert.doesNotMatch(
    readme,
    /lts\/iron/,
    'README.md still documents .nvmrc as lts/iron',
  );
  assert.doesNotMatch(
    readme,
    /engines`?\s*\(`?>=18/,
    'README.md still claims engines is >=18',
  );
  assert.doesNotMatch(
    readme,
    /planned Docusaurus 3\.10/,
    'README.md still refers to a "planned" Docusaurus 3.10 upgrade',
  );
  assert.doesNotMatch(
    readme,
    /GitHub Actions Node versions are unchanged/,
    'README.md still says GitHub Actions Node versions are unchanged',
  );
  assert.doesNotMatch(
    readme,
    /Node 20 or newer is required/,
    'README.md smoke section still says Node 20 or newer is required',
  );
  assert.match(
    readme,
    /Node 22/,
    'README.md does not describe the toolchain as Node 22',
  );
});
