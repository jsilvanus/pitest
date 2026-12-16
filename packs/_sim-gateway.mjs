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
  'PIGATEWAY_CAM1_HOST',
  'PIGATEWAY_CAM2_HOST',
  'PIGATEWAY_AMX_TCP_HOST',
  'PIGATEWAY_VIDEO_AMX_HOST',
  'PIGATEWAY_FREED_UDP_HOST',
  'PIGATEWAY_PERCEPTION_UDP_HOST',
  'PIGATEWAY_PISOUND_UDP_HOST',
  'PIGATEWAY_PIVOICE_UDP_HOST',
  'PIGATEWAY_AUTH_ALLOWED_HOSTS',
  'PIGATEWAY_AMX_ALLOWED_HOSTS',
  'PIGATEWAY_FREED_ALLOWED_HOSTS',
  'PIGATEWAY_PISOUND_ALLOWED_HOSTS',
  'PIGATEWAY_PIVOICE_ALLOWED_HOSTS',
  'PIGATEWAY_CANVA_DOWNLOAD_HOSTS',
];

// Every *_URL / *_API_URL the gateway reads. Each one is pointed at an isolated test
// port on 127.0.0.1. If a variable is left unset, pigateway falls back to the Pi's live
// default (for example pisound on 3105 or pimatrix on 3101), which is what tripped the guard.
const HTTP_URL_VARS = [
  'PIGATEWAY_AUDITOR_URL',
  'PIGATEWAY_PIAGENT_API_URL',
  'PIGATEWAY_PICAM_API_URL',
  'PIGATEWAY_PICANVA_API_URL',
  'PIGATEWAY_PICONTROL_URL',
  'PIGATEWAY_PIEMBED_API_URL',
  'PIGATEWAY_PIENCODER_API_URL',
  'PIGATEWAY_PIGRAPHICS_API_URL',
  'PIGATEWAY_PIMATRIX_API_URL',
  'PIGATEWAY_PINOTIFY_API_URL',
  'PIGATEWAY_PIPERCEPTION_API_URL',
  'PIGATEWAY_PIPOE_API_URL',
  'PIGATEWAY_PIPROGRAM_API_URL',
  'PIGATEWAY_PIRUNDOWN_API_URL',
  'PIGATEWAY_PIRUNDOWN_DESIGNER_API_URL',
  'PIGATEWAY_PISOUND_API_URL',
  'PIGATEWAY_PISPACE_API_URL',
  'PIGATEWAY_PISTORAGE_API_URL',
  'PIGATEWAY_PITALLY_API_URL',
  'PIGATEWAY_PITIMER_API_URL',
  'PIGATEWAY_PITUBE_API_URL',
  'PIGATEWAY_PIVOICE_API_URL',
  'PIGATEWAY_RADIO_RELAY_API_URL',
  'PIGATEWAY_RADIO_RELAY_PUBLIC_URL',
  'PIGATEWAY_TRANSCRIPT_PUSH_URL',
];
const SCHEME_URL_VARS = [
  { name: 'PIGATEWAY_MEDIAMTX_RTMP_URL', scheme: 'rtmp' },
  { name: 'PIGATEWAY_MEDIAMTX_RTSP_URL', scheme: 'rtsp' },
];
const TCP_PORT_EXTRA_VARS = ['PIGATEWAY_CANVA_TUNNEL_PORT'];
// Listeners that stay off when empty (config treats an empty value as off).
const OFF_VARS = ['PIGATEWAY_UI_PORT', 'PIGATEWAY_UI_RELAY_PORT'];
// Setting any of these turns the real device client on instead of the simulator
// (app.ts: simulateAtem / simulateEncoder / AMX). They must stay unset in a sim run.
// The encoder host was the source of the live-port-80 connection: the real Monarch client
// polls port 80 on its host.
const SIM_UNSET_VARS = ['PIGATEWAY_ATEM_HOST', 'PIGATEWAY_ENCODER_HOST', 'PIGATEWAY_AMX_MASTER_HOST'];
// Token halves of URL/token pairs that pigateway requires together. Placeholder values only.
const PLACEHOLDER_TOKEN_VARS = ['PIGATEWAY_RADIO_RELAY_API_TOKEN', 'PIGATEWAY_PIVOICE_API_TOKEN'];

