// Isolated pigateway launcher for the pitest T0 suites (test harness only).
//
// Starts pigateway in simulation mode with a clean environment and ephemeral ports
// (40000-49999), never the Pi's live ports. A guard then checks, with `ss`, that the
// gateway process only listens on its own test ports and only talks to 127.0.0.1
// on its own test ports. If anything else shows up, startSimGateway() throws and
// stops the process.

import net from 'node:net';
import dgram from 'node:dgram';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const PITEST_ROOT = path.resolve(HERE, '..');
export const APPS_ROOT = path.resolve(PITEST_ROOT, '..');
export const GATEWAY_DIR = path.join(APPS_ROOT, 'pigateway');
export const FIXTURES_DIR = path.join(PITEST_ROOT, 'fixtures', 'synthetic');

const MIN_PORT = 40000;
const MAX_PORT = 49999;

const TCP_PORT_VARS = [
  'PIGATEWAY_PORT',
  'PIGATEWAY_ATEM_PORT',
  'PIGATEWAY_CAM1_VISCA_PORT',
  'PIGATEWAY_CAM1_CGI_PORT',
  'PIGATEWAY_CAM2_VISCA_PORT',
  'PIGATEWAY_CAM2_CGI_PORT',
  'PIGATEWAY_AMX_MASTER_PORT',
  'PIGATEWAY_AMX_TCP_PORT',
  'PIGATEWAY_VIDEO_AMX_PORT',
];
const UDP_PORT_VARS = [
  'PIGATEWAY_PIVOICE_UDP_PORT',
  'PIGATEWAY_PISOUND_UDP_PORT',
  'PIGATEWAY_PERCEPTION_UDP_PORT',
  'PIGATEWAY_FREED_UDP_PORT',
];
const LOOPBACK_HOST_VARS = [
  'PIGATEWAY_HOST',
  'PIGATEWAY_ATEM_HOST',
  'PIGATEWAY_CAM1_HOST',
  'PIGATEWAY_CAM2_HOST',
  'PIGATEWAY_AMX_MASTER_HOST',
  'PIGATEWAY_AMX_TCP_HOST',
  'PIGATEWAY_VIDEO_AMX_HOST',
  'PIGATEWAY_FREED_UDP_HOST',
  'PIGATEWAY_PERCEPTION_UDP_HOST',
  'PIGATEWAY_PISOUND_UDP_HOST',
  'PIGATEWAY_PIVOICE_UDP_HOST',
  'PIGATEWAY_ENCODER_HOST',
];

let running = null; // { child, pid, ports, url, telemetryPort }

function probePort(kind) {
  return new Promise((resolve, reject) => {
    if (kind === 'udp') {
      const s = dgram.createSocket('udp4');
      s.once('error', reject);
      s.bind(0, '127.0.0.1', () => {
        const p = s.address().port;
        s.close(() => resolve(p));
      });
    } else {
      const s = net.createServer();
      s.once('error', reject);
      s.listen(0, '127.0.0.1', () => {
        const p = s.address().port;
        s.close(() => resolve(p));
      });
    }
  });
}

async function allocPort(kind, taken) {
  for (let i = 0; i < 300; i++) {
    const p = await probePort(kind);
    if (p >= MIN_PORT && p <= MAX_PORT && !taken.has(p)) {
      taken.add(p);
      return p;
    }
  }
  throw new Error(`could not allocate an isolated ${kind} test port in ${MIN_PORT}-${MAX_PORT}`);
}

async function buildEnv() {
  const taken = new Set();
  const ports = {};
  for (const v of TCP_PORT_VARS) ports[v] = await allocPort('tcp', taken);
  for (const v of UDP_PORT_VARS) ports[v] = await allocPort('udp', taken);

  // Clean environment: nothing from the Pi's live pigateway.env or the shell is inherited,
  // so no live hosts, tokens or forwarding targets reach the test instance.
  const env = {
    PATH: process.env.PATH ?? '/usr/bin:/bin',
    HOME: process.env.HOME ?? '/tmp',
    PIGATEWAY_MODE: 'simulation',
    // No health probes of other services from a test instance.
    PIGATEWAY_ECOSYSTEM_PROBES: 'off',
  };
  for (const [k, v] of Object.entries(ports)) env[k] = String(v);
  for (const h of LOOPBACK_HOST_VARS) env[h] = '127.0.0.1';
  return { env, ports };
}

function ssLines(args) {
  return execFileSync('ss', ['-H', '-a', '-n', '-p', ...args], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
}

function portOf(endpoint) {
  return Number(endpoint.slice(endpoint.lastIndexOf(':') + 1));
}

function addrOf(endpoint) {
  return endpoint.slice(0, endpoint.lastIndexOf(':'));
}

/** Throws if the gateway process has any socket outside its own test ports. */
export function guardCheck(st = running) {
  if (!st) throw new Error('no sim gateway running');
  const allowed = new Set(Object.values(st.ports));
  const lines = [...ssLines(['-t']), ...ssLines(['-u'])].filter(
    (l) => l.includes(`pid=${st.pid},`) || l.includes(`pid=${st.pid})`)
  );
  const violations = [];
  for (const line of lines) {
    const endpoints = line.trim().split(/\s+/).filter((t) => /:\S+$/.test(t) && /:\d+$|:\*$/.test(t));
    const [local, peer] = endpoints;
    if (!local) continue;
    if (!allowed.has(portOf(local))) violations.push(`local ${local}`);
    if (peer && !['*', '0.0.0.0', '[::]', '::'].includes(addrOf(peer)) && peer !== '*') {
      if (addrOf(peer) !== '127.0.0.1' || !allowed.has(portOf(peer))) violations.push(`peer ${peer}`);
    }
  }
  if (violations.length) {
    throw new Error(`sim gateway guard: sockets outside test ports: ${[...new Set(violations)].join(', ')}`);
  }
  return lines.length;
}

async function waitReady(url, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(1000) });
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`sim gateway did not become ready at ${url}/health`);
}

export async function startSimGateway({ timeoutMs = 20000 } = {}) {
  if (running) throw new Error('sim gateway already running');
  const { env, ports } = await buildEnv();
  const child = spawn(process.execPath, ['dist/main.js'], {
    cwd: GATEWAY_DIR,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.resume();
  child.stderr.resume();
  const st = {
    child,
    pid: child.pid,
    ports,
    url: `http://127.0.0.1:${ports.PIGATEWAY_PORT}`,
    telemetryPort: ports.PIGATEWAY_PIVOICE_UDP_PORT,
  };
  running = st;
  try {
    await waitReady(st.url, timeoutMs);
    guardCheck(st);
  } catch (err) {
    await stopSimGateway();
    throw err;
  }
  return st;
}

export async function stopSimGateway() {
  const st = running;
  if (!st) return;
  running = null;
  const child = st.child;
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve) => {
    const t = setTimeout(() => {
      child.kill('SIGKILL');
      resolve();
    }, 3000);
    child.once('exit', () => {
      clearTimeout(t);
      resolve();
    });
    child.kill('SIGTERM');
  });
}

export function gatewayUrl() {
  if (!running) throw new Error('sim gateway not started');
  return running.url;
}

export function telemetryPort() {
  if (!running) throw new Error('sim gateway not started');
  return running.telemetryPort;
}
