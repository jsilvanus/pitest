/**
 * Coverage tracking.
 *
 * Tests call coverage.op() / .event() / .cli() / .manifest() to record what
 * they exercise.  coverageReport() computes gaps against the manifest and
 * OpenAPI documents.
 *
 * Because tests run in separate node processes, tracking is written to
 * PITEST_COVERAGE_FILE (a JSONL append file) which the CLI aggregates.
 */
import fs from 'node:fs';

const file = process.env.PITEST_COVERAGE_FILE;

function append(type, key, testId) {
  if (!file) return;
  try {
    fs.appendFileSync(file, JSON.stringify({ type, key, testId, ts: Date.now() }) + '\n');
  } catch {}
}

export const coverage = {
  /** Mark an OpenAPI operation as covered. opId = e.g. "GET /api/v1/health (pigateway)" */
  op: (opId, testId) => append('op', opId, testId),
  /** Mark an SSE event type as covered. */
  event: (eventType, testId) => append('event', eventType, testId),
  /** Mark a CLI command as covered. command = "<service>:<command>", e.g. "pigateway:status" */
  cli: (command, testId) => append('cli', command, testId),
  /** Mark a manifest entry (device, service, chain, switch-port) as covered. */
  manifest: (type, id, testId) => append('manifest', `${type}:${id}`, testId),
};

/** Build a coverage gap report from a JSONL coverage file. */
export async function coverageReport({ manifest, openapiDocs = {}, coverageFile = file } = {}) {
  const covered = { ops: new Set(), events: new Set(), cli: new Set(), manifest: new Set() };

  if (coverageFile) {
    try {
      const lines = fs.readFileSync(coverageFile, 'utf8').trim().split('\n').filter(Boolean);
      for (const line of lines) {
        try {
          const { type, key } = JSON.parse(line);
          if (type === 'op') covered.ops.add(key);
          else if (type === 'event') covered.events.add(key);
          else if (type === 'cli') covered.cli.add(key);
          else if (type === 'manifest') covered.manifest.add(key);
        } catch {}
      }
    } catch {}
  }

  const gaps = { operations: [], events: [], cli: [], manifest: [] };

  for (const [serviceId, doc] of Object.entries(openapiDocs)) {
    for (const [path, methods] of Object.entries(doc?.paths ?? {})) {
      for (const method of Object.keys(methods)) {
        if (['get', 'post', 'put', 'patch', 'delete'].includes(method)) {
          const opId = `${method.toUpperCase()} ${path} (${serviceId})`;
          if (!covered.ops.has(opId)) gaps.operations.push({ serviceId, method: method.toUpperCase(), path, opId });
        }
      }
    }
  }

  for (const svc of manifest?.services ?? []) {
    const key = `service:${svc.id}`;
    if (!covered.manifest.has(key) && !svc.untestable) {
      gaps.manifest.push({ type: 'service', id: svc.id });
    }
  }
  for (const chain of manifest?.chains ?? []) {
    const key = `chain:${chain.id}`;
    if (!covered.manifest.has(key) && !chain.untestable) {
      gaps.manifest.push({ type: 'chain', id: chain.id });
    }
  }
  for (const device of manifest?.devices ?? []) {
    const key = `device:${device.id}`;
    if (!covered.manifest.has(key) && !device.untestable) {
      gaps.manifest.push({ type: 'device', id: device.id });
    }
  }

  const knownEvents = manifest?.events ?? [];
  for (const evt of knownEvents) {
    if (!covered.events.has(evt)) gaps.events.push(evt);
  }

  return { gaps, covered: { ops: covered.ops.size, events: covered.events.size, cli: covered.cli.size, manifest: covered.manifest.size } };
}
