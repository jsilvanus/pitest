/**
 * Shared helpers for pigateway test packs.
 * All packs import from here rather than duplicating boilerplate.
 */
import { loadManifest, serviceUrl } from '../../src/loader.mjs';
import { coverage } from '../../src/coverage.mjs';

export const SERVICE_ID = 'pigateway';

let _baseUrl;
export async function getBaseUrl() {
  if (_baseUrl) return _baseUrl;
  const { manifest } = await loadManifest();
  _baseUrl =
    serviceUrl(manifest, SERVICE_ID) ??
    process.env.PISIM_TARGET_PIGATEWAY ??
    `http://${process.env.PIGATEWAY_HOST ?? '127.0.0.1'}:${process.env.PIGATEWAY_PORT ?? '3000'}`;
  return _baseUrl;
}

export function reqHeaders() {
  const h = { Accept: 'application/json' };
  if (process.env.PIGATEWAY_API_KEY) h['X-Api-Key'] = process.env.PIGATEWAY_API_KEY;
  return h;
}

/**
 * GET a pigateway endpoint. Returns { res, url }.
 * Throws on network error or 401 (with a helpful hint).
 */
export async function pgGet(path, timeoutMs = 10000) {
  const base = await getBaseUrl();
  const url = base + path;
  const res = await fetch(url, { headers: reqHeaders(), signal: AbortSignal.timeout(timeoutMs) });
  if (res.status === 401) {
    throw new Error(
      `${url} returned 401 Unauthorized.\n` +
      'Set PIGATEWAY_API_KEY env var if running from outside the LAN, or check PIGATEWAY_AUTH_ALLOWED_HOSTS.',
    );
  }
  return { res, url };
}

/** POST a pigateway endpoint. Returns { res, url }. */
export async function pgPost(path, body, timeoutMs = 10000) {
  const base = await getBaseUrl();
  const url = base + path;
  const res = await fetch(url, {
    method: 'POST',
    headers: { ...reqHeaders(), 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { res, url };
}

/** PUT a pigateway endpoint. Returns { res, url }. */
export async function pgPut(path, body, timeoutMs = 10000) {
  const base = await getBaseUrl();
  const url = base + path;
  const res = await fetch(url, {
    method: 'PUT',
    headers: { ...reqHeaders(), 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { res, url };
}

/**
 * Open pigateway SSE stream and read up to `count` events (or wait `timeoutMs`).
 * Returns the events array.
 */
export async function readSseEvents(path = '/api/v1/events', { count = 5, timeoutMs = 6000 } = {}) {
  const base = await getBaseUrl();
  const url = base + path;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const events = [];

  try {
    const res = await fetch(url, {
      headers: { ...reqHeaders(), Accept: 'text/event-stream' },
      signal: controller.signal,
    });
    if (!res.ok || !res.body) return events;

    const decoder = new TextDecoder();
    let buf = '';
    let cur = {};

    for await (const chunk of res.body) {
      buf += decoder.decode(chunk, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        if (line.startsWith('data:')) {
          try { cur.data = JSON.parse(line.slice(5).trim()); } catch { cur.data = line.slice(5).trim(); }
        } else if (line.startsWith('event:')) {
          cur.type = line.slice(6).trim();
        } else if (line === '' && (cur.data !== undefined || cur.type)) {
          events.push({ ...cur });
          cur = {};
          if (events.length >= count) break;
        }
      }
      if (events.length >= count) break;
    }
  } catch (e) {
    if (e.name !== 'AbortError') throw e;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }

  return events;
}

/** Track a pigateway OpenAPI operation as covered. */
export const op = (operationId, testId) => coverage.op(`${operationId} (pigateway)`, testId);
/** Track a manifest service as covered. */
export const svc = (id, testId) => coverage.manifest('service', id, testId);
