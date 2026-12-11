/**
 * pisim integration for pitest
 *
 * Helpers to start and stop the pisim simulator as a child process
 * for T0 test runs.
 */

import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

/** @type {import('node:child_process').ChildProcess | null} */
let simulatorProcess = null;

/**
 * Start pisim up with the given profile
 * @param {object} opts
 * @param {string} opts.profile   Path to venue-profile.yaml
 * @param {string[]} [opts.only]  Service IDs to start (default: all simulatable)
 * @param {function} [opts.log]   Log function
 * @returns {Promise<void>}
 */
export async function startSimulator(opts = {}) {
  const { profile, only, log = console.log } = opts;
  if (simulatorProcess) {
    log('[pisim] Simulator already running');
    return;
  }

  const args = ['bin/pisim.mjs', 'up', '--profile', profile || process.env.VENUE_PROFILE_PATH || 'venue-profile.yaml'];
  if (only?.length) {
    args.push('--only', only.join(','));
  }

  log('[pisim] Starting simulator…');
  simulatorProcess = spawn('node', args, {
    cwd: resolve(ROOT, '..', 'pisim'),
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: false,
  });

  simulatorProcess.stdout?.on('data', (d) => log(`[pisim] ${d.toString().trim()}`));
  simulatorProcess.stderr?.on('data', (d) => log(`[pisim!] ${d.toString().trim()}`));

  // Wait for readiness (health check passes)
  await waitForSimulator({ timeout: 30000, log });
  log('[pisim] Simulator ready');
}

/**
 * Wait for simulator to be ready by polling a health endpoint
 * @param {object} opts
 * @param {number} [opts.timeout=30000]  Timeout in ms
 * @param {string} [opts.host='127.0.0.1']
 * @param {number} [opts.port=3100]  pigateway default port
 * @param {function} [opts.log]
 */
export async function waitForSimulator(opts = {}) {
  const { timeout = 30000, host = '127.0.0.1', port = 3100, log = () => {} } = opts;
  const start = Date.now();
  const url = `http://${host}:${port}/api/v1/sim/status`;

  while (Date.now() - start < timeout) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (res.ok) {
        try {
          const data = await res.json();
          if (data.ready) return; // Success
          log(`[pisim] Health check OK but ready=false, retrying...`);
        } catch (parseErr) {
          log(`[pisim] Health endpoint returned invalid JSON: ${parseErr.message}`);
        }
      } else {
        log(`[pisim] Health check returned ${res.status}, retrying...`);
      }
    } catch (err) {
      const elapsed = Date.now() - start;
      if (elapsed < 3000) {
        // Service might still be starting up, don't log yet
      } else {
        log(`[pisim] Health check failed: ${err.message} (after ${elapsed}ms)`);
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }

  throw new Error(`Simulator did not become ready at ${url} within ${timeout}ms`);
}

/**
 * Stop the simulator gracefully
 * @param {object} opts
 * @param {function} [opts.log]
 */
export async function stopSimulator(opts = {}) {
  const { log = console.log } = opts;
  if (!simulatorProcess) {
    return;
  }

  log('[pisim] Stopping simulator…');
  simulatorProcess.kill('SIGTERM');

  // Wait for clean shutdown
  await new Promise((resolve) => {
    const timeout = setTimeout(() => {
      log('[pisim] Forcing shutdown…');
      simulatorProcess?.kill('SIGKILL');
      resolve();
    }, 5000);

    simulatorProcess?.once('exit', () => {
      clearTimeout(timeout);
      resolve();
    });
  });

  simulatorProcess = null;
  log('[pisim] Simulator stopped');
}

/**
 * Check if simulator is currently running
 * @returns {boolean}
 */
export function isSimulatorRunning() {
  return simulatorProcess !== null && !simulatorProcess.killed;
}
