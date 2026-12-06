// Triage for issue #18 - "Remove leftover Docusaurus boilerplate from the blog".
// Uses Node's built-in test runner (no new dependencies): `node --test test/*.test.js`
// Expected to FAIL on current origin/main and PASS after the classic-template
// posts are deleted and blog/authors.yml contains only the accepted Ivan entry.
// This file does not run `yarn build`; Builder must still confirm the two
// blog warnings are gone and that an empty-post blog still builds.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const blogDir = path.join(root, 'blog');

const BOILERPLATE = [
  'blog/2019-05-28-first-blog-post.md',
  'blog/2019-05-29-long-blog-post.md',
  'blog/2021-08-01-mdx-blog-post.mdx',
  'blog/2021-08-26-welcome/index.md',
  'blog/2021-08-26-welcome/docusaurus-plushie-banner.jpeg',
];

const EXPECTED_IVAN = {
  name: 'Ivan Kudibal',
  url: 'https://github.com/ivankudibal',
};

// Minimal YAML subset used by this authors.yml (top-level keys, 2-space fields).
function parseAuthorsYml(text) {
  const authors = {};
  let current = null;
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    if (!line || line.startsWith('#')) continue;
    const key = line.match(/^([A-Za-z0-9_-]+):\s*$/);
    if (key) {
      current = key[1];
      authors[current] = {};
      continue;
    }
    const field = line.match(/^  ([A-Za-z0-9_-]+):\s*(.*)$/);
    if (field && current) {
      authors[current][field[1]] = field[2];
      continue;
    }
    throw new Error(`unrecognized authors.yml line: ${JSON.stringify(raw)}`);
  }
  return authors;
}

test('blog/ no longer contains the Docusaurus classic-template boilerplate posts or welcome image', () => {
  const present = BOILERPLATE.filter((p) => fs.existsSync(path.join(root, p)));
  assert.deepEqual(
    present,
    [],
    `leftover boilerplate still present: ${present.join(', ')}`,
  );
});

test('blog/ contains only authors.yml (no leftover posts or folders)', () => {
  assert.ok(fs.existsSync(blogDir), 'blog/ is missing');
  const entries = fs.readdirSync(blogDir).sort();
  assert.deepEqual(
    entries,
    ['authors.yml'],
    `unexpected entries remain under blog/: ${entries.join(', ')}`,
  );
});

test('blog/authors.yml contains only the accepted ivan entry', () => {
  const text = fs.readFileSync(path.join(blogDir, 'authors.yml'), 'utf8');
  const authors = parseAuthorsYml(text);
  assert.deepEqual(
    Object.keys(authors).sort(),
    ['ivan'],
    `authors.yml keys are ${JSON.stringify(Object.keys(authors))}, expected only "ivan" (no endi, yangshun, slorber, or others)`,
  );
  assert.deepEqual(
    authors.ivan,
    EXPECTED_IVAN,
    'ivan entry must be {name: Ivan Kudibal, url: https://github.com/ivankudibal} with title and image_url omitted',
  );
});
