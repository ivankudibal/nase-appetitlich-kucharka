// Serves the production build and runs test/smoke.test.js against it.
// docusaurus serve listens on IPv6 [::1] unless --host is set, so this binds
// 127.0.0.1 explicitly. The server is a process-group leader and is killed on
// the way out, including when the suite fails or this process is signalled.
'use strict';

const {spawn} = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const root = path.join(__dirname, '..');
const buildDir = path.join(root, 'build');
const host = '127.0.0.1';

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, host, () => {
      const address = server.address();
      const port = address && typeof address === 'object' ? address.port : 0;
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function signalGroup(pid, signal) {
  if (!pid) return false;
  try {
    process.kill(-pid, signal);
    return true;
  } catch (err) {
    if (err.code === 'ESRCH') return false;
    try {
      process.kill(pid, signal);
      return true;
    } catch (err2) {
      if (err2.code === 'ESRCH') return false;
      throw err2;
    }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function stopServer(child) {
  if (!child || child.pid == null) return;
  signalGroup(child.pid, 'SIGTERM');
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try {
      process.kill(child.pid, 0);
    } catch {
      return;
    }
    await sleep(100);
  }
  signalGroup(child.pid, 'SIGKILL');
}

async function waitUntilReady(child, readyUrl, logs) {
  const deadline = Date.now() + 30000;
  let lastError = 'timed out';
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `docusaurus serve exited with code ${child.exitCode} before it was ready\n${logs()}`,
      );
    }
    try {
      const response = await fetch(readyUrl, {redirect: 'manual'});
      await response.body?.cancel();
      if (response.status === 200) return;
      lastError = `HTTP ${response.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    await sleep(200);
  }
  throw new Error(`server at ${readyUrl} was not ready (${lastError})\n${logs()}`);
}

function runSuite(origin) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ['--test', '--test-timeout=120000', path.join(root, 'test', 'smoke.test.js')],
      {
        cwd: root,
        stdio: 'inherit',
        env: {...process.env, SMOKE_BASE_URL: origin},
      },
    );
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (signal) resolve(1);
      else resolve(code == null ? 1 : code);
    });
    runSuite.child = child;
  });
}

async function main() {
  for (const relative of ['index.html', '404.html', 'sitemap.xml']) {
    const file = path.join(buildDir, relative);
    if (!fs.existsSync(file)) {
      console.error(`Missing ${path.join('build', relative)}. Run \`yarn build\` before \`yarn test:smoke\`.`);
      process.exit(1);
    }
  }

  const port = await freePort();
  const origin = `http://${host}:${port}`;
  const homepage = `${origin}/nase-appetitlich-kucharka/`;
  const bin = path.join(root, 'node_modules', '@docusaurus', 'core', 'bin', 'docusaurus.mjs');
  let log = '';
  const logs = () => log.trim();

  const server = spawn(
    process.execPath,
    [bin, 'serve', '--host', host, '--port', String(port), '--no-open'],
    {
      cwd: root,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    },
  );
  const capture = (chunk) => {
    log += chunk.toString();
    if (log.length > 64000) log = log.slice(-32000);
  };
  server.stdout.on('data', capture);
  server.stderr.on('data', capture);

  const killServer = () => {
    if (server.pid) signalGroup(server.pid, 'SIGKILL');
  };
  process.on('exit', killServer);
  process.on('SIGINT', () => {
    if (runSuite.child) runSuite.child.kill('SIGTERM');
    killServer();
    process.exit(130);
  });
  process.on('SIGTERM', () => {
    if (runSuite.child) runSuite.child.kill('SIGTERM');
    killServer();
    process.exit(143);
  });

  let code = 1;
  try {
    await waitUntilReady(server, homepage, logs);
    console.error(`smoke: serving ${homepage}`);
    code = await runSuite(origin);
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    code = 1;
  } finally {
    await stopServer(server);
  }
  process.exit(code);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack || err.message : err);
  process.exit(1);
});
