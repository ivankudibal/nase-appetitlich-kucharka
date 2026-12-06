# Website

<https://ivankudibal.github.io/nase-appetitlich-kucharka/>

## Development

This website is built using [Docusaurus 2](https://docusaurus.io/), a modern static website generator.

### Installation

```sh
yarn
```

### Local Development

```sh
yarn start
```

This command starts a local development server and opens up a browser window. Most changes are reflected live without having to restart the server.

### Cloud Agents

`.cursor/environment.json` installs Node.js 22.23.5 and Yarn 1.22.22 onto `/usr/local/bin`, then runs `yarn install --frozen-lockfile`. Node 22 (codename Jod) is the LTS this project pins. `engines` is `>=22.0`. `.nvmrc` is `lts/jod`, and both GitHub Actions workflows install Node from that file with `node-version-file`. Docusaurus 3.10 is the version already installed. The site has no background service; the `docusaurus` terminal serves it at `http://127.0.0.1:3000/nase-appetitlich-kucharka/`. Checks are `yarn build` and `yarn typecheck`.

### Build

```sh
yarn build
```

This command generates static content into the `build` directory and can be served using any static contents hosting service.

### Smoke tests

After a production build, one command serves `build/` and checks the site:

```sh
yarn build
yarn test:smoke
```

`yarn test:smoke` starts a local server on `127.0.0.1`, runs the fetch-based suite in `test/smoke.test.js`, and shuts the server down. The suite checks the homepage, every recipe page derived from `docs/recepty` (and listed in `build/sitemap.xml`), a made-up path that should show the Czech Not Found page, and a few wrong URLs. It uses Node's built-in `node --test` and global `fetch`, with no extra dependencies. Node 22 or newer is required (`engines` is `>=22.0`; `.nvmrc` is `lts/jod`).

`node --test test/*.test.js` runs the repository checks without starting a server. The HTTP smoke checks run only when `yarn test:smoke` sets `SMOKE_BASE_URL`.

### Deployment

Using SSH:

```sh
USE_SSH=true yarn deploy
```

Not using SSH:

```sh
GIT_USER=<Your GitHub username> yarn deploy
```

If you are using GitHub pages for hosting, this command is a convenient way to build the website and push to the `gh-pages` branch.
