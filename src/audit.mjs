/**
 * HTTP touch audit.
 *
 * In T1 mode: any non-GET call (except HEAD, OPTIONS, and allowlisted paths)
 * throws an error — this is a test failure, not a warning.
 *
 * Usage:
 *   import { createAuditProxy, auditReport } from '../../src/audit.mjs';
 *   const fetch = createAuditProxy(globalThis.fetch, 't1');
 *   // use fetch instead of globalThis.fetch in test helpers
 */

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Paths that are always allowed even in T1 (e.g. health checks that use POST for some reason). */
const ALLOWLISTED = [
  // add patterns as needed
];

const _record = [];

export function createAuditProxy(realFetch = globalThis.fetch, tier = 't0') {
  return async function auditedFetch(url, init = {}) {
    const method = (init.method ?? 'GET').toUpperCase();
    const urlStr = String(url);
    _record.push({ method, url: urlStr, tier, ts: Date.now() });

    if (tier === 't1') {
      const write = !SAFE_METHODS.has(method);
      const allowed = ALLOWLISTED.some((p) => (typeof p === 'string' ? urlStr.includes(p) : p.test(urlStr)));
      if (write && !allowed) {
        throw new Error(`[audit] T1 touch violation: ${method} ${urlStr}`);
      }
    }

    return realFetch(url, init);
  };
}

export function auditReport() {
  return {
    total: _record.length,
    writes: _record.filter((e) => !SAFE_METHODS.has(e.method)),
    reads: _record.filter((e) => SAFE_METHODS.has(e.method)),
    entries: [..._record],
  };
}

export function clearAuditRecord() {
  _record.length = 0;
}
