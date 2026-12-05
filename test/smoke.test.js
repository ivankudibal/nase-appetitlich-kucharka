// HTTP smoke checks for the built static site.
// Registered only when SMOKE_BASE_URL is set by `yarn test:smoke` (scripts/smoke.js),
// so `node --test test/*.test.js` stays green when no build or server is running.
// Routes come from docs/recepty/*.md (front matter slug/id when present) and are
// checked against build/sitemap.xml. docs/recepty/assets holds no pages.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const origin = process.env.SMOKE_BASE_URL;

const HOMEPAGE = '/nase-appetitlich-kucharka/';
const SITE_TITLE = 'Naše appetitlich kuchařka';
const NAVBAR_TITLE = 'N. A. K.';
const NOT_FOUND_TITLE = 'Stránka nenalezena';
const RECIPES_DIR = path.join(root, 'docs/recepty');

const MISSING_PATH = '/nase-appetitlich-kucharka/neexistuje-xyz';
const OUTSIDE_BASE = ['/', '/recepty/'];
const MISSPELLED = '/nase-appetitlich-kucharka/docs/recepty/pusinky-typo/';
const ODD_CHARACTERS = '/nase-appetitlich-kucharka/docs/recepty/%3Cscript%3E/';
const NO_TRAILING_SLASH = '/nase-appetitlich-kucharka/docs/recepty/pusinky';

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function parseFrontMatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return {data: {}, body: markdown};
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const kv = trimmed.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (value) data[kv[1]] = value;
  }
  return {data, body: markdown.slice(match[0].length)};
}