/** Every PIGATEWAY_* name the launcher sets or switches off. Used by the env-completeness test. */
export function coveredEnvVars() {
  return new Set([
    ...TCP_PORT_VARS,
    ...TCP_PORT_EXTRA_VARS,
    ...UDP_PORT_VARS,
    ...LOOPBACK_HOST_VARS,
    ...HTTP_URL_VARS,
    ...SCHEME_URL_VARS.map((v) => v.name),
    ...OFF_VARS,
    ...SIM_UNSET_VARS,
    ...PLACEHOLDER_TOKEN_VARS,
    'PIGATEWAY_PORT',
    'PIGATEWAY_MODE',
    'PIGATEWAY_ECOSYSTEM_PROBES',
  ]);
}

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
  for (const v of TCP_PORT_EXTRA_VARS) ports[v] = await allocPort('tcp', taken);
  const urlPorts = {};
  for (const v of HTTP_URL_VARS) urlPorts[v] = await allocPort('tcp', taken);
  for (const v of SCHEME_URL_VARS) urlPorts[v.name] = await allocPort('tcp', taken);
  Object.assign(ports, urlPorts);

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
  for (const v of HTTP_URL_VARS) env[v] = `http://127.0.0.1:${urlPorts[v]}`;
  for (const v of SCHEME_URL_VARS) env[v.name] = `${v.scheme}://127.0.0.1:${urlPorts[v.name]}`;
  for (const v of OFF_VARS) env[v] = '';
  // Paired URL/token settings must be set together. The token is a placeholder for the test instance.
  for (const v of PLACEHOLDER_TOKEN_VARS) env[v] = 'sim-test-token';
  return { env, ports };
}

function ssLines(args) {
  return execFileSync('ss', ['-H', '-a', '-n', '-p', ...args], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
}

// Linux ephemeral range (net.ipv4.ip_local_port_range default). Outbound sockets use these.
function isEphemeral(port) {
  return port >= 32768 && port <= 60999;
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
  const violations = findViolations(lines, allowed);
  if (violations.length) {
    throw new Error(`sim gateway guard: sockets outside test ports: ${[...new Set(violations)].join(', ')}`);
  }
  return lines.length;
}

/**
 * Pure rule set, so it can be tested without running a gateway.
 * - TCP LISTEN sockets must be on one of the gateway's own test ports.
 * - Connected sockets must be loopback, and either the local port is ours (an inbound
 *   client of one of our listeners) or the peer port is ours (an outbound call to a test service).
 * - Unconnected UDP must be on our port or an ephemeral port (a normal send socket).
 */
export function findViolations(lines, allowed) {
  const violations = [];
  for (const line of lines) {
    const fields = line.trim().split(/\s+/);
    const state = fields[0];
    const endpoints = fields.filter((t) => /:\S+$/.test(t) && /:\d+$|:\*$/.test(t));
    const [local, peer] = endpoints;
    if (!local) continue;
    const localPort = portOf(local);
    const connected = peer && peer !== '*' && !['0.0.0.0', '[::]', '::'].includes(addrOf(peer));
    if (state === 'LISTEN') {
      if (!allowed.has(localPort)) violations.push(`listen ${local}`);
    } else if (connected) {
      const loopback = addrOf(peer) === '127.0.0.1';
      if (!loopback || !(allowed.has(localPort) || allowed.has(portOf(peer)))) {
        violations.push(`peer ${peer}`);
      }
    } else if (!allowed.has(localPort) && !isEphemeral(localPort)) {
      violations.push(`local ${local}`);
    }
  }
  return violations;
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
  // Keep the tail of the child's output so a startup failure says why it failed.
  let tail = '';
  const keep = (chunk) => {
    tail = (tail + chunk.toString()).slice(-4000);
  };
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  const st = {
    child,
    pid: child.pid,
    ports,
    url: `http://127.0.0.1:${ports.PIGATEWAY_PORT}`,
    telemetryPort: ports.PIGATEWAY_PIVOICE_UDP_PORT,
  };
  st.output = () => tail;
  running = st;
  try {
    await waitReady(st.url, timeoutMs);
    guardCheck(st);
  } catch (err) {
    const out = tail.trim();
    await stopSimGateway();
    if (out) err.message += `\n--- gateway output (tail) ---\n${out}`;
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
