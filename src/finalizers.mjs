/**
 * Finalizer registry.
 *
 * Register cleanup functions with register(); they run in reverse order on
 * test-suite completion, SIGINT, SIGTERM, or uncaughtException.
 *
 * The pigateway restart guard is a pre-built finalizer: register it whenever
 * a test might stop pigateway, so the AMX link is always verified afterwards.
 */

const finalizers = [];
let hooksInstalled = false;

/** Register a cleanup function with an optional label. */
export function register(fn, label = 'unnamed') {
  finalizers.push({ fn, label });
}

/** Run all registered finalizers in reverse registration order. */
export async function runFinalizers() {
  const list = [...finalizers].reverse();
  for (const { fn, label } of list) {
    try {
      await fn();
    } catch (e) {
      console.error(`[finalizer "${label}"] error:`, e.message);
    }
  }
}

/**
 * Install SIGINT / SIGTERM / uncaughtException hooks so finalizers run on crash.
 * Safe to call multiple times; hooks are only installed once.
 */
export function installCrashHooks() {
  if (hooksInstalled) return;
  hooksInstalled = true;

  let handling = false;
  const handle = async (sig) => {
    if (handling) return;
    handling = true;
    console.log(`\n[pitest] ${sig} — running finalizers…`);
    await runFinalizers();
    process.exitCode = 1;
  };

  process.once('SIGINT', () => handle('SIGINT').then(() => process.exit(1)));
  process.once('SIGTERM', () => handle('SIGTERM').then(() => process.exit(1)));
  process.once('uncaughtException', (e) => {
    console.error('[pitest] uncaughtException:', e);
    handle('uncaughtException').then(() => process.exit(1));
  });
}

/**
 * Returns a finalizer function that verifies pigateway is healthy.
 * Register this whenever a test might stop pigateway.
 *
 * @param {string} baseUrl
 */
export function pigatewayRestartGuard(baseUrl = 'http://127.0.0.1:3100') {
  return async () => {
    const delay = (ms) => new Promise((r) => setTimeout(r, ms));
    const maxAttempts = 10;
    for (let i = 0; i < maxAttempts; i++) {
      try {
        const res = await fetch(`${baseUrl}/api/v1/health`, {
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) {
          console.log('[finalizer:pigateway] ✓ pigateway is up');
          return;
        }
      } catch {}
      console.log(`[finalizer:pigateway] attempt ${i + 1}/${maxAttempts}…`);
      await delay(2000);
    }
    throw new Error(`[finalizer:pigateway] pigateway at ${baseUrl} did not recover after ${maxAttempts * 2}s`);
  };
}
