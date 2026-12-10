/**
 * Test registry.
 *
 * Each test pack registers its metadata at import time via register().
 * The pitest CLI reads the registry to implement `plan` and `coverage`.
 *
 * shouldRun(meta) is called in test files to conditionally skip tests that
 * are above the PITEST_MAX_TIER ceiling.
 */

const _registry = new Map();

/**
 * Register a test's metadata.
 *
 * @param {{
 *   id: string,
 *   tier: 't0'|'t1'|'t2'|'t3'|'t4',
 *   touches: string[],
 *   restores: boolean,
 *   needsHuman?: boolean,
 *   ledgerId?: string,
 *   openapiOp?: string,
 *   description?: string,
 * }} meta
 */
export function register(meta) {
  if (!meta?.id) throw new Error('register() requires meta.id');
  if (!meta?.tier) throw new Error('register() requires meta.tier');
  _registry.set(meta.id, {
    touches: [],
    restores: false,
    needsHuman: false,
    ...meta,
  });
}

export function getRegistry() {
  return [..._registry.values()];
}

const TIER_ORDER = ['t0', 't1', 't2', 't3', 't4'];

/** Return tests at or below maxTier. */
export function forTier(maxTier) {
  const maxIdx = TIER_ORDER.indexOf(maxTier.toLowerCase());
  return [..._registry.values()].filter(
    (m) => TIER_ORDER.indexOf(m.tier.toLowerCase()) <= maxIdx,
  );
}

/**
 * Returns true if this test should run given the current environment.
 * Uses PITEST_MAX_TIER (default: t0 so only simulated tests run in CI).
 */
export function shouldRun(meta) {
  const maxTier = process.env.PITEST_MAX_TIER ?? 't0';
  const maxIdx = TIER_ORDER.indexOf(maxTier.toLowerCase());
  const testIdx = TIER_ORDER.indexOf((meta.tier ?? 't0').toLowerCase());
  return testIdx <= maxIdx;
}

export function clear() {
  _registry.clear();
}