function firstHeading(body) {
  const match = body.match(/^#\s+(.+?)\s*$/m);
  return match ? match[1].trim() : '';
}

// Same idea as Docusaurus' default number-prefix parser (01-name -> name).
function stripNumberPrefix(filename) {
  if (/^\d+[-_.]\d+/.test(filename)) return filename;
  const match = filename.match(/^\d+\s*[-_.]+\s*([^-_.\s].*)$/);
  return match ? match[1] : filename;
}

function resolveSlug(baseSlug, dirSlug) {
  if (baseSlug.startsWith('/')) return baseSlug;
  const parts = [];
  for (const part of `${dirSlug}${baseSlug}`.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return `/${parts.join('/')}`;
}

function withTrailingSlash(pathname) {
  if (pathname === '/' || pathname.endsWith('/')) return pathname;
  return `${pathname}/`;
}

function recipePages() {
  const parent = path.basename(RECIPES_DIR).toLowerCase();
  const files = fs
    .readdirSync(RECIPES_DIR)
    .filter((name) => name.endsWith('.md') || name.endsWith('.mdx'));

  const pages = [];
  for (const name of files) {
    const markdown = read(path.join(RECIPES_DIR, name));
    const {data, body} = parseFrontMatter(markdown);
    if (data.draft === 'true') continue;

    const ext = path.extname(name);
    const rawName = name.slice(0, -ext.length);
    const filename =
      data.parse_number_prefixes === 'false' ? rawName : stripNumberPrefix(rawName);
    const baseID = data.id || filename;
    const isCategoryIndex = ['index', 'readme', parent].includes(rawName.toLowerCase());

    let slug;
    if (data.slug && data.slug.startsWith('/')) {
      slug = data.slug;
    } else if (!data.slug && isCategoryIndex) {
      slug = `/${parent}/`;
    } else {
      slug = resolveSlug(data.slug || baseID, `/${parent}/`);
    }

    const route = withTrailingSlash(
      `${HOMEPAGE}docs${slug.startsWith('/') ? slug : `/${slug}`}`.replace(/\/{2,}/g, '/'),
    );
    const title = data.title || firstHeading(body) || baseID;
    pages.push({file: path.join('docs/recepty', name), route, title});
  }

  pages.sort((a, b) => a.route.localeCompare(b.route));
  return pages;
}

function absolute(pathname) {
  return new URL(pathname, origin).href;
}

function locationPath(location) {
  if (!location) return '';
  return new URL(location, origin).pathname;
}

async function get(pathname, options) {
  const response = await fetch(absolute(pathname), options);
  const text = options && options.redirect === 'manual' ? '' : await response.text();
  if (options && options.redirect === 'manual') await response.body?.cancel();
  return {response, text};
}

function titleText(html) {
  const match = html.match(/<title\b[^>]*>([^<]*)<\/title>/i);
  return match ? match[1] : '';
}

function headings(html) {
  return [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((match) =>
    match[1].replace(/<[^>]+>/g, '').trim(),
  );
}

if (origin) {
  const pages = recipePages();

  test('GET /nase-appetitlich-kucharka/ returns the homepage and navbar chrome', async () => {
    const {response, text} = await get(HOMEPAGE);
    assert.equal(response.status, 200);
    assert.ok(text.includes(SITE_TITLE), 'homepage HTML is missing the site title');
    assert.match(
      text,
      /navbar__title[^>]*>N\. A\. K\./,
      'homepage is missing the navbar title chrome (navbar__title / N. A. K.)',
    );
    assert.match(text, /<nav\b[^>]*aria-label="Main"/, 'homepage is missing the main navigation');
    assert.ok(titleText(text).includes(SITE_TITLE));
    assert.ok(headings(text).includes(SITE_TITLE));
  });

  test(`every recipe page derived from docs/recepty returns 200 and its own title (${pages.length})`, async (t) => {
    assert.ok(pages.length > 0, 'no pages derived from docs/recepty');
    assert.ok(
      pages.every((page) => !page.route.includes('/assets/')),
      'docs/recepty/assets was treated as a page',
    );

    const index = pages.find((page) => page.route === `${HOMEPAGE}docs/recepty/`);
    assert.ok(index, 'docs/recepty/recepty.md was not mapped to /nase-appetitlich-kucharka/docs/recepty/');
    assert.equal(index.title, 'Recepty');

    const sitemap = read(path.join(root, 'build', 'sitemap.xml'));
    for (const page of pages) {
      assert.ok(
        sitemap.includes(page.route),
        `${page.route} (${page.file}) is missing from build/sitemap.xml`,
      );
    }

    console.log(`smoke: checked ${pages.length} recipe routes derived from docs/recepty`);

    for (const page of pages) {
      await t.test(page.route, async () => {
        const {response, text} = await get(page.route);
        assert.equal(response.status, 200, `${page.route} from ${page.file}`);
        assert.ok(
          titleText(text).includes(page.title),
          `${page.route} <title> is ${JSON.stringify(titleText(text))}, expected ${JSON.stringify(page.title)}`,
        );
        assert.ok(
          headings(text).some((heading) => heading.includes(page.title)),
          `${page.route} has no heading ${JSON.stringify(page.title)} (h1: ${JSON.stringify(headings(text))})`,
        );
      });
    }
  });

  test('a made-up path returns 404 after the trailing-slash redirect and serves the Czech Not Found page', async () => {
    const first = await get(MISSING_PATH, {redirect: 'manual'});
    assert.equal(first.response.status, 302, 'expected a 302 to the trailing-slash URL before the 404');
    assert.equal(locationPath(first.response.headers.get('location')), `${MISSING_PATH}/`);

    const followed = await get(MISSING_PATH);
    assert.equal(followed.response.status, 404);
    assert.equal(new URL(followed.response.url).pathname, `${MISSING_PATH}/`);
    assert.ok(titleText(followed.text).includes(NOT_FOUND_TITLE));
    assert.ok(
      headings(followed.text).includes(NOT_FOUND_TITLE),
      'Not Found page is missing its heading',
    );
    assert.ok(followed.text.length > 500, 'Not Found page looks blank');
    assert.ok(
      !titleText(followed.text).includes('Hello from'),
      'made-up path served the homepage',
    );
    assert.ok(!headings(followed.text).includes(SITE_TITLE), 'made-up path served the homepage');
  });

  test('wrong URLs are a 404 or a redirect into the site, never a 5xx', async (t) => {
    async function exchange(pathname) {
      const manual = await get(pathname, {redirect: 'manual'});
      assert.ok(
        manual.response.status < 500,
        `${pathname} returned ${manual.response.status}`,
      );
      const followed = await get(pathname);
      assert.ok(
        followed.response.status < 500,
        `${pathname} followed redirects to ${followed.response.status}`,
      );
      assert.ok(followed.text.length > 200, `${pathname} returned an empty body`);
      return {manual, followed, finalPath: new URL(followed.response.url).pathname};
    }

    for (const pathname of OUTSIDE_BASE) {
      await t.test(`outside the base URL ${pathname}`, async () => {
        const {manual, followed, finalPath} = await exchange(pathname);
        assert.equal(manual.response.status, 302, `${pathname} should redirect into the site`);
        assert.equal(locationPath(manual.response.headers.get('location')), HOMEPAGE);
        assert.equal(followed.response.status, 200);
        assert.equal(finalPath, HOMEPAGE);
        assert.ok(followed.text.includes(SITE_TITLE));
      });
    }

    await t.test(`misspelled slug ${MISSPELLED}`, async () => {
      const {followed} = await exchange(MISSPELLED);
      assert.equal(followed.response.status, 404);
      assert.ok(titleText(followed.text).includes(NOT_FOUND_TITLE));
      assert.ok(!titleText(followed.text).includes('Hello from'));
    });

    await t.test(`odd characters ${ODD_CHARACTERS}`, async () => {
      const {manual, followed, finalPath} = await exchange(ODD_CHARACTERS);
      const redirectedIn =
        manual.response.status >= 300 &&
        manual.response.status < 400 &&
        finalPath.startsWith(HOMEPAGE);
      const notFound = followed.response.status === 404 && titleText(followed.text).includes(NOT_FOUND_TITLE);
      assert.ok(
        redirectedIn || notFound,
        `odd char URL status ${followed.response.status} landed on ${finalPath}`,
      );
      assert.ok(!titleText(followed.text).includes('Hello from') || redirectedIn);
    });

    await t.test(`trailing-slash variant ${NO_TRAILING_SLASH}`, async () => {
      const {manual, followed, finalPath} = await exchange(NO_TRAILING_SLASH);
      assert.equal(manual.response.status, 302);
      assert.equal(locationPath(manual.response.headers.get('location')), `${NO_TRAILING_SLASH}/`);
      assert.equal(followed.response.status, 200);
      assert.equal(finalPath, `${NO_TRAILING_SLASH}/`);
      assert.ok(titleText(followed.text).includes('Pusinky'));
    });
  });
}
